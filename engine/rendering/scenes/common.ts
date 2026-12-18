import type { Ctx2D, RenderContext } from "../types";
import type { ScreenPalette } from "@/themes";
import { getScreen, getStyle } from "@/themes";
import type { FontOpts, TextOpts } from "../primitives";
import { drawText, fillRoundRect, fitLines, measureLine, strokeLine, strokeRoundRect } from "../primitives";
import { clamp01, easeOutCubic, easeOutExpo, phase } from "../math";

/** Approximate cap-height ratio of the display / mono faces, used to anchor
 *  headlines from their top edge instead of an invisible baseline. */
export const CAP = 0.74;

export interface Frame {
  mx: number;
  cw: number;
  cx: number;
  top: number;
  bottom: number;
}

/** Flat colour sheet + safe content box between the persistent chrome rows. */
export function palette(rc: RenderContext): ScreenPalette {
  return getScreen(rc.theme, rc.sceneId);
}

export function frame(rc: RenderContext): Frame {
  const mx = rc.portrait ? 80 : 112;
  return {
    mx,
    cw: rc.w - mx * 2,
    cx: rc.w / 2,
    top: rc.portrait ? 240 : 170,
    bottom: rc.portrait ? 1700 : 948,
  };
}

export function displayFont(rc: RenderContext, size: number, extra: Partial<TextOpts> = {}): TextOpts {
  const style = getStyle(rc.theme, rc.sceneId);
  return {
    size,
    family: style.fonts.display,
    weight: style.displayWeight,
    tracking: style.titleTracking,
    color: palette(rc).fg,
    ...extra,
  };
}

export function bodyFont(rc: RenderContext, size: number, extra: Partial<TextOpts> = {}): TextOpts {
  const style = getStyle(rc.theme, rc.sceneId);
  return {
    size,
    family: style.fonts.body,
    weight: 600,
    tracking: -0.012,
    color: palette(rc).fg,
    ...extra,
  };
}

export function monoFont(rc: RenderContext, size: number, extra: Partial<TextOpts> = {}): TextOpts {
  const style = getStyle(rc.theme, rc.sceneId);
  return {
    size,
    family: style.fonts.mono,
    weight: 500,
    tracking: 0.04,
    color: palette(rc).fg,
    ...extra,
  };
}

/** Pop-in progress (0→1) for an element that starts at `delay` inside the scene. */
export function enter(rc: RenderContext, delay = 0, dur = 0.55): number {
  return easeOutExpo(phase(rc.t, delay, dur));
}

/** Fades content out over the last moments of a scene. */
export function outro(rc: RenderContext, fade = 0.22): number {
  return 1 - easeOutCubic(phase(rc.t, rc.duration - fade, fade));
}

export function kickerSize(rc: RenderContext): number {
  return rc.portrait ? 26 : 19;
}

/** Small upper-case mono label — the only "caption voice" in the new look. */
export function drawKicker(
  rc: RenderContext,
  text: string,
  x: number,
  y: number,
  extra: Partial<TextOpts> = {},
): void {
  drawText(rc.ctx, text, x, y, monoFont(rc, kickerSize(rc), { weight: 600, tracking: 0.12, alpha: 0.72, ...extra }));
}

/** Baseline that puts the cap-top of a `size`-px line at `top`. */
export function baseline(top: number, size: number): number {
  return top + size * CAP;
}

/** Greedy word wrap, capped at maxLines. */
export function wrapText(
  ctx: Ctx2D,
  text: string,
  maxW: number,
  font: FontOpts,
  maxLines: number,
): string[] {
  return fitLines(ctx, text, maxW, maxLines, font);
}

function splitChunks(text: string): string[] {
  // Break opportunities: whitespace and the punctuation repo names use.
  const out: string[] = [];
  let cur = "";
  for (const ch of Array.from(text)) {
    cur += ch;
    if (ch === " " || ch === "-" || ch === "_" || ch === "/" || ch === ".") {
      out.push(cur);
      cur = "";
    }
  }
  if (cur) out.push(cur);
  return out;
}

export interface TitleFit {
  size: number;
  lines: string[];
}

/**
 * Shrink a big headline until it wraps inside maxLines, breaking first on
 * spaces and name separators, then hard-splitting as a last resort.
 */
export function fitTitle(
  ctx: Ctx2D,
  text: string,
  base: FontOpts,
  maxW: number,
  maxLines: number,
  minSize: number,
  maxSize?: number,
): TitleFit {
  const chunks = splitChunks(text.trim()).filter((c) => c.length > 0);

  const layout = (size: number): string[] => {
    const f = { ...base, size };
    const lines: string[] = [];
    let line = "";
    const push = () => {
      const t = line.trimEnd();
      if (t) lines.push(t);
      line = "";
    };
    for (const chunk of chunks) {
      // Hard-split any chunk that cannot fit a line on its own.
      const pieces: string[] = [];
      let piece = "";
      for (const ch of Array.from(chunk)) {
        if (piece && measureLine(ctx, (piece + ch).trimEnd(), f) > maxW) {
          pieces.push(piece);
          piece = ch;
        } else {
          piece += ch;
        }
      }
      if (piece) pieces.push(piece);
      for (const p of pieces) {
        const test = line + p;
        if (!line || measureLine(ctx, test.trimEnd(), f) <= maxW) {
          line = test;
        } else {
          push();
          line = p;
        }
      }
    }
    push();
    return lines;
  };

  let size = Math.min(base.size, maxSize ?? base.size);
  let lines = layout(size);
  while (size > minSize && lines.length > maxLines) {
    size = Math.floor(size * 0.92);
    lines = layout(size);
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    const f = { ...base, size };
    let last = lines[maxLines - 1];
    while (last.length > 1 && measureLine(ctx, `${last}…`, f) > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  return { size, lines };
}

/** Flat capsule label: solid fill, or an outlined tag when `outline` is set. */
export function drawTag(
  rc: RenderContext,
  text: string,
  x: number,
  y: number,
  opts: {
    align?: "left" | "center" | "right";
    size?: number;
    fill?: string;
    color?: string;
    outline?: boolean;
    padX?: number;
    alpha?: number;
    weight?: number;
    family?: string;
    tracking?: number;
  } = {},
): number {
  const ctx = rc.ctx;
  const s = palette(rc);
  const size = opts.size ?? (rc.portrait ? 24 : 17);
  const font = {
    size,
    family: opts.family ?? getStyle(rc.theme, rc.sceneId).fonts.mono,
    weight: opts.weight ?? 700,
    tracking: opts.tracking ?? 0.08,
  };
  const tw = measureLine(ctx, text, font);
  const padX = opts.padX ?? size * 0.82;
  const w = tw + padX * 2;
  const h = size * 2.05;
  let bx = x;
  if (opts.align === "right") bx = x - w;
  else if (opts.align === "center") bx = x - w / 2;
  const by = y - h / 2;
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  if (opts.outline) {
    strokeRoundRect(ctx, bx, by, w, h, h / 2, opts.fill ?? s.fg, 0.42, Math.max(2, size * 0.09));
    drawText(ctx, text, bx + w / 2, y + size * 0.36, {
      ...font,
      color: opts.color ?? s.fg,
      align: "center",
      alpha: 0.92,
    });
  } else {
    fillRoundRect(ctx, bx, by, w, h, h / 2, opts.fill ?? s.accent, 1);
    drawText(ctx, text, bx + w / 2, y + size * 0.36, {
      ...font,
      color: opts.color ?? s.onAccent,
      align: "center",
    });
  }
  ctx.restore();
  return w;
}

/** Flat hairline rule. */
export function rule(
  rc: RenderContext,
  x1: number,
  x2: number,
  y: number,
  alpha = 0.24,
  width = 2,
): void {
  strokeLine(rc.ctx, x1, y, x2, y, palette(rc).fg, alpha, width);
}

/** Shared pop-in transform helper: returns [scale, alpha] for a bouncy reveal. */
export function pop(rc: RenderContext, delay: number, dur = 0.6): { alpha: number; scale: number; lift: number } {
  const p = enter(rc, delay, dur);
  return { alpha: clamp01(p * 1.4), scale: 0.86 + 0.14 * p, lift: (1 - p) * 28 };
}
