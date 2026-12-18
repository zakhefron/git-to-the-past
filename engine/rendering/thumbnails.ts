import type { AspectId, SceneId, ThemeId } from "@/types/wrapped";
import type { WrappedData } from "@/types/wrapped";
import type { RendererAssets } from "./types";
import { ASPECTS } from "@/engine/animation/timeline";
import { SCENE_MAP } from "@/engine/scenes";
import { drawSceneFrame } from "./renderer";

export interface ThumbnailOptions {
  data: WrappedData;
  theme: ThemeId;
  aspect: AspectId;
  sceneId: SceneId;
  /** Local time inside the scene. Defaults to a representative mid-scene frame. */
  localTime?: number;
  duration?: number;
  assets?: RendererAssets | null;
  width?: number;
}

/** Representative local time that shows a scene's composed state. */
export function representativeTime(sceneId: SceneId, duration: number): number {
  if (sceneId === "projects") return Math.min(duration - 0.4, 1.15);
  return Math.min(duration - 0.2, Math.max(0.5, duration * 0.52));
}

/** Render a scene thumbnail and return a PNG data URL. */
export function renderThumbnail(opts: ThumbnailOptions): string {
  const aspect = ASPECTS[opts.aspect];
  const baseW = opts.width ?? (opts.aspect === "portrait" ? 270 : 480);
  const ratio = aspect.height / aspect.width;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(baseW);
  canvas.height = Math.round(baseW * ratio);
  const meta = SCENE_MAP[opts.sceneId];
  const duration = opts.duration ?? meta.defaultDuration;
  const localTime = opts.localTime ?? representativeTime(opts.sceneId, duration);
  drawSceneFrame(canvas, opts.sceneId, localTime, duration, {
    data: opts.data,
    theme: opts.theme,
    assets: opts.assets ?? { avatar: null, ready: true },
    aspect: opts.aspect,
  });
  try {
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}

/** Render a scene frame into an existing canvas (used for previews and thumbnails). */
export function renderSceneToCanvas(
  canvas: HTMLCanvasElement,
  opts: Omit<ThumbnailOptions, "width"> & { localTime: number; duration: number },
): void {
  drawSceneFrame(canvas, opts.sceneId, opts.localTime, opts.duration, {
    data: opts.data,
    theme: opts.theme,
    assets: opts.assets ?? { avatar: null, ready: true },
    aspect: opts.aspect,
  });
}
