import type { GitHubRateLimit } from "@/types/github";

export const GITHUB_API = "https://api.github.com";

export type GitHubErrorKind =
  | "not-found"
  | "rate-limit"
  | "unauthorized"
  | "network"
  | "aborted"
  | "unknown";

export class GitHubApiError extends Error {
  kind: GitHubErrorKind;
  status: number;
  resetAt: number | null;

  constructor(kind: GitHubErrorKind, message: string, status = 0, resetAt: number | null = null) {
    super(message);
    this.name = "GitHubApiError";
    this.kind = kind;
    this.status = status;
    this.resetAt = resetAt;
  }
}

export function parseRateLimit(headers: Headers): GitHubRateLimit | null {
  const limit = headers.get("x-ratelimit-limit");
  const remaining = headers.get("x-ratelimit-remaining");
  if (limit == null || remaining == null) return null;
  const reset = headers.get("x-ratelimit-reset");
  return {
    limit: Number(limit),
    remaining: Number(remaining),
    used: Number(headers.get("x-ratelimit-used") ?? Number(limit) - Number(remaining)),
    reset: reset ? Number(reset) : Math.floor(Date.now() / 1000) + 60,
    resource: headers.get("x-ratelimit-resource") ?? undefined,
  };
}

export function describeReset(resetAt: number): string {
  const diffMin = Math.max(1, Math.ceil((resetAt - Date.now()) / 60000));
  return `${diffMin} minute${diffMin === 1 ? "" : "s"}`;
}

interface FetchOptions {
  token?: string | null;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface ApiResult<T> {
  data: T;
  rateLimit: GitHubRateLimit | null;
  linkNext: string | null;
  linkLast: string | null;
}

export function parseLink(header: string | null): { next: string | null; last: string | null } {
  if (!header) return { next: null, last: null };
  let next: string | null = null;
  let last: string | null = null;
  for (const part of header.split(",")) {
    const m = part.match(/<([^>]+)>;\s*rel="([^"]+)"/);
    if (!m) continue;
    if (m[2] === "next") next = m[1];
    if (m[2] === "last") last = m[1];
  }
  return { next, last };
}

export async function githubFetch<T>(
  pathOrUrl: string,
  { token, signal, headers }: FetchOptions = {},
): Promise<ApiResult<T>> {
  const url = pathOrUrl.startsWith("http") ? pathOrUrl : `${GITHUB_API}${pathOrUrl}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      signal,
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) {
      throw new GitHubApiError("aborted", "Request cancelled.");
    }
    throw new GitHubApiError(
      "network",
      "Could not reach api.github.com. Check your connection and try again.",
    );
  }

  const rateLimit = parseRateLimit(res.headers);

  if (!res.ok) {
    let message = "";
    try {
      const body = (await res.json()) as { message?: string };
      message = body.message ?? "";
    } catch {
      /* body was not JSON */
    }
    const resetAt = rateLimit ? rateLimit.reset * 1000 : null;

    if (res.status === 404) {
      throw new GitHubApiError("not-found", "Not found", 404, resetAt);
    }
    if (res.status === 401) {
      throw new GitHubApiError(
        "unauthorized",
        "GitHub rejected that token. Check that it is valid and not expired.",
        401,
        resetAt,
      );
    }
    const limitHit =
      (res.status === 403 || res.status === 429) &&
      (rateLimit?.remaining === 0 ||
        /rate limit/i.test(message) ||
        res.headers.get("retry-after") != null);
    if (limitHit) {
      const retryAfter = res.headers.get("retry-after");
      const secondaryReset = retryAfter
        ? Date.now() + Number(retryAfter) * 1000
        : Date.now() + 60_000;
      const effectiveReset = rateLimit && rateLimit.remaining === 0 ? rateLimit.reset * 1000 : secondaryReset;
      throw new GitHubApiError(
        "rate-limit",
        `GitHub's rate limit was reached. It resets in about ${describeReset(effectiveReset)}.`,
        403,
        effectiveReset,
      );
    }
    throw new GitHubApiError(
      "unknown",
      message || `GitHub responded with ${res.status}.`,
      res.status,
      resetAt,
    );
  }

  const links = parseLink(res.headers.get("link"));
  const data = (await res.json()) as T;
  return { data, rateLimit, linkNext: links.next, linkLast: links.last };
}

export interface GraphQLResult<T> {
  data: T | null;
  rateLimit: GitHubRateLimit | null;
  errors: { message: string; type?: string }[];
}

export async function githubGraphQL<T>(
  query: string,
  variables: Record<string, unknown>,
  { token, signal }: { token: string; signal?: AbortSignal },
): Promise<GraphQLResult<T>> {
  let res: Response;
  try {
    res = await fetch(`${GITHUB_API}/graphql`, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) {
      throw new GitHubApiError("aborted", "Request cancelled.");
    }
    throw new GitHubApiError("network", "Could not reach GitHub's GraphQL API.");
  }

  if (res.status === 401) {
    throw new GitHubApiError("unauthorized", "GitHub rejected that token. Check that it is valid and not expired.", 401);
  }
  if (res.status === 403 || res.status === 429) {
    const reset = (Number(res.headers.get("x-ratelimit-reset")) || Math.floor(Date.now() / 1000) + 60) * 1000;
    throw new GitHubApiError("rate-limit", "GitHub's API rate limit was reached while loading contributions.", res.status, reset);
  }
  if (!res.ok) {
    throw new GitHubApiError("unknown", `GitHub GraphQL responded with ${res.status}.`, res.status);
  }

  const body = (await res.json()) as {
    data?: T;
    errors?: { message: string; type?: string }[];
    rateLimit?: { limit: number; remaining: number; resetAt: string; cost: number };
  };
  const rateLimit: GitHubRateLimit | null = body.rateLimit
    ? {
        limit: body.rateLimit.limit,
        remaining: body.rateLimit.remaining,
        used: body.rateLimit.limit - body.rateLimit.remaining,
        reset: Math.floor(new Date(body.rateLimit.resetAt).getTime() / 1000),
        resource: "graphql",
      }
    : null;

  return { data: body.data ?? null, rateLimit, errors: body.errors ?? [] };
}
