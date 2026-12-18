import type { WrappedSettings } from "@/types/wrapped";
import { createSettings } from "@/engine/animation/timeline";
import { isSoundtrackId, isValidAspect, isValidTheme } from "@/engine/settings";

const TOKEN_KEY = "gittothepast:github-token";
const SETTINGS_PREFIX = "gittothepast:settings:";

/**
 * The optional token lives in sessionStorage only: it disappears when the tab
 * closes and is never written to disk or sent anywhere except api.github.com.
 */
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return;
  try {
    const clean = token.trim();
    if (!clean) window.sessionStorage.removeItem(TOKEN_KEY);
    else window.sessionStorage.setItem(TOKEN_KEY, clean);
  } catch {
    /* storage unavailable (private mode) — token simply stays in memory */
  }
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export function tokenHint(token: string): string {
  const t = token.trim();
  if (t.length < 12) return t ? "…" : "";
  return `${t.slice(0, 4)}…${t.slice(-4)}`;
}

export function loadSettings(username: string): WrappedSettings {
  if (typeof window === "undefined") return createSettings();
  try {
    const raw = window.localStorage.getItem(SETTINGS_PREFIX + username.toLowerCase());
    if (!raw) return createSettings();
    const parsed = JSON.parse(raw) as Partial<WrappedSettings>;
    return sanitizeSettings(parsed);
  } catch {
    return createSettings();
  }
}

export function saveSettings(username: string, settings: WrappedSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_PREFIX + username.toLowerCase(), JSON.stringify(settings));
  } catch {
    /* quota or privacy mode — settings stay in memory */
  }
}

export function sanitizeSettings(input: Partial<WrappedSettings>): WrappedSettings {
  const base = createSettings();
  return createSettings({
    ...base,
    theme: isValidTheme(input.theme) ? input.theme : base.theme,
    aspect: isValidAspect(input.aspect) ? input.aspect : base.aspect,
    soundtrack: isSoundtrackId(input.soundtrack) ? input.soundtrack : base.soundtrack,
    volume:
      typeof input.volume === "number" && Number.isFinite(input.volume)
        ? Math.max(0, Math.min(1, input.volume))
        : base.volume,
    scenes: input.scenes,
  });
}
