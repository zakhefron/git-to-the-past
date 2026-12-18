import type { SceneId, SceneMeta } from "@/types/wrapped";

export const SCENE_META: SceneMeta[] = [
  {
    id: "opening",
    index: 1,
    title: "Opening Credits",
    shortTitle: "Opening",
    description: "This was your year.",
    defaultDuration: 4.5,
    minDuration: 2.5,
    maxDuration: 8,
  },
  {
    id: "journey",
    index: 2,
    title: "The Developer Journey",
    shortTitle: "The year",
    description: "Your year in code, counted.",
    defaultDuration: 6.5,
    minDuration: 3,
    maxDuration: 12,
  },
  {
    id: "dna",
    index: 3,
    title: "Your Coding DNA",
    shortTitle: "Code DNA",
    description: "The languages you think in.",
    defaultDuration: 6,
    minDuration: 3,
    maxDuration: 12,
  },
  {
    id: "projects",
    index: 4,
    title: "The Projects You Built",
    shortTitle: "Projects",
    description: "What you shipped that year.",
    defaultDuration: 8,
    minDuration: 3.5,
    maxDuration: 15,
  },
  {
    id: "impact",
    index: 5,
    title: "Your Open Source Impact",
    shortTitle: "Impact",
    description: "Stars, forks, and pull requests.",
    defaultDuration: 6,
    minDuration: 3,
    maxDuration: 12,
  },
  {
    id: "personality",
    index: 6,
    title: "Your Developer Personality",
    shortTitle: "Personality",
    description: "The archetype your data points to.",
    defaultDuration: 6.5,
    minDuration: 3,
    maxDuration: 12,
  },
];

export const SCENE_MAP = Object.fromEntries(
  SCENE_META.map((s) => [s.id, s]),
) as Record<SceneId, SceneMeta>;

export const SCENE_ORDER: SceneId[] = SCENE_META.map((s) => s.id);
