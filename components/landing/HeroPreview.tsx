"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SceneId } from "@/types/wrapped";
import { SCENE_MAP, SCENE_ORDER } from "@/engine/scenes";
import { createSettings } from "@/engine/animation/timeline";
import { THEME_MAP } from "@/themes";
import { WrappedRenderer } from "@/engine/rendering/renderer";
import { ensureFontsReady } from "@/engine/rendering/avatar";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { YearGlyph } from "@/components/Brand";
import { GitGraphLoader } from "@/components/GitGraphLoader";

interface Shot {
  scene: SceneId;
  localTime: number;
  duration: number;
}

const SHOT_MS = 2400;

function buildShots(): Shot[] {
  const scenes = createSettings().scenes;
  const baseTimes: Record<SceneId, number> = {
    opening: 2.9,
    journey: 2.6,
    dna: 2.5,
    projects: 2.2,
    impact: 2.75,
    personality: 2.9,
  };
  return SCENE_ORDER.map((scene) => {
    const setting = scenes.find((s) => s.id === scene);
    const duration = setting?.duration ?? SCENE_MAP[scene].defaultDuration;
    const maxT = Math.max(0.3, duration - 0.35);
    return { scene, localTime: Math.min(baseTimes[scene], maxT), duration };
  });
}

/**
 * A live, silent sample film rendered by the real WrappedRenderer on a canvas.
 * It walks through every chapter in the single GitToThePast "Wrapped Rewind" look
 * using the fictional @sample profile — no video file is shipped or downloaded.
 */
export function HeroPreview() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduced = useReducedMotion();
  const shots = useMemo(buildShots, []);
  const [shotIndex, setShotIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const theme = THEME_MAP.wrapped;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let raf = 0;
    let visible = true;
    let renderer: WrappedRenderer | null = null;
    let io: IntersectionObserver | null = null;
    let startTime = 0;

    const boot = async () => {
      await ensureFontsReady();
      if (disposed) return;
      const settings = createSettings();
      const { getDemoData } = await import("@/lib/client-cache");
      if (disposed) return;
      try {
        renderer = new WrappedRenderer({
          target: canvas,
          data: getDemoData(),
          theme: "wrapped",
          aspect: "portrait",
          scenes: settings.scenes,
          assets: { avatar: null, ready: true },
          resolutionScale: 0.56,
        });
      } catch {
        return;
      }
      setReady(true);

      if (reduced) {
        const last = shots[shots.length - 1];
        renderer.drawScene(last.scene, last.localTime, last.duration);
        setShotIndex(shots.length - 1);
        return;
      }

      io = new IntersectionObserver((entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      });
      io.observe(canvas);

      startTime = performance.now() - 7300;
      let currentShot = -1;
      let lastDraw = 0;

      const loop = (now: number) => {
        if (disposed || !renderer) return;
        if (visible) {
          const elapsed = Math.max(0, now - startTime);
          const idx = Math.floor(elapsed / SHOT_MS) % shots.length;
          const within = (elapsed % SHOT_MS) / 1000;
          if (idx !== currentShot) {
            currentShot = idx;
            setShotIndex(idx);
          }
          if (now - lastDraw >= 32) {
            lastDraw = now;
            const shot = shots[idx] ?? shots[0];
            const local = Math.min(shot.duration - 0.1, shot.localTime + within * 0.28);
            renderer.drawScene(shot.scene, local, shot.duration);
          }
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    };

    void boot();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io?.disconnect();
      renderer?.dispose();
    };
  }, [reduced, shots]);

  const shot = shots[shotIndex] ?? shots[0];
  const meta = SCENE_MAP[shot.scene];
  const chapterIdx = SCENE_ORDER.indexOf(shot.scene);

  return (
    <div className="relative mx-auto w-full max-w-[336px]">
      {/* Halo behind the phone */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[104%] w-[112%] -translate-x-1/2 -translate-y-1/2 rounded-[3.4rem] bg-[radial-gradient(closest-side,rgba(108,99,255,0.5),rgba(108,99,255,0))] blur-2xl"
      />

      <div className="anim-floaty relative rounded-[2.5rem] border border-line bg-gradient-to-b from-surface to-surface-soft p-2 shadow-[var(--glass-strong-shadow)] backdrop-blur-xl">
        <div className="on-video relative overflow-hidden rounded-[2.05rem] border border-line bg-[#05060f]">
          {/* Top chrome */}
          <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3.5">
            <span className="inline-flex items-center gap-2 font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-cream/80">
              <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-lime shadow-[0_0_10px_2px_rgba(200,255,77,0.7)]" />
              Live render
            </span>
            <span className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-cream/45">
              {String(meta.index).padStart(2, "0")}/{String(SCENE_ORDER.length).padStart(2, "0")} · {meta.shortTitle}
            </span>
          </div>

          {/* Real rendered canvas */}
          <div className="relative aspect-[9/16] w-full overflow-hidden bg-[#05060f]">
            <canvas
              ref={canvasRef}
              className="absolute inset-0 h-full w-full"
              aria-label={`Live sample preview: ${meta.title} in the ${theme.name} look`}
            />
            {!ready && (
              <div className="absolute inset-0 grid place-items-center bg-[#05060f] px-6">
                <GitGraphLoader compact tone="dark" label="Rendering live…" />
              </div>
            )}
            {/* Soft inner ring */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[1.7rem] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" />
          </div>

          {/* Story progress + look name */}
          <div className="flex items-center gap-3 px-4 pb-3.5 pt-2.5">
            <div className="flex flex-1 items-center gap-1">
              {SCENE_ORDER.map((id, i) => (
                <span key={id} className="h-1 flex-1 overflow-hidden rounded-full bg-cream/15">
                  <span
                    className="block h-full rounded-full transition-all duration-500"
                    style={{
                      width: i <= chapterIdx ? "100%" : "0%",
                      background: i === chapterIdx ? theme.colors.accent : "rgba(255,246,233,0.72)",
                    }}
                  />
                </span>
              ))}
            </div>
            <span className="ml-1 inline-flex shrink-0 items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-cream/75">
              <span className="grid h-4 w-4 place-items-center rounded-[5px] bg-[#262A33] ring-1 ring-white/15">
                <YearGlyph className="h-2.5 w-2.5" />
              </span>
              {theme.name}
            </span>
          </div>
        </div>

        {/* Under-frame caption */}
        <div className="flex items-center justify-between gap-3 px-3 pb-2 pt-3">
          <div className="min-w-0">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-cream/40">
              @sample · fictional demo profile
            </p>
            <p className="mt-1 truncate font-[family-name:var(--font-display)] text-[1.05rem] font-bold leading-none tracking-[-0.03em] text-cream">
              {meta.title}
            </p>
          </div>
          <div className="ml-2 flex shrink-0 items-end gap-1" aria-hidden="true">
            {theme.swatch.map((c, i) => (
              <span
                key={c}
                className="h-5 w-1.5 rounded-full transition-transform duration-500"
                style={{
                  background: c,
                  transform: i === chapterIdx % 3 ? "translateY(-3px)" : "none",
                  boxShadow: `0 0 12px ${c}`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Floating chips */}
      <div className="on-video absolute -left-4 top-16 hidden items-center gap-2 rounded-2xl border border-cream/15 bg-[#0e1228]/90 px-3 py-2 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:flex lg:-left-12">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-lime/15 font-mono text-[11px] font-extrabold text-lime">30</span>
        <div className="leading-tight">
          <p className="font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-cream/85">fps canvas</p>
          <p className="font-mono text-[8.5px] uppercase tracking-[0.08em] text-cream/40">1080 × 1920 master</p>
        </div>
      </div>
      <div className="on-video absolute -right-4 top-[57%] hidden items-center gap-2 rounded-2xl border border-cream/15 bg-[#0e1228]/90 px-3 py-2 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:flex lg:-right-12">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-coral/15 text-coral">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M12 3v18M7 8v8M17 8v8M3 11v2M21 11v2" strokeLinecap="round" />
          </svg>
        </span>
        <div className="leading-tight">
          <p className="font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-cream/85">Original score</p>
          <p className="font-mono text-[8.5px] uppercase tracking-[0.08em] text-cream/40">Synthesized in-browser</p>
        </div>
      </div>
    </div>
  );
}
