import type { RenderContext } from "../types";
import { drawText, fillRoundRect, fitSize, withAlpha } from "../primitives";
import { clamp01, easeOutExpo, phase } from "../math";
import { formatNumber } from "@/lib/format";
import {
  CAP,
  bodyFont,
  displayFont,
  drawKicker,
  frame,
  monoFont,
  outro,
  palette,
} from "./common";

function pctLabel(share: number): string {
  const pct = share * 100;
  return pct >= 9.95 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
}

/**
 * Chapter 03 — Coding DNA.
 * One giant language, one giant share, and five flat bars for the rest.
 */
export function drawDna(rc: RenderContext): void {
  const { ctx, t, duration, portrait, data } = rc;
  const s = palette(rc);
  const F = frame(rc);
  const { mx, cw } = F;
  const k = Math.max(0.35, duration / 6);
  const out = outro(rc, 0.22);
  const languages = data.stats.languages.filter((l) => l.repos > 0);
  const top = languages[0];

  ctx.save();
  ctx.globalAlpha *= out;

  const kickIn = easeOutExpo(phase(t, 0.03 * k, 0.5 * k));
  if (kickIn > 0) {
    drawKicker(rc, "CODING DNA", mx, F.top + (portrait ? 22 : 18), { alpha: 0.72 * kickIn });
  }

  // ---- Honest empty state ------------------------------------------------
  if (!top) {
    const lines = ["NO LANGUAGE", "ON RECORD."];
    const base = displayFont(rc, portrait ? 150 : 132);
    const size = Math.min(...lines.map((l) => fitSize(ctx, l, base, cw, 48)));
    const topY = F.top + (portrait ? 150 : 70);
    lines.forEach((line, i) => {
      const p = easeOutExpo(phase(t, (0.12 + i * 0.12) * k, 0.62 * k));
      if (p <= 0) return;
      drawText(ctx, line, mx, topY + i * size * 0.92 + (1 - p) * size * 0.5, {
        ...base,
        size,
        color: s.fg,
        alpha: p,
      });
    });
    const bodyY = topY + size * 0.92 + size * CAP + (portrait ? 80 : 54);
    const copy = [
      "None of your owned public repositories name a primary language on GitHub.",
      "We left this chapter quiet rather than guessing.",
    ];
    copy.forEach((line, i) => {
      const p = easeOutExpo(phase(t, (0.5 + i * 0.12) * k, 0.6 * k));
      const f = bodyFont(rc, portrait ? 30 : 27, { weight: 500, alpha: 0.82 * p });
      drawText(ctx, line, mx, bodyY + i * (portrait ? 44 : 38), {
        ...f,
        size: fitSize(ctx, line, f, cw, 18),
      });
    });
    fillRoundRect(ctx, mx, bodyY + (portrait ? 120 : 100), portrait ? 160 : 140, 14, 7, s.accent, 1);
    ctx.restore();
    return;
  }

  const totalLangRepos = Math.max(1, Math.round(top.repos / Math.max(0.0001, top.share)));
  const top5 = languages.slice(0, 5);
  const topShare = Math.max(0.0001, top.share);

  const drawBarRow = (x: number, y: number, w: number, index: number, delay: number) => {
    const lang = top5[index];
    const appear = easeOutExpo(phase(t, delay, 0.55 * k));
    if (appear <= 0) return;
    const nameSize = portrait ? 36 : 32;
    const pctSize = portrait ? 26 : 22;
    ctx.save();
    ctx.globalAlpha *= appear;
    ctx.translate(0, (1 - appear) * 22);
    drawText(ctx, lang.name, x, y + nameSize * 0.74, bodyFont(rc, nameSize, { weight: 700, color: s.fg }));
    drawText(ctx, pctLabel(lang.share), x + w, y + nameSize * 0.74, monoFont(rc, pctSize, {
      weight: 700,
      tracking: 0.02,
      align: "right",
      color: s.fg,
    }));
    const trackY = y + nameSize * 0.74 + (portrait ? 16 : 13);
    const trackH = portrait ? 22 : 18;
    fillRoundRect(ctx, x, trackY, w, trackH, trackH / 2, withAlpha(s.fg, 0.18), 1);
    const grow = easeOutExpo(phase(t, delay + 0.06 * k, 0.85 * k));
    const ratio = clamp01(lang.share / topShare);
    if (grow > 0.001) {
      const fillW = Math.max(trackH, w * ratio * grow);
      fillRoundRect(ctx, x, trackY, fillW, trackH, trackH / 2, s.accent, 1);
    }
    ctx.restore();
  };

  if (portrait) {
    // ---- Hero language ----------------------------------------------------
    const nameIn = easeOutExpo(phase(t, 0.08 * k, 0.62 * k));
    const nameBase = displayFont(rc, 190);
    const nameText = top.name.toUpperCase();
    const nameSize = fitSize(ctx, nameText, nameBase, cw, 56);
    const nameTop = F.top + 62;
    const nameBaseY = nameTop + nameSize * CAP;
    if (nameIn > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(mx - 16, nameTop - 18, cw + 32, nameSize * CAP + 36);
      ctx.clip();
      drawText(ctx, nameText, mx, nameBaseY + (1 - nameIn) * nameSize * 0.8, {
        ...nameBase,
        size: nameSize,
        color: s.fg,
      });
      ctx.restore();
    }
    const nameBottom = nameTop + nameSize * CAP;

    // ---- Giant share ------------------------------------------------------
    const pctIn = easeOutExpo(phase(t, 0.36 * k, 0.66 * k));
    const pctText = pctLabel(top.share);
    const pctBase = displayFont(rc, 290, { color: s.accent });
    const pctSize = fitSize(ctx, pctText, pctBase, cw, 96);
    const pctTop = nameBottom + 60;
    const pctBaseY = pctTop + pctSize * CAP;
    if (pctIn > 0) {
      drawText(ctx, pctText, mx, pctBaseY + (1 - pctIn) * pctSize * 0.5, {
        ...pctBase,
        size: pctSize,
        alpha: clamp01(pctIn * 1.2),
      });
    }
    const pctBottom = pctTop + pctSize * CAP;

    const noteIn = easeOutExpo(phase(t, 0.62 * k, 0.58 * k));
    const note = `${formatNumber(top.repos)} of ${formatNumber(totalLangRepos)} repos`;
    const noteFont = bodyFont(rc, 26, { weight: 600, color: s.fg, alpha: 0.88 * noteIn });
    drawText(ctx, note, mx, pctBottom + 52, {
      ...noteFont,
      size: fitSize(ctx, note, noteFont, cw, 20),
    });

    // ---- Ranked bars ------------------------------------------------------
    const barsTop = Math.max(pctBottom + 122, 820);
    const rowStep = Math.min(136, (F.bottom - 190 - barsTop) / Math.max(1, top5.length - 1));
    top5.forEach((_, i) => {
      drawBarRow(mx, barsTop + i * rowStep, cw, i, (0.7 + i * 0.1) * k);
    });

    // Footnote.
    const footIn = easeOutExpo(phase(t, 1.35 * k, 0.6 * k));
    if (footIn > 0) {
      const foot = "SHARE OF OWNED PUBLIC REPOS, NOT LINES OF CODE";
      const ff = monoFont(rc, 16, { weight: 500, tracking: 0.06, alpha: 0.6 * footIn });
      drawText(ctx, foot, mx, F.bottom - 22, {
        ...ff,
        size: fitSize(ctx, foot, ff, cw, 12),
      });
    }
  } else {
    // ---- Landscape: hero on the left, ranking on the right ----------------
    const colW = 790;
    const nameIn = easeOutExpo(phase(t, 0.08 * k, 0.62 * k));
    const nameBase = displayFont(rc, 160);
    const nameText = top.name.toUpperCase();
    const nameSize = fitSize(ctx, nameText, nameBase, colW, 52);
    const nameTop = F.top + 56;
    const nameBaseY = nameTop + nameSize * CAP;
    if (nameIn > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(mx - 16, nameTop - 18, colW + 32, nameSize * CAP + 36);
      ctx.clip();
      drawText(ctx, nameText, mx, nameBaseY + (1 - nameIn) * nameSize * 0.8, {
        ...nameBase,
        size: nameSize,
        color: s.fg,
      });
      ctx.restore();
    }
    const nameBottom = nameTop + nameSize * CAP;

    const pctIn = easeOutExpo(phase(t, 0.34 * k, 0.66 * k));
    const pctText = pctLabel(top.share);
    const pctBase = displayFont(rc, 300, { color: s.accent });
    const pctSize = fitSize(ctx, pctText, pctBase, colW, 96);
    const pctTop = nameBottom + 54;
    const pctBaseY = pctTop + pctSize * CAP;
    if (pctIn > 0) {
      drawText(ctx, pctText, mx, pctBaseY + (1 - pctIn) * pctSize * 0.5, {
        ...pctBase,
        size: pctSize,
        alpha: clamp01(pctIn * 1.2),
      });
    }
    const pctBottom = pctTop + pctSize * CAP;

    const noteIn = easeOutExpo(phase(t, 0.6 * k, 0.58 * k));
    const note = `${formatNumber(top.repos)} of ${formatNumber(totalLangRepos)} public repos with a primary language`;
    const noteFont = bodyFont(rc, 27, { weight: 600, color: s.fg, alpha: 0.9 * noteIn });
    drawText(ctx, note, mx, pctBottom + 54, {
      ...noteFont,
      size: fitSize(ctx, note, noteFont, colW, 18),
    });

    const footIn = easeOutExpo(phase(t, 1.2 * k, 0.6 * k));
    if (footIn > 0) {
      const foot = "PRIMARY LANGUAGE PER OWNED PUBLIC REPO  ·  SHARE, NOT LINES OF CODE";
      const ff = monoFont(rc, 17, { weight: 500, tracking: 0.06, alpha: 0.66 * footIn });
      drawText(ctx, foot, mx, F.bottom - 12, {
        ...ff,
        size: fitSize(ctx, foot, ff, colW + 40, 12),
      });
    }

    // Right-hand ranked bars.
    const rx = mx + 900;
    const rw = rc.w - mx - rx;
    const headIn = easeOutExpo(phase(t, 0.42 * k, 0.55 * k));
    if (headIn > 0) {
      drawText(ctx, "WHERE THE CODE LIVES", rx, F.top + 34, monoFont(rc, 20, {
        weight: 600,
        tracking: 0.12,
        alpha: 0.7 * headIn,
      }));
    }
    const barsTop = F.top + 84;
    const rowStep = 128;
    top5.forEach((_, i) => {
      drawBarRow(rx, barsTop + i * rowStep, rw, i, (0.5 + i * 0.09) * k);
    });
  }

  ctx.restore();
}
