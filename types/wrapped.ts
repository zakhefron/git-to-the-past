import type { GitHubRateLimit } from "./github";

/** GitHub opened public accounts in 2008, so earlier years have nothing to tell. */
export const FIRST_STORY_YEAR = 2008;

/** The year a story is about unless the visitor picks another one. */
export function currentYear(): number {
  return new Date().getFullYear();
}

export function normalizeYear(raw: unknown, fallback = currentYear()): number {
  const n = typeof raw === "number" ? raw : Number.parseInt(String(raw ?? ""), 10);
  const max = currentYear();
  if (!Number.isFinite(n)) return fallback;
  const year = Math.trunc(n);
  if (year < FIRST_STORY_YEAR || year > max) return fallback;
  return year;
}

/** Newest first: this year, then the years before it. */
export function yearOptions(max = currentYear()): number[] {
  const out: number[] = [];
  for (let y = max; y >= FIRST_STORY_YEAR; y--) out.push(y);
  return out;
}

export const WRAPPED_YEAR = currentYear();
export const PERIOD_START = `${WRAPPED_YEAR}-01-01T00:00:00Z`;
export const PERIOD_END = `${WRAPPED_YEAR}-12-31T23:59:59Z`;

export type Confidence = "verified" | "sampled" | "unavailable";

export interface Metric {
  value: number | null;
  confidence: Confidence;
  /** Short, human-readable provenance shown under the number. */
  note?: string;
}

export interface ProfileSummary {
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
  bio: string | null;
  location: string | null;
  company: string | null;
  followers: number;
  following: number;
  publicRepos: number;
  createdAt: string;
}

export interface RepoCard {
  id: number;
  name: string;
  description: string | null;
  stars: number;
  forks: number;
  language: string | null;
  url: string;
  createdAt: string;
  pushedAt: string;
  topics: string[];
  archived: boolean;
  isFork: boolean;
  homepage: string | null;
}

export interface LanguageStat {
  name: string;
  repos: number;
  share: number;
}

export interface MonthlyActivity {
  month: number;
  count: number;
}

export type ActivitySource =
  | "contributions"
  | "commits-sample"
  | "repo-creation"
  | "none";

export interface ActivityBreakdown {
  monthly: MonthlyActivity[];
  /** Per-day activity for the story year, from the best available source. */
  daily: { date: string; count: number }[];
  source: ActivitySource;
  label: string;
  /** Number of public commits inspected, if any. */
  sampledCommits: number;
  sampledRepos: number;
  /** True when a repository hit the 100-commit page limit. */
  capped: boolean;
  /** Share of sampled commits authored between 22:00 and 05:00 local commit time. */
  nightShare: number | null;
  hourHistogram: number[];
  externalRepoContributions: number | null;
}

export interface ContributionSummary {
  total: number;
  calendar: { date: string; count: number }[];
  longestStreak: number;
  activeDays: number;
  busiestDay: { date: string; count: number } | null;
  busiestMonth: { month: number; count: number } | null;
  restricted: number;
  commits: number;
  prs: number;
  issues: number;
  reviews: number;
  commitsByRepo: { name: string; url: string; count: number }[];
  /** Where the calendar came from: an authenticated GraphQL read or GitHub's public page. */
  source?: "token" | "public";
}

/** Exact public contribution calendar (no token required). */
export interface PublicContributions {
  total: number;
  calendar: { date: string; count: number }[];
}

export interface WrappedStats {
  publicRepos: number;
  reposCreated: number;
  reposPushed: number;
  stars: number;
  forks: number;
  followers: number;
  languages: LanguageStat[];
  createdRepos: RepoCard[];
  recentRepos: RepoCard[];
  mostStarred: RepoCard | null;
  mostActive: { name: string; url: string; commits: number } | null;
  prs: Metric;
  issues: Metric;
  commits: Metric;
  contributions: ContributionSummary | null;
  /** Exact public calendar, read from GitHub's public page when no token is used. */
  publicCalendar: ContributionSummary | null;
  activity: ActivityBreakdown;
  yearsOnGitHub: number;
}

export type ArchetypeId =
  | "consistent-builder"
  | "open-source-explorer"
  | "polyglot"
  | "experimenter"
  | "collaborator"
  | "project-architect"
  | "night-owl"
  | "solo-shipper";

export interface Archetype {
  id: ArchetypeId;
  name: string;
  tagline: string;
  description: string;
}

export interface Personality {
  archetype: ArchetypeId;
  scores: Partial<Record<ArchetypeId, number>>;
  reasons: string[];
  traits: { label: string; value: string }[];
  confidence: "high" | "medium" | "low";
}

export const WRAPPED_SCHEMA_VERSION = 3;

export interface Achievement {
  id: string;
  label: string;
  detail: string;
}

/** One year-in-review number, already formatted and labelled with provenance. */
export interface HighlightStat {
  label: string;
  value: string;
  /** Optional unit printed beside the value (e.g. "DAYS"). */
  unit?: string;
  note: string;
  confidence: Confidence;
}

/** A short rule-based line about the year. Never presented as a GitHub stat. */
export interface StoryQuote {
  text: string;
  basis: string;
}

export type RankTierId =
  | "initiate"
  | "contributor"
  | "builder"
  | "shipper"
  | "architect"
  | "legend";

/**
 * A rule-based tier computed from measured public signals. It is explicitly
 * not a percentile or an official GitHub rank.
 */
export interface YearRank {
  tier: RankTierId;
  label: string;
  tierNumber: number;
  tierCount: number;
  /** 0–100 rule score shown for transparency. */
  score: number;
  note: string;
  inputs: { label: string; value: string }[];
}

/** A curated, real public GitHub profile offered as inspiration to explore. */
export interface SimilarProfile {
  handle: string;
  name: string;
  blurb: string;
  match: string;
  url: string;
}

export interface StoryHighlights {
  totalCommits: HighlightStat;
  longestStreak: HighlightStat;
  bestMonth: HighlightStat;
  bestDay: HighlightStat;
  totalStars: HighlightStat;
  quote: StoryQuote;
  rank: YearRank;
  similarProfiles: SimilarProfile[];
  similarNote: string;
}

export interface WrappedData {
  schemaVersion: typeof WRAPPED_SCHEMA_VERSION;
  username: string;
  profile: ProfileSummary;
  year: number;
  period: { from: string; to: string; label: string };
  source: "rest" | "rest+graphql";
  generatedAt: string;
  stats: WrappedStats;
  personality: Personality;
  achievements: Achievement[];
  highlights: StoryHighlights;
  caveats: string[];
  capabilities: {
    graphql: boolean;
    commitSample: boolean;
    search: boolean;
  };
  rateLimit: GitHubRateLimit | null;
  isDemo?: boolean;
}

export type ThemeId = "wrapped";
export type AspectId = "landscape" | "portrait";
export type SoundtrackId = "none" | "wrapped" | "neon" | "hyper" | "sunrise" | "midnight";

export type SceneId =
  | "opening"
  | "journey"
  | "dna"
  | "projects"
  | "impact"
  | "personality";

export interface SceneSetting {
  id: SceneId;
  enabled: boolean;
  duration: number;
}

export interface WrappedSettings {
  theme: ThemeId;
  aspect: AspectId;
  soundtrack: SoundtrackId;
  volume: number;
  scenes: SceneSetting[];
}

export interface SceneMeta {
  id: SceneId;
  index: number;
  title: string;
  shortTitle: string;
  description: string;
  defaultDuration: number;
  minDuration: number;
  maxDuration: number;
}

export interface TimelineSegment {
  sceneId: SceneId;
  index: number;
  start: number;
  duration: number;
}

export interface Timeline {
  segments: TimelineSegment[];
  duration: number;
  transition: number;
}

export interface ExportResult {
  blob: Blob;
  extension: "mp4" | "webm";
  mimeType: string;
  width: number;
  height: number;
  duration: number;
  codecLabel: string;
}

export interface ExportProgress {
  phase: "preparing" | "audio" | "rendering" | "finalizing" | "done";
  progress: number;
  frame: number;
  totalFrames: number;
  message: string;
}
