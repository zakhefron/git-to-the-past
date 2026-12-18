import type {
  ContributionSummary,
  LanguageStat,
  MonthlyActivity,
  RepoCard,
  WrappedData,
  WrappedStats,
} from "@/types/wrapped";
import { currentYear, WRAPPED_SCHEMA_VERSION } from "@/types/wrapped";
import { classifyPersonality } from "@/engine/personality/classify";
import { deriveHighlights } from "@/engine/analytics/highlights";

export const DEMO_USERNAME = "sample";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function iso(year: number, month: number, day: number, hour: number, minute: number): string {
  return new Date(Date.UTC(year, month - 1, day, hour, minute)).toISOString().replace(".000Z", "Z");
}

function buildDemoRepos(year: number): RepoCard[] {
  const seeds: Array<{
    name: string;
    description: string;
    stars: number;
    forks: number;
    language: string;
    created: [number, number, number, number];
    pushed: [number, number, number, number];
    homepage: string | null;
    topics: string[];
  }> = [
    {
      name: "rewind-cli",
      description: "Time-travel debugger for your terminal. Rewind any command, replay any state.",
      stars: 412,
      forks: 38,
      language: "TypeScript",
      created: [2, 11, 10, 24],
      pushed: [12, 9, 18, 2],
      homepage: "https://rewind.example.dev",
      topics: ["cli", "debugging", "dx"],
    },
    {
      name: "tinyqueue",
      description: "A durable job queue in a single binary. No brokers, no ceremony.",
      stars: 188,
      forks: 21,
      language: "Rust",
      created: [5, 3, 14, 10],
      pushed: [11, 21, 9, 40],
      homepage: null,
      topics: ["rust", "queue", "sqlite"],
    },
    {
      name: "inkwell",
      description: "A local-first writing app with a typesetter's soul.",
      stars: 96,
      forks: 9,
      language: "TypeScript",
      created: [7, 19, 8, 5],
      pushed: [12, 1, 20, 15],
      homepage: null,
      topics: ["writing", "local-first", "editor"],
    },
    {
      name: "orbit-lang",
      description: "A tiny language for describing orbital mechanics, in 900 lines of Rust.",
      stars: 64,
      forks: 7,
      language: "Rust",
      created: [9, 8, 16, 30],
      pushed: [11, 2, 11, 22],
      homepage: null,
      topics: ["language", "simulation"],
    },
    {
      name: "pixel-garden",
      description: "A generative garden that grows while you code.",
      stars: 41,
      forks: 4,
      language: "TypeScript",
      created: [10, 22, 19, 45],
      pushed: [12, 14, 22, 18],
      homepage: null,
      topics: ["generative", "canvas"],
    },
    {
      name: "ghost-notes",
      description: "Terminal notes that forget what you tell them to forget.",
      stars: 22,
      forks: 3,
      language: "Python",
      created: [3, 27, 23, 12],
      pushed: [6, 18, 7, 50],
      homepage: null,
      topics: ["notes", "privacy"],
    },
  ];
  return seeds.map((seed, i) => ({
    id: i + 1,
    name: seed.name,
    description: seed.description,
    stars: seed.stars,
    forks: seed.forks,
    language: seed.language,
    url: `https://github.com/sample/${seed.name}`,
    createdAt: iso(year, ...seed.created),
    pushedAt: iso(year, ...seed.pushed),
    topics: seed.topics,
    archived: false,
    isFork: false,
    homepage: seed.homepage,
  }));
}

const DEMO_LANGUAGES: LanguageStat[] = [
  { name: "TypeScript", repos: 12, share: 12 / 28 },
  { name: "Rust", repos: 5, share: 5 / 28 },
  { name: "Python", repos: 4, share: 4 / 28 },
  { name: "Go", repos: 3, share: 3 / 28 },
  { name: "CSS", repos: 2, share: 2 / 28 },
  { name: "Shell", repos: 2, share: 2 / 28 },
];

function buildDemoCalendar(year: number): ContributionSummary {
  const rng = mulberry32(year * 10000 + 101);
  const days: { date: string; count: number }[] = [];
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const totalDays = Math.round((end - start) / 86_400_000);
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(start + i * 86_400_000);
    const isoDay = d.toISOString().slice(0, 10);
    const dow = d.getUTCDay();
    const month = d.getUTCMonth();
    // Seasonal waves: a strong spring push, a summer lull, an autumn sprint.
    const wave =
      0.62 +
      0.2 * Math.sin((i / totalDays) * Math.PI * 2 - 1.1) +
      0.1 * Math.sin((i / totalDays) * Math.PI * 6);
    const weekend = dow === 0 || dow === 6 ? 0.45 : 1;
    const summerDip = month === 6 || month === 7 ? 0.72 : 1;
    const p = Math.min(0.94, wave * weekend * summerDip);
    if (rng() < p * 0.82) {
      const base = rng();
      const count = 1 + Math.floor(base * base * 15);
      days.push({ date: isoDay, count });
    } else {
      days.push({ date: isoDay, count: 0 });
    }
  }

  let longest = 0;
  let run = 0;
  let activeDays = 0;
  let busiestDay: { date: string; count: number } | null = null;
  const monthly = new Array<number>(12).fill(0);
  for (const day of days) {
    if (day.count > 0) {
      activeDays += 1;
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
    if (day.count > (busiestDay?.count ?? 0)) busiestDay = { ...day };
    const m = Number(day.date.slice(5, 7)) - 1;
    monthly[m] += day.count;
  }
  let busiestMonth: { month: number; count: number } | null = null;
  monthly.forEach((count, month) => {
    if (count > (busiestMonth?.count ?? 0)) busiestMonth = { month, count };
  });

  const total = days.reduce((a, d) => a + d.count, 0);

  return {
    total,
    calendar: days,
    longestStreak: longest,
    activeDays,
    busiestDay,
    busiestMonth,
    restricted: 0,
    commits: 684,
    prs: 37,
    issues: 22,
    reviews: 19,
    commitsByRepo: [
      { name: "sample/rewind-cli", url: "https://github.com/sample/rewind-cli", count: 284 },
      { name: "sample/inkwell", url: "https://github.com/sample/inkwell", count: 142 },
      { name: "sample/tinyqueue", url: "https://github.com/sample/tinyqueue", count: 96 },
      { name: "sample/ghost-notes", url: "https://github.com/sample/ghost-notes", count: 64 },
      { name: "sample/orbit-lang", url: "https://github.com/sample/orbit-lang", count: 52 },
      { name: "acme-labs/design-tokens", url: "https://github.com/acme-labs/design-tokens", count: 27 },
    ],
  };
}

/** Fictional sample profile. Everything is generated for the requested year. */
export function buildDemoData(year = currentYear()): WrappedData {
  const demoRepos = buildDemoRepos(year);
  const contributions = buildDemoCalendar(year);
  const monthly: MonthlyActivity[] = Array.from({ length: 12 }, (_, month) => ({
    month,
    count: contributions.calendar
      .filter((d) => Number(d.date.slice(5, 7)) - 1 === month)
      .reduce((a, d) => a + d.count, 0),
  }));

  const stats: WrappedStats = {
    publicRepos: 34,
    reposCreated: 9,
    reposPushed: 14,
    stars: 1286,
    forks: 142,
    followers: 1284,
    languages: DEMO_LANGUAGES,
    createdRepos: demoRepos,
    recentRepos: demoRepos,
    mostStarred: demoRepos[0],
    mostActive: {
      name: "sample/rewind-cli",
      url: "https://github.com/sample/rewind-cli",
      commits: 284,
    },
    prs: {
      value: 37,
      confidence: "verified",
      note: `Pull requests opened in ${year}, counted by GitHub`,
    },
    issues: { value: 22, confidence: "verified", note: `Issues opened in ${year}, counted by GitHub` },
    commits: { value: 684, confidence: "verified", note: `Commits counted by GitHub in ${year}` },
    contributions,
    publicCalendar: null,
    activity: {
      monthly,
      daily: contributions.calendar.filter((d) => d.count > 0).map((d) => ({ date: d.date, count: d.count })),
      source: "contributions",
      label: "Contribution calendar, verified by GitHub",
      sampledCommits: 96,
      sampledRepos: 3,
      capped: false,
      nightShare: 0.39,
      hourHistogram: [],
      externalRepoContributions: 27,
    },
    yearsOnGitHub: 9,
  };

  const personality = classifyPersonality(stats, year);
  const createdNames = demoRepos.slice(0, 3).map((r) => r.name).join(" · ");

  return {
    schemaVersion: WRAPPED_SCHEMA_VERSION,
    username: "sample",
    profile: {
      login: "sample",
      name: "Jules Okafor",
      avatarUrl: "",
      htmlUrl: "https://github.com/sample",
      bio: "Design engineer. Building small tools with large ambitions.",
      location: "Lagos → Berlin",
      company: "Independent",
      followers: 1284,
      following: 173,
      publicRepos: 34,
      createdAt: "2018-04-12T09:00:00Z",
    },
    year,
    period: { from: `${year}-01-01`, to: `${year}-12-31`, label: `January 1 – December 31, ${year}` },
    source: "rest+graphql",
    generatedAt: new Date().toISOString(),
    stats,
    personality,
    highlights: deriveHighlights(stats, year, "sample"),
    achievements: [
      {
        id: "shipped",
        label: "Shipped 9 public repositories",
        detail: createdNames,
      },
      {
        id: "stars",
        label: "Earned 1,286 stars",
        detail: "Most-starred: rewind-cli",
      },
      {
        id: "showed-up",
        label: `Showed up on ${contributions.activeDays} days`,
        detail: `Longest active run: ${contributions.longestStreak} days`,
      },
      {
        id: "pull-requests",
        label: "Opened 37 public pull requests",
        detail: `In ${year}`,
      },
      {
        id: "languages",
        label: "Wrote in 6 languages",
        detail: "TypeScript · Rust · Python",
      },
    ],
    caveats: [
      "This is a sample profile. No real GitHub account is being described.",
      "Stars and forks are current totals across owned public repositories.",
    ],
    capabilities: { graphql: true, commitSample: true, search: true },
    rateLimit: null,
    isDemo: true,
  };
}
