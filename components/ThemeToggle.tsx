"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

type SiteTheme = "dark" | "light";
export const SITE_THEME_KEY = "gittothepast:theme";

const WIPE_MS = 1000;
/** Fast landing of the on-screen theme when a new click takes over. */
const FINISH_MS = 180;
const MIN_ANIM_MS = 100;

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
  skipTransition?: () => void;
}
type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

interface WaveGeometry {
  origin: { x: number; y: number };
  seed: number;
  width: number;
  height: number;
}

interface Pending extends WaveGeometry {
  transition: ViewTransitionLike;
  /** Theme under the wave (the old snapshot). */
  base: SiteTheme;
  /** Theme the wave reveals (the new snapshot). */
  target: SiteTheme;
}

interface Wipe extends Pending {
  animation: Animation | null;
  /** Progress (0..1) the current animation starts from. */
  from: number;
  /** Progress (0..1) the current animation heads to. */
  to: number;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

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
      Math.sin(a * 3 + seed + phase * 1.7) * 0.54 +
      Math.sin(a * 5 - seed * 1.3 + phase * 2.3) * 0.32 +
      Math.sin(a * 9 + seed * 2.1 - phase * 3.1) * 0.12;
    const amplitude = 6 + (radius / span) * 34;
    const rr = Math.max(0, radius + swell * amplitude);
    const x = Math.max(-22, Math.min(w + 22, ox + Math.cos(a) * rr));
    const y = Math.max(-22, Math.min(h + 22, oy + Math.sin(a) * rr));
    points.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return `${points.join(" ")} Z`;
}

/** Clip path for progress `p`; linear radius keeps the edge at constant speed. */
function waveClip(geo: WaveGeometry, p: number): string {
  if (p <= 0.001) return 'path("M 0 0 Z")';
  const progress = clamp01(p);
  const maxRadius = Math.hypot(
    Math.max(geo.origin.x, geo.width - geo.origin.x),
    Math.max(geo.origin.y, geo.height - geo.origin.y),
  );
  return `path("${waveOutline(geo.origin.x, geo.origin.y, progress * (maxRadius + 44), geo.width, geo.height, geo.seed, progress * 5)}")`;
}

/** Progress of a wipe's running animation, read back from its clock. */
function wipeProgress(wipe: Wipe): number {
  if (!wipe.animation) return wipe.from;
  const timing = wipe.animation.effect?.getTiming();
  const duration = typeof timing?.duration === "number" ? timing.duration : 0;
  if (!duration) return wipe.to;
  const elapsed = Number(wipe.animation.currentTime ?? 0);
  return wipe.from + (wipe.to - wipe.from) * clamp01(elapsed / duration);
}

function animateWipe(wipe: Wipe, to: number, durationOverride?: number): Animation {
  const from = wipeProgress(wipe);
  const steps = Math.max(10, Math.round(Math.abs(to - from) * 44));
  const duration = durationOverride ?? Math.max(MIN_ANIM_MS, Math.abs(to - from) * WIPE_MS);
  const frames: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    frames.push({ clipPath: waveClip(wipe, from + (to - from) * (i / steps)) });
  }
  const animation = document.documentElement.animate(frames, {
    duration,
    easing: "linear",
    pseudoElement: "::view-transition-new(root)",
    // Hold the last frame so nothing flashes when the snapshot is dropped.
    fill: "forwards",
  } as KeyframeAnimationOptions);

  // Start the new animation before stopping the old one: two animations on the
  // same property never leave a frame without a clip path.
  const previous = wipe.animation;
  wipe.animation = animation;
  wipe.from = from;
  wipe.to = to;
  previous?.cancel();
  animation.finished.catch(() => {});
  return animation;
}

/** Interactive elements under a point (the snapshot hides hit testing). */
function interactiveAt(x: number, y: number): HTMLElement | null {
  const selector = 'a[href], button, input, select, textarea, label, [role="button"], [tabindex]:not([tabindex="-1"])';
  let best: HTMLElement | null = null;
  let bestArea = Infinity;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) continue;
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.pointerEvents === "none") continue;
    if (Number(style.opacity) < 0.05) continue;
    const area = r.width * r.height;
    if (area < bestArea) {
      best = el;
      bestArea = area;
    }
  }
  return best;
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
 * Dark / light switch for the site chrome. The selected theme rolls in from the
 * button like a tide; the video keeps its own "Wrapped Rewind" look, only the
 * pages around the player change coat.
 *
 * Clicking while a wave runs lands that wave quickly, then ripples the newly
 * selected theme over it. Clicks during the wave are forwarded to the real
 * controls, so nothing on the page is ever disabled.
 */
export function ThemeToggle({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const [theme, setTheme] = useState<SiteTheme>("dark");
  const [mounted, setMounted] = useState(false);
  const requestedRef = useRef<SiteTheme | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const wipeRef = useRef<Wipe | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const current = readTheme();
    requestedRef.current = current;
    setTheme(current);
    setMounted(true);
  }, []);

  /** Grow `target` from the button over the theme currently on screen. */
  const startWave = useCallback((target: SiteTheme) => {
    const base = readTheme();
    if (base === target) {
      applyTheme(target, true);
      return;
    }
    const doc = document as DocumentWithViewTransition;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof doc.startViewTransition !== "function" || reduced) {
      applyTheme(target, true);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    const origin = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : { x: window.innerWidth / 2, y: 0 };
    const transition = doc.startViewTransition(() => {
      flushSync(() => applyTheme(target, true));
    });
    const pending: Pending = {
      transition,
      base,
      target,
      origin,
      seed: origin.x * 0.013 + origin.y * 0.027,
      width: window.innerWidth,
      height: window.innerHeight,
    };
    pendingRef.current = pending;
    transition.ready
      .then(() => {
        if (pendingRef.current !== pending) return;
        pendingRef.current = null;
        const wanted = requestedRef.current ?? target;
        if (wanted !== target) {
          // Flipped before the wave started: drop it invisibly and keep the
          // page on the theme the user settled on.
          try {
            transition.skipTransition?.();
          } catch {
            // Already gone.
          }
          applyTheme(wanted, true);
          return;
        }
        const wipe: Wipe = { ...pending, animation: null, from: 0, to: 0 };
        wipeRef.current = wipe;
        const animation = animateWipe(wipe, 1);
        animation.finished
          .then(() => {
            if (wipeRef.current === wipe && wipe.animation === animation) wipeRef.current = null;
          })
          .catch(() => {});
      })
      .catch(() => {
        if (pendingRef.current === pending) pendingRef.current = null;
      });
  }, []);

  const toggle = useCallback(() => {
    const requested = requestedRef.current ?? readTheme();
    const next: SiteTheme = requested === "dark" ? "light" : "dark";
    requestedRef.current = next;
    // The icon and label flip on the same tick as the click.
    setTheme(next);
    if (pendingRef.current) return; // `ready` starts the wave for the latest request

    const wipe = wipeRef.current;
    if (wipe) {
      // Land the theme already on screen quickly, then ripple the new one
      // over it: no jump, no restart.
      const finish = animateWipe(wipe, 1, FINISH_MS);
      finish.finished
        .then(() => {
          if (wipeRef.current !== wipe || wipe.animation !== finish) return;
          wipeRef.current = null;
          const wanted = requestedRef.current;
          if (wanted && wanted !== readTheme()) startWave(wanted);
        })
        .catch(() => {});
      return;
    }
    startWave(next);
  }, [startWave]);

  /**
   * While a wave runs, its snapshot sits in the top layer and intercepts hit
   * testing, so the page under it would look frozen. Forward each click to the
   * real control at that point instead, keeping the whole app usable.
   */
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      // Only real clicks: forwarded ones are re-dispatched and must not loop.
      if (!event.isTrusted) return;
      if (!wipeRef.current && !pendingRef.current) return;
      const target = interactiveAt(event.clientX, event.clientY);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      target.click();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  const label = mounted && theme === "light" ? "Switch to dark theme" : "Switch to light theme";
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`theme-toggle inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-surface-soft text-cream/75 transition hover:border-[#FF7A1F]/60 hover:text-[#FF7A1F] active:scale-95 ${
        compact ? "h-9 w-9" : "h-10 w-10"
      } ${className}`}
    >
      {mounted && theme === "light" ? <MoonIcon /> : <SunIcon />}
    </button>
  );
}
