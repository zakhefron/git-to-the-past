import { NextResponse } from "next/server";

/**
 * Trending developers, read from GitHub's public trending page.
 *
 * github.com sends no CORS headers, so the browser can't fetch the page
 * directly. This route pulls the HTML on the server, parses the developer
 * rows and returns a small JSON payload. Responses are cached in memory for
 * ten minutes and marked cacheable downstream, so GitHub is hit at most a
 * few times per hour.
 */

export const dynamic = "force-dynamic";

const TRENDING_URL = "https://github.com/trending/developers";
const TTL_MS = 10 * 60 * 1000;
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36 GitToThePast";

interface TrendingDeveloper {
  login: string;
  name: string;
  avatarUrl: string;
  popularRepo: { name: string; fullName: string; description: string } | null;
}

/** Strip tags and turn GitHub's HTML entities back into plain text. */
function toText(input: string): string {
  return input
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function safeAvatarUrl(raw: string | undefined): string {
  if (!raw) return "";
  const url = toText(raw);
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return "";
    if (parsed.hostname !== "avatars.githubusercontent.com" && parsed.hostname !== "github.com") return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function parseTrendingDevelopers(html: string): TrendingDeveloper[] {
  const rows = html.split('<article class="Box-row d-flex"').slice(1);
  const out: TrendingDeveloper[] = [];
  for (const row of rows) {
    const img = row.match(/<img[^>]*avatar-user[^>]*>/i)?.[0] ?? "";
    const loginRaw = img.match(/alt="@([^"]+)"/)?.[1] ?? row.match(/<h1 class="h3 lh-condensed"[\s\S]*?href="\/([^"/]+)"/)?.[1];
    const login = toText(loginRaw ?? "");
    if (!login || !/^[A-Za-z0-9-]+$/.test(login)) continue;

    const avatarUrl = safeAvatarUrl(img.match(/src="([^"]+)"/)?.[1]);

    const nameBlock = row.match(/<p class="f4 text-normal mb-1"[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/)?.[1];
    const name = toText(nameBlock ?? "") || login;

    const repoHref = row.match(/<h1 class="h4 lh-condensed"[\s\S]*?href="\/([^"]+)"/)?.[1];
    let popularRepo: TrendingDeveloper["popularRepo"] = null;
    if (repoHref) {
      const fullName = toText(repoHref);
      const description = toText(row.match(/<div class="f6 color-fg-muted mt-1">([\s\S]*?)<\/div>/)?.[1] ?? "");
      popularRepo = { name: fullName.split("/").slice(1).join("/") || fullName, fullName, description };
    }

    out.push({ login, name, avatarUrl, popularRepo });
  }
  return out;
}

let cache: { at: number; developers: TrendingDeveloper[] } | null = null;

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600",
};

export async function GET() {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return NextResponse.json(
      { developers: cache.developers, total: cache.developers.length, source: TRENDING_URL },
      { headers: CACHE_HEADERS },
    );
  }

  try {
    const res = await fetch(TRENDING_URL, {
      headers: { "User-Agent": UA, Accept: "text/html" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`GitHub responded ${res.status}`);
    const developers = parseTrendingDevelopers(await res.text());
    cache = { at: Date.now(), developers };
    return NextResponse.json(
      { developers, total: developers.length, source: TRENDING_URL },
      { headers: CACHE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { developers: [], total: 0, source: TRENDING_URL, error: "unavailable" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
