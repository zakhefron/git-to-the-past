"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

type SiteTheme = "dark" | "light";
export const SITE_THEME_KEY = "gittothepast:theme";

function readTheme(): SiteTheme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function applyTheme(theme: SiteTheme, persist: boolean) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  if (persist) {
    try {
      localStorage.setItem(SITE_THEME_KEY, theme);
    } catch {
      // Private mode can block storage; the toggle still works for this page.
    }
  }
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.content = theme === "light" ? "#F7F2E9" : "#070812";
    meta.removeAttribute("media");
  });
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}
type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

/**
 * Sea-wave outline of a disc: the radius rolls with layered travelling sine
 * swells so the edge rises and falls like water instead of tracing a circle.
 */
function waveOutline(ox: number, oy: number, radius: number, w: number, h: number, seed: number, phase: number): string {
  const points: string[] = [];
  const STEPS = 220;
  const span = Math.max(w, h);
  for (let i = 0; i < STEPS; i++) {
    const a = (i / STEPS) * Math.PI * 2;
    // Three swells of different wavelengths, drifting as the tide advances.
    const swell =
      Math.sin(a * 3 + seed + phase * 1.7) * 0.52 +
      Math.sin(a * 5 - seed * 1.3 + phase * 2.3) * 0.31 +
      Math.sin(a * 9 + seed * 2.1 - phase * 3.1) * 0.17;
    const amplitude = 6 + (radius / span) * 34;
    const rr = Math.max(0, radius + swell * amplitude);
    const x = Math.max(-22, Math.min(w + 22, ox + Math.cos(a) * rr));
    const y = Math.max(-22, Math.min(h + 22, oy + Math.sin(a) * rr));
    points.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return `${points.join(" ")} Z`;
}

/**
 * Grows the incoming theme from the clicked control. The new page state is
 * revealed through a blocky clip path over the old snapshot, so every text
 * colour and image adopts the change as the wavefront reaches it.
 */
function revealTheme(origin: { x: number; y: number }, commit: () => void, done: () => void): void {
  const doc = document as DocumentWithViewTransition;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof doc.startViewTransition !== "function" || reduced) {
    commit();
    done();
    return;
  }
  const transition = doc.startViewTransition(() => {
    flushSync(commit);
  });
  const w = window.innerWidth;
  const h = window.innerHeight;
  const maxRadius = Math.hypot(Math.max(origin.x, w - origin.x), Math.max(origin.y, h - origin.y));
  const seed = origin.x * 0.013 + origin.y * 0.027;
  transition.ready
    .then(() => {
      const STEPS = 34;
      const frames: Keyframe[] = [];
      for (let i = 0; i <= STEPS; i++) {
        const p = i / STEPS;
        const eased = 1 - Math.pow(1 - p, 3);
        frames.push({
          clipPath: `path("${waveOutline(origin.x, origin.y, eased * (maxRadius + 44), w, h, seed, p * 7)}")`,
        });
      }
      const animation = document.documentElement.animate(frames, {
        duration: 3600,
        easing: "linear",
        pseudoElement: "::view-transition-new(root)",
      } as KeyframeAnimationOptions);
      animation.finished.finally(done);
    })
    .catch(() => {
      // If the transition is skipped the theme is already applied.
      done();
    });
}

function SunIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
    </svg>
  );
}

function MoonIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M20 14.2A8.4 8.4 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z" />
    </svg>
  );
}

/**
 * Dark / light switch for the site chrome. The incoming theme rolls in from the
 * button like a tide; the video keeps its own "Wrapped Rewind" look, only the pages
 * around the player change coat.
 */
export function ThemeToggle({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const [theme, setTheme] = useState<SiteTheme>("dark");
  const [mounted, setMounted] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const revealingRef = useRef(false);

  useEffect(() => {
    setTheme(readTheme());
    setMounted(true);
  }, []);

  const toggle = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    if (revealingRef.current) return;
    revealingRef.current = true;
    setRevealing(true);
    const next: SiteTheme = readTheme() === "dark" ? "light" : "dark";
    const rect = event.currentTarget.getBoundingClientRect();
    revealTheme(
      { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      () => {
        applyTheme(next, true);
        setTheme(next);
      },
      () => {
        revealingRef.current = false;
        setRevealing(false);
      },
    );
  }, []);

  const label = revealing
    ? "Switching theme"
    : mounted && theme === "light"
      ? "Switch to dark theme"
      : "Switch to light theme";
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={revealing}
      aria-busy={revealing}
      aria-label={label}
      title={label}
      className={`theme-toggle inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-surface-soft text-cream/75 transition hover:border-[#FF7A1F]/60 hover:text-[#FF7A1F] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-line disabled:hover:text-cream/75 ${
        compact ? "h-9 w-9" : "h-10 w-10"
      } ${className}`}
    >
      {mounted && theme === "light" ? <MoonIcon /> : <SunIcon />}
    </button>
  );
}
