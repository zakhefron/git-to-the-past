import type { GitHubRateLimit, GitHubGraphQLContributions } from "@/types/github";
import { githubGraphQL } from "./client";

const CONTRIBUTIONS_QUERY = `
query GitToThePastContributions($login: String!, $from: DateTime!, $to: DateTime!) {
  rateLimit {
    limit
    remaining
    resetAt
    cost
  }
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalIssueContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
      commitContributionsByRepository(maxRepositories: 25) {
        repository {
          nameWithOwner
          url
          stargazerCount
          forkCount
          primaryLanguage {
            name
          }
          owner {
            login
          }
        }
        contributions {
          totalCount
        }
      }
    }
  }
}
`;

interface ContributionsResponse {
  user: {
    contributionsCollection: GitHubGraphQLContributions;
  } | null;
}

export async function fetchGraphQLContributions(
  username: string,
  opts: { token: string; from: string; to: string; signal?: AbortSignal },
): Promise<{
  contributions: GitHubGraphQLContributions | null;
  rateLimit: GitHubRateLimit | null;
  error: string | null;
}> {
  const res = await githubGraphQL<ContributionsResponse>(
    CONTRIBUTIONS_QUERY,
    { login: username, from: opts.from, to: opts.to },
    { token: opts.token, signal: opts.signal },
  );

  if (res.errors.length > 0) {
    const first = res.errors[0];
    if (first.type === "NOT_FOUND" || /could not resolve/i.test(first.message)) {
      return { contributions: null, rateLimit: res.rateLimit, error: "GitHub could not find that user." };
    }
    return { contributions: null, rateLimit: res.rateLimit, error: first.message };
  }
  const collection = res.data?.user?.contributionsCollection ?? null;
  return { contributions: collection, rateLimit: res.rateLimit, error: null };
}
