import type { SceneId } from "@/types/wrapped";
import type { SceneStyle, ScreenPalette } from "./types";
import {
  FONT_BODY,
  FONT_DISPLAY,
  FONT_MONO,
  FONT_POSTER,
  type Theme,
} from "./types";

const INK = "#0B0B12";
const WHITE = "#FFFFFF";
const LIME = "#1DB954";
const PINK = "#FF2D95";
const SUN = "#FFD84D";
const CYAN = "#00E5FF";
const VIOLET = "#7C4DFF";

function pal(
  bg: string,
  bg2: string,
  glow: string,
  fg: string,
  accent: string,
  accent2: string,
  onAccent: string,
  panel: string,
  onPanel: string,
  panelAccent: string,
): ScreenPalette {
  return { bg, bg2, glow, fg, accent, accent2, onAccent, panel, onPanel, panelAccent };
}

function style(
  background: SceneStyle["background"],
  palette: ScreenPalette,
  display: string,
  displayWeight: number,
  titleTracking: number,
): SceneStyle {
  return {
    palette,
    background,
    fonts: { display, body: FONT_BODY, mono: FONT_MONO },
    displayWeight,
    titleTracking,
  };
}

const opening = style(
  "rings",
  pal("#170A2E", "#5B1E86", PINK, WHITE, SUN, LIME, INK, "#100821", WHITE, SUN),
  FONT_POSTER,
  400,
  -0.01,
);

const journey = style(
  "ribbons",
  pal("#001529", "#1E5A8A", CYAN, "#F2FBFF", LIME, SUN, "#032418", "#08203B", "#EAF7FF", CYAN),
  FONT_DISPLAY,
  800,
  -0.03,
);

const dna = style(
  "diamond",
  pal("#4A0B2C", "#C11E52", PINK, "#FFE9F1", SUN, LIME, "#4A0B2C", "#2C0519", "#FFE9F1", SUN),
  FONT_POSTER,
  400,
  -0.01,
);

const projects = style(
  "cards",
  pal("#2A1148", "#6A2BB6", VIOLET, WHITE, PINK, SUN, WHITE, "#210F3D", WHITE, CYAN),
  FONT_DISPLAY,
  800,
  -0.035,
);

const impact = style(
  "confetti",
  pal("#04231A", "#0E7A4B", LIME, "#EAFFF3", LIME, SUN, "#04231A", "#03170F", "#EAFFF3", SUN),
  FONT_POSTER,
  400,
  -0.01,
);

const personality = style(
  "checkers",
  pal("#4A2100", "#C25E00", "#FF8A00", "#FFF1DC", SUN, CYAN, "#4A2100", "#2A1500", "#FFF1DC", SUN),
  FONT_DISPLAY,
  800,
  -0.035,
);

const SCENE_STYLES: Record<SceneId, SceneStyle> = {
  opening,
  journey,
  dna,
  projects,
  impact,
  personality,
};

function paletteSheets(): Record<SceneId, ScreenPalette> {
  const out = {} as Record<SceneId, ScreenPalette>;
  (Object.keys(SCENE_STYLES) as SceneId[]).forEach((id) => {
    out[id] = SCENE_STYLES[id].palette;
  });
  return out;
}

/**
 * The single GitToThePast look — a Wrapped parody with one visual world per
 * chapter: rings, ribbons, a language diamond, trading cards, a green stat
 * stage and a checkerboard personality sheet.
 */
export const wrapped: Theme = {
  id: "wrapped",
  name: "Wrapped Rewind",
  eyebrow: "Six chapters, six Wrapped styles",
  tagline:
    "A Wrapped parody with a different sheet per slide: rings, ribbons, diamonds, card packs, stat stages and checkerboards — bold type, one focal idea per chapter.",
  mode: "dark",
  colors: {
    bg0: "#0B0B12",
    bg1: "#190F33",
    bg2: "#3C1D63",
    fg: WHITE,
    fgDim: "#EDE3FF",
    muted: "#B6A6D6",
    accent: LIME,
    accent2: PINK,
    line: "#372A5E",
    glow: VIOLET,
  },
  fonts: {
    display: FONT_DISPLAY,
    body: FONT_BODY,
    mono: FONT_MONO,
  },
  displayWeight: 800,
  titleTracking: -0.02,
  radius: 44,
  grain: 0,
  vignette: 0,
  transition: "rise",
  swatch: [LIME, PINK, SUN],
  screens: paletteSheets(),
  sceneStyles: SCENE_STYLES,
};