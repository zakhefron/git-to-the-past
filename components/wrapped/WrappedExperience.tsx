"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ASPECTS, buildTimeline, createSettings, findSegmentAt } from "@/engine/animation/timeline";
import { currentYear, normalizeYear, type SoundtrackId, type TimelineSegment } from "@/types/wrapped";
import { SCENE_MAP } from "@/engine/scenes";
import { getScreen, getTheme } from "@/themes";
import { WrappedRenderer } from "@/engine/rendering/renderer";
import { ensureFontsReady, loadAvatar, disposeAvatar } from "@/engine/rendering/avatar";
import type { RendererAssets } from "@/engine/rendering/types";
import { SoundtrackPlayer } from "@/engine/audio/soundtrack";
import { SOUNDTRACKS } from "@/engine/settings";
import { useWrappedData } from "@/hooks/useWrappedData";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { Brand, YearGlyph } from "@/components/Brand";
import { DownloadPanel } from "./DownloadPanel";
import { GitGraphLoader } from "@/components/GitGraphLoader";
import { describeError } from "@/lib/errors";
import { formatSeconds } from "@/lib/format";

/** Canvas backing resolution relative to the 1080×1920 master. */
const PREVIEW_SCALE = 0.8;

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
function FullscreenIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
    </svg>
  );
}
function DownloadIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M12 3v12m0 0 5-5m-5 5-5-5M4 20h16" />
    </svg>
  );
}
function MusicIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}
function CloseIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true" className={className}>
      <path d="M5 5l14 14M19 5 5 19" />
    </svg>
  );
}
function ChevronLeftIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m14.5 5-7 7 7 7" />
    </svg>
  );
}
function ChevronRightIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m9.5 5 7 7-7 7" />
    </svg>
  );
}

function chapterIndexAt(segments: TimelineSegment[], t: number): number {
  for (let i = segments.length - 1; i >= 0; i--) {
    if (t >= segments[i].start - 0.001) return i;
  }
  return 0;
}

const TOP_BTN =
  "grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/12 bg-white/[0.06] text-cream/85 backdrop-blur-md transition-all duration-200 hover:border-lime/45 hover:bg-lime/10 hover:text-lime active:scale-95";

/**
 * Full-viewport story player. Entering a username lands here directly: the
 * six-chapter GitToThePast film autoplays edge to edge (like a social story),
 * tap the sides or swipe to skip chapters, tap the middle to pause, and the
 * download sheet renders the real MP4/WebM on device.
 */
export function WrappedExperience({ username: rawUsername, year }: { username: string; year?: number }) {
  const safeYear = normalizeYear(year ?? currentYear());
  const username = useMemo(() => {
    try {
      return decodeURIComponent(rawUsername);
    } catch {
      return rawUsername;
    }
  }, [rawUsername]);
  const reduced = useReducedMotion();
  const { data, status, error, progress, source, reload } = useWrappedData(username, safeYear);
  const settings = useMemo(() => createSettings(), []);
  const timeline = useMemo(() => buildTimeline(settings.scenes), [settings.scenes]);
  const duration = timeline.duration;
  const aspect = ASPECTS[settings.aspect];
  const theme = getTheme(settings.theme);

  const rootRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WrappedRenderer | null>(null);
  const playerRef = useRef<SoundtrackPlayer | null>(null);
  const assetsRef = useRef<RendererAssets | null>(null);
  const rafRef = useRef(0);
  const timeRef = useRef(0);
  const anchorRef = useRef({ perf: 0, time: 0 });
  const playTokenRef = useRef(0);
  const playingRef = useRef(false);
  const endedRef = useRef(false);
  const mutedRef = useRef(false);
  const volumeRef = useRef(settings.volume);
  const audioReadyRef = useRef(false);
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const downloadOpenRef = useRef(false);
  const startPlaybackRef = useRef<(from: number) => void>(() => {});
  const currentTrackRef = useRef(settings.soundtrack);
  const loadedTrackRef = useRef(settings.soundtrack);
  const seekInputRef = useRef<HTMLInputElement | null>(null);
  const currentChapterRef = useRef(-1);
  const [musicOpen, setMusicOpen] = useState(false);
  const [track, setTrack] = useState(settings.soundtrack);
  const downloadBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeDownloadBtnRef = useRef<HTMLButtonElement | null>(null);
  const replayBtnRef = useRef<HTMLButtonElement | null>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(0);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [muted, setMuted] = useState(false);
  const [audioState, setAudioState] = useState<AudioState>("idle");
  const [ended, setEnded] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  downloadOpenRef.current = downloadOpen;

  // Soundtrack player lifecycle.
  useEffect(() => {
    const player = new SoundtrackPlayer();
    playerRef.current = player;
    return () => {
      player.dispose();
      playerRef.current = null;
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Build renderer + assets whenever the loaded story data changes, then autoplay.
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
          theme: settings.theme,
          aspect: settings.aspect,
          scenes: settings.scenes,
          transition: timeline.transition,
          assets: { avatar: null, ready: true },
          resolutionScale: PREVIEW_SCALE,
        });
        const opening = timeline.segments[0];
        const poster = opening ? Math.min(opening.duration * 0.58, 2.6) : 0;
        rendererRef.current.drawAt(poster);
        if (cancelled) return;

        // Compose the score while the loader is still up: the video only starts
        // once the music is ready, so picture and sound roll together.
        const trackAtPrime = currentTrackRef.current;
        if (trackAtPrime !== "none" && playerRef.current) {
          setAudioState("loading");
          try {
            const buffer = await playerRef.current.load(trackAtPrime, duration);
            if (cancelled) return;
            if (buffer && currentTrackRef.current === trackAtPrime) {
              audioReadyRef.current = true;
              loadedTrackRef.current = trackAtPrime;
              setAudioState("idle");
            }
          } catch {
            if (!cancelled) setAudioState("unavailable");
          }
        }
        if (cancelled) return;
        setCanvasReady(true);

        // The avatar is a nice-to-have; never block the story on its network fetch.
        void loadAvatar(data.profile.avatarUrl).then((next) => {
          if (cancelled) {
            disposeAvatar(next);
            return;
          }
          assetsRef.current = next;
          rendererRef.current?.setAssets(next);
          if (next.avatar && !playingRef.current) {
            rendererRef.current?.drawAt(timeRef.current > 0.05 ? timeRef.current : poster);
          }
        });

        // Reduced-motion visitors get the poster and an explicit play tap.
        if (reducedRef.current) return;

        // Stories just start — the picture rolls immediately and the synthesized
        // score joins at the live frame as soon as it is ready (or on a tap if
        // the browser's autoplay policy blocks sound). A #download deep link
        // opens the sheet and waits for a tap.
        if (!downloadOpenRef.current) startPlaybackRef.current(0);
      } catch (err) {
        console.error(err);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, settings.theme, settings.aspect, settings.scenes, settings.soundtrack, timeline, duration]);

  // Dispose renderer + decoded avatar on unmount.
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      rendererRef.current?.dispose();
      rendererRef.current = null;
      disposeAvatar(assetsRef.current);
      assetsRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Deep links such as /wrapped/<user>#download open straight to the download sheet.
  useEffect(() => {
    if (!data || typeof window === "undefined") return;
    if (window.location.hash === "#download") setDownloadOpen(true);
  }, [data]);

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
    // Keep the uncontrolled range thumb moving without a React state write on
    // every frame. Only refresh `currentTime` state when the chapter changes so
    // the chapter label + ARIA text update, avoiding a 90ms full-player rerender.
    const seekInput = seekInputRef.current;
    if (seekInput) seekInput.value = String(t);
    const idx = chapterIndexAt(timeline.segments, t);
    if (idx !== currentChapterRef.current) {
      currentChapterRef.current = idx;
      setCurrentTime(t);
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [duration, finish]);

  const startPlayback = useCallback(
    async (from: number) => {
      const renderer = rendererRef.current;
      const player = playerRef.current;
      if (!renderer || !data) return;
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
      rafRef.current = requestAnimationFrame(tick);

      // Best-effort audio. Autoplay policies can block the very first attempt;
      // any later tap retries from the live clock position.
      const trackId = currentTrackRef.current;
      if (trackId === "none" || !player) return;
      try {
        if (!audioReadyRef.current || loadedTrackRef.current !== trackId) {
          setAudioState("loading");
          const buffer = await player.load(trackId, duration);
          if (token !== playTokenRef.current) return;
          audioReadyRef.current = Boolean(buffer);
          loadedTrackRef.current = trackId;
          if (!buffer) {
            setAudioState("unavailable");
            return;
          }
        }
        if (token !== playTokenRef.current) return;
        const level = mutedRef.current ? 0 : volumeRef.current;
        player.setVolume(level);
        const live = anchorRef.current.time + (performance.now() - anchorRef.current.perf) / 1000;
        const ok = await player.play(Math.min(Math.max(0, live), duration - 0.02), level);
        if (token !== playTokenRef.current) return;
        if (ok) setAudioState("ready");
        else setAudioState("blocked");
      } catch {
        if (token === playTokenRef.current) setAudioState("unavailable");
      }
    },
    [data, duration, tick],
  );
  startPlaybackRef.current = (from: number) => {
    void startPlayback(from);
  };

  const pausePlayback = useCallback(() => {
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

  /** Non-disruptive jump: redraws at `t` without stopping the clock or touching
   *  `playing` state. Chapter taps leave the running score untouched. */
  const jumpTo = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(duration, t));
      const renderer = rendererRef.current;
      const now = performance.now();
      timeRef.current = clamped;
      anchorRef.current = { perf: now, time: clamped };
      renderer?.drawAt(clamped);
      setCurrentTime(clamped);
      const seekInput = seekInputRef.current;
      if (seekInput) seekInput.value = String(clamped);
      // Jumping back before the end revives a finished story without restarting.
      if (endedRef.current && clamped < duration - 0.05) {
        endedRef.current = false;
        setEnded(false);
      }
    },
    [duration],
  );

  const togglePlay = useCallback(() => {
    if (playingRef.current) {
      pausePlayback();
      return;
    }
    if (endedRef.current || timeRef.current >= duration - 0.05) void startPlayback(0);
    else void startPlayback(timeRef.current);
  }, [duration, pausePlayback, startPlayback]);

  const restart = useCallback(() => {
    void startPlayback(0);
  }, [startPlayback]);

  /** Called only from a user gesture: retries the score at the live frame. */
  const kickAudio = useCallback(async () => {
    const player = playerRef.current;
    const trackId = currentTrackRef.current;
    if (!player || trackId === "none" || mutedRef.current || !playingRef.current) return;
    try {
      if (!audioReadyRef.current || loadedTrackRef.current !== trackId) {
        const buffer = await player.load(trackId, duration);
        audioReadyRef.current = Boolean(buffer);
        loadedTrackRef.current = trackId;
        if (!buffer) {
          setAudioState("unavailable");
          return;
        }
      }
      const live = anchorRef.current.time + (performance.now() - anchorRef.current.perf) / 1000;
      const ok = await player.play(Math.min(Math.max(0, live), duration - 0.02), volumeRef.current);
      setAudioState(ok ? "ready" : "blocked");
    } catch {
      setAudioState("blocked");
    }
  }, [duration]);

  const toggleMute = useCallback(() => {
    // First gesture while sound is blocked enables it rather than muting.
    if (!mutedRef.current && audioState === "blocked") {
      if (playingRef.current) void kickAudio();
      return;
    }
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    playerRef.current?.setVolume(next ? 0 : volumeRef.current);
    if (next) {
      if (audioState === "blocked") setAudioState("idle");
    } else if (playingRef.current) {
      void kickAudio();
    }
  }, [audioState, kickAudio]);

  /** Switch the score mid-playback: load the new buffer and join at the live
   *  offset without stopping the video clock or touching `playing` state. */
  const switchTrack = useCallback(
    async (id: SoundtrackId) => {
      const player = playerRef.current;
      const previous = currentTrackRef.current;
      if (id === previous) return;
      currentTrackRef.current = id;
      setTrack(id);
      // Silence the outgoing score right away so the change feels immediate,
      // then join the new one at the live video offset.
      player?.pause();

      if (id === "none") {
        audioReadyRef.current = false;
        loadedTrackRef.current = id;
        setAudioState("idle");
        return;
      }
      if (!player) return;
      try {
        setAudioState("loading");
        const buffer = await player.load(id, duration);
        if (id !== currentTrackRef.current) return; // a newer switch raced ahead
        audioReadyRef.current = Boolean(buffer);
        loadedTrackRef.current = id;
        if (!buffer) {
          setAudioState("unavailable");
          return;
        }
        if (!playingRef.current) {
          // Not playing: just have the buffer ready; audio starts on next play.
          setAudioState("ready");
          return;
        }
        const level = mutedRef.current ? 0 : volumeRef.current;
        const live = anchorRef.current.time + (performance.now() - anchorRef.current.perf) / 1000;
        let ok = await player.play(Math.min(Math.max(0, live), duration - 0.02), level);
        if (!ok && playingRef.current && id === currentTrackRef.current) {
          // A heavy first render can stall the audio-context resume race; retry
          // once at the (new) live offset.
          const live2 = anchorRef.current.time + (performance.now() - anchorRef.current.perf) / 1000;
          ok = await player.play(Math.min(Math.max(0, live2), duration - 0.02), level);
        }
        setAudioState(ok ? "ready" : "blocked");
      } catch {
        setAudioState("blocked");
      }
    },
    [duration],
  );

  const toggleFullscreen = useCallback(async () => {
    const el = rootRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await el.requestFullscreen();
    } catch {
      // Fullscreen may be blocked; the story is already full-viewport.
    }
  }, []);

  // ---- Chapter navigation (story taps, swipes, arrows) --------------------
  const goToChapter = useCallback(
    (index: number) => {
      const segs = timeline.segments;
      if (segs.length === 0) return;
      const i = Math.max(0, Math.min(segs.length - 1, index));
      void jumpTo(segs[i].start);
    },
    [jumpTo, timeline.segments],
  );

  const nextChapter = useCallback(() => {
    const segs = timeline.segments;
    if (segs.length === 0) return;
    const i = chapterIndexAt(segs, timeRef.current);
    if (i >= segs.length - 1) {
      finish();
      return;
    }
    goToChapter(i + 1);
  }, [finish, goToChapter, timeline.segments]);

  const prevChapter = useCallback(() => {
    const segs = timeline.segments;
    if (segs.length === 0) return;
    const t = timeRef.current;
    const i = chapterIndexAt(segs, t);
    if (i === 0) {
      void jumpTo(0);
      return;
    }
    // First tap restarts the chapter if we're already inside it; otherwise go back.
    if (t - segs[i].start > 1.2) {
      goToChapter(i);
      return;
    }
    goToChapter(i - 1);
  }, [goToChapter, jumpTo, timeline.segments]);

  // ---- Download sheet -----------------------------------------------------
  const openDownload = useCallback(() => {
    if (playingRef.current) pausePlayback();
    setDownloadOpen(true);
  }, [pausePlayback]);

  const closeDownload = useCallback(() => {
    setDownloadOpen(false);
    if (typeof window !== "undefined" && window.location.hash === "#download") {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    window.setTimeout(() => {
      downloadBtnRef.current?.focus({ preventScroll: true });
    }, 40);
  }, []);

  useEffect(() => {
    if (downloadOpen && playingRef.current) pausePlayback();
  }, [downloadOpen, pausePlayback]);

  useEffect(() => {
    if (!downloadOpen) return;
    const id = window.setTimeout(() => closeDownloadBtnRef.current?.focus({ preventScroll: true }), 60);
    return () => window.clearTimeout(id);
  }, [downloadOpen]);

  useEffect(() => {
    if (ended) {
      const id = window.setTimeout(() => replayBtnRef.current?.focus({ preventScroll: true }), 90);
      return () => window.clearTimeout(id);
    }
  }, [ended]);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      if (e.key === "Escape" && downloadOpenRef.current) {
        e.preventDefault();
        closeDownload();
        return;
      }
      if (downloadOpenRef.current) return;
      const onControl = Boolean(target?.closest("button, a"));
      if (e.code === "Space" || e.key === " ") {
        if (onControl) return;
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        nextChapter();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevChapter();
      } else if (e.key.toLowerCase() === "m") {
        toggleMute();
      } else if (e.key.toLowerCase() === "r") {
        restart();
      } else if (e.key.toLowerCase() === "f") {
        void toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeDownload, nextChapter, prevChapter, restart, toggleFullscreen, toggleMute, togglePlay]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    swipeRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      const start = swipeRef.current;
      swipeRef.current = null;
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        suppressClickRef.current = performance.now();
        if (dx < 0) nextChapter();
        else prevChapter();
      }
    },
    [nextChapter, prevChapter],
  );

  const handleZone = useCallback(
    (action: "prev" | "next" | "center") => {
      if (performance.now() - suppressClickRef.current < 400) return;
      if (action === "prev") prevChapter();
      else if (action === "next") nextChapter();
      else togglePlay();
    },
    [nextChapter, prevChapter, togglePlay],
  );

  // ---------------- Data loading / error screens ----------------
  if (status === "loading" && !data) {
    const clean = `@${username}`;
    return (
      <main className="on-video relative grid min-h-dvh place-items-center overflow-hidden bg-[#04050d] px-6 text-cream">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="aurora absolute inset-0 opacity-80" />
          <div className="stars absolute inset-0 opacity-60" />
        </div>
        <div className="relative w-full max-w-sm text-center">
          <Brand className="justify-center" />
          <div className="glass-strong mt-8 rounded-[2rem] px-6 py-8 sm:px-8">
            <p className="font-mono text-[9.5px] font-bold uppercase tracking-[0.18em] text-[#FF9147]">
              {safeYear} · public GitHub signals
            </p>
            <p className="mt-3 font-[family-name:var(--font-display)] text-[1.45rem] font-extrabold leading-[1.05] tracking-[-0.03em] text-cream">
              Opening {clean}&apos;s story
            </p>
            <p className="mt-2.5 text-[13px] leading-relaxed text-cream/55">
              Reading public repos, languages and contributions straight from GitHub to this tab.
            </p>
            <div className="mt-6">
              <GitGraphLoader
                label={progress?.step ?? "Fetching commits"}
                detail={progress?.detail}
                progress={progress ? Math.max(0.04, progress.progress) : undefined}
              />
            </div>
          </div>
          <p className="mt-5 font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-cream/35">
            No server of ours in the middle
          </p>
        </div>
      </main>
    );
  }

  if (status === "error" || !data) {
    const info = describeError(error);
    return (
      <main className="on-video relative grid min-h-dvh place-items-center overflow-hidden bg-[#04050d] px-6 py-16 text-cream">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="aurora absolute inset-0 opacity-70" />
          <div className="stars absolute inset-0 opacity-50" />
        </div>
        <div className="glass-strong relative w-full max-w-lg rounded-[2rem] p-8 text-center">
          <Brand className="justify-center" />
          <span className="chip chip-coral mt-7">Couldn&apos;t load @{username}</span>
          <h1 className="mt-4 font-[family-name:var(--font-display)] text-[1.7rem] font-extrabold leading-[1.05] tracking-[-0.03em] text-cream">
            {info.title}
          </h1>
          <p className="mt-3 text-[14.5px] leading-relaxed text-cream/65">{info.body}</p>
          {info.hint && <p className="mt-2.5 text-[13px] leading-relaxed text-cream/45">{info.hint}</p>}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
            <button type="button" onClick={() => reload(true)} className="b-btn b-btn-acid">
              Try again
            </button>
            <Link href={`/analyze/${encodeURIComponent(username)}?year=${safeYear}`} className="b-btn">
              Open analyzer
            </Link>
            <Link href="/" className="b-btn">
              Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ---------------- Story player ----------------
  const currentSeg = findSegmentAt(timeline, currentTime);
  const currentSceneId = currentSeg?.sceneId ?? timeline.segments[0]?.sceneId ?? "opening";
  const currentMeta = SCENE_MAP[currentSceneId];
  const sheet = getScreen(theme, currentSceneId);
  const chapterNo = Math.max(1, timeline.segments.findIndex((s) => s.sceneId === currentSceneId) + 1);
  const soundOff = muted || audioState === "blocked" || audioState === "unavailable";
  const showPausedBadge = !playing && !ended && canvasReady;

  const hint = ended
    ? "Story complete"
    : !playing
      ? "Paused · tap the middle to resume"
      : audioState === "loading"
        ? "Composing the score…"
        : "Tap sides to skip chapters";

  const soundLabel =
    audioState === "blocked"
      ? "Enable sound"
      : muted
        ? "Unmute"
        : "Mute";

  return (
    <main
      ref={rootRef}
      className="on-video relative h-dvh w-full select-none overflow-hidden bg-[#04050d] text-cream"
      style={
        {
          "--scene-glow": sheet.glow,
          "--scene-accent": sheet.accent,
          "--scene-accent2": sheet.accent2,
        } as React.CSSProperties
      }
    >
      {/* Ambient night backdrop around the story */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div
          className="absolute inset-0 transition-[background] duration-700"
          style={{
            background: `radial-gradient(70% 52% at 50% 40%, ${sheet.glow}59 0%, transparent 72%), radial-gradient(46% 42% at 12% 92%, ${sheet.accent}26 0%, transparent 72%), radial-gradient(46% 42% at 92% 8%, ${sheet.accent2}26 0%, transparent 72%), #04050d`,
          }}
        />
        <div className="grid-dark absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_50%,black,transparent_88%)]" />
        <div className="stars absolute inset-0 opacity-60" />
      </div>

      <div className="relative z-10 mx-auto flex h-full w-full max-w-[560px] flex-col sm:py-2">
        {/* ---------------- Top bar ---------------- */}
        <header className="flex h-14 shrink-0 items-center gap-2.5 px-3 sm:px-4">
          <div className="relative shrink-0">
            {data.profile.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.profile.avatarUrl}
                alt=""
                className="h-9 w-9 rounded-full bg-white/10 object-cover ring-2 ring-white/15"
              />
            ) : (
              <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 font-[family-name:var(--font-display)] text-[12px] font-extrabold text-cream ring-2 ring-white/15">
                {data.username.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-[5px] bg-[#262A33] shadow-[0_0_10px_-2px_rgba(0,0,0,0.8),inset_0_0_0_1px_rgba(217,221,228,0.22)]"
            >
              <YearGlyph className="h-2.5 w-2.5" />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-[family-name:var(--font-display)] text-[13px] font-extrabold leading-none tracking-[-0.02em] text-cream">
              @{data.username}
            </p>
            <p className="mt-1.5 truncate font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-cream/50">
              {data.isDemo ? `Sample story · ${data.year}` : `${data.year} story`} · Ch. {String(chapterNo).padStart(2, "0")} {currentMeta?.shortTitle ?? ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {track !== "none" && (
              <button
                type="button"
                onClick={toggleMute}
                aria-label={soundLabel}
                aria-pressed={muted}
                title={soundLabel}
                className={`${TOP_BTN} ${audioState === "blocked" ? "animate-pulse-ring border-lime/50 text-lime" : ""}`}
              >
                <VolumeIcon muted={soundOff} />
              </button>
            )}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMusicOpen((o) => !o)}
                aria-label={track === "none" ? "No score" : `Score: ${track}`}
                aria-haspopup="listbox"
                aria-expanded={musicOpen}
                className={`${TOP_BTN} ${musicOpen ? "border-lime/45 bg-lime/20 text-lime" : ""}`}
              >
                <MusicIcon className="h-4 w-4" />
              </button>
              {musicOpen && (
                <div
                  className="absolute right-0 top-full z-20 mt-2 w-56 rounded-xl border border-white/12 bg-[#0a0d20]/95 p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-md"
                  role="listbox"
                  aria-label="Soundtrack"
                >
                  {SOUNDTRACKS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="option"
                      aria-selected={track === option.id}
                      onClick={() => {
                        void switchTrack(option.id);
                        setMusicOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-mono text-cream/70 transition hover:bg-white/10 hover:text-cream active:bg-white/20"
                    >
                      <span className="w-10 shrink-0 text-[10px] font-bold uppercase tracking-[0.08em] text-cream/40">{option.id === "none" ? "OFF" : option.id.slice(0, 4)}</span>
                      <span className="flex-1 truncate text-[11px]">{option.name}</span>
                      {track === option.id && (
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-lime" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className={TOP_BTN}
            >
              <FullscreenIcon />
            </button>
            <Link href="/" aria-label="Exit story" title="Exit story" className={TOP_BTN}>
              <CloseIcon />
            </Link>
          </div>
        </header>

        {/* ---------------- Story stage ---------------- */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center">
          <div className="flex w-full items-center justify-center gap-3 sm:px-3">
            <button
              type="button"
              onClick={prevChapter}
              aria-label="Previous chapter"
              className="hidden h-11 w-11 shrink-0 place-items-center rounded-full border border-white/12 bg-white/[0.06] text-cream/80 backdrop-blur-md transition hover:border-lime/45 hover:bg-lime/10 hover:text-lime active:scale-95 lg:grid"
            >
              <ChevronLeftIcon />
            </button>

            <div
              className="relative aspect-[9/16] w-[min(100%,calc((100dvh-9rem)*0.5625))] shrink-0 overflow-hidden rounded-[1.25rem] bg-[#05060f] shadow-[0_34px_100px_-26px_rgba(0,0,0,0.95)] ring-1 ring-white/10 sm:rounded-[1.75rem]"
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerCancel={() => {
                swipeRef.current = null;
              }}
            >
              <canvas
                ref={canvasRef}
                className="absolute inset-0 h-full w-full"
                role="img"
                aria-label={`@${data.username}'s ${data.year} GitToThePast story — ${currentMeta?.title ?? "Opening Credits"}`}
              />

              {/* Story tap zones: left = previous chapter, middle = pause/play, right = next chapter */}
              {!ended && (
                <div className="absolute inset-0 z-10 flex">
                  <button
                    type="button"
                    onClick={() => handleZone("prev")}
                    aria-label="Previous chapter"
                    className="h-full w-[27%] cursor-pointer focus-visible:bg-white/10 focus-visible:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleZone("center")}
                    aria-label={playing ? "Pause story" : "Resume story"}
                    className="h-full flex-1 cursor-pointer focus-visible:bg-white/10 focus-visible:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleZone("next")}
                    aria-label="Next chapter"
                    className="h-full w-[27%] cursor-pointer focus-visible:bg-white/10 focus-visible:outline-none"
                  />
                </div>
              )}

              {/* Tap-for-sound chip when the browser blocked autoplay audio */}
              {audioState === "blocked" && !muted && !ended && (
                <button
                  type="button"
                  onClick={() => void kickAudio()}
                  className="absolute left-1/2 top-2 z-30 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-lime/45 bg-black/70 px-3 py-1 font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-lime backdrop-blur-md transition hover:bg-lime hover:text-ink"
                >
                  <VolumeIcon muted className="h-3 w-3" /> Tap for sound
                </button>
              )}

              {/* First-build veil */}
              {!canvasReady && (
                <div className="absolute inset-0 z-20 grid place-items-center bg-[#05060f] px-5">
                  <div className="flex w-full max-w-[15rem] flex-col items-center">
                    <GitGraphLoader compact tone="dark" label="Rolling your story…" detail="Building frames and score on your device" />
                  </div>
                </div>
              )}

              {/* Paused / tap-to-play badge */}
              {showPausedBadge && (
                <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
                  <div className="flex flex-col items-center gap-3 rounded-[1.6rem] border border-white/10 bg-black/40 px-6 py-5 text-center backdrop-blur-md">
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-lime text-ink shadow-[0_0_44px_-6px_rgba(200,255,77,0.85)]">
                      <PlayIcon className="ml-0.5 h-6 w-6" />
                    </span>
                    <span className="font-mono text-[9.5px] font-bold uppercase tracking-[0.18em] text-cream/85">
                      {currentTime > 0.05 ? "Paused · tap to resume" : "Tap to play story"}
                    </span>
                  </div>
                </div>
              )}

              {/* Ended overlay */}
              {ended && (
                <div className="absolute inset-0 z-30 flex flex-col justify-end bg-gradient-to-t from-[#03040c] via-[#03040c]/70 to-[#03040c]/5 p-5 text-center sm:p-6">
                  <span className="chip chip-lime mx-auto">That&apos;s a wrap · {data.year}</span>
                  <p className="mx-auto mt-3 w-full font-[family-name:var(--font-display)] text-[clamp(1.45rem,4.6vw,2rem)] font-extrabold uppercase leading-[0.95] tracking-[-0.03em] text-cream">
                    That&apos;s a wrap,
                    <br />
                    <span className="[overflow-wrap:anywhere]">@{data.username}.</span>
                  </p>
                  <p className="mx-auto mt-2 max-w-[17rem] text-[12.5px] leading-relaxed text-cream/60">
                    {formatSeconds(duration)} · six chapters · five switchable scores.
                  </p>
                  <div className="mt-5 flex flex-col gap-2">
                    <button
                      ref={replayBtnRef}
                      type="button"
                      onClick={restart}
                      className="b-btn b-btn-acid h-11 w-full text-[11.5px]"
                    >
                      <RestartIcon /> Replay story
                    </button>
                    <button
                      type="button"
                      onClick={openDownload}
                      className="b-btn b-btn-cream h-11 w-full text-[11.5px]"
                    >
                      <DownloadIcon /> Download, share or embed
                    </button>
                    <Link href="/" className="b-btn h-10 w-full text-[10.5px]">
                      Make your own story
                    </Link>
                  </div>
                </div>
              )}

              {/* Accessible / scriptable seek control */}
              <input
                ref={seekInputRef}
                type="range"
                min={0}
                max={duration}
                step={0.05}
                defaultValue={0}
                onChange={(e) => {
                  const input = e.target as HTMLInputElement;
                  const v = Number(input.value);
                  if (!Number.isFinite(v)) return;
                  void jumpTo(v);
                }}
                onInput={(e) => {
                  const input = e.target as HTMLInputElement;
                  const v = Number(input.value);
                  if (!Number.isFinite(v)) return;
                  timeRef.current = v;
                  rendererRef.current?.drawAt(v);
                  const seekInput = seekInputRef.current;
                  if (seekInput) seekInput.value = String(v);
                }}
                aria-label="Seek through rewind"
                aria-valuetext={`${formatSeconds(currentTime)} of ${formatSeconds(duration)}`}
                className="sr-only"
              />
            </div>

            <button
              type="button"
              onClick={nextChapter}
              aria-label="Next chapter"
              className="hidden h-11 w-11 shrink-0 place-items-center rounded-full border border-white/12 bg-white/[0.06] text-cream/80 backdrop-blur-md transition hover:border-lime/45 hover:bg-lime/10 hover:text-lime active:scale-95 lg:grid"
            >
              <ChevronRightIcon />
            </button>
          </div>
        </div>

        {/* ---------------- Bottom bar ---------------- */}
        <footer className="flex h-16 shrink-0 items-center gap-2.5 px-3 sm:px-4">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!canvasReady}
            aria-label={playing ? "Pause story" : "Play story"}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/12 bg-white/[0.06] text-cream backdrop-blur-md transition hover:border-lime/45 hover:bg-lime/10 hover:text-lime active:scale-95 disabled:opacity-40"
          >
            {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="ml-0.5 h-4 w-4" />}
          </button>
          <p className="hidden min-w-0 flex-1 truncate font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-cream/45 sm:block">
            {hint}
          </p>
          <span className="flex-1 sm:hidden" />
          <button
            ref={downloadBtnRef}
            type="button"
            onClick={openDownload}
            aria-label="Download video"
            className="b-btn b-btn-acid h-10 shrink-0 !px-4 text-[11px]"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            Download video
          </button>
        </footer>
      </div>

      {/* ---------------- Download sheet ---------------- */}
      {downloadOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Download your GitToThePast story"
          className="fixed inset-0 z-[90] flex items-end justify-center bg-[#02030a]/80 backdrop-blur-md sm:items-center sm:p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeDownload();
          }}
        >
          <div className="relative flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[1.9rem] border border-white/12 bg-[#0a0d20]/95 shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)] sm:rounded-[1.9rem]">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0a0d20] px-4 py-3 sm:px-6">
              <p className="flex min-w-0 items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-cream/55">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime shadow-[0_0_10px_2px_rgba(200,255,77,0.7)]" />
                <span className="truncate">Download · {data.isDemo ? "Sample story" : `@${data.username}`}</span>
              </p>
              <button
                ref={closeDownloadBtnRef}
                type="button"
                onClick={closeDownload}
                aria-label="Close download panel"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-cream/80 transition hover:border-lime/45 hover:text-lime"
              >
                <CloseIcon className="h-3.5 w-3.5" /> Close
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
              <DownloadPanel
                data={data}
                accent={theme.colors.accent}
                settings={settings}
                soundtrack={track}
                onBeforeExport={() => {
                  if (playingRef.current) pausePlayback();
                }}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-2 pb-1 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-cream/35">
                <span>
                  {data.isDemo
                    ? "Fictional demo data"
                    : source === "cache"
                      ? "Cached copy from this browser"
                      : "Public GitHub data read in your browser"}
                  {" · "}Rendered on your device
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
