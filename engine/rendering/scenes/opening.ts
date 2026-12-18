import type { RenderContext } from "../types";
import { drawAvatar, drawText, fillRoundRect, fitSize, measureLine } from "../primitives";
import { clamp01, easeOutCubic, easeOutExpo, hash1, phase, TAU } from "../math";
import { bodyFont, displayFont, drawKicker, frame, monoFont, outro, palette } from "./common";
import { drawGYMark } from "../yearMark";

/**
 * Chapter 01 — Opening Credits.
 * A flat colour sheet, the year set as big as it goes, and one clear hello.
 */
export function drawOpening(rc: RenderContext): void {
  const { ctx, w, t, duration, portrait, data } = rc;
  const s = palette(rc);
  const F = frame(rc);
  const { mx, cw } = F;
  const k = Math.max(0.35, duration / 4.5);
  const out = outro(rc, 0.22);

  ctx.save();
  ctx.globalAlpha *= out;

  const handle = `@${data.username}`;
  const name = data.profile.name;
  const year = String(data.year);
  const yearA = year.slice(0, 2);
  const yearB = year.slice(2);

  // ---- Kicker -------------------------------------------------------------
  const kickIn = easeOutExpo(phase(t, 0.04 * k, 0.5 * k));
  if (kickIn > 0) {
    drawKicker(rc, "THIS WAS YOUR YEAR IN CODE", mx, F.top + 22, { alpha: 0.72 * kickIn });
  }

  if (portrait) {
    // ---- Giant stacked 20 / 26 -------------------------------------------
    const top = F.top + 88;
    const base = displayFont(rc, 720);
    const widthFit = Math.min(fitSize(ctx, yearA, base, cw, 120), fitSize(ctx, yearB, base, cw, 120));
    const size = Math.min(widthFit, (1462 - top) / 1.59);
    const capH = size * 0.74;
    const lineStep = size * 0.85;
    const b1 = top + capH;
    const b2 = b1 + lineStep;

    const p1 = easeOutExpo(phase(t, 0.1 * k, 0.62 * k));
    const p2 = easeOutExpo(phase(t, 0.22 * k, 0.62 * k));
    const drawGiant = (text: string, yBase: number, p: number) => {
      if (p <= 0) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(mx - 30, yBase - capH - 24, cw + 60, capH + 40);
      ctx.clip();
      drawText(ctx, text, mx, yBase + (1 - p) * size * 0.95, {
        ...base,
        size,
        color: s.fg,
      });
      ctx.restore();
    };
    drawGiant(yearA, b1, p1);
    drawGiant(yearB, b2, p2);

    // Flat accent block as a full stop when a condensed face leaves room.
    const w26 = measureLine(ctx, yearB, base);
    const blk = size * 0.19;
    const gap = size * 0.06;
    if (mx + w26 + gap + blk <= mx + cw + 1 && p2 > 0) {
      ctx.save();
      ctx.translate(mx + w26 + gap + blk / 2, b2 - blk / 2);
      ctx.scale(0.4 + 0.6 * p2, 0.4 + 0.6 * p2);
      fillRoundRect(ctx, -blk / 2, -blk / 2, blk, blk, blk * 0.26, s.accent, 1);
      ctx.restore();
    }

    // ---- Contribution tiles + rewind sticker ------------------------------
    const tilesIn = easeOutExpo(phase(t, 0.72 * k, 0.7 * k));
    if (tilesIn > 0) {
      const cols = 7;
      const rows = 4;
      const tile = 46;
      const gap = 12;
      const gridX = mx;
      const gridY = 1146;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const ap = easeOutExpo(phase(t, (0.74 + idx * 0.022) * k, 0.5 * k));
          if (ap <= 0) continue;
          const h = hash1(idx * 17 + data.year);
          const level = h > 0.82 ? 0.92 : h > 0.62 ? 0.58 : h > 0.4 ? 0.32 : 0.16;
          const tx = gridX + c * (tile + gap);
          const ty = gridY + r * (tile + gap) + (1 - ap) * 14;
          const color = idx === 17 ? s.accent : s.fg;
          ctx.save();
          ctx.globalAlpha *= ap;
          fillRoundRect(ctx, tx, ty, tile, tile, 12, color, idx === 17 ? 1 : level);
          ctx.restore();
        }
      }
    }

    // Tilted accent sticker with the GitToThePast mark.
    const stickerIn = easeOutExpo(phase(t, 0.92 * k, 0.66 * k));
    if (stickerIn > 0) {
      const side = 188;
      const scx = w - mx - 142;
      const scy = 1296;
      ctx.save();
      ctx.globalAlpha *= clamp01(stickerIn * 1.4);
      ctx.translate(scx, scy + (1 - stickerIn) * 30);
      ctx.rotate(0.1 - (1 - stickerIn) * 0.14);
      const sc = 0.72 + 0.28 * stickerIn;
      ctx.scale(sc, sc);
      fillRoundRect(ctx, -side / 2 + 11, -side / 2 + 13, side, side, 46, s.accent2, 0.96);
      // GitToThePast mark: orange G and grey Y on a charcoal tile.
      drawGYMark(ctx, 0, 2, side, s.accent, 1);
      ctx.restore();
    }

    // ---- Caption ----------------------------------------------------------
    const readyIn = easeOutExpo(phase(t, 1.02 * k, 0.6 * k));
    if (readyIn > 0) {
      drawText(ctx, "Your year in code is ready.", mx, 1492 + (1 - readyIn) * 16, bodyFont(rc, 34, {
        weight: 700,
        color: s.fg,
        tracking: -0.02,
        alpha: readyIn,
      }));
    }

    // ---- Identity row -----------------------------------------------------
    const idIn = easeOutExpo(phase(t, 1.18 * k, 0.68 * k));
    if (idIn > 0) {
      const avHalf = 50;
      const avCY = 1592;
      const avCX = mx + avHalf + 2;
      const avScale = 0.5 + 0.5 * easeOutExpo(phase(t, 1.18 * k, 0.62 * k));
      drawAvatar(ctx, rc, avCX, avCY, avHalf, {
        rotate: -0.075,
        alpha: clamp01(idIn * 1.5),
        scale: Math.max(0.001, avScale),
        ring: s.fg,
        ringWidth: 5,
      });

      const tx = mx + avHalf * 2 + 28;
      const maxTextW = mx + cw - tx;
      const hBase = displayFont(rc, 60);
      const hSize = fitSize(ctx, handle, hBase, maxTextW, 30);
      const slide = (1 - idIn) * 28;
      drawText(ctx, handle, tx + slide, 1596, { ...hBase, size: hSize, alpha: idIn });
      if (name) {
        const nIn = easeOutExpo(phase(t, 1.32 * k, 0.62 * k));
        drawText(ctx, name, tx + (1 - nIn) * 22, 1640, {
          ...bodyFont(rc, 30, { weight: 500, alpha: 0.74 * nIn }),
          color: s.fg,
        });
      }
    }

    // ---- Caption ----------------------------------------------------------
    const capIn = easeOutExpo(phase(t, 1.46 * k, 0.6 * k));
    if (capIn > 0) {
      drawText(ctx, `JAN 1 — DEC 31, ${year}`, mx, 1702, monoFont(rc, 20, {
        weight: 600,
        tracking: 0.09,
        alpha: 0.6 * capIn,
      }));
    }
  } else {
    // ---- Landscape: one-line year + text block, collage on the right ------
    const top = F.top + 92;
    const base = displayFont(rc, 480);
    const size = Math.min(fitSize(ctx, `${year}.`, base, 1040, 140), 420);
    const capH = size * 0.74;
    const baseY = top + capH;
    const p1 = easeOutExpo(phase(t, 0.1 * k, 0.66 * k));
    if (p1 > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(mx - 30, baseY - capH - 24, 1100, capH + 40);
      ctx.clip();
      drawText(ctx, year, mx, baseY + (1 - p1) * size * 0.95, { ...base, size, color: s.fg });
      ctx.restore();
      const w = measureLine(ctx, year, { ...base, size });
      const blk = size * 0.17;
      const gap = size * 0.035;
      ctx.save();
      ctx.translate(mx + w + gap + blk / 2, baseY - blk / 2);
      ctx.scale(0.4 + 0.6 * p1, 0.4 + 0.6 * p1);
      fillRoundRect(ctx, -blk / 2, -blk / 2, blk, blk, blk * 0.26, s.accent, 1);
      ctx.restore();
    }

    // Identity text block.
    const idIn = easeOutExpo(phase(t, 1.2 * k, 0.66 * k));
    if (idIn > 0) {
      const hBase = displayFont(rc, 78);
      const hSize = fitSize(ctx, handle, hBase, 900, 40);
      drawText(ctx, handle, mx + (1 - idIn) * 28, 744, { ...hBase, size: hSize, alpha: idIn });
      if (name) {
        const nIn = easeOutExpo(phase(t, 1.36 * k, 0.62 * k));
        drawText(ctx, name, mx + (1 - nIn) * 22, 792, {
          ...bodyFont(rc, 32, { weight: 500, alpha: 0.74 * nIn }),
          color: s.fg,
        });
      }
    }
    const capIn = easeOutExpo(phase(t, 1.56 * k, 0.6 * k));
    if (capIn > 0) {
      drawText(ctx, `JAN 1 — DEC 31, ${year}`, mx, 900, monoFont(rc, 18, {
        weight: 600,
        tracking: 0.1,
        alpha: 0.6 * capIn,
      }));
    }

    // Right-hand collage: flat circle, accent chip and the avatar tile.
    const compIn = easeOutExpo(phase(t, 0.42 * k, 0.8 * k));
    if (compIn > 0) {
      const ccx = rc.w - mx - 270;
      const ccy = 505;
      ctx.save();
      ctx.globalAlpha *= clamp01(compIn);
      ctx.fillStyle = s.accent2;
      ctx.beginPath();
      ctx.arc(ccx + 46, ccy + 44, 236, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.translate(ccx - 238, ccy - 168 + (1 - compIn) * 44);
      ctx.rotate(0.14);
      fillRoundRect(ctx, -52, -52, 104, 104, 30, s.accent, 1);
      ctx.restore();
      ctx.restore();

      drawAvatar(ctx, rc, ccx, ccy, 168, {
        rotate: -0.07 + (1 - compIn) * 0.12,
        scale: 0.72 + 0.28 * compIn,
        alpha: clamp01(compIn * 1.5),
        ring: s.fg,
        ringWidth: 11,
      });
    }
  }

  ctx.restore();
}
