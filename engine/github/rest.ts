import type {
  GitHubCommitListItem,
  GitHubRateLimit,
  GitHubRepo,
  GitHubSearchResult,
  GitHubUser,
} from "@/types/github";
import { GitHubApiError, githubFetch, type ApiResult } from "./client";

interface Opts {
  token?: string | null;
  signal?: AbortSignal;
}

export async function fetchUser(username: string, opts: Opts = {}): Promise<{ user: GitHubUser; rateLimit: GitHubRateLimit | null }> {
  const res = await githubFetch<GitHubUser>(
    `/users/${encodeURIComponent(username)}`,
    opts,
  );
  return { user: res.data, rateLimit: res.rateLimit };
}

const MAX_REPO_PAGES = 4;

export async function fetchOwnedRepos(
  username: string,
  opts: Opts & { onPage?: (count: number, page: number) => void } = {},
): Promise<{ repos: GitHubRepo[]; rateLimit: GitHubRateLimit | null; truncated: boolean }> {
  const repos: GitHubRepo[] = [];
  let url: string | null =
    `/users/${encodeURIComponent(username)}/repos?per_page=100&page=1&type=owner&sort=pushed&direction=desc`;
  let page = 1;
  let rateLimit: GitHubRateLimit | null = null;
  let truncated = false;

  while (url && page <= MAX_REPO_PAGES) {
    const res: ApiResult<GitHubRepo[]> = await githubFetch<GitHubRepo[]>(url, opts);
    const batch = Array.isArray(res.data) ? res.data : [];
    repos.push(...batch);
    rateLimit = res.rateLimit ?? rateLimit;
    opts.onPage?.(repos.length, page);
    if (res.linkNext && page === MAX_REPO_PAGES) {
      truncated = true;
    }
    url = res.linkNext;
    page += 1;
  }

  return { repos, rateLimit, truncated };
}

export interface CommitSample {
  repo: string;
  commits: { date: string; sha: string }[];
  capped: boolean;
}

export async function fetchCommitSample(
  username: string,
  repo: string,
  opts: Opts & { since: string; until: string; perPage?: number },
): Promise<{ sample: CommitSample; rateLimit: GitHubRateLimit | null }> {
  const perPage = opts.perPage ?? 100;
  const params = new URLSearchParams({
    author: username,
    since: opts.since,
    until: opts.until,
    per_page: String(perPage),
  });
  try {
    const res = await githubFetch<GitHubCommitListItem[]>(
      `/repos/${encodeURIComponent(username)}/${encodeURIComponent(repo)}/commits?${params.toString()}`,
      opts,
    );
    const list = Array.isArray(res.data) ? res.data : [];
    const commits = list
      .map((item) => {
        const date = item.commit?.author?.date ?? item.commit?.committer?.date ?? "";
        return { date, sha: item.sha };
      })
      .filter((c) => c.date);
    return {
      sample: { repo, commits, capped: list.length >= perPage && Boolean(res.linkNext) },
      rateLimit: res.rateLimit,
    };
  } catch (err) {
    // 409 = empty repository, 403/404 on individual repos should not fail the whole run.
    if (err instanceof GitHubApiError && (err.status === 409 || err.status === 404)) {
      return { sample: { repo, commits: [], capped: false }, rateLimit: null };
    }
    throw err;
  }
}

export async function fetchSearchIssueCount(
  query: string,
  opts: Opts = {},
): Promise<{ count: number; rateLimit: GitHubRateLimit | null }> {
  const params = new URLSearchParams({ q: query, per_page: "1" });
  const res = await githubFetch<GitHubSearchResult>(
    `/search/issues?${params.toString()}`,
    { ...opts, headers: { Accept: "application/vnd.github+json" } },
  );
  const data = res.data;
  if (typeof data?.total_count !== "number") {
    throw new GitHubApiError("unknown", "GitHub search returned an unexpected response.");
  }
  return { count: data.total_count, rateLimit: res.rateLimit };
}
