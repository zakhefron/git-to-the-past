"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { buildTimeline, createSettings } from "@/engine/animation/timeline";
import { WrappedRenderer } from "@/engine/rendering/renderer";
import { ensureFontsReady, loadAvatar, disposeAvatar } from "@/engine/rendering/avatar";
import type { RendererAssets } from "@/engine/rendering/types";
import { SoundtrackPlayer } from "@/engine/audio/soundtrack";
import { useWrappedData } from "@/hooks/useWrappedData";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ArrowUpRight, YearMark } from "@/components/Brand";
import { GitGraphLoader } from "@/components/GitGraphLoader";
import { describeError } from "@/lib/errors";
import { currentYear, normalizeYear } from "@/types/wrapped";

type AudioState = "idle" | "loading" | "ready" | "blocked" | "unavailable";

function PlayIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M7 4.8v14.4L19.2 12 7 4.8Z" />
    </svg>
  );
}
function PauseIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}
function RestartIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M4 12a8 8 0 1 0 2.6-5.9" />
      <path d="M4 4.5V9h4.5" />
    </svg>
  );
}
function VolumeIcon({ muted, className = "h-4 w-4" }: { muted?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" fill="currentColor" stroke="none" />
      {muted ? (
        <path d="m16 9.5 5 5m0-5-5 5" />
      ) : (
        <>
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
          <path d="M18 6.5a7.6 7.6 0 0 1 0 11" />
        </>
      )}
    </svg>
  );
}

/**
 * Bare 9:16 player for `/embed/<user>`. Autoplays muted (so it behaves in
 * social feeds and iframes), taps toggle pause, and the sound button turns the
 * score on. One corner watermark links back to the full story.
 */
export function EmbedExperience({
  username: rawUsername,
  year,
  autoplay = true,
}: {
  username: string;
  year?: number;
  autoplay?: boolean;
}) {
  const username = useMemo(() => {
    try {
      return decodeURIComponent(rawUsername);
    } catch {
      return rawUsername;
    }
  }, [rawUsername]);
  const safeYear = normalizeYear(year ?? currentYear());
  const reduced = useReducedMotion();
  const { data, status, error } = useWrappedData(username, safeYear);
  const settings = useMemo(() => createSettings(), []);
  const timeline = useMemo(() => buildTimeline(settings.scenes), [settings.scenes]);
  const duration = timeline.duration;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WrappedRenderer | null>(null);
  const playerRef = useRef<SoundtrackPlayer | null>(null);
  const assetsRef = useRef<RendererAssets | null>(null);
  const rafRef = useRef(0);
  const timeRef = useRef(0);
  const anchorRef = useRef({ perf: 0, time: 0 });
  const lastUiRef = useRef(0);
  const playTokenRef = useRef(0);
  const playingRef = useRef(false);
  const endedRef = useRef(false);
  const mutedRef = useRef(true);
  const audioReadyRef = useRef(false);
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(true);
  const [audioState, setAudioState] = useState<AudioState>("idle");
  const [canvasReady, setCanvasReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    const player = new SoundtrackPlayer();
    playerRef.current = player;
    return () => {
      player.dispose();
      playerRef.current = null;
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const stopClock = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  const finish = useCallback(() => {
    stopClock();
    playTokenRef.current++;
    playingRef.current = false;
    setPlaying(false);
    endedRef.current = true;
    setEnded(true);
    timeRef.current = duration;
    setCurrentTime(duration);
    rendererRef.current?.drawAt(duration);
    playerRef.current?.pause();
  }, [duration, stopClock]);

  const tick = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const now = performance.now();
    const t = anchorRef.current.time + (now - anchorRef.current.perf) / 1000;
    if (t >= duration) {
      finish();
      return;
    }
    timeRef.current = t;
    renderer.drawAt(t);
    if (now - lastUiRef.current > 100) {
      lastUiRef.current = now;
      setCurrentTime(t);
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [duration, finish]);

  const startPlayback = useCallback(
    async (from: number) => {
      const renderer = rendererRef.current;
      const player = playerRef.current;
      if (!renderer) return;
      let t = Math.max(0, Math.min(duration - 0.01, from));
      if (!Number.isFinite(t)) t = 0;
      if (t >= duration - 0.05) t = 0;
      cancelAnimationFrame(rafRef.current);
      player?.stop();
      const token = ++playTokenRef.current;
      endedRef.current = false;
      setEnded(false);
      playingRef.current = true;
      setPlaying(true);
      timeRef.current = t;
      setCurrentTime(t);
      anchorRef.current = { perf: performance.now(), time: t };
      renderer.drawAt(t);
      lastUiRef.current = 0;
      rafRef.current = requestAnimationFrame(tick);

      if (mutedRef.current || settings.soundtrack === "none" || !player) return;
      try {
        if (!audioReadyRef.current) {
          setAudioState("loading");
          const buffer = await player.load(settings.soundtrack, duration);
          if (token !== playTokenRef.current) return;
          audioReadyRef.current = Boolean(buffer);
          if (!buffer) {
            setAudioState("unavailable");
            return;
          }
        }
        if (token !== playTokenRef.current) return;
        const live = anchorRef.current.time + (performance.now() - anchorRef.current.perf) / 1000;
        player.setVolume(1);
        const ok = await player.play(Math.min(Math.max(0, live), duration - 0.02), 1);
        if (token !== playTokenRef.current) return;
        setAudioState(ok ? "ready" : "blocked");
      } catch {
        if (token === playTokenRef.current) setAudioState("unavailable");
      }
    },
    [duration, settings.soundtrack, tick],
  );

  // Build renderer + assets whenever the story data lands.
  useEffect(() => {
    if (!data) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    cancelAnimationFrame(rafRef.current);
    playTokenRef.current++;
    playerRef.current?.stop();
    playingRef.current = false;
    setPlaying(false);
    endedRef.current = false;
    setEnded(false);
    timeRef.current = 0;
    setCurrentTime(0);
    audioReadyRef.current = false;
    setAudioState("idle");
    setCanvasReady(false);

    const previousAssets = assetsRef.current;
    if (previousAssets) {
      assetsRef.current = null;
      disposeAvatar(previousAssets);
    }

    (async () => {
      await ensureFontsReady();
      if (cancelled) return;
      try {
        rendererRef.current?.dispose();
        rendererRef.current = new WrappedRenderer({
          target: canvas,
          data,
          theme: "wrapped",
          aspect: "portrait",
          scenes: settings.scenes,
          assets: { avatar: null, ready: true },
          resolutionScale: 0.64,
        });
        const opening = timeline.segments[0];
        const poster = opening ? Math.min(opening.duration * 0.58, 2.6) : 0;
        rendererRef.current.drawAt(poster);
        if (cancelled) return;
        setCanvasReady(true);

        void loadAvatar(data.profile.avatarUrl).then((next) => {
          if (cancelled) {
            disposeAvatar(next);
            return;
          }
          assetsRef.current = next;
          rendererRef.current?.setAssets(next);
          if (!playingRef.current) {
            rendererRef.current?.drawAt(timeRef.current > 0.05 ? timeRef.current : poster);
          }
        });

        if (autoplay && !reducedRef.current) void startPlayback(0);
      } catch (err) {
        console.error(err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [data, settings.scenes, timeline, autoplay, startPlayback]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      rendererRef.current?.dispose();
      rendererRef.current = null;
      disposeAvatar(assetsRef.current);
      assetsRef.current = null;
    };
  }, []);

  const pause = useCallback(() => {
    stopClock();
    playTokenRef.current++;
    if (playingRef.current) {
      const now = performance.now();
      const t = Math.min(duration, anchorRef.current.time + (now - anchorRef.current.perf) / 1000);
      timeRef.current = t;
      setCurrentTime(t);
    }
    playingRef.current = false;
    setPlaying(false);
    playerRef.current?.pause();
  }, [duration, stopClock]);

  const togglePlay = useCallback(() => {
    if (playingRef.current) {
      pause();
      return;
    }
    if (endedRef.current || timeRef.current >= duration - 0.05) void startPlayback(0);
    else void startPlayback(timeRef.current);
  }, [duration, pause, startPlayback]);

  const toggleSound = useCallback(async () => {
    const player = playerRef.current;
    const enable = mutedRef.current || audioState === "blocked";
    if (!enable) {
      mutedRef.current = true;
      setMuted(true);
      player?.setVolume(0);
      return;
    }
    mutedRef.current = false;
    setMuted(false);
    if (!player || settings.soundtrack === "none") return;
    try {
      if (!audioReadyRef.current) {
        setAudioState("loading");
        const buffer = await player.load(settings.soundtrack, duration);
        audioReadyRef.current = Boolean(buffer);
        if (!buffer) {
          setAudioState("unavailable");
          return;
        }
      }
      if (!playingRef.current) {
        setAudioState("idle");
        return;
      }
      const token = playTokenRef.current;
      const live = anchorRef.current.time + (performance.now() - anchorRef.current.perf) / 1000;
      player.setVolume(1);
      const ok = await player.play(Math.min(Math.max(0, live), duration - 0.02), 1);
      if (token === playTokenRef.current) setAudioState(ok ? "ready" : "blocked");
    } catch {
      setAudioState("blocked");
    }
  }, [audioState, duration, settings.soundtrack]);

  if (status === "loading" && !data) {
    return (
      <main className="on-video relative grid h-dvh w-full place-items-center overflow-hidden bg-[#04050d] px-5 text-cream">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="aurora absolute inset-0 opacity-80" />
          <div className="stars absolute inset-0 opacity-60" />
        </div>
        <div className="relative flex w-full max-w-[16rem] flex-col items-center">
          <GitGraphLoader label={`Opening @${username}`} detail={`${safeYear} · reading public GitHub signals`} />
        </div>
      </main>
    );
  }

  if (status === "error" || !data) {
    const info = describeError(error);
    return (
      <main className="on-video relative grid h-dvh w-full place-items-center overflow-hidden bg-[#04050d] px-5 text-center text-cream">
        <div className="relative">
          <span className="chip chip-coral">Couldn&apos;t load @{username}</span>
          <p className="mt-4 font-[family-name:var(--font-display)] text-[1.25rem] font-extrabold leading-tight tracking-[-0.03em]">
            {info.title}
          </p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-cream/60">{info.body}</p>
          <Link href={`/wrapped/${encodeURIComponent(username)}?year=${safeYear}`} className="b-btn b-btn-acid mt-5 h-10 px-4 text-[10.5px]">
            Open full story
          </Link>
        </div>
      </main>
    );
  }

  const soundOff = muted || audioState === "blocked" || audioState === "unavailable";
  const fullStoryHref = data.isDemo
    ? `/wrapped/sample?year=${data.year}`
    : `/wrapped/${encodeURIComponent(data.username)}?year=${data.year}`;

  return (
    <main className="on-video relative grid h-dvh w-full place-items-center overflow-hidden bg-[#04050d] text-cream">
      <div
        className="relative overflow-hidden bg-[#05060f]"
        style={{
          width: "min(100%, calc(100dvh * 9 / 16))",
          height: "min(100dvh, calc(100vw * 16 / 9))",
        }}
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={`@${data.username}'s ${data.year} GitToThePast story`}
        />

        {/* Whole stage toggles play/pause */}
        {!ended && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "Pause story" : "Play story"}
            className="absolute inset-0 z-10 h-full w-full cursor-pointer focus-visible:outline-none"
          />
        )}

        {/* Way back to the full story — revealed on hover/focus so it never doubles the in-video watermark */}
        <Link
          href={fullStoryHref}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={`Open @${data.username}'s full ${data.year} GitToThePast story`}
          className="absolute left-3 top-3 z-20 hidden items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-2.5 py-1.5 font-[family-name:var(--font-display)] text-[9.5px] font-extrabold uppercase tracking-[-0.01em] text-cream opacity-0 backdrop-blur-md transition hover:bg-black/80 hover:opacity-100 focus-visible:opacity-100 sm:inline-flex"
        >
          <YearMark className="h-4 w-4" glyphClassName="h-2.5 w-2.5" />
          Open full story
          <ArrowUpRight className="h-3 w-3" />
        </Link>

        {/* Sound toggle */}
        {settings.soundtrack !== "none" && (
          <button
            type="button"
            onClick={() => void toggleSound()}
            aria-label={soundOff ? "Turn sound on" : "Mute sound"}
            aria-pressed={!soundOff}
            className="absolute right-3 top-3 z-20 grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/45 text-cream/90 backdrop-blur-md transition hover:border-[#FF9147]/60 hover:text-[#FF9147]"
          >
            <VolumeIcon muted={soundOff} />
          </button>
        )}

        {/* First-build veil */}
        {!canvasReady && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-[#05060f] px-5">
            <div className="flex w-full max-w-[14rem] flex-col items-center">
              <GitGraphLoader compact tone="dark" label="Rolling your story…" />
            </div>
          </div>
        )}

        {/* Paused badge */}
        {!playing && !ended && canvasReady && (
          <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
            <div className="flex flex-col items-center gap-2.5 rounded-[1.4rem] border border-white/10 bg-black/45 px-5 py-4 text-center backdrop-blur-md">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-lime text-ink shadow-[0_0_40px_-6px_rgba(200,255,77,0.85)]">
                <PlayIcon className="ml-0.5 h-5 w-5" />
              </span>
              <span className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-cream/85">
                {currentTime > 0.05 ? "Paused · tap to resume" : "Tap to play"}
              </span>
            </div>
          </div>
        )}

        {/* Ended overlay */}
        {ended && (
          <div className="absolute inset-0 z-30 flex flex-col justify-end bg-gradient-to-t from-[#03040c] via-[#03040c]/72 to-[#03040c]/5 p-4 text-center">
            <span className="chip chip-lime mx-auto">That&apos;s a wrap · {data.year}</span>
            <p className="mx-auto mt-3 w-full font-[family-name:var(--font-display)] text-[clamp(1.2rem,4.2vw,1.75rem)] font-extrabold uppercase leading-[0.95] tracking-[-0.03em] text-cream">
              That&apos;s a wrap,
              <br />
              <span className="[overflow-wrap:anywhere]">@{data.username}.</span>
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button type="button" onClick={() => void startPlayback(0)} className="b-btn b-btn-acid h-11 w-full text-[11px]">
                <RestartIcon /> Replay story
              </button>
              <Link href={fullStoryHref} target="_blank" rel="noreferrer noopener" className="b-btn b-btn-cream h-11 w-full text-[11px]">
                Open full story &amp; download
              </Link>
            </div>
          </div>
        )}

        {/* Chapter progress rails */}
        <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-20 flex gap-1" aria-hidden="true">
          {timeline.segments.map((seg) => {
            const fill = Math.max(0, Math.min(1, (currentTime - seg.start) / Math.max(0.001, seg.duration)));
            return (
              <span key={seg.sceneId} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
                <span className="block h-full rounded-full bg-white transition-[width] duration-150 ease-linear" style={{ width: `${fill * 100}%` }} />
              </span>
            );
          })}
        </div>
      </div>
    </main>
  );
}
