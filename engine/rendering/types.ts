import type { Theme } from "@/themes";
import type { SceneId, WrappedData } from "@/types/wrapped";

export type Ctx2D =
  | CanvasRenderingContext2D
  | OffscreenCanvasRenderingContext2D;

export interface RendererAssets {
  avatar: CanvasImageSource | null;
  /** Cache of the avatar image element if an Image was used. */
  ready: boolean;
}

export interface RenderContext {
  ctx: Ctx2D;
  /** Design-space width: 1920 landscape, 1080 portrait. */
  w: number;
  /** Design-space height: 1080 landscape, 1920 portrait. */
  h: number;
  portrait: boolean;
  /** Local time in the scene, seconds. */
  t: number;
  duration: number;
  /** Normalized local progress 0..1. */
  p: number;
  data: WrappedData;
  theme: Theme;
  assets: RendererAssets;
  /** Global timeline time, seconds. */
  globalTime: number;
  /** Which chapter is being painted (drives its flat colour sheet). */
  sceneId: SceneId;
}

export interface SceneDefinition {
  id: string;
  draw: (rc: RenderContext) => void;
}

export function layout(rc: RenderContext) {
  const mx = rc.portrait ? 72 : 128;
  const my = rc.portrait ? 112 : 92;
  return {
    mx,
    my,
    cw: rc.w - mx * 2,
    ch: rc.h - my * 2,
    cx: rc.w / 2,
    cy: rc.h / 2,
  };
}
