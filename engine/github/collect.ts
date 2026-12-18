import type { PublicContributions, WrappedData } from "@/types/wrapped";
import { currentYear, normalizeYear } from "@/types/wrapped";
import type { GitHubRateLimit, GitHubRepo } from "@/types/github";
import { GitHubApiError } from "./client";
import { fetchUser, fetchOwnedRepos, fetchCommitSample, fetchSearchIssueCount, type CommitSample } from "./rest";
import { fetchGraphQLContributions } from "./graphql";
import { aggregateWrapped, type RawCollection } from "@/engine/analytics/aggregate";

export interface CollectProgress {
  step: string;
  detail?: string;
  progress: number;
  kind: "info" | "success" | "warn";
}

export interface CollectOptions {
  token?: string | null;
  signal?: AbortSignal;
  year?: number;
  /** Exact public contribution calendar, fetched by the caller when no token is available. */
  publicCalendar?: PublicContributions | null;
  onProgress?: (p: CollectProgress) => void;
}

export const USERNAME_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export function isValidUsername(value: string): boolean {
  return USERNAME_RE.test(value.trim());
}

function yearBounds(year: number) {
  return {
    since: `${year}-01-01T00:00:00Z`,
    until: `${year}-12-31T23:59:59Z`,
  };
}

function inYear(iso: string | null | undefined, year: number): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return false;
  return t >= Date.UTC(year, 0, 1) && t <= Date.UTC(year, 11, 31, 23, 59, 59, 999);
}

function mergeRate(a: GitHubRateLimit | null, b: GitHubRateLimit | null): GitHubRateLimit | null {
  if (!a) return b;
  if (!b) return a;
  return b.remaining <= a.remaining ? b : a;
}

function isAbort(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (err instanceof GitHubApiError && err.kind === "aborted") return true;
  return err instanceof DOMException && err.name === "AbortError";
}

/**
 * Fetch public GitHub data and turn it into the WrappedData view model.
 * Nothing leaves the browser; requests go straight to api.github.com.
 */
export async function collectWrappedData(
  rawUsername: string,
  options: CollectOptions = {},
): Promise<WrappedData> {
  const username = rawUsername.trim().replace(/^@/, "");
  const year = normalizeYear(options.year ?? currentYear());
  const { token, signal, onProgress } = options;

  if (!isValidUsername(username)) {
    throw new GitHubApiError(
      "not-found",
      "That doesn't look like a GitHub username. Use letters, numbers and single hyphens.",
    );
  }

  const progress = (p: CollectProgress) => {
    if (!signal?.aborted) onProgress?.(p);
  };

  progress({ step: "Reading GitHub profile", detail: `@${username}`, progress: 0.04, kind: "info" });

  const { user, rateLimit: rlUser } = await fetchUser(username, { token, signal });
  let rateLimit = rlUser;

  progress({
    step: "Profile found",
    detail: user.name ? `${user.name} · ${user.public_repos} public repositories` : `${user.public_repos} public repositories`,
    progress: 0.12,
    kind: "success",
  });

  progress({ step: "Reading public repositories", detail: "Owned repositories, most recently pushed first", progress: 0.16, kind: "info" });
  const repoResult = await fetchOwnedRepos(username, {
    token,
    signal,
    onPage: (count, page) => {
      progress({
        step: "Reading public repositories",
        detail: `${count} loaded${page > 1 ? ` · page ${page}` : ""}`,
        progress: Math.min(0.42, 0.2 + page * 0.07),
        kind: "info",
      });
    },
  });
  rateLimit = mergeRate(rateLimit, repoResult.rateLimit);
  const repos = repoResult.repos;

  // --- Optional GraphQL contribution data (token only) ---
  let graphql = null as RawCollection["graphql"];
  let graphqlError: string | null = null;
  const bounds = yearBounds(year);
  if (token) {
    progress({
      step: `Reading ${year} contribution calendar`,
      detail: "Authenticated GraphQL · verified totals",
      progress: 0.48,
      kind: "info",
    });
    try {
      const gql = await fetchGraphQLContributions(username, {
        token,
        from: bounds.since,
        to: bounds.until,
        signal,
      });
      rateLimit = mergeRate(rateLimit, gql.rateLimit) ?? gql.rateLimit;
      if (gql.error) {
        graphqlError = gql.error;
        progress({ step: "Contribution calendar unavailable", detail: gql.error, progress: 0.52, kind: "warn" });
      } else {
        graphql = gql.contributions;
        const total = graphql?.contributionCalendar.totalContributions ?? 0;
        progress({
          step: "Contribution calendar verified",
          detail: `${total.toLocaleString("en-US")} contributions in ${year}`,
          progress: 0.54,
          kind: "success",
        });
      }
    } catch (err) {
      if (isAbort(err, signal)) throw err;
      if (err instanceof GitHubApiError && err.kind === "unauthorized") throw err;
      graphqlError = err instanceof Error ? err.message : "GraphQL request failed";
      progress({ step: "Contribution calendar unavailable", detail: graphqlError, progress: 0.52, kind: "warn" });
    }
  }

  // --- Public commit samples for activity rhythm ---
  const candidateRepos: GitHubRepo[] = repos
    .filter((r) => !r.fork && inYear(r.pushed_at, year))
    .sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at));
  // With GraphQL we only need a sample for the clock profile; without it, commits power counts too.
  const maxSampleRepos = graphql ? 3 : token ? 6 : 4;
  const sampleTargets = candidateRepos.slice(0, maxSampleRepos);

  const commitSamples: CommitSample[] = [];
  let commitSampleTruncated = false;

  if (sampleTargets.length > 0 && (rateLimit == null || rateLimit.remaining > 1)) {
    progress({
      step: "Sampling public commits",
      detail: `${sampleTargets.length} active ${sampleTargets.length === 1 ? "repository" : "repositories"}, ${year} only`,
      progress: 0.58,
      kind: "info",
    });
    for (let i = 0; i < sampleTargets.length; i++) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      if (rateLimit && rateLimit.remaining <= 0) {
        commitSampleTruncated = true;
        break;
      }
      const repo = sampleTargets[i];
      try {
        const { sample, rateLimit: rl } = await fetchCommitSample(username, repo.name, {
          token,
          signal,
          since: bounds.since,
          until: bounds.until,
        });
        rateLimit = mergeRate(rateLimit, rl);
        commitSamples.push(sample);
      } catch (err) {
        if (isAbort(err, signal)) throw err;
        if (err instanceof GitHubApiError && err.kind === "rate-limit") {
          commitSampleTruncated = true;
          break;
        }
        // Optional data: skip repos that fail (e.g. disabled/empty).
      }
      progress({
        step: "Sampling public commits",
        detail: `${repo.name} · ${commitSamples[commitSamples.length - 1]?.commits.length ?? 0} commits in ${year}`,
        progress: 0.6 + ((i + 1) / sampleTargets.length) * 0.2,
        kind: "info",
      });
    }
  }

  // --- Public PR and issue counts via search (skipped when GraphQL covered them) ---
  let prs: number | null = null;
  let issues: number | null = null;
  let searchFailed = false;

  if (!graphql) {
    const enoughBudget = token || rateLimit == null || rateLimit.remaining > 2;
    if (enoughBudget) {
      progress({
        step: "Counting public pull requests and issues",
        detail: `GitHub search · created in ${year}`,
        progress: 0.84,
        kind: "info",
      });
      const range = `${year}-01-01..${year}-12-31`;
      try {
        const result = await fetchSearchIssueCount(
          `author:${username} type:pr created:${range}`,
          { token, signal },
        );
        prs = result.count;
      } catch (err) {
        if (isAbort(err, signal)) throw err;
        searchFailed = true;
      }
      try {
        const result = await fetchSearchIssueCount(
          `author:${username} type:issue created:${range}`,
          { token, signal },
        );
        issues = result.count;
      } catch (err) {
        if (isAbort(err, signal)) throw err;
        searchFailed = true;
      }
      if (!searchFailed) {
        progress({
          step: "Public pull requests and issues counted",
          detail: `${prs ?? 0} pull requests · ${issues ?? 0} issues`,
          progress: 0.9,
          kind: "success",
        });
      } else {
        progress({
          step: "Pull request and issue counts unavailable",
          detail: "GitHub search was rate limited; the rest of your story continues",
          progress: 0.9,
          kind: "warn",
        });
      }
    } else {
      searchFailed = true;
    }
  }

  progress({ step: "Composing your story", detail: "Applying verified metrics and personality rules", progress: 0.94, kind: "info" });

  const raw: RawCollection = {
    user,
    repos,
    reposTruncated: repoResult.truncated,
    commitSamples,
    commitSampleTruncated,
    prs,
    issues,
    graphql,
    publicCalendar: options.publicCalendar ?? null,
    rateLimit,
    searchFailed,
    graphqlError,
  };

  const data = aggregateWrapped(raw, year);
  progress({ step: "Story ready", detail: `Your ${year} story is composed`, progress: 1, kind: "success" });
  return data;
}
