import { NextResponse } from "next/server";

/**
 * The exact public contribution calendar, read from GitHub's public profile
 * page (github.com/users/<login>/contributions?from&to). No token is needed
 * and no number is estimated: the counts are GitHub's own.
 *
 * github.com sends no CORS headers, so this runs on the server. Results are
 * cached in memory for fifteen minutes.
 */

export const dynamic = "force-dynamic";

const TTL_MS = 15 * 60 * 1000;
const USERNAME_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36 GitToThePast";

interface ContributionYear {
  total: number;
  calendar: { date: string; count: number }[];
}

const cache = new Map<string, { at: number; data: ContributionYear }>();

/**
 * GitHub renders one <td data-date id="contribution-day-component-…"> per day
 * and a matching <tool-tip for="…">N contributions on …</tool-tip>. Pair them
 * by id and keep only the requested year.
 */
function parseCalendar(html: string, year: number): ContributionYear {
  const dateById = new Map<string, string>();
  for (const tag of html.matchAll(/<td\b[^>]*>/g)) {
    const date = tag[0].match(/data-date="([^"]+)"/)?.[1];
    const id = tag[0].match(/id="([^"]+)"/)?.[1];
    if (date && id) dateById.set(id, date);
  }

  const countByDate = new Map<string, number>();
  for (const tip of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([\s\S]*?)<\/tool-tip>/g)) {
    const date = dateById.get(tip[1]);
    if (!date) continue;
    const text = tip[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const count = text.match(/^(\d+)/);
    countByDate.set(date, count ? Number(count[1]) : 0);
  }

  const calendar = [...countByDate.entries()]
    .map(([date, count]) => ({ date, count }))
    .filter((d) => d.date.startsWith(`${year}-`))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { total: calendar.reduce((acc, d) => acc + d.count, 0), calendar };
}

export async function GET(request: Request, ctx: { params: Promise<{ username: string }> }) {
  const { username } = await ctx.params;
  if (!USERNAME_RE.test(username)) {
    return NextResponse.json({ error: "invalid username" }, { status: 400 });
  }
  const rawYear = Number(new URL(request.url).searchParams.get("year"));
  const year = Number.isInteger(rawYear) && rawYear >= 2008 && rawYear <= 2100 ? rawYear : new Date().getFullYear();

  const key = `${username.toLowerCase()}:${year}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return NextResponse.json(hit.data, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
  }

  try {
    const res = await fetch(
      `https://github.com/users/${encodeURIComponent(username)}/contributions?from=${year}-01-01&to=${year}-12-31`,
      { headers: { "User-Agent": UA, Accept: "text/html" }, cache: "no-store" },
    );
    if (!res.ok) throw new Error(`GitHub responded ${res.status}`);
    const data = parseCalendar(await res.text(), year);
    if (data.calendar.length === 0) throw new Error("No calendar days parsed");
    cache.set(key, { at: Date.now(), data });
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
  } catch {
    return NextResponse.json(
      { error: "unavailable" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
