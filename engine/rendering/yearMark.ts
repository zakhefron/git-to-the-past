import type { Ctx2D } from "./types";
import { drawText, fillRoundRect, measureLine } from "./primitives";

const TILE = "#262A33";
const ORANGE = "#FF7A1F";
const GREY = "#D9DDE4";
const MARK_FONT = { family: "Unbounded Variable", weight: 800, tracking: -0.03 };

/**
 * The GitToThePast monogram: a rounded charcoal tile carrying "GTTP" set in the
 * same Unbounded display face as the wordmark, one cap height for every letter
 * — an orange "G" for Git and pale-grey "TTP" for ToThePast. Coordinates are
 * the centre of the tile; `size` is its full width/height.
 */
export function drawGYMark(
  ctx: Ctx2D,
  cx: number,
  cy: number,
  size: number,
  _accent?: string,
  alpha = 1,
): void {
  if (alpha <= 0.001 || size <= 0) return;
  const s = size;
  const x = cx - s / 2;
  const y = cy - s / 2;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha);

  // Charcoal tile with a hairline edge so it reads on any chapter colour.
  fillRoundRect(ctx, x, y, s, s, s * 0.27, TILE, 1);
  ctx.save();
  ctx.beginPath();
  const r = s * 0.27;
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + s, y, x + s, y + s, r);
  ctx.arcTo(x + s, y + s, x, y + s, r);
  ctx.arcTo(x, y + s, x, y, r);
  ctx.arcTo(x, y, x + s, y, r);
  ctx.closePath();
  ctx.strokeStyle = "rgba(217,221,228,0.22)";
  ctx.lineWidth = Math.max(1, s * 0.024);
  ctx.stroke();
  ctx.restore();

  // Fit "GTTP" to most of the tile width, then draw G orange and TTP grey.
  let fontSize = s * 0.4;
  let width = measureLine(ctx, "GTTP", { ...MARK_FONT, size: fontSize });
  if (width > s * 0.86) {
    fontSize *= (s * 0.86) / width;
    width = measureLine(ctx, "GTTP", { ...MARK_FONT, size: fontSize });
  }
  const gWidth = measureLine(ctx, "G", { ...MARK_FONT, size: fontSize });
  const left = cx - width / 2;
  drawText(ctx, "G", left, cy, {
    ...MARK_FONT,
    size: fontSize,
    color: ORANGE,
    align: "left",
    baseline: "middle",
  });
  drawText(ctx, "TTP", left + gWidth, cy, {
    ...MARK_FONT,
    size: fontSize,
    color: GREY,
    align: "left",
    baseline: "middle",
  });

  ctx.restore();
}

/** Kept as an alias so older scene imports keep working. */
export const drawYearGlyph = drawGYMark;
/** Kept as an alias; both call sites use centre coordinates. */
export const drawYearTile = drawGYMark;
