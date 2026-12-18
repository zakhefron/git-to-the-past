import type { Ctx2D, RenderContext } from "./types";
import type { Theme } from "@/themes";
import { getScreen, getStyle, rgba } from "@/themes";
import { SCENE_MAP, SCENE_ORDER } from "@/engine/scenes";
import { clamp01, easeInOutCubic } from "./math";
import { drawText, fillRoundRect, measureLine } from "./primitives";
import { drawYearGlyph } from "./yearMark";

// ---------------------------------------------------------------------------
// Stage background — Wrapped-style gradients, auras and one motif per chapter.
// ---------------------------------------------------------------------------

function sceneSeed(sceneId: string): number {
  let n = 7;
  for (let i = 0; i < sceneId.length; i++) n = (n * 31 + sceneId.charCodeAt(i)) >>> 0;
  return n;
}

function star(i: number, seed: number): number {
  const x = Math.sin(i * 127.1 + seed * 0.017) * 43758.5453;
  return x - Math.floor(x);
}

function drawRings(c: Ctx2D, rc: RenderContext, s: ReturnType<typeof getScreen>): void {
  const { w, h } = rc;
  const cx = w * 0.5;
  const cy = h * 0.36;
  const colors = [s.glow, s.accent, s.accent2, s.panelAccent];
  const radii = [0.18, 0.3, 0.44, 0.58, 0.72];
  radii.forEach((r, i) => {
    const radius = Math.max(w, h) * r;
    c.beginPath();
    c.arc(cx, cy, radius, 0, Math.PI * 2);
    c.strokeStyle = rgba(colors[i % colors.length], 0.34 - i * 0.05);
    c.lineWidth = Math.max(10, Math.min(w, h) * (0.012 - i * 0.0015));
    c.stroke();
  });
  // One warm glow behind the year lockup, like a practical on set.
  const glowRadius = Math.max(w, h) * 0.14;
  const glow = c.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
  glow.addColorStop(0, rgba(s.accent, 0.28));
  glow.addColorStop(1, rgba(s.accent, 0));
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
}

function drawRibbons(c: Ctx2D, rc: RenderContext, s: ReturnType<typeof getScreen>): void {
  const { w, h } = rc;
  const colors = [s.glow, s.accent, s.accent2, s.panelAccent];
  c.save();
  c.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const y0 = h * (0.16 + i * 0.19);
    const amp = h * 0.06;
    const width = Math.max(70, w * (0.24 - i * 0.03));
    c.beginPath();
    c.moveTo(-w * 0.1, y0);
    c.bezierCurveTo(
      w * 0.28,
      y0 - amp,
      w * 0.62,
      y0 + amp,
      w * 1.1,
      y0 - amp * 0.4,
    );
    c.strokeStyle = rgba(colors[i % colors.length], 0.3 - i * 0.05);
    c.lineWidth = width;
    c.stroke();
  }
  // A single anamorphic streak reads as a lens flare, not a graphic ribbon.
  c.beginPath();
  c.moveTo(0, h * 0.08);
  c.bezierCurveTo(w * 0.35, h * 0.02, w * 0.65, h * 0.2, w, h * 0.06);
  c.strokeStyle = rgba(s.accent, 0.5);
  c.lineWidth = 7;
  c.stroke();
  c.restore();
}

function drawDiamond(c: Ctx2D, rc: RenderContext, s: ReturnType<typeof getScreen>): void {
  const { w, h } = rc;
  const cols = 7;
  const rows = 7;
  const cell = Math.min(w / cols, h / rows) * 1.5;
  const startX = (w - cell * cols) / 2;
  const startY = h * 0.36 - (cell * rows) / 2;
  const colors = [s.accent, s.accent2, s.glow, s.panelAccent];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const dx = Math.abs(col - 3);
      const dy = Math.abs(row - 3);
      if (dx + dy > 3) continue;
      const x = startX + col * cell;
      const y = startY + row * cell;
      const inset = cell * 0.14;
      fillRoundRect(
        c,
        x + inset,
        y + inset,
        cell - inset * 2,
        cell - inset * 2,
        cell * 0.18,
        colors[(row + col) % colors.length],
        0.22 - (dx + dy) * 0.035,
      );
    }
  }
}

function drawCards(c: Ctx2D, rc: RenderContext, s: ReturnType<typeof getScreen>): void {
  const { w, h, portrait } = rc;
  const seed = sceneSeed(rc.sceneId);
  const count = portrait ? 13 : 10;
  const colors = [s.glow, s.accent, s.accent2, s.panelAccent];
  for (let i = 0; i < count; i++) {
    const x = star(i * 1.31 + 3, seed) * w;
    const y = star(i * 2.17 + 11, seed + 5) * h;
    const cw = w * (0.16 + star(i * 4.19 + 7, seed + 9) * 0.14);
    const ch = cw * 1.45;
    const rot = (star(i * 3.07 + 5, seed + 13) - 0.5) * 0.7;
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    fillRoundRect(
      c,
      -cw / 2,
      -ch / 2,
      cw,
      ch,
      cw * 0.14,
      colors[i % colors.length],
      0.16 + (i % 3) * 0.05,
    );
    c.restore();
  }
}

function drawConfetti(c: Ctx2D, rc: RenderContext, s: ReturnType<typeof getScreen>): void {
  const { w, h } = rc;
  const seed = sceneSeed(rc.sceneId);
  const colors = [s.accent, s.accent2, s.glow, s.panelAccent];
  for (let i = 0; i < 70; i++) {
    const x = star(i * 1.07 + 2, seed) * w;
    const y = star(i * 2.29 + 8, seed + 3) * h;
    const size = 6 + star(i * 5.13 + 4, seed + 11) * 22;
    const color = colors[i % colors.length];
    c.save();
    c.translate(x, y);
    c.rotate(star(i * 4.41 + 6, seed + 17) * Math.PI);
    const kind = i % 3;
    c.fillStyle = rgba(color, 0.22 + (i % 4) * 0.06);
    if (kind === 0) {
      c.beginPath();
      c.arc(0, 0, size / 2, 0, Math.PI * 2);
      c.fill();
    } else if (kind === 1) {
      fillRoundRect(c, -size / 2, -size / 2, size, size, size * 0.24, color, 1);
    } else {
      c.beginPath();
      c.moveTo(0, -size / 2);
      c.lineTo(size / 2, size / 2);
      c.lineTo(-size / 2, size / 2);
      c.closePath();
      c.fill();
    }
    c.restore();
  }
}

function drawCheckers(c: Ctx2D, rc: RenderContext, s: ReturnType<typeof getScreen>): void {
  const { w, h } = rc;
  const cols = 6;
  const cell = w / cols;
  const rows = Math.ceil(h / cell) + 1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if ((row + col) % 2 !== 0) continue;
      const size = cell * 0.94;
      fillRoundRect(c, col * cell + cell * 0.03, row * cell - cell * 0.5, size, size, size * 0.16, s.fg, 0.05);
    }
  }
  // A diagonal checker wave across the middle.
  for (let i = 0; i < 7; i++) {
    const x = i * (w / 6);
    const y = h * 0.42 + (i % 2) * cell * 0.5;
    fillRoundRect(c, x, y, cell * 0.8, cell * 0.8, cell * 0.18, s.accent, 0.14);
  }
}

/** Draw the per-scene Wrapped motif. */
function drawMotif(c: Ctx2D, rc: RenderContext, s: ReturnType<typeof getScreen>): void {
  const style = getStyle(rc.theme, rc.sceneId);
  switch (style.background) {
    case "ribbons":
      drawRibbons(c, rc, s);
      break;
    case "diamond":
      drawDiamond(c, rc, s);
      break;
    case "cards":
      drawCards(c, rc, s);
      break;
    case "confetti":
      drawConfetti(c, rc, s);
      break;
    case "checkers":
      drawCheckers(c, rc, s);
      break;
    case "rings":
    default:
      drawRings(c, rc, s);
      break;
  }
}

// Offscreen cache for the static stage background (gradients / aura / motif /
// scrim). Keyed by theme + scene + dimensions; holds ~4 entries, evicting the
// oldest when full so repeat chapter renders / seeks are a single drawImage.
const BG_CACHE_MAX = 4;
const bgCache = new Map<string, { canvas: HTMLCanvasElement; w: number; h: number }>();

function bgCacheKey(rc: RenderContext): string {
  const { theme, sceneId, portrait, w, h } = rc;
  const style = getStyle(theme, sceneId);
  return `${theme.id}:${theme.mode}:${style.background}:${sceneId}:${portrait ? 1 : 0}:${w}x${h}`;
}

function evictBgCache(): void {
  while (bgCache.size > BG_CACHE_MAX) {
    const first = bgCache.keys().next().value;
    if (first === undefined) break;
    bgCache.delete(first);
  }
}

/** Paint the stage once onto any 2D context (cache canvas or live canvas). */
function paintStage(c: Ctx2D, rc: RenderContext): void {
  const { w, h, portrait, theme, sceneId } = rc;
  const s = getScreen(theme, sceneId);
  const seed = sceneSeed(sceneId);
  const light = theme.mode === "light";

  // Base fill + diagonal gradient: cream dawn on light, Wrapped night on dark.
  c.fillStyle = s.bg;
  c.fillRect(0, 0, w, h);
  const g = c.createLinearGradient(0, 0, w * 0.4, h);
  g.addColorStop(0, s.bg);
  g.addColorStop(0.55, s.bg);
  g.addColorStop(1, s.bg2);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  // Soft aura, upper right.
  const ax = w * 0.82;
  const ay = h * 0.13;
  const ar = Math.max(w, h) * 0.64;
  const aura = c.createRadialGradient(ax, ay, 0, ax, ay, ar);
  aura.addColorStop(0, rgba(s.glow, light ? 0.34 : 0.58));
  aura.addColorStop(0.38, rgba(s.glow, light ? 0.12 : 0.2));
  aura.addColorStop(1, rgba(s.glow, 0));
  c.fillStyle = aura;
  c.fillRect(0, 0, w, h);

  // Secondary accent haze, lower left.
  const bx = w * 0.08;
  const by = h * 0.9;
  const br = Math.max(w, h) * 0.56;
  const haze = c.createRadialGradient(bx, by, 0, bx, by, br);
  haze.addColorStop(0, rgba(s.accent, light ? 0.12 : 0.16));
  haze.addColorStop(0.5, rgba(s.accent2, light ? 0.05 : 0.06));
  haze.addColorStop(1, rgba(s.accent2, 0));
  c.fillStyle = haze;
  c.fillRect(0, 0, w, h);

  // The chapter's signature motif replaces the generic star field.
  drawMotif(c, rc, s);

  // A touch of sparkle on dark sheets; light sheets stay clean and warm.
  if (!light) {
    const count = portrait ? 46 : 34;
    for (let i = 0; i < count; i++) {
      const x = star(i * 1.37 + 1, seed) * w;
      const y = star(i * 2.71 + 9, seed + 3) * h * 0.94;
      const big = star(i * 5.13 + 4, seed + 11) > 0.88;
      const radius = big ? (portrait ? 3.1 : 2.4) : portrait ? 1.5 : 1.2;
      const alpha = 0.08 + star(i * 3.3 + 2, seed + 7) * (big ? 0.34 : 0.2);
      c.fillStyle = i % 11 === 4 ? rgba(s.accent, alpha * 0.9) : rgba("#FFFFFF", alpha);
      c.beginPath();
      c.arc(x, y, radius, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Film grain: sparse, deterministic speckle rather than a noisy overlay.
  if (theme.grain > 0.001) {
    const grains = portrait ? 340 : 260;
    for (let i = 0; i < grains; i++) {
      const x = star(i * 1.91 + 13, seed) * w;
      const y = star(i * 3.17 + 29, seed + 2) * h;
      const size = star(i * 4.73 + 7, seed + 5) > 0.82 ? 3 : 2;
      const tone = star(i * 5.11 + 17, seed + 8);
      c.fillStyle = tone > 0.5
        ? rgba("#FFFFFF", theme.grain * 0.16)
        : rgba("#000000", theme.grain * 0.22);
      c.fillRect(x, y, size, size);
    }
  }

  // Restrained cinematic vignette; light sheets keep their lift.
  if (theme.vignette > 0.001) {
    const vg = c.createRadialGradient(
      w * 0.5,
      h * 0.46,
      Math.max(w, h) * 0.25,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.78,
    );
    vg.addColorStop(0, rgba("#000000", 0));
    vg.addColorStop(1, rgba("#000000", light ? theme.vignette * 0.25 : theme.vignette));
    c.fillStyle = vg;
    c.fillRect(0, 0, w, h);
  }

  // Bottom scrim: a dark lift for light type at night, a soft warm haze by day.
  const scrim = c.createLinearGradient(0, h * 0.8, 0, h);
  if (light) {
    scrim.addColorStop(0, "rgba(255,244,230,0)");
    scrim.addColorStop(1, "rgba(255,244,230,0.42)");
  } else {
    scrim.addColorStop(0, "rgba(3,4,12,0)");
    scrim.addColorStop(1, "rgba(3,4,12,0.38)");
  }
  c.fillStyle = scrim;
  c.fillRect(0, h * 0.8, w, h * 0.2);
}

function getCachedBackground(rc: RenderContext): HTMLCanvasElement | null {
  const key = bgCacheKey(rc);
  const hit = bgCache.get(key);
  if (hit) {
    bgCache.delete(key);
    bgCache.set(key, hit);
    return hit.canvas;
  }
  if (typeof document === "undefined") return null;
  const { w, h } = rc;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) return null;
  paintStage(c, rc);
  bgCache.set(key, { canvas, w, h });
  evictBgCache();
  return canvas;
}

export function paintBackground(rc: RenderContext): void {
  const { ctx, w, h } = rc;
  const cached = getCachedBackground(rc);
  if (cached) {
    ctx.drawImage(cached, 0, 0, w, h);
    return;
  }
  // Fallback: paint directly if caching isn't available.
  paintBackgroundDirect(rc);
}

function paintBackgroundDirect(rc: RenderContext): void {
  rc.ctx.save();
  paintStage(rc.ctx, rc);
  rc.ctx.restore();
}

// ---------------------------------------------------------------------------
// Persistent story chrome — progress ticks, brand pill, handle + edition.
// ---------------------------------------------------------------------------

/** How visible the persistent chrome is at this moment. */
function chromeAlpha(_rc: RenderContext): number {
  return 1;
}

export function paintOverlay(rc: RenderContext): void {
  const { ctx, theme, portrait, data, sceneId, t, duration } = rc;
  const w = rc.w;
  const h = rc.h;
  const s = getScreen(theme, sceneId);
  const fg = s.fg;
  const mono = getStyle(theme, sceneId).fonts.mono;
  const mx = portrait ? 80 : 112;
  const idx = SCENE_MAP[sceneId]?.index ?? 1;
  const total = SCENE_ORDER.length;
  const alpha = chromeAlpha(rc);
  if (alpha <= 0.001) return;

  const progress = clamp01(t / Math.max(0.001, duration));

  ctx.save();
  ctx.globalAlpha *= alpha;

  // --- Story progress ticks (top) -----------------------------------------
  const segGap = portrait ? 10 : 8;
  const segH = portrait ? 8 : 6;
  const segY = portrait ? 58 : 36;
  const segW = (w - mx * 2 - segGap * (total - 1)) / total;
  for (let i = 0; i < total; i++) {
    const sx = mx + i * (segW + segGap);
    const done = i + 1 < idx;
    const current = i + 1 === idx;
    fillRoundRect(ctx, sx, segY, segW, segH, segH / 2, fg, 0.18);
    if (done) {
      fillRoundRect(ctx, sx, segY, segW, segH, segH / 2, fg, 0.94);
    } else if (current && progress > 0) {
      fillRoundRect(ctx, sx, segY, Math.max(segH, segW * progress), segH, segH / 2, fg, 0.96);
    }
  }

  // --- Brand row -----------------------------------------------------------
  const rowY = portrait ? 136 : 86;
  const brandSize = portrait ? 24 : 17;
  const brandFont = { size: brandSize, family: mono, weight: 700, tracking: 0.16 };
  const brandText = "GitToThePast";
  const brandW = measureLine(ctx, brandText, brandFont);
  const pillH = portrait ? 54 : 38;
  const pillPadL = portrait ? 64 : 46;
  const pillPadR = portrait ? 26 : 18;
  const pillW = brandW + pillPadL + pillPadR;
  fillRoundRect(ctx, mx, rowY - pillH / 2, pillW, pillH, pillH / 2, fg, 0.1);
  // GitToThePast mark: orange G, grey Y on a charcoal tile.
  drawYearGlyph(
    ctx,
    mx + (portrait ? 32 : 23),
    rowY + 1,
    portrait ? 30 : 21,
    s.panelAccent,
    1,
  );
  drawText(ctx, brandText, mx + pillPadL, rowY + brandSize * 0.36, {
    ...brandFont,
    color: fg,
    alpha: 0.94,
  });

  const pillText = `${String(idx).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  const pillSize = portrait ? 23 : 16;
  const pillFont = { size: pillSize, family: mono, weight: 700, tracking: 0.1 };
  const counterW = measureLine(ctx, pillText, pillFont);
  drawText(ctx, pillText, w - mx, rowY + pillSize * 0.36, {
    ...pillFont,
    color: fg,
    align: "right",
    alpha: 0.82,
  });
  if (!portrait) {
    drawText(ctx, SCENE_MAP[sceneId].shortTitle.toUpperCase(), w - mx - counterW - 28, rowY + pillSize * 0.36, {
      ...pillFont,
      size: pillSize - 2,
      color: fg,
      align: "right",
      alpha: 0.5,
    });
  }

  // --- Bottom credits ------------------------------------------------------
  const handle = `@${data.username}`;
  const handleSize = portrait ? 32 : 22;
  const handleBase = portrait ? h - 124 : h - 64;
  drawText(ctx, handle, mx, handleBase, {
    size: handleSize,
    family: mono,
    weight: 700,
    tracking: -0.01,
    color: fg,
    alpha: 0.95,
  });
  const editionSize = portrait ? 19 : 13;
  drawText(ctx, `${data.year} EDITION`, mx, portrait ? h - 86 : h - 36, {
    size: editionSize,
    family: mono,
    weight: 600,
    tracking: 0.18,
    color: fg,
    alpha: 0.6,
  });
  if (portrait) {
    drawText(ctx, SCENE_MAP[sceneId].shortTitle.toUpperCase(), w - mx, h - 124, {
      size: 20,
      family: mono,
      weight: 600,
      tracking: 0.16,
      color: fg,
      align: "right",
      alpha: 0.6,
    });
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Scene transitions — the next story grows out of a small element of the last.
// ---------------------------------------------------------------------------

/**
 * The small element each chapter hands to the next one, as a rect of the
 * frame (0..1). The next scene expands from it like a card opening up.
 */
const TRANSITION_ANCHORS: Record<string, { cx: number; cy: number; w: number; h: number }> = {
  opening: { cx: 0.868, cy: 0.675, w: 0.174, h: 0.098 },
  journey: { cx: 0.283, cy: 0.274, w: 0.418, h: 0.09 },
  dna: { cx: 0.5, cy: 0.47, w: 0.85, h: 0.18 },
  projects: { cx: 0.5, cy: 0.655, w: 0.393, h: 0.257 },
  impact: { cx: 0.5, cy: 0.418, w: 0.852, h: 0.199 },
  personality: { cx: 0.5, cy: 0.418, w: 0.852, h: 0.172 },
  finale: { cx: 0.5, cy: 0.245, w: 0.148, h: 0.083 },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Rounded-rect path used as a clip for the incoming scene. */
function roundedRectPath(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function compositeTransition(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  from: CanvasImageSource,
  to: CanvasImageSource,
  p: number,
  theme: Theme,
  w: number,
  h: number,
  globalTime: number,
  fromSceneId?: RenderContext["sceneId"],
  toSceneId?: RenderContext["sceneId"],
): void {
  void globalTime;
  const prog = clamp01(p);
  const e = easeInOutCubic(prog);
  const incoming = toSceneId ?? fromSceneId ?? "opening";
  const outgoing = fromSceneId ?? incoming;
  const inc = getScreen(theme, incoming);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.imageSmoothingEnabled = true;
  const bg = ctx.createLinearGradient(0, 0, w * 0.35, h);
  bg.addColorStop(0, inc.bg);
  bg.addColorStop(1, inc.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const anchor = TRANSITION_ANCHORS[outgoing] ?? { cx: 0.5, cy: 0.5, w: 0.5, h: 0.3 };
  const ax = anchor.cx * w;
  const ay = anchor.cy * h;
  const aw = Math.max(24, anchor.w * w);
  const ah = Math.max(24, anchor.h * h);

  // The outgoing story drifts up and scales slightly, like a page pushing back.
  ctx.save();
  const scale = 1 + 0.05 * e;
  ctx.translate(ax, ay);
  ctx.scale(scale, scale);
  ctx.translate(-ax, -ay);
  ctx.globalAlpha = 1 - 0.25 * e;
  ctx.drawImage(from, 0, 0, w, h);
  ctx.restore();

  // The incoming story opens from the anchor element: its rect grows to the
  // full frame while the corner radius melts away.
  const x = lerp(ax - aw / 2, 0, e);
  const y = lerp(ay - ah / 2, 0, e);
  const rw = lerp(aw, w, e);
  const rh = lerp(ah, h, e);
  const radius = Math.min(aw, ah) * 0.3 * (1 - e);
  ctx.save();
  roundedRectPath(ctx, x, y, rw, rh, radius);
  ctx.clip();
  ctx.drawImage(to, 0, 0, w, h);
  ctx.restore();
  ctx.restore();
}

