import type { Archetype, ArchetypeId, Personality, WrappedStats } from "@/types/wrapped";
import { currentYear } from "@/types/wrapped";
import { formatNumber, formatPercent, pluralize } from "@/lib/format";

export const ARCHETYPES: Record<ArchetypeId, Archetype & { trait: string }> = {
  "consistent-builder": {
    id: "consistent-builder",
    name: "The Consistent Builder",
    trait: "Builder",
    tagline: "You show up, week after week.",
    description:
      "Momentum is your superpower. You return to the work often enough that progress stops being an event and becomes a habit.",
  },
  "open-source-explorer": {
    id: "open-source-explorer",
    name: "The Open Source Explorer",
    trait: "Explorer",
    tagline: "You look outward, and contribute where the work already lives.",
    description:
      "You do not stay inside your own repositories. You read, fork, fix and send work into projects other people started.",
  },
  polyglot: {
    id: "polyglot",
    name: "The Polyglot",
    trait: "Polyglot",
    tagline: "You move between languages as easily as tabs.",
    description:
      "No single language owns your year. You pick the tool that fits the problem and let the repository list prove it.",
  },
  experimenter: {
    id: "experimenter",
    name: "The Experimenter",
    trait: "Experimenter",
    tagline: "You start things. Each new repository is a question.",
    description:
      "Your instinct is to open a fresh canvas. You ship ideas early, learn from them, and move on to the next test.",
  },
  collaborator: {
    id: "collaborator",
    name: "The Collaborator",
    trait: "Collaborator",
    tagline: "Your best work happens in the open, with other people.",
    description:
      "Pull requests, issues and reviews are your native language. You build in public and in conversation.",
  },
  "project-architect": {
    id: "project-architect",
    name: "The Project Architect",
    trait: "Architect",
    tagline: "A few projects, built to last and noticed by others.",
    description:
      "You go deep instead of wide. Your work earns attention because you keep refining the thing in front of you.",
  },
  "night-owl": {
    id: "night-owl",
    name: "The Night Owl",
    trait: "Night Owl",
    tagline: "Your commits arrive when the rest of the world logs off.",
    description:
      "Late nights are your quietest, sharpest hours. When the notifications stop, your best work begins.",
  },
  "solo-shipper": {
    id: "solo-shipper",
    name: "The Solo Shipper",
    trait: "Shipper",
    tagline: "You ship on your own terms.",
    description:
      "You keep your public work moving without waiting for a crowd. A small footprint, but undeniably yours.",
  },
};

const PRIORITY: ArchetypeId[] = [
  "project-architect",
  "polyglot",
  "collaborator",
  "consistent-builder",
  "open-source-explorer",
  "experimenter",
  "night-owl",
  "solo-shipper",
];

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function metricValue(m: { value: number | null; confidence: string }): number | null {
  return m.confidence === "unavailable" ? null : m.value;
}

/**
 * Rule-based personality classification. Every score is derived from numbers
 * that GitHub actually reported; categories with missing evidence score 0.
 */
export function classifyPersonality(stats: WrappedStats, year = currentYear()): Personality {
  const c = stats.contributions ?? stats.publicCalendar;
  const activity = stats.activity;

  const languageCount = stats.languages.length;
  const topShare = stats.languages[0]?.share ?? 0;
  const topLanguage = stats.languages[0]?.name ?? null;
  const created = stats.reposCreated;
  const topStars = stats.mostStarred?.stars ?? 0;
  const topRepoName = stats.mostStarred?.name ?? null;

  const prs = metricValue(stats.prs) ?? c?.prs ?? null;
  const issues = metricValue(stats.issues) ?? c?.issues ?? null;
  const reviews = c?.reviews ?? null;
  const external = activity.externalRepoContributions;

  const activeMonths = activity.monthly.filter((m) => m.count > 0).length;
  const activeDays = c?.activeDays ?? 0;
  const longestStreak = c?.longestStreak ?? 0;
  const sampledCommits = activity.sampledCommits;
  const nightShare = activity.nightShare;

  const scores: Record<ArchetypeId, number> = {
    "consistent-builder": 0,
    "open-source-explorer": 0,
    polyglot: 0,
    experimenter: 0,
    collaborator: 0,
    "project-architect": 0,
    "night-owl": 0,
    "solo-shipper": 0,
  };
  const reasons: Partial<Record<ArchetypeId, string[]>> = {};

  // Polyglot — language breadth weighted against concentration.
  if (languageCount >= 3) {
    scores.polyglot = clampScore(24 + (languageCount - 2) * 15 + (1 - topShare) * 38);
    reasons.polyglot = [
      `You wrote in ${languageCount} languages, led by ${topLanguage} (${formatPercent(topShare)} of your documented repositories).`,
    ];
  } else if (languageCount > 0) {
    scores.polyglot = languageCount * 8;
  }

  // Open Source Explorer — contributions to repositories you do not own + PRs.
  if (external != null && external > 0) {
    scores["open-source-explorer"] = clampScore(
      28 + external * 14 + Math.min(prs ?? 0, 20) * 2.5 + (stats.forks > 0 ? 5 : 0),
    );
    reasons["open-source-explorer"] = [
      `You contributed to ${external} ${pluralize(external, "repository", "repositories")} beyond your own.`,
    ];
  } else if (prs != null && prs >= 5 && (!c || c.commitsByRepo.length === 0)) {
    scores["open-source-explorer"] = clampScore(prs * 4);
    reasons["open-source-explorer"] = [
      `You opened ${formatNumber(prs)} public ${pluralize(prs, "pull request")} in ${year}.`,
    ];
  }

  // Collaborator — PRs, issues, reviews.
  if (prs != null || issues != null || reviews != null) {
    const p = prs ?? 0;
    const i = issues ?? 0;
    const r = reviews ?? 0;
    const total = p + i + r;
    if (total > 0) {
      scores.collaborator = clampScore(p * 5 + i * 2.5 + r * 3);
      const parts: string[] = [];
      if (p > 0) parts.push(`${formatNumber(p)} public ${pluralize(p, "pull request")}`);
      if (i > 0) parts.push(`${formatNumber(i)} ${pluralize(i, "issue")}`);
      if (r > 0) parts.push(`${formatNumber(r)} ${pluralize(r, "review")}`);
      reasons.collaborator = [`In ${year} you opened ${parts.join(", ")}.`];
    }
  }

  // Consistent Builder — months with activity, active days, streaks.
  if (activity.source === "contributions" && c) {
    if (activeMonths >= 3) {
      scores["consistent-builder"] = clampScore(
        activeMonths * 5.5 + Math.min(activeDays, 120) * 0.18 + (longestStreak >= 7 ? 6 : 0),
      );
      reasons["consistent-builder"] = [
        `You were active in ${activeMonths} of 12 months, on ${activeDays} ${pluralize(activeDays, "day")} in total.`,
        ...(longestStreak >= 3
          ? [`Your longest active run was ${longestStreak} consecutive ${pluralize(longestStreak, "day")}.`]
          : []),
      ];
    }
  } else if (activity.source === "commits-sample" && activeMonths >= 3) {
    scores["consistent-builder"] = clampScore(activeMonths * 7 + Math.min(stats.reposPushed, 10) * 2);
    reasons["consistent-builder"] = [
      `Sampled public commits span ${activeMonths} months of ${year}.`,
    ];
  } else if (stats.reposPushed >= 4) {
    scores["consistent-builder"] = clampScore(stats.reposPushed * 4);
    reasons["consistent-builder"] = [
      `You pushed to ${stats.reposPushed} public ${pluralize(stats.reposPushed, "repository", "repositories")} in ${year}.`,
    ];
  }

  // Project Architect — stars concentrated in a notable project.
  if (topStars >= 10 && topRepoName) {
    scores["project-architect"] = clampScore(26 + Math.log10(topStars) * 24 + (stats.forks > 0 ? 5 : 0));
    reasons["project-architect"] = [
      `Your most-starred project, ${topRepoName}, has ${formatNumber(topStars)} ${pluralize(topStars, "star")}.`,
    ];
  }

  // Experimenter — many new repositories.
  if (created >= 3) {
    scores.experimenter = clampScore(26 + created * 7 + languageCount * 3 - Math.min(topStars, 60) * 0.2);
    reasons.experimenter = [
      `You started ${created} new public ${pluralize(created, "repository", "repositories")} in ${year}.`,
    ];
  }

  // Night Owl — only when we sampled enough commits with timestamps.
  if (nightShare != null && sampledCommits >= 20 && nightShare >= 0.35) {
    scores["night-owl"] = clampScore((nightShare - 0.15) * 190);
    reasons["night-owl"] = [
      `${formatPercent(nightShare, 0)} of your ${sampledCommits} sampled public commits were authored between 10pm and 5am.`,
    ];
  }

  // Fallback — always available when there is any public signal for the year.
  let soloScore = 0;
  if (created > 0) {
    soloScore = 22 + Math.min(created, 6) * 4;
    reasons["solo-shipper"] = [
      `You created ${created} public ${pluralize(created, "repository", "repositories")} in ${year}.`,
    ];
  } else if (stats.reposPushed > 0) {
    soloScore = 22;
    reasons["solo-shipper"] = [
      `You pushed public work in ${stats.reposPushed} ${pluralize(stats.reposPushed, "repository", "repositories")} in ${year}.`,
    ];
  } else if (stats.publicRepos > 0) {
    soloScore = 8;
    reasons["solo-shipper"] = [
      `Your public profile lists ${stats.publicRepos} ${pluralize(stats.publicRepos, "repository", "repositories")}, with no measurable ${year} activity.`,
    ];
  }
  scores["solo-shipper"] = soloScore;

  // Choose winner by score, then fixed priority.
  let winner: ArchetypeId = "solo-shipper";
  let best = -1;
  for (const id of PRIORITY) {
    const s = scores[id];
    if (s > best) {
      best = s;
      winner = id;
    }
  }
  // Not enough evidence for any positive archetype → fall back.
  if (best < 25) {
    if (winner !== "solo-shipper" && scores["solo-shipper"] >= 8) {
      winner = "solo-shipper";
      best = scores["solo-shipper"];
    } else if (best <= 0) {
      winner = "solo-shipper";
      best = scores["solo-shipper"];
    }
  }

  const ranked = (Object.keys(scores) as ArchetypeId[])
    .map((id) => ({ id, score: scores[id] }))
    .sort((a, b) => b.score - a.score || PRIORITY.indexOf(a.id) - PRIORITY.indexOf(b.id));

  const topScore = scores[winner];
  const runnerUp = ranked.find((r) => r.id !== winner && r.score > 0);
  const margin = runnerUp ? topScore - runnerUp.score : topScore;

  const chosenReasons: string[] = [...(reasons[winner] ?? [])];
  if (runnerUp && runnerUp.score >= 35 && chosenReasons.length < 2) {
    const extra = reasons[runnerUp.id]?.[0];
    if (extra) chosenReasons.push(extra);
  }
  if (chosenReasons.length === 0) {
    chosenReasons.push(`There was not enough public ${year} activity to separate your habits into a stronger pattern.`);
  }

  const traits = ranked
    .filter((r) => r.score > 0)
    .slice(0, 4)
    .map((r) => ({ label: ARCHETYPES[r.id].trait, value: String(r.score) }));

  // Keep only numeric scores for the record.
  const publicScores: Partial<Record<ArchetypeId, number>> = {};
  for (const id of PRIORITY) {
    if (scores[id] > 0) publicScores[id] = scores[id];
  }

  const confidence: Personality["confidence"] =
    winner === "solo-shipper" || topScore < 35
      ? "low"
      : topScore >= 60 && margin >= 12
        ? "high"
        : "medium";

  return {
    archetype: winner,
    scores: publicScores,
    reasons: chosenReasons.slice(0, 3),
    traits,
    confidence,
  };
}

export function getArchetype(id: ArchetypeId) {
  return ARCHETYPES[id];
}
