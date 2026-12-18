import type { RenderContext } from "../types";
import { drawAvatar, drawText, fillRoundRect, fitSize, measureLine, withAlpha } from "../primitives";
import { clamp01, easeInCubic, easeOutCubic, easeOutExpo, phase } from "../math";
import { resolveHighlights } from "@/engine/analytics/highlights";
import { CAP, bodyFont, displayFont, drawKicker, frame, monoFont, outro, palette, wrapText } from "./common";
import { drawGYMark } from "../yearMark";

/** Centered display line that clip-reveals upward. */
function revealCentered(
  rc: RenderContext,
  text: string,
  cx: number,
  top: number,
  maxW: number,
  baseSize: number,
  color: string,
  p: number,
): number {
  const { ctx } = rc;
  const base = displayFont(rc, baseSize, { color });
  const size = fitSize(ctx, text, base, maxW, 40);
  const capH = size * CAP;
  if (p > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - maxW / 2 - 24, top - 16, maxW + 48, capH + 32);
    ctx.clip();
    drawText(ctx, text, cx, top + capH + (1 - p) * size * 0.7, {
      ...base,
      size,
      align: "center",
    });
    ctx.restore();
  }
  return capH;
}

/** Left-aligned display line that clip-reveals upward. */
function revealLeft(
  rc: RenderContext,
  text: string,
  x: number,
  top: number,
  maxW: number,
  baseSize: number,
  color: string,
  p: number,
): { size: number; bottom: number } {
  const { ctx } = rc;
  const base = displayFont(rc, baseSize, { color });
  const size = fitSize(ctx, text, base, maxW, 40);
  const capH = size * CAP;
  if (p > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 20, top - 16, maxW + 40, capH + 32);
    ctx.clip();
    drawText(ctx, text, x, top + capH + (1 - p) * size * 0.7, { ...base, size });
    ctx.restore();
  }
  return { size, bottom: top + capH };
}

export function drawFinale(rc: RenderContext): void {
  const { ctx, w, t, duration, portrait, data } = rc;
  const s = palette(rc);
  const F = frame(rc);
  const { mx, cw, cx } = F;
  const k = duration / 6; // reference timeline is 6 seconds
  const out = outro(rc, 0.22);

  const handle = `@${data.username}`;
  const yearText = `${data.year}.`;
  const url = data.profile.htmlUrl.replace(/^https?:\/\//, "");
  const ach = data.achievements[0] ?? {
    id: "shipped",
    label: "You kept building",
    detail: "Keep shipping.",
  };
  const highlights = resolveHighlights(data);

  ctx.save();
  ctx.globalAlpha *= out;

  // =========================================================================
  // A — "<year>." giant year
  // =========================================================================
  const aIn = easeOutExpo(phase(t, 0.08 * k, 0.68 * k));
  const aOut = 1 - easeInCubic(phase(t, 0.94 * k, 0.22 * k));
  if (aIn > 0 && aOut > 0) {
    ctx.save();
    ctx.globalAlpha *= aOut;
    ctx.translate(0, -(1 - aOut) * 60);
    if (portrait) {
      const top = 720;
      const capH = revealCentered(rc, yearText, cx, top, cw, 330, s.accent, aIn);
      // Kicker above the year.
      drawKicker(rc, "THE YEAR IN REVIEW", cx, top - 54, {
        align: "center",
        alpha: 0.7 * aIn,
        tracking: 0.18,
      });
      // Coral underline block that scales in.
      const barW = cw * 0.42 * easeOutCubic(phase(t, 0.32 * k, 0.7 * k));
      fillRoundRect(ctx, cx - barW / 2, top + capH + 44, barW, 16, 8, s.accent2, 1);
    } else {
      const top = 320;
      const capH = revealCentered(rc, yearText, cx, top, cw * 0.8, 380, s.accent, aIn);
      drawKicker(rc, "THE YEAR IN REVIEW", cx, top - 40, {
        align: "center",
        alpha: 0.7 * aIn,
        tracking: 0.18,
      });
      const barW = cw * 0.26 * easeOutCubic(phase(t, 0.32 * k, 0.7 * k));
      fillRoundRect(ctx, cx - barW / 2, top + capH + 40, barW, 14, 7, s.accent2, 1);
    }
    ctx.restore();
  }

  // =========================================================================
  // B — "YOU BUILT SOMETHING."
  // =========================================================================
  const bIn = easeOutExpo(phase(t, 0.98 * k, 0.64 * k));
  const bOut = 1 - easeInCubic(phase(t, 1.9 * k, 0.22 * k));
  if (bIn > 0 && bOut > 0) {
    ctx.save();
    ctx.globalAlpha *= bOut;
    ctx.translate(0, -(1 - bOut) * 60);
    if (portrait) {
      const top = 790;
      const maxW = cw;
      const c1 = revealCentered(rc, "YOU BUILT", cx, top, maxW, 170, s.fg, bIn);
      const sizeForStep = Math.min(170, fitSize(ctx, "YOU BUILT", displayFont(rc, 170), maxW, 40));
      const top2 = top + sizeForStep * 0.92;
      drawKicker(rc, "IN PUBLIC, FOR EVERYONE TO SEE", cx, top - 48, {
        align: "center",
        alpha: 0.66 * bIn,
        tracking: 0.16,
      });
      const p2 = easeOutExpo(phase(t, 1.14 * k, 0.64 * k));
      revealCentered(rc, "SOMETHING.", cx, top2, maxW, 170, s.accent, p2);
      void c1;
    } else {
      const top = 440;
      const maxW = cw * 0.86;
      revealCentered(rc, "YOU BUILT", cx, top, maxW, 170, s.fg, bIn);
      const p2 = easeOutExpo(phase(t, 1.14 * k, 0.64 * k));
      revealCentered(rc, "SOMETHING.", cx, top + 156, maxW, 170, s.accent, p2);
    }
    ctx.restore();
  }

  // =========================================================================
  // C — "KEEP SHIPPING."
  // =========================================================================
  const cIn = easeOutExpo(phase(t, 1.98 * k, 0.64 * k));
  const cOut = 1 - easeInCubic(phase(t, 2.98 * k, 0.22 * k));
  if (cIn > 0 && cOut > 0) {
    ctx.save();
    ctx.globalAlpha *= cOut;
    ctx.translate(0, -(1 - cOut) * 60);
    if (portrait) {
      drawKicker(rc, "THE REST IS UNWRITTEN", cx, 800, {
        align: "center",
        alpha: 0.7 * cIn,
        tracking: 0.18,
        color: s.fg,
      });
      revealCentered(rc, "KEEP", cx, 856, cw, 186, s.fg, cIn);
      const p2 = easeOutExpo(phase(t, 2.14 * k, 0.64 * k));
      revealCentered(rc, "SHIPPING.", cx, 1020, cw, 186, s.accent, p2);
    } else {
      drawKicker(rc, "THE REST IS UNWRITTEN", cx, 300, {
        align: "center",
        alpha: 0.7 * cIn,
        tracking: 0.18,
        color: s.fg,
      });
      revealCentered(rc, "KEEP SHIPPING.", cx, 370, cw * 0.86, 190, s.accent, cIn);
    }
    ctx.restore();
  }

  // =========================================================================
  // D — Closing card
  // =========================================================================
  const cardIn = easeOutCubic(phase(t, 3.16 * k, 0.6 * k));
  if (cardIn > 0) {
    ctx.save();
    ctx.globalAlpha *= cardIn;
    ctx.translate(0, (1 - cardIn) * 34);

    const avatarIn = easeOutExpo(phase(t, 3.2 * k, 0.65 * k));
    const handleIn = easeOutExpo(phase(t, 3.32 * k, 0.6 * k));
    const urlIn = easeOutCubic(phase(t, 3.44 * k, 0.55 * k));
    const achCardIn = easeOutExpo(phase(t, 3.54 * k, 0.62 * k));
    const shipIn = easeOutExpo(phase(t, 3.78 * k, 0.62 * k));
    const brandIn = easeOutCubic(phase(t, 4.06 * k, 0.6 * k));

    if (portrait) {
      // --- Avatar tile ---
      drawAvatar(ctx, rc, cx, 470, 80, {
        alpha: clamp01(avatarIn * 1.4),
        scale: 0.7 + 0.3 * avatarIn,
        rotate: -0.06 + (1 - avatarIn) * 0.1,
        ring: s.panel,
        ringWidth: 6,
      });

      // --- Handle + profile URL ---
      const hf = displayFont(rc, 78, { color: s.fg });
      const hSize = fitSize(ctx, handle, hf, cw, 36);
      drawText(ctx, handle, cx, 646 + (1 - handleIn) * 20, {
        ...hf,
        size: hSize,
        align: "center",
        alpha: handleIn,
      });
      drawText(ctx, url, cx, 700, monoFont(rc, 26, {
        weight: 600,
        tracking: 0.03,
        color: s.accent,
        align: "center",
        alpha: urlIn,
      }));

      // --- Achievement card ---
      if (achCardIn > 0) {
        const cardX = mx;
        const cardY = 736;
        const cardW = cw;
        const cardH = 240;
        const r = 42;
        ctx.save();
        ctx.globalAlpha *= achCardIn;
        ctx.translate(0, (1 - achCardIn) * 26);
        fillRoundRect(ctx, cardX + 9, cardY + 11, cardW, cardH, r, s.accent2, 1);
        fillRoundRect(ctx, cardX, cardY, cardW, cardH, r, s.panel, 1);

        const pad = 40;
        drawText(ctx, "SELECTED ACHIEVEMENT", cardX + pad, cardY + 46, monoFont(rc, 19, {
          weight: 700,
          tracking: 0.16,
          color: s.panelAccent,
        }));

        const maxW = cardW - pad * 2;
        const labelBase = displayFont(rc, 52, { color: s.onPanel });
        const lines = wrapText(ctx, ach.label, maxW, labelBase, 2);
        const size = Math.min(52, ...lines.map((l) => fitSize(ctx, l, labelBase, maxW, 28)));
        const top = cardY + 96;
        const step = size * 0.9;
        lines.forEach((line, i) => {
          drawText(ctx, line, cardX + pad, top + i * step + size * CAP, {
            ...labelBase,
            size,
          });
        });
        const detailFont = bodyFont(rc, 22, { weight: 600, color: s.onPanel, alpha: 0.72 });
        drawText(ctx, ach.detail, cardX + pad, cardY + cardH - 30, {
          ...detailFont,
          size: fitSize(ctx, ach.detail, detailFont, maxW, 14),
        });
        ctx.restore();
      }

        // --- Rank ---
      const rankIn = easeOutExpo(phase(t, 3.66 * k, 0.55 * k));
      if (rankIn > 0) {
        const rk = highlights.rank;
        ctx.save();
        ctx.globalAlpha *= rankIn;
        drawText(ctx, `RANK · ${rk.label.toUpperCase()}`, mx, 1006, monoFont(rc, 15, {
          weight: 700,
          tracking: 0.16,
          color: s.panelAccent,
        }));
        drawText(ctx, `${rk.score} / 100`, mx, 1038, monoFont(rc, 24, {
          weight: 700,
          tracking: 0.02,
          color: s.fg,
        }));
        ctx.restore();
      }

      // --- Similar profiles to explore ---
      if (highlights.similarProfiles.length > 0) {
        const sy = 1104;
        const pIn = easeOutExpo(phase(t, 3.78 * k, 0.55 * k));
        if (pIn > 0) {
          ctx.save();
          ctx.globalAlpha *= pIn;
          drawText(ctx, "SIMILAR PROFILES TO EXPLORE", mx, sy, monoFont(rc, 15, {
            weight: 700,
            tracking: 0.16,
            color: s.panelAccent,
          }));
          highlights.similarProfiles.slice(0, 3).forEach((p, i) => {
            const rowIn = easeOutExpo(phase(t, 3.84 * k + i * 0.07, 0.5));
            if (rowIn <= 0) return;
            const py = sy + 32 + i * 40;
            ctx.save();
            ctx.globalAlpha *= rowIn;
            fillRoundRect(ctx, mx, py - 14, cw, 30, 15, withAlpha(s.fg, 0.1), 1);
            drawText(ctx, `@${p.handle}`, mx + 16, py + 6, monoFont(rc, 16, {
              weight: 700,
              color: s.accent,
              alpha: rowIn,
            }));
            drawText(ctx, p.match, mx + cw - 16, py + 6, monoFont(rc, 13, {
              weight: 600,
              tracking: 0.03,
              color: s.fg,
              alpha: 0.6 * rowIn,
              align: "right",
            }));
            ctx.restore();
          });
          ctx.restore();
        }
      }

      // --- Send-off ---
      const p1 = easeOutExpo(phase(t, 3.78 * k, 0.6 * k));
      const p2 = easeOutExpo(phase(t, 3.92 * k, 0.6 * k));
      revealCentered(rc, "KEEP", cx, 1332, cw, 118, s.fg, p1 * shipIn);
      revealCentered(rc, "SHIPPING.", cx, 1460, cw, 118, s.accent, p2 * shipIn);

      // --- Branding lockup ---
      if (brandIn > 0) {
        const brandText = "GitToThePast";
        const brandSize = 42;
        const brandFont = displayFont(rc, brandSize, { color: s.fg });
        brandFont.tracking = 0.14;
        const bw = measureLine(ctx, brandText, brandFont);
        const tile = 56;
        const gap = 16;
        const totalW = tile + gap + bw;
        const left = cx - totalW / 2;
        const cy = 1614;
        ctx.save();
        ctx.globalAlpha *= brandIn;
        drawGYMark(ctx, left + tile / 2, cy, tile, s.accent, 1);
        drawText(ctx, brandText, left + tile + gap, cy + brandSize * 0.36, brandFont);
        drawText(ctx, "Every commit has a story.", cx, 1668, bodyFont(rc, 27, {
          weight: 600,
          color: s.fg,
          alpha: 0.74,
          align: "center",
        }));
        ctx.restore();
      }
    } else {
      // ---- Landscape closing card: two columns -----------------------------
      const leftW = 780;
      drawAvatar(ctx, rc, mx + 72, 238, 70, {
        alpha: clamp01(avatarIn * 1.4),
        scale: 0.7 + 0.3 * avatarIn,
        rotate: -0.06 + (1 - avatarIn) * 0.1,
        ring: s.panel,
        ringWidth: 5,
      });

      const hf = displayFont(rc, 74, { color: s.fg });
      const hSize = fitSize(ctx, handle, hf, leftW, 36);
      drawText(ctx, handle, mx, 392 + (1 - handleIn) * 20, {
        ...hf,
        size: hSize,
        alpha: handleIn,
      });
      drawText(ctx, url, mx, 442, monoFont(rc, 24, {
        weight: 600,
        tracking: 0.03,
        color: s.accent,
        alpha: urlIn,
      }));

      if (achCardIn > 0) {
        const cardX = mx;
        const cardY = 494;
        const cardW = leftW;
        const cardH = 272;
        const r = 40;
        ctx.save();
        ctx.globalAlpha *= achCardIn;
        ctx.translate(0, (1 - achCardIn) * 26);
        fillRoundRect(ctx, cardX + 9, cardY + 11, cardW, cardH, r, s.accent2, 1);
        fillRoundRect(ctx, cardX, cardY, cardW, cardH, r, s.panel, 1);
        const pad = 36;
        drawText(ctx, "SELECTED ACHIEVEMENT", cardX + pad, cardY + 58, monoFont(rc, 18, {
          weight: 700,
          tracking: 0.16,
          color: s.panelAccent,
        }));
        const maxW = cardW - pad * 2;
        const labelBase = displayFont(rc, 58, { color: s.onPanel });
        const lines = wrapText(ctx, ach.label, maxW, labelBase, 2);
        const size = Math.min(58, ...lines.map((l) => fitSize(ctx, l, labelBase, maxW, 28)));
        const top = cardY + 108;
        const step = size * 0.9;
        lines.forEach((line, i) => {
          drawText(ctx, line, cardX + pad, top + i * step + size * CAP, { ...labelBase, size });
        });
        const detailFont = bodyFont(rc, 23, { weight: 600, color: s.onPanel, alpha: 0.72 });
        drawText(ctx, ach.detail, cardX + pad, cardY + cardH - 30, {
          ...detailFont,
          size: fitSize(ctx, ach.detail, detailFont, maxW, 14),
        });
        ctx.restore();
      }

      // Right column: send-off + brand.
      const rx = mx + 900;
      const rw = cw - 900;
      const p1 = easeOutExpo(phase(t, 3.78 * k, 0.6 * k));
      const p2 = easeOutExpo(phase(t, 3.92 * k, 0.6 * k));
      revealLeft(rc, "KEEP", rx, 218, rw, 150, s.fg, p1 * shipIn);
      revealLeft(rc, "SHIPPING.", rx, 372, rw, 150, s.accent, p2 * shipIn);

      if (brandIn > 0) {
        const brandText = "GitToThePast";
        const brandSize = 40;
        const brandFont = displayFont(rc, brandSize, { color: s.fg });
        brandFont.tracking = 0.14;
        const tile = 50;
        const gap = 14;
        const cy = 624;
        ctx.save();
        ctx.globalAlpha *= brandIn;
        drawGYMark(ctx, rx + tile / 2, cy, tile, s.accent, 1);
        drawText(ctx, brandText, rx + tile + gap, cy + brandSize * 0.36, brandFont);
        drawText(ctx, "Every commit has a story.", rx, 686, bodyFont(rc, 26, {
          weight: 600,
          color: s.fg,
          alpha: 0.74,
        }));
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // =========================================================================
  // Fade to black at the very end
  // =========================================================================
  const fadeOut = easeInCubic(phase(t, 5.35 * k, 0.65 * k));
  if (fadeOut > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${clamp01(fadeOut)})`;
    ctx.fillRect(0, 0, w, rc.h);
    ctx.restore();
  }

  ctx.restore();
}
