import type { Ctx2D, RenderContext } from "./types";
import { clamp01, easeOutCubic, easeOutExpo, phase, TAU } from "./math";
import { getScreen, getStyle } from "@/themes";

export interface FontOpts {
  size: number;
  family?: string;
  weight?: number | string;
  italic?: boolean;
  /** Letter spacing in em. */
  tracking?: number;
}

export function fontString(o: FontOpts): string {
  const style = o.italic ? "italic " : "";
  const weight = o.weight ?? 400;
  return `${style}${weight} ${o.size}px ${o.family ?? "sans-serif"}`;
}

export interface TextOpts extends FontOpts {
  color?: string | CanvasGradient;
  alpha?: number;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  /** Glow radius in design pixels (0 disables). */
  glow?: number;
  glowColor?: string | CanvasGradient;
  shadowColor?: string;
  shadowBlur?: number;
  shadowY?: number;
  /** Extra line spacing multiplier. */
  lineHeight?: number;
  stroke?: { color: string; width: number };
  maxWidth?: number;
}

/** Width of a single line including tracking. */
export function measureLine(ctx: Ctx2D, text: string, o: FontOpts): number {
  ctx.save();
  ctx.font = fontString(o);
  const tracking = (o.tracking ?? 0) * o.size;
  let width = 0;
  const chars = Array.from(text);
  if (!tracking) {
    width = ctx.measureText(text).width;
  } else {
    for (let i = 0; i < chars.length; i++) {
      width += ctx.measureText(chars[i]).width;
      if (i < chars.length - 1) width += tracking;
    }
  }
  ctx.restore();
  return width;
}

/**
 * Draw (possibly multiline) text with optional per-glyph tracking, glow and
 * stroke. Returns the widest line's width.
 */
export function drawText(
  ctx: Ctx2D,
  text: string,
  x: number,
  y: number,
  o: TextOpts,
): number {
  const lines = text.split("\n");
  const align = o.align ?? "left";
  const baseline = o.baseline ?? "alphabetic";
  const tracking = (o.tracking ?? 0) * o.size;
  const lh = (o.lineHeight ?? 1.12) * o.size;

  ctx.save();
  ctx.font = fontString(o);
  ctx.textBaseline = baseline;
  ctx.textAlign = "left";
  if (o.alpha != null) ctx.globalAlpha *= clamp01(o.alpha);
  ctx.fillStyle = o.color ?? "#ffffff";
  if (o.glow && o.glow > 0) {
    ctx.shadowColor = typeof o.glowColor === "string" ? o.glowColor : typeof o.color === "string" ? o.color : "#ffffff";
    ctx.shadowBlur = o.glow;
  } else if (o.shadowColor) {
    ctx.shadowColor = o.shadowColor;
    ctx.shadowBlur = o.shadowBlur ?? 24;
    ctx.shadowOffsetY = o.shadowY ?? 8;
  }

  let maxWidth = 0;
  const lineWidths = lines.map((line) => measureLine(ctx, line, o));
  maxWidth = Math.max(...lineWidths);

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const ly = y + li * lh;
    const lw = lineWidths[li];
    let cursorX = x;
    if (align === "center") cursorX = x - lw / 2;
    else if (align === "right") cursorX = x - lw;
    const chars = Array.from(line);

    if (!tracking) {
      // Single fillText keeps kerning intact.
      const drawOne = (fill: boolean, stroke: boolean) => {
        if (fill) ctx.fillText(line, cursorX, ly, o.maxWidth);
        if (stroke && o.stroke) {
          ctx.save();
          ctx.shadowColor = "transparent";
          ctx.strokeStyle = o.stroke.color;
          ctx.lineWidth = o.stroke.width;
          ctx.strokeText(line, cursorX, ly, o.maxWidth);
          ctx.restore();
        }
      };
      if (o.stroke) drawOne(false, true);
      drawOne(true, false);
    } else {
      ctx.textAlign = "left";
      let cx = cursorX;
      for (let ci = 0; ci < chars.length; ci++) {
        const ch = chars[ci];
        if (o.stroke) {
          ctx.save();
          const savedShadow = ctx.shadowColor;
          ctx.shadowColor = "transparent";
          ctx.strokeStyle = o.stroke.color;
          ctx.lineWidth = o.stroke.width;
          ctx.strokeText(ch, cx, ly);
          ctx.shadowColor = savedShadow;
          ctx.restore();
          // Re-apply fill style in case restore touched state.
          ctx.fillStyle = o.color ?? "#ffffff";
        }
        ctx.fillText(ch, cx, ly);
        cx += ctx.measureText(ch).width + tracking;
      }
      ctx.fillStyle = o.color ?? "#ffffff";
    }
  }
  ctx.restore();
  return maxWidth;
}

/** Shrink font size until the single line fits maxWidth. */
export function fitSize(
  ctx: Ctx2D,
  text: string,
  o: FontOpts,
  maxWidth: number,
  minSize = 12,
): number {
  let size = o.size;
  while (size > minSize && measureLine(ctx, text, { ...o, size }) > maxWidth) {
    size *= 0.94;
  }
  return Math.max(minSize, Math.floor(size));
}

/** Wrap text into lines that fit maxWidth. Explicit newlines are preserved. */
export function wrapLines(
  ctx: Ctx2D,
  text: string,
  maxWidth: number,
  o: FontOpts,
): string[] {
  ctx.save();
  ctx.font = fontString(o);
  const out: string[] = [];
  const paragraphs = text.split(/\n+/);
  const tracking = (o.tracking ?? 0) * o.size;
  const widthOf = (s: string) =>
    tracking
      ? Array.from(s).reduce((w, ch, i) => w + ctx.measureText(ch).width + (i < s.length - 1 ? tracking : 0), 0)
      : ctx.measureText(s).width;

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (widthOf(test) <= maxWidth || !line) {
        line = test;
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  ctx.restore();
  return out;
}

export function fitLines(
  ctx: Ctx2D,
  text: string,
  maxWidth: number,
  maxLines: number,
  o: FontOpts,
): string[] {
  const lines = wrapLines(ctx, text, maxWidth, o);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  const ell = "…";
  while (last.length > 1 && measureLine(ctx, `${last}${ell}`, o) > maxWidth) {
    last = last.slice(0, -1);
  }
  kept[maxLines - 1] = `${last.trimEnd()}${ell}`;
  return kept;
}

export function drawLines(
  ctx: Ctx2D,
  lines: string[],
  x: number,
  y: number,
  o: TextOpts & { lineHeightPx?: number; stagger?: number; progress?: number },
): void {
  const lh = o.lineHeightPx ?? (o.lineHeight ?? 1.3) * o.size;
  lines.forEach((line, i) => {
    const local = o.progress == null ? 1 : clamp01((o.progress - i * (o.stagger ?? 0.08)) / (1 - (lines.length - 1) * (o.stagger ?? 0.08)));
    if (local <= 0) return;
    drawText(ctx, line, x, y + i * lh, { ...o, alpha: (o.alpha ?? 1) * local });
  });
}

/** Animate a number from 0 to target. */
export function countUp(
  t: number,
  start: number,
  dur: number,
  target: number,
  easing: (t: number) => number = easeOutExpo,
): number {
  return Math.round(target * easing(phase(t, start, dur)));
}

export function formatInt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function strokeLine(
  ctx: Ctx2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  alpha = 1,
  width = 1,
  dash?: number[],
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  if (dash) ctx.setLineDash(dash);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/** A line that draws itself from x1,y1 to x2,y2 as progress goes 0→1. */
export function drawRevealLine(
  ctx: Ctx2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  progress: number,
  color: string,
  alpha = 1,
  width = 1,
): void {
  const p = clamp01(progress);
  if (p <= 0) return;
  strokeLine(ctx, x1, y1, x1 + (x2 - x1) * p, y1 + (y2 - y1) * p, color, alpha, width);
}

export function roundedRect(
  ctx: Ctx2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

export function fillRoundRect(
  ctx: Ctx2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  roundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

export function strokeRoundRect(
  ctx: Ctx2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
  alpha = 1,
  width = 1,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  roundedRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function avatarInitials(rc: RenderContext): string {
  const name = rc.data.profile.name || rc.data.profile.login;
  const parts = name.replace(/[^a-zA-Z0-9\s-]/g, " ").trim().split(/[\s-]+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/**
 * Rounded-square avatar tile: flat offset shadow, thick plain border, slight
 * tilt. Falls back to a flat colour tile with initials when GitHub's avatar
 * could not be loaded (e.g. offline).
 */
export function drawAvatar(
  ctx: Ctx2D,
  rc: RenderContext,
  cx: number,
  cy: number,
  half: number,
  opts: {
    ring?: string;
    ringWidth?: number;
    alpha?: number;
    scale?: number;
    rotate?: number;
    radius?: number;
    shadow?: boolean;
  } = {},
): void {
  const { theme, assets } = rc;
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0) return;
  const r = half * (opts.scale ?? 1);
  const rot = opts.rotate ?? 0;
  const corner = opts.radius ?? r * 0.36;
  const screen = getScreen(theme, rc.sceneId);

  ctx.save();
  ctx.globalAlpha *= clamp01(alpha);
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // Flat offset shadow.
  if (opts.shadow !== false) {
    fillRoundRect(ctx, -r + r * 0.055, -r + r * 0.085, r * 2, r * 2, corner, "#000000", 0.2);
  }

  // Plain border sitting outside the tile.
  const border = opts.ringWidth ?? Math.max(4, r * 0.075);
  if (opts.ring !== "none") {
    fillRoundRect(
      ctx,
      -r - border,
      -r - border,
      r * 2 + border * 2,
      r * 2 + border * 2,
      corner + border,
      opts.ring ?? "#ffffff",
      0.97,
    );
  }

  // Tile.
  ctx.save();
  roundedRect(ctx, -r, -r, r * 2, r * 2, corner);
  ctx.clip();
  if (assets.avatar) {
    const img = assets.avatar;
    const iw = "width" in img ? Number(img.width) : r * 2;
    const ih = "height" in img ? Number(img.height) : r * 2;
    const side = Math.min(iw, ih);
    const sx = (iw - side) / 2;
    const sy = (ih - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, -r, -r, r * 2, r * 2);
  } else {
    const style = getStyle(theme, rc.sceneId);
    ctx.fillStyle = screen.accent;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    drawText(ctx, avatarInitials(rc), 0, r * 0.02, {
      size: r * 0.94,
      family: style.fonts.display,
      weight: style.displayWeight,
      tracking: style.titleTracking,
      color: screen.onAccent,
      align: "center",
      baseline: "middle",
    });
  }
  ctx.restore();
  ctx.restore();
}
