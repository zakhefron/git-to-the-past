import type { AspectId } from "@/types/wrapped";

export type VideoCodecChoice = "avc" | "vp9" | "vp8" | "av1";
export type AudioCodecChoice = "aac" | "opus";

export interface ExportPlan {
  container: "mp4" | "webm";
  extension: "mp4" | "webm";
  videoCodec: VideoCodecChoice;
  /** Null when exporting without a soundtrack. */
  audioCodec: AudioCodecChoice | null;
  label: string;
  videoLabel: string;
  audioLabel: string;
}

export interface ExportCapabilities {
  webCodecs: boolean;
  plans: ExportPlan[];
  /** Best available plan (with audio), or null when WebCodecs encoding is unavailable. */
  best: ExportPlan | null;
  summary: string;
  notes: string[];
}

interface Candidate {
  container: "mp4" | "webm";
  video: VideoCodecChoice;
  videoLabel: string;
  audio: AudioCodecChoice;
  audioLabel: string;
}

const CANDIDATES: Candidate[] = [
  { container: "mp4", video: "avc", videoLabel: "H.264 / AVC", audio: "aac", audioLabel: "AAC" },
  { container: "webm", video: "vp9", videoLabel: "VP9", audio: "opus", audioLabel: "Opus" },
  { container: "webm", video: "vp8", videoLabel: "VP8", audio: "opus", audioLabel: "Opus" },
];

function hasWebCodecs(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof (window as unknown as { VideoEncoder?: unknown }).VideoEncoder === "function" &&
    typeof (window as unknown as { AudioEncoder?: unknown }).AudioEncoder === "function" &&
    typeof (window as unknown as { VideoFrame?: unknown }).VideoFrame === "function" &&
    typeof (window as unknown as { AudioData?: unknown }).AudioData === "function"
  );
}

let cached: { key: string; value: ExportCapabilities } | null = null;

/**
 * Probe what this browser can actually encode. We never claim MP4 support
 * unless every layer (container, H.264 video, AAC audio) passes a real
 * WebCodecs capability check.
 */
export async function detectExportCapabilities(
  aspect: AspectId,
  width: number,
  height: number,
  withAudio: boolean,
): Promise<ExportCapabilities> {
  const key = `${aspect}:${width}x${height}:${withAudio}`;
  if (cached && cached.key === key) return cached.value;

  const notes: string[] = [];
  const webCodecs = hasWebCodecs();
  const plans: ExportPlan[] = [];

  if (!webCodecs) {
    notes.push("This browser does not expose the WebCodecs API (VideoEncoder / AudioEncoder).");
    const value: ExportCapabilities = {
      webCodecs: false,
      plans,
      best: null,
      summary: "Video export isn't available in this browser",
      notes,
    };
    cached = { key, value };
    return value;
  }

  let mb: typeof import("mediabunny");
  try {
    mb = await import("mediabunny");
  } catch {
    notes.push("The MediaBunny muxer failed to load.");
    const value: ExportCapabilities = {
      webCodecs: true,
      plans,
      best: null,
      summary: "Video export isn't available in this browser",
      notes,
    };
    cached = { key, value };
    return value;
  }

  for (const c of CANDIDATES) {
    let videoOk = false;
    try {
      videoOk = await mb.canEncodeVideo(c.video, {
        width,
        height,
        frameRate: 30,
        bitrate: mb.QUALITY_HIGH,
      });
    } catch {
      videoOk = false;
    }
    if (!videoOk) {
      notes.push(`${c.videoLabel} encoding is not available.`);
      continue;
    }

    let audioOk = true;
    if (withAudio) {
      try {
        audioOk = await mb.canEncodeAudio(c.audio, {
          numberOfChannels: 2,
          sampleRate: 44100,
          quality: mb.QUALITY_HIGH,
        });
      } catch {
        audioOk = false;
      }
      if (!audioOk) {
        notes.push(`${c.audioLabel} audio encoding is not available, so ${c.container.toUpperCase()} with sound is skipped.`);
        continue;
      }
    }

    plans.push({
      container: c.container,
      extension: c.container,
      videoCodec: c.video,
      audioCodec: withAudio ? c.audio : null,
      label: `${c.videoLabel} video${withAudio ? ` + ${c.audioLabel} audio` : ""} in ${c.container.toUpperCase()}`,
      videoLabel: c.videoLabel,
      audioLabel: withAudio ? c.audioLabel : "No audio",
    });
  }

  const best = plans[0] ?? null;
  const summary = best
    ? best.container === "mp4"
      ? "MP4 (H.264 + AAC) supported — WebCodecs frame-by-frame export ready"
      : `WebM (${best.videoLabel}${withAudio ? " + Opus" : ""}) supported — WebCodecs frame-by-frame export ready. MP4 isn't encodable here, so WebM is used.`
    : "No supported video encoder was found in this browser";

  const value: ExportCapabilities = { webCodecs, plans, best, summary, notes };
  cached = { key, value };
  return value;
}

export function clearCapabilityCache(): void {
  cached = null;
}
