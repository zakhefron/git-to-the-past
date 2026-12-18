"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExportProgress, SoundtrackId, WrappedData, WrappedSettings } from "@/types/wrapped";
import { ASPECTS, buildTimeline, createSettings } from "@/engine/animation/timeline";
import { detectExportCapabilities, type ExportCapabilities } from "@/engine/video/capabilities";
import { EXPORT_FPS, ExportError, exportFilename, exportVideo, triggerDownload } from "@/engine/video/exporter";
import { SOUNDTRACKS } from "@/engine/settings";
import { getTheme } from "@/themes";
import { formatSeconds } from "@/lib/format";
import { SharePanel } from "./SharePanel";

type IconProps = { className?: string; style?: React.CSSProperties };

function CheckIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m4.5 12.5 5 5 10-11" />
    </svg>
  );
}
function CloseIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
      <path d="M5 5l14 14M19 5 5 19" />
    </svg>
  );
}
function DownloadIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12m0 0 5-5m-5 5-5-5M4 20h16" />
    </svg>
  );
}
function ExportIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21V9m0 0 5 5m-5-5-5 5M4 4h16" />
    </svg>
  );
}
function FilmIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <path d="M7.5 4.5v15M16.5 4.5v15M3 9.5h4.5M3 14.5h4.5M16.5 9.5H21M16.5 14.5H21" />
    </svg>
  );
}
function ShareIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="12" r="2.6" />
      <circle cx="17.5" cy="5.5" r="2.6" />
      <circle cx="17.5" cy="18.5" r="2.6" />
      <path d="m8.4 10.9 6.8-4M8.4 13.1l6.8 4" />
    </svg>
  );
}
function SpinnerIcon({ className = "h-4 w-4", style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={`animate-spin ${className}`} style={style} fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
      <path d="M12 3a9 9 0 1 0 9 9" strokeLinecap="round" />
    </svg>
  );
}

interface DownloadPanelProps {
  data: WrappedData;
  accent: string;
  /** The player's live settings, so the file is always the story you watched. */
  settings?: WrappedSettings;
  /** Track chosen in the player; the export muxes exactly this score. */
  soundtrack?: SoundtrackId;
  onBeforeExport?: () => void;
}

type ExportState = "idle" | "running" | "done" | "error" | "cancelled";

interface FinishedExport {
  url: string;
  filename: string;
  size: number;
  extension: "mp4" | "webm";
  mimeType: string;
  codecLabel: string;
  duration: number;
  width: number;
  height: number;
}

const PHASE_LABEL: Record<ExportProgress["phase"], string> = {
  preparing: "Preparing",
  audio: "Composing score",
  rendering: "Rendering frames",
  finalizing: "Finalizing file",
  done: "Complete",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Download-only export sheet. The cut is fixed (Wrapped Rewind look, a switchable score,
 * portrait 1080×1920) so there is nothing to configure: one button renders a real
 * MP4 or WebM on device, and the share block below hands out the link or iframe
 * for social posts.
 */
export function DownloadPanel({ data, accent, settings: playerSettings, soundtrack, onBeforeExport }: DownloadPanelProps) {
  const settings = useMemo(() => playerSettings ?? createSettings(), [playerSettings]);
  const timeline = useMemo(() => buildTimeline(settings.scenes), [settings.scenes]);
  const duration = timeline.duration;
  const aspect = ASPECTS[settings.aspect];
  const selectedTrack = soundtrack ?? settings.soundtrack;
  const withAudio = selectedTrack !== "none";
  const trackName = SOUNDTRACKS.find((s) => s.id === selectedTrack)?.name ?? "Rewind";
  const lookName = getTheme(settings.theme).name;

  const [caps, setCaps] = useState<ExportCapabilities | null>(null);
  const [capsLoading, setCapsLoading] = useState(true);
  const [state, setState] = useState<ExportState>("idle");
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<FinishedExport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareHint, setShareHint] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const totalFrames = Math.max(1, Math.ceil(duration * EXPORT_FPS));

  useEffect(() => {
    let cancelled = false;
    setCapsLoading(true);
    detectExportCapabilities(settings.aspect, aspect.width, aspect.height, withAudio)
      .then((c) => {
        if (cancelled) return;
        setCaps(c);
        setCapsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setCaps({
          webCodecs: false,
          plans: [],
          best: null,
          summary: "Couldn't probe this browser's encoders",
          notes: [],
        });
        setCapsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [aspect.height, aspect.width, settings.aspect, withAudio]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
      blobRef.current = null;
    };
  }, []);

  const startExport = useCallback(async () => {
    if (state === "running" || !caps?.best) return;
    onBeforeExport?.();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    blobRef.current = null;
    setResult(null);
    setError(null);
    setShareHint(null);
    setState("running");
    setProgress({ phase: "preparing", progress: 0.01, frame: 0, totalFrames, message: "Starting export…" });

    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await exportVideo({
        data,
        theme: settings.theme,
        aspect: settings.aspect,
        scenes: settings.scenes,
        soundtrack: selectedTrack,
        volume: settings.volume,
        signal: ac.signal,
        onProgress: (p) => {
          if (!ac.signal.aborted) setProgress(p);
        },
      });
      const url = URL.createObjectURL(res.blob);
      objectUrlRef.current = url;
      blobRef.current = res.blob;
      setResult({
        url,
        filename: exportFilename(data.username, data.year, res),
        size: res.blob.size,
        extension: res.extension,
        mimeType: res.mimeType,
        codecLabel: res.codecLabel,
        duration: res.duration,
        width: res.width,
        height: res.height,
      });
      setState("done");
    } catch (err) {
      if (ac.signal.aborted || (err instanceof ExportError && err.code === "cancelled")) {
        setState("cancelled");
        setProgress(null);
      } else {
        setState("error");
        setError(err instanceof Error ? err.message : "Export failed unexpectedly.");
      }
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
    }
  }, [caps, data, onBeforeExport, settings, totalFrames]);

  const cancelExport = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const downloadAgain = useCallback(() => {
    if (blobRef.current && result) triggerDownload(blobRef.current, result.filename);
  }, [result]);

  const shareFile = useCallback(async () => {
    const blob = blobRef.current;
    if (!blob || !result) return;
    setShareHint(null);
    try {
      const file = new File([blob], result.filename, { type: result.mimeType });
      const payload: ShareData = {
        files: [file],
        title: `@${data.username}'s ${data.year} GitToThePast story`,
        text: `@${data.username}'s ${data.year} in code — rendered into a ${result.extension.toUpperCase()} on device.`,
      };
      if (
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare(payload)
      ) {
        await navigator.share(payload);
        return;
      }
      triggerDownload(blob, result.filename);
      setShareHint("This browser can't attach video files to a share sheet, so we saved the file instead — upload it to your social app from there.");
    } catch (err) {
      if ((err as DOMException | undefined)?.name === "AbortError") return;
      setShareHint("The share sheet didn't open. Use Download above, or post the story link below.");
    }
  }, [data.username, data.year, result]);

  const running = state === "running";
  const percent = progress ? Math.round(Math.min(1, Math.max(0, progress.progress)) * 100) : 0;

  const planChips = useMemo(() => {
    if (!caps?.best) return [];
    const b = caps.best;
    return [b.container.toUpperCase(), b.videoLabel, b.audioCodec ? b.audioLabel : "Silent", "30 fps"];
  }, [caps]);

  const factLabel = "font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-cream/40";
  const factValue = "mt-1 font-mono text-[11.5px] font-bold text-cream/90";

  return (
    <div id="download" className="glass-strong w-full rounded-[1.6rem] p-4 text-cream sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-[1.55rem] font-extrabold leading-[0.95] tracking-[-0.035em] text-cream sm:text-[2rem]">
            Take your story with you
          </h2>
          <p className="mt-2.5 max-w-xl text-[12.5px] leading-relaxed text-cream/55">
            One fixed cut: {timeline.segments.length} chapters, the {lookName} look, a switchable score and a 1080×1920
            portrait file. Frames are encoded on your device and muxed in
            memory — nothing is uploaded.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-3.5 lg:grid-cols-[1fr_1.05fr]">
        {/* Left: capability + facts */}
        <div className="rounded-[1.25rem] border border-white/10 bg-white/[0.035] p-3.5 sm:p-4">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-lime/30 bg-lime/12 text-lime">
              <FilmIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              {capsLoading || !caps ? (
                <p className="flex items-center gap-2 text-[13px] font-semibold text-cream/75">
                  <SpinnerIcon className="h-3.5 w-3.5 text-lime" /> Probing browser encoders…
                </p>
              ) : (
                <>
                  <p className={`text-[13px] font-bold leading-snug ${caps.best ? "text-cream" : "text-[#ffb59f]"}`}>
                    {caps.summary}
                  </p>
                  {planChips.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {planChips.map((chip) => (
                        <span
                          key={chip}
                          className="rounded-full border border-white/12 bg-white/[0.06] px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.06em] text-cream/75"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}
                  {caps.notes.length > 0 && (
                    <ul className="mt-2.5 space-y-1">
                      {caps.notes.map((n) => (
                        <li key={n} className="flex gap-2 text-[11.5px] leading-relaxed text-cream/45">
                          <span aria-hidden="true" className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-cream/40" />
                          <span>{n}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5 border-t border-white/10 pt-3.5 text-[12px]">
            <div>
              <dt className={factLabel}>Resolution</dt>
              <dd className={factValue}>
                {aspect.width} × {aspect.height}
              </dd>
            </div>
            <div>
              <dt className={factLabel}>Runtime</dt>
              <dd className={factValue}>
                {formatSeconds(duration)} · {totalFrames} frames
              </dd>
            </div>
            <div>
              <dt className={factLabel}>Look</dt>
              <dd className={factValue}>{lookName}</dd>
            </div>
            <div>
              <dt className={factLabel}>Audio</dt>
              <dd className={factValue}>{withAudio ? `${trackName} ${data.year} · 44.1 kHz` : "Silent · no score"}</dd>
            </div>
          </dl>

          {/* Primary export button */}
          {!running && state !== "done" && (
            <button
              type="button"
              onClick={() => void startExport()}
              disabled={capsLoading || !caps?.best}
              className="b-btn b-btn-acid mt-4 h-12 w-full text-[12.5px]"
            >
              {capsLoading ? (
                <>
                  <SpinnerIcon className="h-4 w-4" /> Checking encoders…
                </>
              ) : (
                <>
                  <ExportIcon className="h-4 w-4" />
                  {caps?.best ? `Export ${caps.best.extension.toUpperCase()} video` : "Export unavailable"}
                </>
              )}
            </button>
          )}

          <p className="mt-3 text-center text-[11px] leading-relaxed text-cream/40">
            Frame-by-frame export at {EXPORT_FPS} fps · transitions and sound included · file is written in memory on your
            device.
          </p>
        </div>

        {/* Right: running / result / error */}
        <div className="flex flex-col">
          {state === "idle" && !running && (
            <div className="flex flex-1 flex-col items-center justify-center rounded-[1.25rem] border border-dashed border-white/15 bg-white/[0.025] p-5 text-center">
              <span className="chip">Your file lands here</span>
              <p className="serif mt-3.5 text-[1.45rem] italic leading-snug text-cream/80">
                Hit <span className="font-semibold not-italic text-cream">Export</span> and this tab draws all{" "}
                {timeline.segments.length} chapters frame by frame — usually under a minute.
              </p>
              <p className="mt-3 font-mono text-[9.5px] font-bold uppercase tracking-[0.16em] text-cream/35">
                MP4 H.264 + AAC preferred · WebM fallback
              </p>
            </div>
          )}

          {running && progress && (
            <div className="flex flex-1 flex-col rounded-[1.25rem] border border-white/10 bg-[#04050d]/80 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-cream/85">
                  <SpinnerIcon className="h-4 w-4" style={{ color: accent }} />
                  {PHASE_LABEL[progress.phase]}
                </span>
                <span className="font-mono text-[13px] font-bold tabular-nums" style={{ color: accent }}>
                  {percent}%
                </span>
              </div>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-[width] duration-200 ease-linear"
                  style={{ width: `${Math.max(2, percent)}%`, background: `linear-gradient(90deg, ${accent}, #5cf2d6)` }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-3 font-mono text-[10px] text-cream/50">
                <span className="truncate">{progress.message}</span>
                {progress.totalFrames > 0 && (
                  <span className="shrink-0 tabular-nums text-cream/75">
                    {progress.frame}/{progress.totalFrames}
                  </span>
                )}
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-cream/45">
                Keep this tab in the foreground. Rendering runs at full {aspect.width}×{aspect.height} — a 40&nbsp;second
                film usually takes under a minute.
              </p>
              <button
                type="button"
                onClick={cancelExport}
                className="b-btn b-btn-cream mt-auto h-10 w-full text-[11.5px]"
              >
                <CloseIcon className="h-3.5 w-3.5" /> Cancel export
              </button>
            </div>
          )}

          {state === "done" && result && (
            <div className="flex flex-1 flex-col overflow-hidden rounded-[1.25rem] border border-white/12 bg-white/[0.035]">
              <div className="flex items-center gap-2.5 bg-gradient-to-r from-[#d9ff6a] to-[#b4f53f] px-4 py-2.5 text-ink">
                <span className="grid h-6 w-6 place-items-center rounded-lg bg-ink text-lime">
                  <CheckIcon className="h-3.5 w-3.5" />
                </span>
                <p className="text-[13px] font-bold">Your rewind is rendered</p>
                <span className="ml-auto rounded-full border border-ink/20 bg-ink/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-ink">
                  {result.extension}
                </span>
              </div>
              <div className="mt-3 px-3.5">
                <video
                  key={result.url}
                  src={result.url}
                  controls
                  playsInline
                  preload="metadata"
                  className="mx-auto max-h-[21rem] w-auto max-w-full rounded-xl border border-white/10 bg-black"
                  aria-label="Preview of the exported video"
                />
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 px-3.5 pt-3 text-[11.5px]">
                <div className="col-span-2 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2">
                  <span className="truncate font-mono text-[10.5px] font-bold text-cream/90">{result.filename}</span>
                  <span className="shrink-0 font-mono text-[10.5px] font-bold text-cream/50">{formatBytes(result.size)}</span>
                </div>
                <div>
                  <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-cream/40">Codec</span>
                  <span className="mt-0.5 block font-semibold text-cream/80">{result.codecLabel}</span>
                </div>
                <div>
                  <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-cream/40">Frame</span>
                  <span className="mt-0.5 block font-mono text-[10.5px] font-bold text-cream/80">
                    {result.width} × {result.height} · {formatSeconds(result.duration)}
                  </span>
                </div>
              </div>
              <div className="mt-3 flex flex-1 flex-col gap-2 px-3.5 pb-3.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1.15fr_0.85fr]">
                  <a href={result.url} download={result.filename} className="b-btn b-btn-acid h-12 w-full text-[12.5px]">
                    <DownloadIcon className="h-4 w-4" /> Download {result.extension.toUpperCase()}
                  </a>
                  <button type="button" onClick={() => void shareFile()} className="b-btn b-btn-flame h-12 w-full text-[11.5px]">
                    <ShareIcon className="h-4 w-4" /> Share video
                  </button>
                </div>
                {shareHint && (
                  <p role="status" className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-cream/65">
                    {shareHint}
                  </p>
                )}
                <div className="flex gap-2">
                  <button type="button" onClick={() => void startExport()} className="b-btn h-10 flex-1 text-[10.5px]">
                    Export again
                  </button>
                  <button type="button" onClick={downloadAgain} className="b-btn h-10 flex-1 text-[10.5px]">
                    Save a copy
                  </button>
                </div>
                <p className="mt-auto pt-1 text-center text-[11px] leading-relaxed text-cream/40">
                  The preview plays your actual encoded file. On a phone, Share video can hand the file straight to your
                  social apps; on desktop it saves a copy. The link and embed options below work everywhere.
                </p>
              </div>
            </div>
          )}

          {state === "error" && error && (
            <div className="rounded-[1.25rem] border border-coral/40 bg-coral/12 p-4 text-[#ffd2c5]">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#ff9c7d]">Export failed</p>
              <p className="mt-1.5 break-words text-[12.5px] font-medium leading-relaxed text-cream/85">{error}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => void startExport()} className="b-btn b-btn-acid h-9 px-4 text-[11px]">
                  Try again
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setState("idle");
                    setError(null);
                  }}
                  className="b-btn b-btn-sm h-9 px-4"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {state === "cancelled" && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-[1.25rem] border border-white/10 bg-white/[0.035] px-4 py-6 text-center">
              <p className="text-[12.5px] font-semibold text-cream/85">Export cancelled. Nothing was saved.</p>
              <button type="button" onClick={() => void startExport()} className="b-btn b-btn-sm h-9 shrink-0 px-4">
                Restart export
              </button>
            </div>
          )}
        </div>
      </div>

      <SharePanel username={data.username} year={data.year} isDemo={Boolean(data.isDemo)} />
    </div>
  );
}
