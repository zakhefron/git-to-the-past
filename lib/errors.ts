import { GitHubApiError, describeReset } from "@/engine/github/client";

export interface FriendlyError {
  title: string;
  body: string;
  hint?: string;
}

/** Turn engine/network errors into calm, specific copy for the UI. */
export function describeError(err: unknown): FriendlyError {
  if (err instanceof GitHubApiError) {
    switch (err.kind) {
      case "not-found":
        return {
          title: "No GitHub profile found",
          body: err.message || "We couldn't find a public GitHub user with that username. Check the spelling and try again.",
          hint: "Usernames are case-insensitive and may contain letters, numbers and single hyphens.",
        };
      case "rate-limit": {
        const when = err.resetAt ? ` about ${describeReset(err.resetAt)}` : " soon";
        return {
          title: "GitHub's public rate limit is resting",
          body: `${err.message || "Unauthenticated requests are limited to 60 per hour per IP address."} Without a token, the limit resets in${when.replace(" about", "")}.`,
          hint: "Add a GitHub token below (read-only public access is enough) to get a much larger limit and verified contribution totals.",
        };
      }
      case "unauthorized":
        return {
          title: "That GitHub token wasn't accepted",
          body: err.message || "GitHub rejected the token. It may be expired, mistyped, or missing access.",
          hint: "Create a fine-grained token with public read access, or remove the token to use unauthenticated requests.",
        };
      case "network":
        return {
          title: "Couldn't reach GitHub",
          body: err.message || "The request didn't complete. This is often an offline connection, a DNS hiccup, or a browser privacy extension blocking api.github.com.",
          hint: "Check your connection, pause any blocker for this site, then try again.",
        };
      case "aborted":
        return { title: "Request cancelled", body: "The analysis was cancelled before it finished." };
      default:
        return {
          title: "GitHub returned an unexpected response",
          body: err.message || "Something went wrong while talking to GitHub.",
          hint: err.status ? `Status ${err.status}. Try again in a moment.` : "Try again in a moment.",
        };
    }
  }

  const message = err instanceof Error ? err.message : String(err ?? "Unknown error");
  return { title: "Something went wrong", body: message || "An unexpected error occurred." };
}
