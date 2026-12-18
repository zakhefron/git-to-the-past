import type { AspectId, SceneId, SceneSetting, ThemeId, Timeline } from "@/types/wrapped";
import type { WrappedData } from "@/types/wrapped";
import type { Theme } from "@/themes";
import { getTheme } from "@/themes";
import { ASPECTS, TRANSITION_SECONDS, buildTimeline, getActiveScenes } from "@/engine/animation/timeline";
import { SCENE_MAP } from "@/engine/scenes";
import { clamp01 } from "./math";
import { compositeTransition, paintBackground, paintOverlay } from "./themePaint";
import { SCENES } from "./scenes";
import type { Ctx2D, RenderContext, RendererAssets } from "./types";

export type RenderTargetCanvas = HTMLCanvasElement | OffscreenCanvas;
type AnyCtx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function createBufferCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function context2d(canvas: RenderTargetCanvas): AnyCtx2D {
  // Cast keeps this compatible across DOM lib versions for both canvas kinds.
  const ctx = canvas.getContext("2d") as AnyCtx2D | null;
  if (!ctx) throw new Error("2D canvas context is unavailable in this browser.");
  return ctx;
}

export interface SceneDrawConfig {
  data: WrappedData;
  theme: Theme | ThemeId;
  assets?: RendererAssets | null;
  aspect?: AspectId;
}

/**
 * Draw one scene at a local time directly onto a 2D context whose backing
 * canvas may be any size. Design units follow the aspect (1920×1080 or
 * 1080×1920); the context is scaled by the caller's canvas dimensions.
 */
export function drawSceneFrame(
  canvas: RenderTargetCanvas,
  sceneId: SceneId,
  localTime: number,
  duration: number,
  cfg: SceneDrawConfig,
): void {
  const aspect = ASPECTS[cfg.aspect ?? "portrait"];
  const theme = typeof cfg.theme === "string" ? getTheme(cfg.theme) : cfg.theme;
  const ctx = context2d(canvas);
  const scaleX = canvas.width / aspect.width;
  const scaleY = canvas.height / aspect.height;
  const rc: RenderContext = {
    ctx: ctx as Ctx2D,
    w: aspect.width,
    h: aspect.height,
    portrait: aspect.id === "portrait",
    t: localTime,
    duration,
    p: clamp01(localTime / Math.max(0.001, duration)),
    data: cfg.data,
    theme,
    assets: cfg.assets ?? { avatar: null, ready: true },
    globalTime: localTime,
    sceneId,
  };
  ctx.save();
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  // Clear the full backing store in device pixels first.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  paintBackground(rc);
  SCENES[sceneId].draw(rc);
  paintOverlay(rc);
  ctx.restore();
}

export interface WrappedRendererOptions {
  target: RenderTargetCanvas;
  data: WrappedData;
  theme: ThemeId;
  aspect: AspectId;
  scenes: SceneSetting[];
  transition?: number;
  assets?: RendererAssets | null;
  /** Backing-store scale relative to the 1080×1920 / 1920×1080 design size (export uses 1). */
  resolutionScale?: number;
}

/**
 * Deterministic, time-addressed renderer. `drawAt(t)` is the single source of
 * truth used by live preview, thumbnails, and the frame-by-frame video
 * exporter, so what you preview is exactly what gets encoded.
 */
export class WrappedRenderer {
  readonly target: RenderTargetCanvas;
  private ctx: AnyCtx2D;
  private data: WrappedData;
  private themeId: ThemeId;
  private theme: Theme;
  private aspect: AspectId;
  private scenes: SceneSetting[];
  private transition: number;
  private assets: RendererAssets;
  private timeline: Timeline;
  /** Design-space dimensions (1920×1080 or 1080×1920). */
  private width: number;
  private height: number;
  /** Backing-store dimensions in device pixels. */
  private deviceW: number;
  private deviceH: number;
  private resolutionScale: number;
  private bufferA: HTMLCanvasElement | null = null;
  private bufferB: HTMLCanvasElement | null = null;
  private disposed = false;

  constructor(opts: WrappedRendererOptions) {
    this.target = opts.target;
    this.data = opts.data;
    this.themeId = opts.theme;
    this.theme = getTheme(opts.theme);
    this.aspect = opts.aspect;
    this.scenes = opts.scenes;
    this.transition = opts.transition ?? TRANSITION_SECONDS;
    this.assets = opts.assets ?? { avatar: null, ready: true };
    this.timeline = buildTimeline(opts.scenes, this.transition);
    this.resolutionScale = Math.max(0.2, Math.min(1, opts.resolutionScale ?? 1));
    const dims = ASPECTS[this.aspect];
    this.width = dims.width;
    this.height = dims.height;
    this.deviceW = Math.round(this.width * this.resolutionScale);
    this.deviceH = Math.round(this.height * this.resolutionScale);
    this.target.width = this.deviceW;
    this.target.height = this.deviceH;
    this.ctx = context2d(this.target);
  }

  getTimeline(): Timeline {
    return this.timeline;
  }

  getDimensions(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  setTheme(theme: ThemeId): void {
    if (theme === this.themeId) return;
    this.themeId = theme;
    this.theme = getTheme(theme);
  }

  setAspect(aspect: AspectId): void {
    if (aspect === this.aspect) return;
    this.aspect = aspect;
    const dims = ASPECTS[aspect];
    this.width = dims.width;
    this.height = dims.height;
    this.deviceW = Math.round(this.width * this.resolutionScale);
    this.deviceH = Math.round(this.height * this.resolutionScale);
    this.target.width = this.deviceW;
    this.target.height = this.deviceH;
    this.ctx = context2d(this.target);
    this.dropBuffers();
  }

  setScenes(scenes: SceneSetting[]): void {
    this.scenes = scenes;
    this.timeline = buildTimeline(scenes, this.transition);
  }

  setData(data: WrappedData): void {
    this.data = data;
  }

  setAssets(assets: RendererAssets): void {
    this.assets = assets;
  }

  getTheme(): Theme {
    return this.theme;
  }

  /** Build the per-frame context shared by scene drawing and chrome. */
  private contextFor(
    ctx: AnyCtx2D,
    sceneId: SceneId,
    localTime: number,
    duration: number,
    globalTime: number,
  ): RenderContext {
    return {
      ctx: ctx as Ctx2D,
      w: this.width,
      h: this.height,
      portrait: this.aspect === "portrait",
      t: localTime,
      duration,
      p: clamp01(localTime / Math.max(0.001, duration)),
      data: this.data,
      theme: this.theme,
      assets: this.assets,
      globalTime,
      sceneId,
    };
  }

  /** Render one scene to its own canvas slot (used for transition buffers and scene previews). */
  private renderSceneInto(
    ctx: AnyCtx2D,
    sceneId: SceneId,
    localTime: number,
    duration: number,
    globalTime: number,
  ): void {
    const scaleX = this.deviceW / this.width;
    const scaleY = this.deviceH / this.height;
    const rc = this.contextFor(ctx, sceneId, localTime, duration, globalTime);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, this.deviceW, this.deviceH);
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    paintBackground(rc);
    SCENES[sceneId].draw(rc);
    ctx.restore();
  }

  /**
   * Persistent chrome (progress ticks, brand pill, handle) painted once on top
   * of the finished frame, so it never rides or hides behind a scene change.
   */
  private paintChrome(
    ctx: AnyCtx2D,
    sceneId: SceneId,
    localTime: number,
    duration: number,
    globalTime: number,
  ): void {
    const scaleX = this.deviceW / this.width;
    const scaleY = this.deviceH / this.height;
    const rc = this.contextFor(ctx, sceneId, localTime, duration, globalTime);
    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    paintOverlay(rc);
    ctx.restore();
  }

  private ensureBuffers(): [HTMLCanvasElement, HTMLCanvasElement] {
    if (!this.bufferA) this.bufferA = createBufferCanvas(this.deviceW, this.deviceH);
    if (!this.bufferB) this.bufferB = createBufferCanvas(this.deviceW, this.deviceH);
    if (this.bufferA.width !== this.deviceW || this.bufferA.height !== this.deviceH) {
      this.bufferA.width = this.deviceW;
      this.bufferA.height = this.deviceH;
    }
    if (this.bufferB.width !== this.deviceW || this.bufferB.height !== this.deviceH) {
      this.bufferB.width = this.deviceW;
      this.bufferB.height = this.deviceH;
    }
    return [this.bufferA, this.bufferB];
  }

  private dropBuffers(): void {
    this.bufferA = null;
    this.bufferB = null;
  }

  /** Draw the whole timeline at absolute time `time` (seconds). */
  drawAt(time: number): void {
    if (this.disposed) return;
    const ctx = this.ctx;
    const W = this.deviceW;
    const H = this.deviceH;
    const tl = this.timeline;

    if (tl.segments.length === 0 || tl.duration <= 0) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = this.theme.colors.bg0;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      return;
    }

    const clamped = Math.max(0, Math.min(tl.duration, time));
    const active = getActiveScenes(tl, clamped);
    const first = active[0];
    const second = active[1];

    if (!second || this.transition <= 0) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, W, H);
      ctx.restore();
      this.renderSceneInto(
        ctx,
        first.segment.sceneId,
        first.localTime,
        first.segment.duration,
        clamped,
      );
      this.paintChrome(ctx, first.segment.sceneId, first.localTime, first.segment.duration, clamped);
      return;
    }

    const p = clamp01(second.localTime / this.transition);
    if (p <= 0) {
      this.renderSceneInto(
        ctx,
        first.segment.sceneId,
        first.localTime,
        first.segment.duration,
        clamped,
      );
      this.paintChrome(ctx, first.segment.sceneId, first.localTime, first.segment.duration, clamped);
      return;
    }
    if (p >= 1) {
      this.renderSceneInto(
        ctx,
        second.segment.sceneId,
        second.localTime,
        second.segment.duration,
        clamped,
      );
      this.paintChrome(ctx, second.segment.sceneId, second.localTime, second.segment.duration, clamped);
      return;
    }

    const [bufA, bufB] = this.ensureBuffers();
    const ctxA = context2d(bufA);
    const ctxB = context2d(bufB);
    this.renderSceneInto(
      ctxA,
      first.segment.sceneId,
      first.localTime,
      first.segment.duration,
      clamped,
    );
    this.renderSceneInto(
      ctxB,
      second.segment.sceneId,
      second.localTime,
      second.segment.duration,
      clamped,
    );
    compositeTransition(
      ctx,
      bufA,
      bufB,
      p,
      this.theme,
      W,
      H,
      clamped,
      first.segment.sceneId,
      second.segment.sceneId,
    );
    this.paintChrome(ctx, second.segment.sceneId, second.localTime, second.segment.duration, clamped);
  }

  /** Render a single scene at its own local time into the main target (scene preview). */
  drawScene(sceneId: SceneId, localTime: number, duration?: number): void {
    if (this.disposed) return;
    const meta = SCENE_MAP[sceneId];
    const dur = duration ?? meta.defaultDuration;
    const t = Math.max(0, Math.min(dur, localTime));
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, this.deviceW, this.deviceH);
    ctx.restore();
    this.renderSceneInto(ctx, sceneId, t, dur, t);
    this.paintChrome(ctx, sceneId, t, dur, t);
  }

  dispose(): void {
    this.disposed = true;
    this.dropBuffers();
    this.assets = { avatar: null, ready: true };
  }
}
