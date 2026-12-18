import type { SceneDefinition } from "../types";
import type { SceneId } from "@/types/wrapped";
import { drawOpening } from "./opening";
import { drawJourney } from "./journey";
import { drawDna } from "./dna";
import { drawProjects } from "./projects";
import { drawImpact } from "./impact";
import { drawPersonality } from "./personality";

export const SCENES: Record<SceneId, SceneDefinition> = {
  opening: { id: "opening", draw: drawOpening },
  journey: { id: "journey", draw: drawJourney },
  dna: { id: "dna", draw: drawDna },
  projects: { id: "projects", draw: drawProjects },
  impact: { id: "impact", draw: drawImpact },
  personality: { id: "personality", draw: drawPersonality },
};

export function getScene(id: SceneId): SceneDefinition {
  return SCENES[id];
}