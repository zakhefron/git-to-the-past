import type {
  AspectId,
  ExportProgress,
  ExportResult,
  SceneSetting,
  SoundtrackId,
  ThemeId,
  WrappedData,
} from "@/types/wrapped";
import { ASPECTS, buildTimeline } from "@/engine/animation/timeline";
import { renderSoundtrack } from "@/engine/audio/soundtrack";
import { disposeAvatar, ensureFontsReady, loadAvatar } from "@/engine/rendering/avatar";
import { WrappedRenderer } from "@/engine/rendering/renderer";
import type { RendererAssets } from "@/engine/rendering/types";
import { detectExportCapabilities, type ExportPlan } from "./capabilities";

export const EXPORT_FPS = 30;

export class ExportError extends Error {
  code: "unsupported" | "cancelled" | "empty-timeline" | "encode-failed";
  constructor(code: ExportError["code"], message: string) {
    super(message);
    this.name = "ExportError";
    this.code = code;
  }
}

export interface ExportVideoOptions {
  data: WrappedData;
  theme: ThemeId;
  aspect: AspectId;
  scenes: SceneSetting[];
  soundtrack: SoundtrackId;
  /** 0..1; baked into the exported audio buffer. */
  volume: number;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
  /** Optional override used by tests. */
  fps?: number;
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new ExportError("cancelled", "Export cancelled.");
  }
}

/**
 * Wait for a promise but reject immediately when the signal aborts. Some
 * browser work (OfflineAudioContext.startRendering) cannot itself be cancelled,
 * so we stop awaiting it and let the browser reclaim it.
 */
function abortable<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    promise.catch(() => undefined);
    return Promise.reject(new ExportError("cancelled", "Export cancelled."));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new ExportError("cancelled", "Export cancelled."));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

/**
 * Frame-by-frame export:
 *  1. Compose the timeline and (optional) procedural soundtrack.
 *  2. Drive the deterministic Canvas renderer at 30 fps through the exact same
 *     scene code used for preview, capturing each frame with Mediabunny's
 *     CanvasSource (WebCodecs VideoEncoder under the hood).
 *  3. Encode audio with AudioBufferSource (AAC for MP4, Opus for WebM) and mux
 *     with Mediabunny's MP4/WebM output.
 * No captureStream / realtime recording is involved, so slow machines still
 * produce perfectly timed video with transitions and audio in sync.
 */
export async function exportVideo(opts: ExportVideoOptions): Promise<ExportResult> {
  const fps = opts.fps ?? EXPORT_FPS;
  const { data, theme, aspect, scenes, soundtrack } = opts;
  const signal = opts.signal;

  const report = (p: ExportProgress) => {
    opts.onProgress?.({ ...p, progress: Math.max(0, Math.min(1, p.progress)) });
  };

  throwIfAborted(signal);
  report({ phase: "preparing", progress: 0.01, frame: 0, totalFrames: 0, message: "Checking browser encoders…" });

  const timeline = buildTimeline(scenes);
  if (timeline.segments.length === 0 || timeline.duration <= 0) {
    throw new ExportError("empty-timeline", "Enable at least one scene before exporting.");
  }
  const dims = ASPECTS[aspect];
  const duration = timeline.duration;
  const totalFrames = Math.max(1, Math.ceil(duration * fps));
  const withAudio = soundtrack !== "none";

  await abortable(ensureFontsReady(), signal);
  throwIfAborted(signal);
  report({ phase: "preparing", progress: 0.03, frame: 0, totalFrames, message: "Preparing fonts and avatar…" });

  const caps = await abortable(detectExportCapabilities(aspect, dims.width, dims.height, withAudio), signal);
  const plan: ExportPlan | null = caps.best;
  if (!plan) {
    throw new ExportError(
      "unsupported",
      caps.summary + (caps.notes.length ? ` ${caps.notes.join(" ")}` : ""),
    );
  }

  let assets: RendererAssets | null = null;
  let renderer: WrappedRenderer | null = null;
  let output: import("mediabunny").Output | null = null;
  let finished = false;

  try {
    assets = await abortable(loadAvatar(data.profile.avatarUrl), signal);
    throwIfAborted(signal);

    // ---- Audio -----------------------------------------------------------
    let audioBuffer: AudioBuffer | null = null;
    if (plan.audioCodec && withAudio) {
      report({ phase: "audio", progress: 0.05, frame: 0, totalFrames, message: "Composing the soundtrack…" });
      audioBuffer = await abortable(renderSoundtrack(soundtrack, duration), signal);
      throwIfAborted(signal);
      if (!audioBuffer) {
        report({
          phase: "preparing",
          progress: 0.06,
          frame: 0,
          totalFrames,
          message: "Soundtrack unavailable in this browser — exporting silent video.",
        });
      }
    }

    // ---- Muxer setup -----------------------------------------------------
    report({ phase: "preparing", progress: 0.07, frame: 0, totalFrames, message: "Opening the encoder…" });
    const mb = await import("mediabunny");
    const canvas = document.createElement("canvas");
    renderer = new WrappedRenderer({
      target: canvas,
      data,
      theme,
      aspect,
      scenes,
      transition: timeline.transition,
      assets,
    });

    const target = new mb.BufferTarget();
    const format = plan.container === "mp4" ? new mb.Mp4OutputFormat({ fastStart: "in-memory" }) : new mb.WebMOutputFormat();
    output = new mb.Output({ format, target });

    const canvasSource = new mb.CanvasSource(canvas, {
      codec: plan.videoCodec,
      quality: mb.QUALITY_HIGH,
      keyFrameInterval: 2,
    });
    output.addVideoTrack(canvasSource, { frameRate: fps });

    let audioSource: import("mediabunny").AudioBufferSource | null = null;
    if (audioBuffer && plan.audioCodec) {
      audioSource = new mb.AudioBufferSource({
        codec: plan.audioCodec,
        quality: mb.QUALITY_HIGH,
      });
      output.addAudioTrack(audioSource);
    }

    await output.start();
    throwIfAborted(signal);

    if (audioBuffer && audioSource) {
      report({ phase: "audio", progress: 0.08, frame: 0, totalFrames, message: "Encoding the score…" });
      await audioSource.add(audioBuffer);
      throwIfAborted(signal);
    }
    // Release the decoded buffer reference for GC.
    audioBuffer = null;

    // ---- Video frames ----------------------------------------------------
    report({ phase: "rendering", progress: 0.1, frame: 0, totalFrames, message: "Rendering frames…" });
    const frameDur = 1 / fps;
    let lastReport = 0;
    for (let i = 0; i < totalFrames; i++) {
      throwIfAborted(signal);
      const t = Math.min(duration, i * frameDur);
      renderer.drawAt(t);
      await canvasSource.add(i * frameDur, frameDur);
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - lastReport > 60 || i === totalFrames - 1) {
        lastReport = now;
        const frac = (i + 1) / totalFrames;
        report({
          phase: "rendering",
          progress: 0.1 + frac * 0.82,
          frame: i + 1,
          totalFrames,
          message: `Rendering frame ${i + 1} of ${totalFrames}`,
        });
        // Yield to the event loop so the UI can paint progress and process cancel clicks.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }

    // ---- Finalize --------------------------------------------------------
    throwIfAborted(signal);
    report({ phase: "finalizing", progress: 0.94, frame: totalFrames, totalFrames, message: "Finalizing container and writing index…" });
    const encodingDone = output.finalize();
    // Yield once before awaiting so the progress paint lands.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    await encodingDone;
    finished = true;

    // Codec strings are only known once the encoders have produced samples, so
    // ask for the MIME type after the file has been finalized.
    const mimeType = await output.getMimeType();
    const buffer = target.buffer;
    if (!buffer) throw new ExportError("encode-failed", "The encoder finished without producing data.");
    const blob = new Blob([buffer], { type: mimeType });
    if (blob.size < 1024) {
      throw new ExportError("encode-failed", "The encoder produced an empty file. Try the other codec or a shorter timeline.");
    }

    const result: ExportResult = {
      blob,
      extension: plan.extension,
      mimeType,
      width: dims.width,
      height: dims.height,
      duration,
      codecLabel: plan.label,
    };
    report({
      phase: "done",
      progress: 1,
      frame: totalFrames,
      totalFrames,
      message: `Done — ${plan.label}`,
    });
    return result;
  } catch (err) {
    if (output && !finished && output.state !== "finalized" && output.state !== "canceled") {
      try {
        await output.cancel();
      } catch {
        // ignore cancel errors
      }
    }
    if (err instanceof ExportError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    if (signal?.aborted) throw new ExportError("cancelled", "Export cancelled.");
    throw new ExportError("encode-failed", `Export failed while encoding: ${message}`);
  } finally {
    try {
      renderer?.dispose();
    } catch {
      // ignore
    }
    disposeAvatar(assets);
  }
}

export function exportFilename(username: string, year: number, result: Pick<ExportResult, "extension">): string {
  const safe = username.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 39) || "developer";
  return `gittothepast-${safe}-${year}.${result.extension}`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser time to start the download before revoking.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
