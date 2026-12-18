import type { SceneId, ThemeId } from "@/types/wrapped";

/**
 * Colour roles for one scene "sheet". Each scene owns a bold Wrapped gradient
 * (`bg` → `bg2`) with a soft `glow` aura: type is set in `fg`, a bright
 * `accent` carries the focal element, and `panel` cards hold details.
 */
export interface ScreenPalette {
  bg: string;
  /** Second stop of the full-frame background gradient. */
  bg2: string;
  /** Aura colour blended softly behind the top-right of the frame. */
  glow: string;
  fg: string;
  accent: string;
  accent2: string;
  /** Text/icon colour placed on an `accent` fill. */
  onAccent: string;
  /** Card / tile surface used for stat blocks and callouts. */
  panel: string;
  onPanel: string;
  /** Pop colour used on top of `panel`. */
  panelAccent: string;
}

export interface ThemeColors {
  bg0: string;
  bg1: string;
  bg2: string;
  fg: string;
  fgDim: string;
  muted: string;
  accent: string;
  accent2: string;
  line: string;
  glow: string;
}

export type ThemeTransition = "rise" | "slide" | "wipe" | "roll";

/** Distinct Wrapped background motifs, one scene sheet at a time. */
export type SceneStyleId =
  | "rings"
  | "ribbons"
  | "diamond"
  | "cards"
  | "confetti"
  | "checkers";

export interface SceneFonts {
  display: string;
  body: string;
  /** Small labels, brand row and metadata. */
  mono: string;
}

/**
 * One scene's full look: its flat colour sheet, background motif and font
 * treatment. Each Wrapped chapter can read like its own mini style.
 */
export interface SceneStyle {
  palette: ScreenPalette;
  background: SceneStyleId;
  fonts: SceneFonts;
  displayWeight: number;
  /** Title tracking as a fraction of font size. */
  titleTracking: number;
}

export interface Theme {
  id: ThemeId;
  name: string;
  eyebrow: string;
  tagline: string;
  mode: "dark" | "light";
  colors: ThemeColors;
  fonts: {
    display: string;
    body: string;
    /** Small labels, brand row and metadata. */
    mono: string;
  };
  displayWeight: number;
  /** Title tracking as a fraction of font size. */
  titleTracking: number;
  radius: number;
  grain: number;
  vignette: number;
  transition: ThemeTransition;
  swatch: [string, string, string];
  /** One colour sheet per scene, in story order. */
  screens: Record<SceneId, ScreenPalette>;
  /** One full style sheet per scene: palette, motif and typography. */
  sceneStyles: Record<SceneId, SceneStyle>;
}

export const FONT_SERIF =
  '"Instrument Serif", Georgia, "Times New Roman", serif';
export const FONT_SANS =
  '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif';
export const FONT_MONO =
  '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';
export const FONT_POSTER = '"Anton", "Arial Narrow", Impact, sans-serif';
/** Unbounded — wide, rounded heavy display face for Wrapped headlines. */
export const FONT_DISPLAY =
  '"Unbounded Variable", "Unbounded", "Inter Variable", system-ui, sans-serif';
/** Figtree — friendly geometric body face. */
export const FONT_BODY = '"Figtree Variable", "Figtree", "Inter Variable", system-ui, sans-serif';

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}
