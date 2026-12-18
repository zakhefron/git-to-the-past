import type {
  AspectId,
  SceneId,
  SceneSetting,
  ThemeId,
  Timeline,
  TimelineSegment,
  WrappedSettings,
} from "@/types/wrapped";
import { SCENE_MAP, SCENE_ORDER } from "@/engine/scenes";

export const TRANSITION_SECONDS = 0.7;

export const ASPECTS: Record<
  AspectId,
  { id: AspectId; width: number; height: number; label: string; note: string }
> = {
  landscape: {
    id: "landscape",
    width: 1920,
    height: 1080,
    label: "Landscape",
    note: "1920 × 1080 · YouTube, X, slides",
  },
  portrait: {
    id: "portrait",
    width: 1080,
    height: 1920,
    label: "Portrait",
    note: "1080 × 1920 · Reels, Shorts, TikTok",
  },
};

export function defaultSceneSettings(): SceneSetting[] {
  return SCENE_ORDER.map((id) => ({
    id,
    enabled: true,
    duration: SCENE_MAP[id].defaultDuration,
  }));
}

/** One look, one cut, and a switchable score. Everything here is fixed. */
export function defaultSettings(): WrappedSettings {
  return {
    theme: "wrapped",
    aspect: "portrait",
    soundtrack: "wrapped",
    volume: 0.85,
    scenes: defaultSceneSettings(),
  };
}

/**
 * Build the playback timeline. Enabled scenes are laid end to end and overlap
 * by `transition` seconds so the renderer can composite theme transitions.
 */
export function buildTimeline(
  scenes: SceneSetting[],
  transition = TRANSITION_SECONDS,
): Timeline {
  const enabled = scenes.filter((s) => s.enabled);
  if (enabled.length === 0) {
    return { segments: [], duration: 0, transition: 0 };
  }
  const gap = enabled.length > 1 ? transition : 0;
  const segments: TimelineSegment[] = [];
  let cursor = 0;
  enabled.forEach((s) => {
    const meta = SCENE_MAP[s.id];
    const duration = Math.min(
      meta.maxDuration,
      Math.max(meta.minDuration, s.duration),
    );
    segments.push({ sceneId: s.id, index: meta.index, start: cursor, duration });
    cursor += duration - gap;
  });
  const last = segments[segments.length - 1];
  const duration = last.start + last.duration;
  return { segments, duration, transition: gap };
}

export interface ActiveScene {
  segment: TimelineSegment;
  localTime: number;
  /** 0 = first active scene, 1 = second (only present during a transition). */
  slot: 0 | 1;
}

/** Returns one segment normally, two during a cross-scene transition. */
export function getActiveScenes(timeline: Timeline, time: number): ActiveScene[] {
  const t = Math.max(0, Math.min(timeline.duration, time));
  const out: ActiveScene[] = [];
  for (const seg of timeline.segments) {
    if (t >= seg.start && t <= seg.start + seg.duration) {
      if (out.length < 2) {
        out.push({ segment: seg, localTime: t - seg.start, slot: out.length as 0 | 1 });
      }
    }
  }
  if (out.length === 0 && timeline.segments.length > 0) {
    const last = timeline.segments[timeline.segments.length - 1];
    out.push({ segment: last, localTime: last.duration, slot: 0 });
  }
  return out;
}

export function findSegmentAt(timeline: Timeline, time: number): TimelineSegment | null {
  const segs = timeline.segments;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const isLast = i === segs.length - 1;
    if (time >= seg.start && (time < seg.start + seg.duration || isLast)) {
      return seg;
    }
  }
  return segs[0] ?? null;
}

export function segmentLocalTime(seg: TimelineSegment, time: number): number {
  return Math.max(0, Math.min(seg.duration, time - seg.start));
}

export function createSettings(partial?: Partial<WrappedSettings>): WrappedSettings {
  const base = defaultSettings();
  if (!partial) return base;
  return {
    ...base,
    ...partial,
    scenes: base.scenes.map((s) => {
      const incoming = partial.scenes?.find((p) => p.id === s.id);
      if (!incoming) return s;
      const meta = SCENE_MAP[s.id];
      return {
        id: s.id,
        enabled: incoming.enabled,
        duration: Math.min(meta.maxDuration, Math.max(meta.minDuration, incoming.duration)),
      };
    }),
  };
}

export function isValidSceneId(v: unknown): v is SceneId {
  return typeof v === "string" && v in SCENE_MAP;
}
