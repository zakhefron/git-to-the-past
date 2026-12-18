/** Raw shapes returned by the public GitHub REST API (only the fields we use). */

export interface GitHubUser {
  login: string;
  id: number;
  avatar_url: string;
  html_url: string;
  name: string | null;
  company: string | null;
  blog: string | null;
  location: string | null;
  bio: string | null;
  twitter_username: string | null;
  public_repos: number;
  public_gists: number;
  followers: number;
  following: number;
  created_at: string;
  updated_at: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  fork: boolean;
  created_at: string;
  updated_at: string;
  pushed_at: string;
  homepage: string | null;
  size: number;
  stargazers_count: number;
  watchers_count: number;
  forks_count: number;
  open_issues_count: number;
  language: string | null;
  topics?: string[];
  archived: boolean;
  license: { spdx_id: string | null; name: string } | null;
  default_branch: string;
  owner: { login: string };
}

export interface GitHubCommitListItem {
  sha: string;
  commit: {
    author: { name: string; email: string; date: string } | null;
    committer: { name: string; email: string; date: string } | null;
    message: string;
  };
  author: { login: string } | null;
}

export interface GitHubRateLimit {
  limit: number;
  remaining: number;
  reset: number;
  used: number;
  resource?: string;
}

export interface GitHubSearchResult {
  total_count: number;
  incomplete_results: boolean;
  items: unknown[];
}

export interface GitHubGraphQLContributionDay {
  date: string;
  contributionCount: number;
}

export interface GitHubGraphQLContributionWeek {
  contributionDays: GitHubGraphQLContributionDay[];
}

export interface GitHubGraphQLRepoContribution {
  repository: {
    nameWithOwner: string;
    url: string;
    stargazerCount: number;
    forkCount: number;
    primaryLanguage: { name: string } | null;
    owner: { login: string };
  };
  contributions: { totalCount: number };
}

export interface GitHubGraphQLContributions {
  totalCommitContributions: number;
  totalIssueContributions: number;
  totalPullRequestContributions: number;
  totalPullRequestReviewContributions: number;
  restrictedContributionsCount: number;
  contributionCalendar: {
    totalContributions: number;
    weeks: GitHubGraphQLContributionWeek[];
  };
  commitContributionsByRepository: GitHubGraphQLRepoContribution[];
}
