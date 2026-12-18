import type {
  GitHubGraphQLContributions,
  GitHubRateLimit,
  GitHubRepo,
  GitHubUser,
} from "@/types/github";
import type { CommitSample } from "@/engine/github/rest";
import type {
  Achievement,
  ActivityBreakdown,
  ContributionSummary,
  LanguageStat,
  Metric,
  MonthlyActivity,
  ProfileSummary,
  PublicContributions,
  RepoCard,
  WrappedData,
  WrappedStats,
} from "@/types/wrapped";
import { classifyPersonality } from "@/engine/personality/classify";
import { deriveHighlights } from "@/engine/analytics/highlights";
import { currentYear, WRAPPED_SCHEMA_VERSION } from "@/types/wrapped";
import { formatNumber, formatPercent, monthName, pluralize } from "@/lib/format";

export interface RawCollection {
  user: GitHubUser;
  repos: GitHubRepo[];
  reposTruncated: boolean;
  commitSamples: CommitSample[];
  commitSampleTruncated: boolean;
  prs: number | null;
  issues: number | null;
  graphql: GitHubGraphQLContributions | null;
  /** Exact public calendar fetched from GitHub's public page (no token). */
  publicCalendar: PublicContributions | null;
  rateLimit: GitHubRateLimit | null;
  searchFailed: boolean;
  graphqlError: string | null;
}

export function repoToCard(r: GitHubRepo): RepoCard {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    stars: r.stargazers_count,
    forks: r.forks_count,
    language: r.language,
    url: r.html_url,
    createdAt: r.created_at,
    pushedAt: r.pushed_at,
    topics: Array.isArray(r.topics) ? r.topics.slice(0, 6) : [],
    archived: r.archived,
    isFork: r.fork,
    homepage: r.homepage,
  };
}

function yearRange(year: number) {
  return {
    start: Date.UTC(year, 0, 1, 0, 0, 0),
    end: Date.UTC(year, 11, 31, 23, 59, 59, 999),
  };
}

function isInYear(iso: string | null | undefined, year: number): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return false;
  const { start, end } = yearRange(year);
  return t >= start && t <= end;
}

interface CalendarSummary {
  calendar: { date: string; count: number }[];
  activeDays: number;
  longestStreak: number;
  busiestDay: { date: string; count: number } | null;
  busiestMonth: { month: number; count: number } | null;
}

/** Shared calendar math for token and public-page contribution data. */
function summarizeCalendar(days: { date: string; count: number }[]): CalendarSummary {
  const calendar = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const activeDays = calendar.filter((d) => d.count > 0).length;

  // Longest run of consecutive active days.
  let longest = 0;
  let run = 0;
  let prevTime: number | null = null;
  for (const day of calendar) {
    const t = Date.parse(`${day.date}T00:00:00Z`);
    if (day.count > 0) {
      if (prevTime != null && t - prevTime === 86_400_000) run += 1;
      else run = 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
    prevTime = t;
  }

  let busiestDay: { date: string; count: number } | null = null;
  const monthly = new Array<number>(12).fill(0);
  for (const day of calendar) {
    if (day.count > (busiestDay?.count ?? 0)) busiestDay = { ...day };
    const m = Number(day.date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) monthly[m] += day.count;
  }
  let busiestMonth: { month: number; count: number } | null = null;
  monthly.forEach((count, month) => {
    if (count > (busiestMonth?.count ?? 0)) busiestMonth = { month, count };
  });

  return { calendar, activeDays, longestStreak: longest, busiestDay, busiestMonth };
}

function buildContributions(gql: GitHubGraphQLContributions): ContributionSummary {
  const calendar: { date: string; count: number }[] = [];
  for (const week of gql.contributionCalendar.weeks) {
    for (const day of week.contributionDays) {
      calendar.push({ date: day.date, count: day.contributionCount });
    }
  }

  const commitsByRepo = gql.commitContributionsByRepository
    .map((r) => ({
      name: r.repository.nameWithOwner,
      url: r.repository.url,
      count: r.contributions.totalCount,
    }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);

  return {
    ...summarizeCalendar(calendar),
    total: gql.contributionCalendar.totalContributions,
    restricted: gql.restrictedContributionsCount,
    commits: gql.totalCommitContributions,
    prs: gql.totalPullRequestContributions,
    issues: gql.totalIssueContributions,
    reviews: gql.totalPullRequestReviewContributions,
    commitsByRepo,
    source: "token",
  };
}

/** Same shape, filled from GitHub's public calendar page (no token). */
function buildPublicContributions(pc: PublicContributions): ContributionSummary {
  return {
    ...summarizeCalendar(pc.calendar),
    total: pc.total,
    restricted: 0,
    commits: 0,
    prs: 0,
    issues: 0,
    reviews: 0,
    commitsByRepo: [],
    source: "public",
  };
}

function monthFromIso(iso: string): number | null {
  const m = iso.match(/^\d{4}-(\d{2})-/);
  if (!m) return null;
  const idx = Number(m[1]) - 1;
  return idx >= 0 && idx < 12 ? idx : null;
}

function yearFromIso(iso: string): number | null {
  const m = iso.match(/^(\d{4})-/);
  return m ? Number(m[1]) : null;
}

/** Group ISO timestamps into per-day counts for the story year. */
function dailyFromIsoDates(dates: string[], year: number): { date: string; count: number }[] {
  const map = new Map<string, number>();
  for (const iso of dates) {
    if (yearFromIso(iso) !== year) continue;
    const day = iso.slice(0, 10);
    map.set(day, (map.get(day) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function hourFromIso(iso: string): number | null {
  // The author's recorded local hour is preserved in the ISO offset string.
  const m = iso.match(/T(\d{2}):/);
  if (m) return Number(m[1]);
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : new Date(t).getUTCHours();
}

/** Parse commit samples from the requested year, preserving author-local time. */
function analyzeCommitSamples(
  samples: CommitSample[],
  year: number,
  contributions: ContributionSummary | null,
): Pick<ActivityBreakdown, "nightShare" | "hourHistogram" | "sampledCommits" | "sampledRepos" | "capped"> {
  const hours = new Array<number>(24).fill(0);
  let total = 0;
  let capped = false;
  for (const sample of samples) {
    if (sample.capped) capped = true;
    for (const c of sample.commits) {
      if (yearFromIso(c.date) !== year) continue;
      total += 1;
      const h = hourFromIso(c.date);
      if (h != null && h >= 0 && h < 24) hours[h] += 1;
    }
  }
  if (contributions) {
    // GraphQL gives exact totals; the sample only supplies the clock profile.
    const sampleTotal = total;
    const night = hours.reduce(
      (acc, v, h) => acc + (h >= 22 || h < 5 ? v : 0),
      0,
    );
    return {
      nightShare: sampleTotal >= 20 ? night / sampleTotal : null,
      hourHistogram: hours,
      sampledCommits: sampleTotal,
      sampledRepos: samples.length,
      capped,
    };
  }
  const night = hours.reduce((acc, v, h) => acc + (h >= 22 || h < 5 ? v : 0), 0);
  return {
    nightShare: total >= 20 ? night / total : null,
    hourHistogram: hours,
    sampledCommits: total,
    sampledRepos: samples.length,
    capped,
  };
}

function buildActivity(
  year: number,
  contributions: ContributionSummary | null,
  samples: CommitSample[],
  repos: GitHubRepo[],
  createdRepos: RepoCard[],
): ActivityBreakdown {
  const sampleStats = analyzeCommitSamples(samples, year, contributions);

  // 1. Exact contribution calendar.
  if (contributions) {
    const monthly: MonthlyActivity[] = Array.from({ length: 12 }, (_, month) => ({
      month,
      count: 0,
    }));
    for (const day of contributions.calendar) {
      if (!day.date.startsWith(`${year}-`)) continue;
      const m = Number(day.date.slice(5, 7)) - 1;
      if (m >= 0 && m < 12) monthly[m].count += day.count;
    }
    // For commit clock analysis we count only in-year sampled commits.
    let inYearSample = 0;
    const hours = new Array<number>(24).fill(0);
    for (const s of samples) {
      for (const c of s.commits) {
        if (yearFromIso(c.date) !== year) continue;
        inYearSample += 1;
        const h = hourFromIso(c.date);
        if (h != null) hours[h] += 1;
      }
    }
    const night = hours.reduce((a, v, h) => a + (h >= 22 || h < 5 ? v : 0), 0);
    return {
      monthly,
      daily: contributions.calendar
        .filter((d) => d.count > 0 && d.date.startsWith(`${year}-`))
        .map((d) => ({ date: d.date, count: d.count })),
      source: "contributions",
      label: "Contribution calendar, verified by GitHub",
      sampledCommits: inYearSample,
      sampledRepos: samples.length,
      capped: sampleStats.capped,
      nightShare: inYearSample >= 20 ? night / inYearSample : null,
      hourHistogram: hours,
      externalRepoContributions: null,
    };
  }

  // 2. Sample of public commits.
  if (sampleStats.sampledCommits > 0) {
    const monthly: MonthlyActivity[] = Array.from({ length: 12 }, (_, month) => ({
      month,
      count: 0,
    }));
    for (const s of samples) {
      for (const c of s.commits) {
        if (yearFromIso(c.date) !== year) continue;
        const m = monthFromIso(c.date);
        if (m != null) monthly[m].count += 1;
      }
    }
    return {
      monthly,
      daily: dailyFromIsoDates(
        samples.flatMap((s) => s.commits.map((c) => c.date)),
        year,
      ),
      source: "commits-sample",
      label: `Sampled from ${formatNumber(sampleStats.sampledCommits)} recent public ${pluralize(sampleStats.sampledCommits, "commit")} in ${samples.length} ${pluralize(samples.length, "repository", "repositories")}`,
      ...sampleStats,
      externalRepoContributions: null,
    };
  }

  // 3. Repositories created, by month (always exact from created_at).
  if (createdRepos.length > 0) {
    const monthly: MonthlyActivity[] = Array.from({ length: 12 }, (_, month) => ({
      month,
      count: 0,
    }));
    for (const r of createdRepos) {
      const m = monthFromIso(r.createdAt);
      if (m != null) monthly[m].count += 1;
    }
    return {
      monthly,
      daily: dailyFromIsoDates(createdRepos.map((r) => r.createdAt), year),
      source: "repo-creation",
      label: "Public repositories created, by month",
      sampledCommits: 0,
      sampledRepos: samples.length,
      capped: sampleStats.capped,
      nightShare: null,
      hourHistogram: new Array<number>(24).fill(0),
      externalRepoContributions: null,
    };
  }

  // 4. Nothing monthly available.
  void repos;
  return {
    monthly: Array.from({ length: 12 }, (_, month) => ({ month, count: 0 })),
    daily: [],
    source: "none",
    label: "No monthly activity was available from public data",
    sampledCommits: 0,
    sampledRepos: samples.length,
    capped: false,
    nightShare: null,
    hourHistogram: new Array<number>(24).fill(0),
    externalRepoContributions: null,
  };
}

export function aggregateWrapped(raw: RawCollection, year = currentYear()): WrappedData {
  const { user } = raw;
  const username = user.login;

  const profile: ProfileSummary = {
    login: user.login,
    name: user.name,
    avatarUrl: user.avatar_url,
    htmlUrl: user.html_url,
    bio: user.bio,
    location: user.location,
    company: user.company,
    followers: user.followers,
    following: user.following,
    publicRepos: user.public_repos,
    createdAt: user.created_at,
  };

  const owned = raw.repos.filter((r) => !r.fork);

  const createdRepos = owned
    .filter((r) => isInYear(r.created_at, year))
    .map(repoToCard)
    .sort(
      (a, b) =>
        b.stars - a.stars ||
        Date.parse(b.pushedAt) - Date.parse(a.pushedAt) ||
        Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );

  const recentRepos = owned
    .filter((r) => isInYear(r.pushed_at, year))
    .map(repoToCard)
    .sort((a, b) => Date.parse(b.pushedAt) - Date.parse(a.pushedAt));

  const reposPushed = recentRepos.length;
  const stars = owned.reduce((acc, r) => acc + (r.stargazers_count || 0), 0);
  const forks = owned.reduce((acc, r) => acc + (r.forks_count || 0), 0);

  const mostStarredCard = owned
    .filter((r) => r.stargazers_count > 0)
    .map(repoToCard)
    .sort((a, b) => b.stars - a.stars || b.forks - a.forks)[0] ?? null;

  // Languages by primary language across owned public repositories.
  const langCounts = new Map<string, number>();
  let languageTotal = 0;
  for (const r of owned) {
    if (!r.language) continue;
    langCounts.set(r.language, (langCounts.get(r.language) ?? 0) + 1);
    languageTotal += 1;
  }
  const languages: LanguageStat[] = Array.from(langCounts.entries())
    .map(([name, repos]) => ({
      name,
      repos,
      share: languageTotal > 0 ? repos / languageTotal : 0,
    }))
    .sort((a, b) => b.repos - a.repos || a.name.localeCompare(b.name));

  const contributions = raw.graphql ? buildContributions(raw.graphql) : null;
  const publicCalendar = raw.publicCalendar ? buildPublicContributions(raw.publicCalendar) : null;

  let prs: Metric;
  let issues: Metric;
  if (contributions) {
    prs = {
      value: contributions.prs,
      confidence: "verified",
      note: `Pull requests opened in ${year}, counted by GitHub`,
    };
    issues = {
      value: contributions.issues,
      confidence: "verified",
      note: `Issues opened in ${year}, counted by GitHub`,
    };
  } else if (raw.prs != null || raw.issues != null) {
    prs =
      raw.prs != null
        ? { value: raw.prs, confidence: "verified", note: `Public pull requests opened in ${year}` }
        : { value: null, confidence: "unavailable", note: "Search was rate limited" };
    issues =
      raw.issues != null
        ? { value: raw.issues, confidence: "verified", note: `Public issues opened in ${year}` }
        : { value: null, confidence: "unavailable", note: "Search was rate limited" };
  } else {
    prs = { value: null, confidence: "unavailable", note: "Not available without a token right now" };
    issues = { value: null, confidence: "unavailable", note: "Not available without a token right now" };
  }

  const activity = buildActivity(year, contributions ?? publicCalendar, raw.commitSamples, owned, createdRepos);

  // Most active repository.
  let mostActive: WrappedStats["mostActive"] = null;
  if (contributions && contributions.commitsByRepo.length > 0) {
    const top = contributions.commitsByRepo[0];
    mostActive = { name: top.name, url: top.url, commits: top.count };
  } else if (raw.commitSamples.length > 0) {
    const sorted = [...raw.commitSamples]
      .map((s) => ({ s, count: s.commits.filter((c) => yearFromIso(c.date) === year).length }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count);
    if (sorted[0]) {
      const repo = owned.find((r) => r.name === sorted[0].s.repo);
      mostActive = {
        name: `${username}/${sorted[0].s.repo}`,
        url: repo?.html_url ?? `https://github.com/${username}/${sorted[0].s.repo}`,
        commits: sorted[0].count,
      };
    }
  }

  // External contributions (repositories owned by someone else).
  if (raw.graphql) {
    const external = raw.graphql.commitContributionsByRepository
      .filter((r) => r.repository.owner.login.toLowerCase() !== username.toLowerCase())
      .reduce((acc, r) => acc + r.contributions.totalCount, 0);
    activity.externalRepoContributions = external;
  }

  const commitsMetric: Metric = contributions
    ? {
        value: contributions.commits,
        confidence: "verified",
        note: `Commits counted by GitHub in ${year}`,
      }
    : activity.sampledRepos > 0 && raw.commitSamples.length > 0
      ? {
          value: activity.sampledCommits,
          confidence: "sampled",
          note: `Public commits in ${raw.commitSamples.length} sampled ${pluralize(raw.commitSamples.length, "repository", "repositories")}${activity.capped ? " (capped at 100 each)" : ""}`,
        }
      : {
          value: null,
          confidence: "unavailable",
          note: "Add a GitHub token for verified commit counts",
        };

  const yearsOnGitHub = Math.max(
    1,
    year - new Date(user.created_at).getUTCFullYear() + 1,
  );

  const stats: WrappedStats = {
    publicRepos: user.public_repos,
    reposCreated: createdRepos.length,
    reposPushed,
    stars,
    forks,
    followers: user.followers,
    languages,
    createdRepos: createdRepos.slice(0, 6),
    recentRepos: recentRepos.slice(0, 6),
    mostStarred: mostStarredCard,
    mostActive,
    prs,
    issues,
    commits: commitsMetric,
    contributions,
    publicCalendar,
    activity,
    yearsOnGitHub,
  };

  const personality = classifyPersonality(stats, year);
  const achievements = buildAchievements(stats, year);

  const caveats: string[] = [
    `Commit, contribution, pull request and issue counts are reported by GitHub for ${year} and are never estimated from repository counts.`,
    `Stars and forks are current totals across your owned public repositories, not counts earned only in ${year}.`,
    "Public data cannot include private work unless you provide a token with access to it.",
  ];
  if (!raw.graphql) {
    caveats.push(
      publicCalendar
        ? "The public contribution calendar was read from GitHub without a token; private contributions and PR/issue totals still require one."
        : "No token was used, so GitHub's contribution calendar is unavailable. Commit counts shown come only from sampled public repositories.",
    );
  } else {
    if (contributions && contributions.restricted > 0) {
      caveats.push(
        `${formatNumber(contributions.restricted)} restricted ${pluralize(contributions.restricted, "contribution")} were counted by GitHub for your token but are not shown individually.`,
      );
    }
    if (activity.sampledCommits < 20) {
      caveats.push("Fewer than 20 public commit timestamps were sampled, so no time-of-day pattern is claimed.");
    }
  }
  if (raw.reposTruncated) {
    caveats.push("Only the 400 most recently pushed public repositories were analyzed.");
  }
  if (raw.commitSampleTruncated) {
    caveats.push("Commit sampling stopped early to respect GitHub's unauthenticated rate limits.");
  }
  if (raw.searchFailed) {
    caveats.push("Pull request or issue counts could not be loaded from GitHub search.");
  }
  if (raw.graphqlError) {
    caveats.push(`Contribution data was unavailable: ${raw.graphqlError}`);
  }
  if (raw.user.public_repos === 0) {
    caveats.push("This profile has no public repositories, so the story uses profile data only.");
  }

  return {
    schemaVersion: WRAPPED_SCHEMA_VERSION,
    username,
    profile,
    year,
    period: {
      from: `${year}-01-01`,
      to: `${year}-12-31`,
      label: `January 1 – December 31, ${year}`,
    },
    source: raw.graphql ? "rest+graphql" : "rest",
    generatedAt: new Date().toISOString(),
    stats,
    personality,
    highlights: deriveHighlights(stats, year, username),
    achievements,
    caveats,
    capabilities: {
      graphql: Boolean(raw.graphql),
      commitSample: raw.commitSamples.length > 0,
      search: !raw.searchFailed,
    },
    rateLimit: raw.rateLimit,
  };
}

function buildAchievements(stats: WrappedStats, year: number): Achievement[] {
  const weighted: { weight: number; achievement: Achievement }[] = [];
  const c = stats.contributions;

  if (stats.reposCreated > 0) {
    const createdNames = stats.createdRepos.map((r) => r.name).slice(0, 3);
    weighted.push({
      weight: 86 + Math.min(stats.reposCreated, 12),
      achievement: {
        id: "shipped",
        label: `Shipped ${stats.reposCreated} public ${pluralize(stats.reposCreated, "repository", "repositories")}`,
        detail: createdNames.length > 0 ? createdNames.join(" · ") : `Created in ${year}`,
      },
    });
  }
  if (stats.stars > 0) {
    weighted.push({
      weight: 80 + Math.min(Math.log10(stats.stars + 1) * 4, 12),
      achievement: {
        id: "stars",
        label: `Earned ${formatNumber(stats.stars)} ${pluralize(stats.stars, "star")}`,
        detail: stats.mostStarred
          ? `Most-starred: ${stats.mostStarred.name}`
          : "Across your public repositories",
      },
    });
  }
  if (c && c.activeDays > 0) {
    weighted.push({
      weight: 82 + Math.min(c.activeDays, 60) * 0.12,
      achievement: {
        id: "showed-up",
        label: `Showed up on ${formatNumber(c.activeDays)} ${pluralize(c.activeDays, "day")}`,
        detail:
          c.longestStreak > 0
            ? `Longest active run: ${c.longestStreak} ${pluralize(c.longestStreak, "day")}`
            : `Across ${year}`,
      },
    });
  }
  if (stats.prs.value != null && stats.prs.value > 0) {
    weighted.push({
      weight: 72 + Math.min(stats.prs.value, 20) * 0.3,
      achievement: {
        id: "pull-requests",
        label: `Opened ${formatNumber(stats.prs.value)} public ${pluralize(stats.prs.value, "pull request")}`,
        detail: `In ${year}`,
      },
    });
  }
  if (stats.languages.length >= 3) {
    const top = stats.languages.slice(0, 3).map((l) => l.name);
    weighted.push({
      weight: 64,
      achievement: {
        id: "languages",
        label: `Wrote in ${stats.languages.length} languages`,
        detail: top.join(" · "),
      },
    });
  }
  if (weighted.length === 0) {
    weighted.push({
      weight: 1,
      achievement: {
        id: "rebuilt",
        label: "You have a codebase to return to",
        detail: `${formatNumber(stats.publicRepos)} public ${pluralize(stats.publicRepos, "repository", "repositories")} on your profile`,
      },
    });
  }

  weighted.sort((a, b) => b.weight - a.weight);
  return weighted.map((w) => w.achievement);
}

/** Short headline for the journey scene's language share, exported for tests. */
export function languageSummary(languages: LanguageStat[]): string {
  if (languages.length === 0) return "No primary language recorded";
  const top = languages[0];
  return `${top.name} · ${formatPercent(top.share)} of repositories`;
}

/** e.g. "March" for a monthly activity peak. */
export function monthLabel(month: number): string {
  return monthName(month);
}
