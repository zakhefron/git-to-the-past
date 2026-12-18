import type { SceneId, ThemeId } from "@/types/wrapped";
import { wrapped } from "./wrapped";
import type { SceneStyle, ScreenPalette, Theme } from "./types";

export const THEMES: Theme[] = [wrapped];

export const THEME_MAP: Record<ThemeId, Theme> = {
  wrapped,
};

export function getTheme(id?: ThemeId | string | null): Theme {
  void id;
  return wrapped;
}

/** Full style sheet for a scene within a theme. */
export function getStyle(theme: Theme, sceneId: SceneId): SceneStyle {
  return (
    theme.sceneStyles[sceneId] ?? {
      palette: theme.screens[sceneId] ?? theme.screens.opening,
      background: "rings",
      fonts: theme.fonts,
      displayWeight: theme.displayWeight,
      titleTracking: theme.titleTracking,
    }
  );
}

/** Flat colour sheet for a scene within a theme. */
export function getScreen(theme: Theme, sceneId: SceneId): ScreenPalette {
  return getStyle(theme, sceneId).palette;
}

export * from "./types";