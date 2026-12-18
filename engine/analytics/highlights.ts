import type {
  Confidence,
  HighlightStat,
  SimilarProfile,
  StoryHighlights,
  StoryQuote,
  WrappedData,
  WrappedStats,
  YearRank,
  RankTierId,
} from "@/types/wrapped";
import { formatNumber, monthName, pluralize } from "@/lib/format";

/**
 * Everything added here is derived from numbers GitHub actually reported, or
 * is explicitly labelled as a rule-based reading of those numbers. Nothing in
 * this file talks to the network and nothing invents a GitHub metric.
 */

export const RANK_TIERS: { id: RankTierId; label: string; min: number }[] = [
  { id: "initiate", label: "Initiate", min: 0 },
  { id: "contributor", label: "Contributor", min: 20 },
  { id: "builder", label: "Builder", min: 40 },
  { id: "shipper", label: "Shipper", min: 60 },
  { id: "architect", label: "Architect", min: 75 },
  { id: "legend", label: "Legend", min: 90 },
];

const RANK_NOTE_SUFFIX = "not a percentile or GitHub rank";

const EMPTY_STAT = (label: string, note: string, confidence: Confidence = "unavailable"): HighlightStat => ({
  label,
  value: "—",
  note,
  confidence,
});

function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d
    .toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    .toUpperCase();
}

function confidenceWord(confidence: Confidence): string {
  return confidence === "sampled" ? "Sampled" : confidence === "verified" ? "Verified" : "Unavailable";
}

function buildTotalCommits(stats: WrappedStats, year: number): HighlightStat {
  const m = stats.commits;
  const label = "Total commits";
  if (m.value == null || m.confidence === "unavailable") {
    return EMPTY_STAT(label, "Needs a GitHub token");
  }
  if (m.confidence === "sampled") {
    return {
      label,
      value: formatNumber(m.value),
      note: "Sampled · recent public commits",
      confidence: "sampled",
    };
  }
  return {
    label,
    value: formatNumber(m.value),
    note: `Verified · commits counted in ${year}`,
    confidence: "verified",
  };
}

function buildLongestStreak(stats: WrappedStats, year: number): HighlightStat {
  const c = stats.contributions;
  const label = "Longest streak";
  if (!c) return EMPTY_STAT(label, "Needs a GitHub token");
  return {
    label,
    value: formatNumber(c.longestStreak),
    unit: c.longestStreak === 1 ? "DAY" : "DAYS",
    note:
      c.activeDays > 0
        ? `Verified · ${formatNumber(c.activeDays)} active days in ${year}`
        : `Verified · no active days in ${year}`,
    confidence: "verified",
  };
}

function buildBestMonth(stats: WrappedStats, year: number): HighlightStat {
  const c = stats.contributions;
  const activity = stats.activity;

  if (c?.busiestMonth && c.busiestMonth.count > 0) {
    return {
      label: "Most productive month",
      value: monthName(c.busiestMonth.month).toUpperCase(),
      note: `Verified · ${formatNumber(c.busiestMonth.count)} contributions`,
      confidence: "verified",
    };
  }

  if (activity.source === "commits-sample") {
    const peak = activity.monthly.reduce<{ month: number; count: number } | null>(
      (best, m) => (m.count > (best?.count ?? 0) ? m : best),
      null,
    );
    if (peak && peak.count > 0) {
      return {
        label: "Busiest month · sample",
        value: monthName(peak.month).toUpperCase(),
        note: `Sampled · ${formatNumber(peak.count)} ${pluralize(peak.count, "commit")}`,
        confidence: "sampled",
      };
    }
  }

  if (activity.source === "repo-creation") {
    const peak = activity.monthly.reduce<{ month: number; count: number } | null>(
      (best, m) => (m.count > (best?.count ?? 0) ? m : best),
      null,
    );
    if (peak && peak.count > 0) {
      return {
        label: "Busiest month · repos",
        value: monthName(peak.month).toUpperCase(),
        note: `Verified dates · ${peak.count} public ${pluralize(peak.count, "repo")} created`,
        confidence: "verified",
      };
    }
  }

  return EMPTY_STAT("Most productive month", c ? `No activity recorded in ${year}` : "Needs a GitHub token");
}

function buildBestDay(stats: WrappedStats, year: number): HighlightStat {
  const c = stats.contributions;
  const label = "Best-performance day";
  if (!c) return EMPTY_STAT(label, "Needs a GitHub token");
  if (!c.busiestDay || c.busiestDay.count <= 0) {
    return EMPTY_STAT(label, `No active days in ${year}`, "verified");
  }
  return {
    label,
    value: formatDay(c.busiestDay.date),
    note: `Verified · ${formatNumber(c.busiestDay.count)} contributions in one day`,
    confidence: "verified",
  };
}

function buildTotalStars(stats: WrappedStats): HighlightStat {
  return {
    label: "Total stars collected",
    value: formatNumber(stats.stars),
    unit: stats.stars === 1 ? "STAR" : "STARS",
    note:
      stats.stars > 0
        ? "Verified · current total, not year-only"
        : "Verified · no stars on owned public repos yet",
    confidence: "verified",
  };
}

function buildQuote(stats: WrappedStats, year: number): StoryQuote {
  const c = stats.contributions;
  const commits = stats.commits;
  const created = stats.reposCreated;
  const pushed = stats.reposPushed;
  const languageCount = stats.languages.length;
  const topLanguage = stats.languages[0]?.name;

  let text: string;
  if (
    commits.value != null &&
    commits.confidence === "verified" &&
    commits.value > 0
  ) {
    const head = `${formatNumber(commits.value)} commits in ${year}.`;
    let tail: string;
    if (c && c.activeDays > 0) {
      tail = ` ${formatNumber(c.activeDays)} active days — you kept showing up.`;
    } else if (c && c.longestStreak > 1) {
      tail = ` A ${formatNumber(c.longestStreak)}-day streak carried the momentum.`;
    } else if (created > 0) {
      tail = ` ${created} new public ${pluralize(created, "repository", "repositories")} joined the story.`;
    } else {
      tail = " Built one commit at a time.";
    }
    text = `${head}${tail}`;
  } else if (commits.value != null && commits.confidence === "sampled" && commits.value > 0) {
    const extra =
      created > 0
        ? ` ${created} new public ${pluralize(created, "repository", "repositories")} joined the trail.`
        : " Momentum leaves a trail.";
    text = `${formatNumber(commits.value)} public commits sampled in ${year}.${extra}`;
  } else if (created > 0) {
    text = `${created} new public ${pluralize(created, "repository", "repositories")} in ${year}. Every one started as a blank README.`;
  } else if (pushed > 0) {
    text = `Pushed ${formatNumber(pushed)} public ${pluralize(pushed, "repository", "repositories")} in ${year}. Quiet progress still counts.`;
  } else if (topLanguage) {
    text = `${topLanguage} led the way in ${year}, with ${languageCount} ${pluralize(languageCount, "language")} on the record.`;
  } else if (stats.publicRepos > 0 || stats.stars > 0) {
    text =
      year === new Date().getFullYear()
        ? `A quiet public chapter so far. ${stats.stars > 0 ? `${formatNumber(stats.stars)} stars still sit on your work.` : "The next commit is still unwritten."}`
        : `${year} was a quiet public chapter. ${stats.stars > 0 ? `${formatNumber(stats.stars)} stars still sit on your work.` : "The next commit is still unwritten."}`;
  } else {
    text = `No public repositories counted for ${year} yet. The first commit is still waiting.`;
  }

  return {
    text,
    basis: "Rule-based line, written from the measured numbers above — not a GitHub statistic.",
  };
}

function buildRank(stats: WrappedStats, year: number): YearRank {
  const c = stats.contributions;
  const parts: { label: string; value: string; points: number }[] = [];
  let raw = 0;

  const add = (points: number, label: string, value: string) => {
    if (points <= 0) return;
    raw += points;
    parts.push({ label, value, points });
  };

  const commits = stats.commits;
  if (commits.value != null && commits.value > 0 && commits.confidence !== "unavailable") {
    add(
      Math.min(32, Math.log10(commits.value + 1) * 11),
      `Commits in ${year}`,
      `${formatNumber(commits.value)} · ${confidenceWord(commits.confidence).toLowerCase()}`,
    );
  }

  if (c) {
    if (c.activeDays > 0) {
      add(
        Math.min(18, c.activeDays / 9),
        `Active days in ${year}`,
        formatNumber(c.activeDays),
      );
    }
    if (c.longestStreak > 0) {
      add(
        Math.min(10, c.longestStreak * 0.5),
        "Longest streak",
        `${formatNumber(c.longestStreak)} ${pluralize(c.longestStreak, "day")}`,
      );
    }
  }

  if (stats.reposCreated > 0) {
    add(
      Math.min(14, stats.reposCreated * 3),
      `Repositories created in ${year}`,
      formatNumber(stats.reposCreated),
    );
  }
  if (stats.reposPushed > 0) {
    add(
      Math.min(8, stats.reposPushed * 1.1),
      `Repositories pushed in ${year}`,
      formatNumber(stats.reposPushed),
    );
  }
  if (stats.stars > 0) {
    add(
      Math.min(16, Math.log10(stats.stars + 1) * 5),
      "Stars · current total",
      formatNumber(stats.stars),
    );
  }
  if (stats.languages.length > 0) {
    add(
      Math.min(8, stats.languages.length * 1.4),
      "Primary languages",
      formatNumber(stats.languages.length),
    );
  }

  const prs = stats.prs.value ?? 0;
  const issues = stats.issues.value ?? 0;
  if (prs + issues > 0) {
    add(
      Math.min(10, (prs + issues) * 0.25),
      `PRs + issues opened in ${year}`,
      formatNumber(prs + issues),
    );
  }

  if (raw <= 0 && stats.publicRepos > 0) {
    add(
      Math.min(8, stats.publicRepos * 0.4),
      "Public repositories · current",
      formatNumber(stats.publicRepos),
    );
  }

  const score = Math.round(Math.max(0, Math.min(100, raw)));
  let tierIndex = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (score >= RANK_TIERS[i].min) tierIndex = i;
  }
  const tier = RANK_TIERS[tierIndex];
  const inputs = [...parts]
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map((p) => ({ label: p.label, value: p.value }));

  return {
    tier: tier.id,
    label: tier.label,
    tierNumber: tierIndex + 1,
    tierCount: RANK_TIERS.length,
    score,
    note: `Rule-based from ${year} public signals · ${RANK_NOTE_SUFFIX}.`,
    inputs,
  };
}

interface ProfileSeed {
  handle: string;
  name: string;
  blurb: string;
  role: string;
}

/**
 * Curated, real public GitHub profiles. They are picked by the visitor's
 * primary language (or a general builder list) purely as inspiration to
 * explore — never presented as a statistical or algorithmic match.
 */
const PROFILE_SEEDS: Record<string, ProfileSeed[]> = {
  typescript: [
    { handle: "sindresorhus", name: "Sindre Sorhus", blurb: "Prolific open-source builder of Node and macOS tools", role: "open-source builder" },
    { handle: "antfu", name: "Anthony Fu", blurb: "Open-source developer behind Vitest and Vue tooling", role: "tooling author" },
    { handle: "Rich-Harris", name: "Rich Harris", blurb: "Creator of Svelte and a former newsroom developer", role: "framework creator" },
  ],
  javascript: [
    { handle: "addyosmani", name: "Addy Osmani", blurb: "Engineering leader and author on web performance", role: "web performance author" },
    { handle: "tj", name: "TJ Holowaychuk", blurb: "Prolific creator of Node.js tools like Express and Koa", role: "Node.js toolmaker" },
    { handle: "LeaVerou", name: "Lea Verou", blurb: "Web standards advocate and creator of Prism", role: "web standards advocate" },
  ],
  rust: [
    { handle: "dtolnay", name: "David Tolnay", blurb: "Maintainer of widely used Rust libraries like serde and syn", role: "Rust library author" },
    { handle: "BurntSushi", name: "Andrew Gallant", blurb: "Author of ripgrep and the Rust regex crate", role: "CLI and systems author" },
    { handle: "alexcrichton", name: "Alex Crichton", blurb: "Long-time Rust contributor and early Cargo maintainer", role: "Rust core contributor" },
  ],
  python: [
    { handle: "tiangolo", name: "Sebastián Ramírez", blurb: "Creator of FastAPI and SQLModel", role: "API framework author" },
    { handle: "kennethreitz", name: "Kenneth Reitz", blurb: "Creator of Requests and Pipenv", role: "Python library author" },
    { handle: "pallets", name: "Pallets", blurb: "Open-source collective behind Flask", role: "web framework collective" },
  ],
  go: [
    { handle: "robpike", name: "Rob Pike", blurb: "Co-creator of Go and Plan 9", role: "language co-creator" },
    { handle: "spf13", name: "Steve Francia", blurb: "Creator of Hugo, Cobra and Viper; former Go project lead", role: "tooling author" },
    { handle: "golang", name: "Go", blurb: "The Go programming language project on GitHub", role: "language project" },
  ],
  java: [
    { handle: "spring-projects", name: "Spring", blurb: "The team behind the Spring ecosystem for Java", role: "framework team" },
    { handle: "iluwatar", name: "Ilkka Seppälä", blurb: "Author of the Java Design Patterns repository", role: "patterns author" },
    { handle: "joshlong", name: "Josh Long", blurb: "Spring developer advocate and Java author", role: "developer advocate" },
  ],
  c: [
    { handle: "torvalds", name: "Linus Torvalds", blurb: "Creator of Linux and Git", role: "systems legend" },
    { handle: "antirez", name: "Salvatore Sanfilippo", blurb: "Creator of Redis", role: "database author" },
    { handle: "redis", name: "Redis", blurb: "The in-memory data store project on GitHub", role: "database project" },
  ],
  "c++": [
    { handle: "microsoft", name: "Microsoft", blurb: "Open-source projects across systems, tools and cloud", role: "open-source organisation" },
    { handle: "google", name: "Google", blurb: "Open-source projects spanning systems and developer tools", role: "open-source organisation" },
    { handle: "facebook", name: "Meta", blurb: "Open-source projects spanning runtimes and developer tools", role: "open-source organisation" },
  ],
  "c#": [
    { handle: "dotnet", name: ".NET", blurb: "Microsoft's open-source .NET platform", role: "platform team" },
    { handle: "ardalis", name: "Steve Smith", blurb: ".NET architect, author and educator", role: "architect & author" },
    { handle: "jamesmontemagno", name: "James Montemagno", blurb: ".NET developer advocate and author", role: "developer advocate" },
  ],
  ruby: [
    { handle: "dhh", name: "David Heinemeier Hansson", blurb: "Creator of Ruby on Rails and Basecamp", role: "framework creator" },
    { handle: "rails", name: "Ruby on Rails", blurb: "The open-source web framework", role: "web framework team" },
    { handle: "jekyll", name: "Jekyll", blurb: "The static site generator for GitHub Pages", role: "static site generator" },
  ],
  php: [
    { handle: "taylorotwell", name: "Taylor Otwell", blurb: "Creator of Laravel", role: "framework creator" },
    { handle: "laravel", name: "Laravel", blurb: "The PHP web framework and ecosystem", role: "web framework team" },
    { handle: "symfony", name: "Symfony", blurb: "The PHP framework and components project", role: "components project" },
  ],
  css: [
    { handle: "argyleink", name: "Adam Argyle", blurb: "Web platform engineer and CSS educator", role: "CSS educator" },
    { handle: "una", name: "Una Kravets", blurb: "Chrome DevRel engineer and host of the CSS Podcast", role: "developer advocate" },
    { handle: "mirisuzanne", name: "Miriam Suzanne", blurb: "CSS spec author and co-founder of OddBird", role: "spec author" },
  ],
  shell: [
    { handle: "mathiasbynens", name: "Mathias Bynens", blurb: "Web standards and Unicode engineer at Google", role: "web standards engineer" },
    { handle: "ohmyzsh", name: "Oh My Zsh", blurb: "The community framework for Zsh", role: "shell framework" },
    { handle: "nvm-sh", name: "nvm", blurb: "Node Version Manager on GitHub", role: "developer tool" },
  ],
  html: [
    { handle: "sindresorhus", name: "Sindre Sorhus", blurb: "Prolific open-source builder of Node and macOS tools", role: "open-source builder" },
    { handle: "antfu", name: "Anthony Fu", blurb: "Open-source developer behind Vitest and Vue tooling", role: "tooling author" },
    { handle: "kentcdodds", name: "Kent C. Dodds", blurb: "Educator and maintainer behind Testing Library and Remix", role: "educator & maintainer" },
  ],
  dart: [
    { handle: "flutter", name: "Flutter", blurb: "Google's cross-platform UI toolkit", role: "UI toolkit team" },
    { handle: "dart-lang", name: "Dart", blurb: "The Dart language and platform project", role: "language team" },
    { handle: "rrousselGit", name: "Rémi Rousselet", blurb: "Creator of Riverpod and provider for Flutter", role: "state management author" },
  ],
  kotlin: [
    { handle: "JetBrains", name: "JetBrains", blurb: "The team behind Kotlin and developer IDEs", role: "language steward" },
    { handle: "kotlin", name: "Kotlin", blurb: "The Kotlin programming language project", role: "language project" },
    { handle: "square", name: "Square", blurb: "Open-source libraries for Kotlin, Android and Java", role: "open-source organisation" },
  ],
  swift: [
    { handle: "swiftlang", name: "Swift", blurb: "The Swift programming language project", role: "language project" },
    { handle: "apple", name: "Apple", blurb: "Open-source projects including Swift and WebKit", role: "open-source organisation" },
    { handle: "Alamofire", name: "Alamofire", blurb: "Swift networking library and ecosystem", role: "library team" },
  ],
  elixir: [
    { handle: "elixir-lang", name: "Elixir", blurb: "The Elixir functional language project", role: "language project" },
    { handle: "phoenixframework", name: "Phoenix", blurb: "The Elixir web framework", role: "web framework team" },
    { handle: "josevalim", name: "José Valim", blurb: "Creator of Elixir", role: "language creator" },
  ],
  scala: [
    { handle: "scala", name: "Scala", blurb: "The Scala programming language project", role: "language project" },
    { handle: "typelevel", name: "Typelevel", blurb: "Functional Scala libraries and tooling", role: "library organisation" },
    { handle: "akka", name: "Akka", blurb: "Actor-based toolkit for JVM applications", role: "toolkit team" },
  ],
};

const FALLBACK_SEEDS: ProfileSeed[] = [
  { handle: "sindresorhus", name: "Sindre Sorhus", blurb: "Prolific open-source builder of Node and macOS tools", role: "open-source builder" },
  { handle: "antfu", name: "Anthony Fu", blurb: "Open-source developer behind Vitest and Vue tooling", role: "tooling author" },
  { handle: "kentcdodds", name: "Kent C. Dodds", blurb: "Educator and maintainer behind Testing Library and Remix", role: "educator & maintainer" },
];

function buildSimilar(stats: WrappedStats, username = ""): { profiles: SimilarProfile[]; note: string } {
  const language = stats.languages[0]?.name ?? null;
  const key = language?.trim().toLowerCase() ?? "";
  const seeds = (key && PROFILE_SEEDS[key]) || FALLBACK_SEEDS;
  const self = username.trim().toLowerCase();
  // Never suggest the profile we're describing; fill from the general list.
  const seen = new Set<string>();
  const picked = [...seeds, ...FALLBACK_SEEDS].filter((seed) => {
    const handle = seed.handle.toLowerCase();
    if (handle === self || seen.has(handle)) return false;
    seen.add(handle);
    return true;
  });
  const profiles = picked.slice(0, 3).map((seed) => ({
    handle: seed.handle,
    name: seed.name,
    blurb: seed.blurb,
    match: language && PROFILE_SEEDS[key] ? `${language} · ${seed.role}` : seed.role,
    url: `https://github.com/${seed.handle}`,
  }));
  const note =
    language && PROFILE_SEEDS[key]
      ? `Curated public GitHub profiles connected to ${language} — not a statistical match.`
      : "Curated public GitHub builders — not a statistical match.";
  return { profiles, note: note.toUpperCase() };
}

export function deriveHighlights(stats: WrappedStats, year: number, username = ""): StoryHighlights {
  const similar = buildSimilar(stats, username);
  return {
    totalCommits: buildTotalCommits(stats, year),
    longestStreak: buildLongestStreak(stats, year),
    bestMonth: buildBestMonth(stats, year),
    bestDay: buildBestDay(stats, year),
    totalStars: buildTotalStars(stats),
    quote: buildQuote(stats, year),
    rank: buildRank(stats, year),
    similarProfiles: similar.profiles,
    similarNote: similar.note,
  };
}

/**
 * Tolerant reader for data from a cached record or a slightly older shape:
 * derives highlights from the measured stats whenever they are missing.
 */
export function resolveHighlights(data: WrappedData): StoryHighlights {
  const stored = (data as Partial<WrappedData>).highlights;
  if (
    stored &&
    stored.quote &&
    stored.rank &&
    stored.totalCommits &&
    stored.longestStreak &&
    stored.bestMonth &&
    stored.bestDay &&
    stored.totalStars &&
    Array.isArray(stored.similarProfiles) &&
    stored.similarProfiles.length > 0
  ) {
    return stored;
  }
  return deriveHighlights(data.stats, data.year, data.username);
}
