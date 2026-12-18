import type { RenderContext } from "../types";
import { drawText, fitLines, fillRoundRect, fitSize, measureLine, withAlpha } from "../primitives";
import { clamp01, easeOutCubic, easeOutExpo, phase } from "../math";
import { resolveHighlights } from "@/engine/analytics/highlights";
import { getArchetype } from "@/engine/personality/classify";
import {
  CAP,
  bodyFont,
  displayFont,
  drawKicker,
  frame,
  monoFont,
  outro,
  palette,
  wrapText,
} from "./common";

function renderNameLines(name: string): string[] {
  const clean = name.replace(/^The\s+/i, "").toUpperCase();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 3) return [words.slice(0, -1).join(" "), words[words.length - 1]];
  if (words.length === 2) return [words.join(" ")];
  return [clean];
}

function archetypeInitials(name: string): string {
  return name
    .replace(/^The\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Rounded-square cobalt sticker with the archetype initials. */
function drawBadge(rc: RenderContext, cx: number, cy: number, half: number, initials: string, alpha: number): void {
  if (alpha <= 0) return;
  const { ctx } = rc;
  const s = palette(rc);
  ctx.save();
  ctx.globalAlpha *= clamp01(alpha);
  ctx.translate(cx, cy);
  ctx.rotate(0.09);
  const scale = 0.7 + 0.3 * easeOutCubic(alpha);
  ctx.scale(scale, scale);
  // Cream rim + cobalt tile.
  fillRoundRect(ctx, -half - 5, -half - 5, half * 2 + 10, half * 2 + 10, half * 0.72, s.panelAccent, 1);
  fillRoundRect(ctx, -half, -half, half * 2, half * 2, half * 0.62, s.accent, 1);
  drawText(ctx, initials, 0, half * 0.36, {
    ...displayFont(rc, half * 0.92, { tracking: -0.04, color: s.onAccent, align: "center" }),
  });
  ctx.restore();
}

function confidenceChip(
  rc: RenderContext,
  x: number,
  cy: number,
  confidence: string,
  color: string,
  alpha: number,
): void {
  if (alpha <= 0) return;
  const { ctx } = rc;
  const label = `${confidence.toUpperCase()} CONFIDENCE`;
  const size = 15;
  const font = monoFont(rc, size, { weight: 700, tracking: 0.1 });
  const tw = measureLine(ctx, label, font);
  const w = tw + 34;
  const h = 34;
  ctx.save();
  ctx.globalAlpha *= alpha;
  fillRoundRect(ctx, x, cy - h / 2, w, h, h / 2, color, 0.16);
  drawText(ctx, label, x + w / 2, cy + size * 0.36, { ...font, color, align: "center" });
  ctx.restore();
}

export function drawPersonality(rc: RenderContext): void {
  const { ctx, t, duration, portrait, data } = rc;
  const s = palette(rc);
  const F = frame(rc);
  const { mx, cw } = F;
  const k = Math.max(0.35, duration / 6.5);
  const out = outro(rc, 0.22);
  const highlights = resolveHighlights(data);

  const personality = data.personality;
  const arch = getArchetype(personality.archetype);
  const nameLines = renderNameLines(arch.name);
  const initials = archetypeInitials(arch.name);

  ctx.save();
  ctx.globalAlpha *= out;

  // ---- Kicker + headline --------------------------------------------------
  const kickIn = easeOutExpo(phase(t, 0.03 * k, 0.5 * k));
  if (kickIn > 0) drawKicker(rc, "DEVELOPER PERSONALITY", mx, F.top + (portrait ? 22 : 18), { alpha: 0.72 * kickIn });

  const revealLine = (
    text: string,
    x: number,
    top: number,
    maxW: number,
    baseSize: number,
    delay: number,
    align: "left" | "center" = "left",
  ): { size: number; bottom: number } => {
    const base = displayFont(rc, baseSize, { color: s.fg });
    const size = fitSize(ctx, text, base, maxW, 40);
    const p = easeOutExpo(phase(t, delay, 0.62));
    const capH = size * CAP;
    if (p > 0) {
      const ax = align === "center" ? x + maxW / 2 : x;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 20, top - 14, maxW + 40, capH + 28);
      ctx.clip();
      drawText(ctx, text, ax, top + capH + (1 - p) * size * 0.72, { ...base, size, align });
      ctx.restore();
    }
    return { size, bottom: top + capH };
  };

  const drawArchetypeCard = (x: number, y: number, w: number, h: number, delay: number, portraitCard: boolean) => {
    const appear = easeOutExpo(phase(t, delay, 0.66));
    if (appear <= 0) return;
    const pad = portraitCard ? 42 : 40;
    const r = portraitCard ? 44 : 40;
    ctx.save();
    ctx.globalAlpha *= appear;
    ctx.translate(0, (1 - appear) * 30);

    // Hard coral shadow + ink card.
    fillRoundRect(ctx, x + 10, y + 12, w, h, r, s.accent2, 1);
    fillRoundRect(ctx, x, y, w, h, r, s.panel, 1);

    // Label + confidence chip.
    const label = "YOUR ARCHETYPE";
    const labelSize = portraitCard ? 21 : 20;
    const labelFont = monoFont(rc, labelSize, {
      weight: 700,
      tracking: 0.18,
      color: s.panelAccent,
    });
    drawText(ctx, label, x + pad, y + (portraitCard ? 68 : 64), labelFont);
    const labelW = measureLine(ctx, label, labelFont);
    confidenceChip(
      rc,
      x + pad + labelW + (portraitCard ? 18 : 16),
      y + (portraitCard ? 60 : 56),
      personality.confidence,
      s.onPanel,
      clamp01(appear * 1.2),
    );

    // Sticker badge, top right.
    const half = portraitCard ? 42 : 40;
    drawBadge(rc, x + w - pad - half - 4, y + (portraitCard ? 62 : 58), half, initials, clamp01(appear * 1.3));

    // Archetype name.
    const nameBaseSize = portraitCard ? 84 : 68;
    const nameMaxW = w - pad * 2;
    const nameBase = displayFont(rc, nameBaseSize, { color: s.onPanel });
    const nameSize = Math.min(...nameLines.map((line) => fitSize(ctx, line, nameBase, nameMaxW, 38)));
    const nameTop = y + (portraitCard ? 138 : 126);
    const nameStep = nameSize * 0.9;
    nameLines.forEach((line, i) => {
      const lp = easeOutExpo(phase(t, delay + 0.1 + i * 0.1, 0.6));
      if (lp <= 0) return;
      drawText(ctx, line, x + pad, nameTop + i * nameStep + nameSize * CAP + (1 - lp) * 20, {
        ...nameBase,
        size: nameSize,
        alpha: lp,
      });
    });
    const nameBottom = nameTop + (nameLines.length - 1) * nameStep + nameSize * CAP;

    // Description.
    const descMaxLines = 3;
    const descTop = nameBottom + (portraitCard ? 36 : 28);
    const descFont = bodyFont(rc, portraitCard ? 25 : 23, { weight: 600, color: s.onPanel, alpha: 0.78 });
    const descLines = wrapText(ctx, arch.description, nameMaxW, descFont, descMaxLines);
    const descIn = easeOutCubic(phase(t, delay + 0.26, 0.6));
    descLines.forEach((line, i) => {
      drawText(ctx, line, x + pad, descTop + i * (portraitCard ? 34 : 31), { ...descFont, alpha: 0.78 * descIn });
    });

    ctx.restore();
  };

  const drawReasons = (x: number, top: number, w: number, startDelay: number, portraitList: boolean, limit = 3) => {
    const headerIn = easeOutCubic(phase(t, startDelay - 0.12, 0.55));
    if (headerIn > 0) {
      drawText(ctx, "WHAT THE DATA SAW", x, top, monoFont(rc, portraitList ? 20 : 19, {
        weight: 700,
        tracking: 0.16,
        color: s.accent,
        alpha: headerIn,
      }));
    }
    const reasons = personality.reasons.slice(0, limit);
    let cursor = top + (portraitList ? 40 : 36);
    if (portraitList) {
      reasons.forEach((reason, i) => {
        const delay = startDelay + 0.08 + i * 0.14;
        const rIn = easeOutExpo(phase(t, delay, 0.6));
        if (rIn <= 0) return;
        const textX = x + 54;
        const textW = w - 54;
        const rf = bodyFont(rc, 25, { weight: 600, color: s.fg });
        const lines = wrapText(ctx, reason, textW, rf, 2);
        const lineH = 29;
        ctx.save();
        ctx.globalAlpha *= rIn;
        ctx.translate(-(1 - rIn) * 18, 0);
        // Number square.
        const boxY = cursor - 2;
        fillRoundRect(ctx, x, boxY, 34, 34, 11, s.accent, 1);
        drawText(ctx, String(i + 1), x + 17, boxY + 25, monoFont(rc, 17, {
          weight: 700,
          tracking: 0,
          color: s.onAccent,
          align: "center",
        }));
        lines.forEach((line, li) => {
          if (li === 0) {
            drawText(ctx, line, textX, cursor + 24, { ...rf });
          } else {
            const lf = bodyFont(rc, 24, { weight: 600, color: s.fg, alpha: 0.86 });
            drawText(ctx, line, textX, cursor + 24 + lineH, { ...lf });
          }
        });
        ctx.restore();
        cursor += Math.max(34, lines.length * lineH) + 16;
      });
    } else {
      // Landscape: one line per reason, shrink to fit.
      reasons.forEach((reason, i) => {
        const delay = startDelay + 0.08 + i * 0.14;
        const rIn = easeOutExpo(phase(t, delay, 0.6));
        if (rIn <= 0) return;
        const y = cursor + i * 40;
        ctx.save();
        ctx.globalAlpha *= rIn;
        ctx.translate(-(1 - rIn) * 18, 0);
        fillRoundRect(ctx, x, y - 19, 28, 28, 9, s.accent, 1);
        drawText(ctx, String(i + 1), x + 14, y + 1, monoFont(rc, 15, {
          weight: 700,
          tracking: 0,
          color: s.onAccent,
          align: "center",
        }));
        const rf = bodyFont(rc, 23, { weight: 600, color: s.fg });
        drawText(ctx, reason, x + 42, y + 2, {
          ...rf,
          size: fitSize(ctx, reason, rf, w - 42, 13),
        });
        ctx.restore();
      });
    }
  };

  const drawTraits = (
    x: number,
    y: number,
    w: number,
    h: number,
    startDelay: number,
    maxRows: number,
    darkCard: boolean,
  ) => {
    const appear = easeOutExpo(phase(t, startDelay, 0.62));
    if (appear <= 0) return;
    const traits = personality.traits.slice(0, maxRows);
    const pad = 40;
    const sBg = darkCard ? s.panel : s.accent;
    const onBg = darkCard ? s.onPanel : s.onAccent;
    const accent = darkCard ? s.panelAccent : s.bg;
    const r = darkCard ? 40 : 36;

    ctx.save();
    ctx.globalAlpha *= appear;
    ctx.translate(0, (1 - appear) * 26);
    if (darkCard) {
      fillRoundRect(ctx, x + 9, y + 11, w, h, r, s.fg, 0.32);
      fillRoundRect(ctx, x, y, w, h, r, sBg, 1);
    } else {
      fillRoundRect(ctx, x + 8, y + 10, w, h, r, s.fg, 0.9);
      fillRoundRect(ctx, x, y, w, h, r, sBg, 1);
    }

    const headerY = y + (h < 260 ? 38 : 56);
    drawText(ctx, "SIGNAL STRENGTH", x + pad, headerY, monoFont(rc, 19, {
      weight: 700,
      tracking: 0.16,
      color: darkCard ? accent : onBg,
      alpha: darkCard ? 1 : 0.62,
    }));

    if (traits.length === 0) {
      drawText(ctx, "Not enough signal to score traits.", x + pad, y + 112, bodyFont(rc, 22, {
        weight: 600,
        color: onBg,
        alpha: 0.7,
      }));
      ctx.restore();
      return;
    }

    const rowsTop = y + (h < 260 ? 62 : 92);
    const rowH = (h - (rowsTop - y) - 20) / Math.max(1, maxRows);
    traits.forEach((trait, i) => {
      const delay = startDelay + 0.1 + i * 0.1;
      const a = easeOutExpo(phase(t, delay, 0.55));
      if (a <= 0) return;
      const grow = easeOutExpo(phase(t, delay + 0.05, 0.85));
      const value = Math.max(0, Math.min(100, Number(trait.value) || 0));
      const ry = rowsTop + i * rowH;
      ctx.save();
      ctx.globalAlpha *= a;
      drawText(ctx, trait.label, x + pad, ry + 14, monoFont(rc, darkCard ? 18 : 19, {
        weight: 700,
        tracking: 0.06,
        color: onBg,
        alpha: 0.92,
      }));
      drawText(ctx, `${Math.round(value)}`, x + w - pad, ry + 16, monoFont(rc, darkCard ? 19 : 20, {
        weight: 700,
        tracking: 0,
        color: darkCard ? accent : onBg,
        align: "right",
      }));
      const barY = ry + 22;
      const barH = darkCard ? 8 : 12;
      const barW = w - pad * 2;
      fillRoundRect(ctx, x + pad, barY, barW, barH, barH / 2, darkCard ? withAlpha(onBg, 0.18) : withAlpha(onBg, 0.14), 1);
      const fillW = Math.max(barH, (barW * value * grow) / 100);
      fillRoundRect(ctx, x + pad, barY, fillW, barH, barH / 2, accent, 1);
      ctx.restore();
    });
    ctx.restore();
  };

  /** Pull-quote panel with an honest provenance note (rule-based, not a GitHub stat). */
  const drawQuoteCard = (
    x: number,
    y: number,
    w: number,
    h: number,
    delay: number,
    isPortrait: boolean,
  ) => {
    const appear = easeOutExpo(phase(t, delay, 0.66));
    if (appear <= 0) return;
    const pad = 24;
    const r = isPortrait ? 36 : 32;
    const onBg = s.onPanel;
    const accent = s.panelAccent;

    ctx.save();
    ctx.globalAlpha *= appear;
    ctx.translate(0, (1 - appear) * 26);
    fillRoundRect(ctx, x + 9, y + 11, w, h, r, s.fg, 0.32);
    fillRoundRect(ctx, x, y, w, h, r, s.panel, 1);

    const q = highlights.quote;
    drawText(ctx, "THE QUOTE", x + pad, y + pad + 12, monoFont(rc, 15, {
      weight: 700,
      tracking: 0.18,
      color: accent,
      alpha: 0.9 * appear,
    }));

    // Reserve room for the basis note, then fit the quote into what's left.
    const basisFont = bodyFont(rc, isPortrait ? 15 : 14, {
      weight: 600,
      tracking: 0.02,
      color: onBg,
      alpha: 0.6,
    });
    const basis = fitLines(ctx, q.basis, w - pad * 2, 1, basisFont)[0] ?? q.basis;
    const textTop = y + pad + 36;
    const textBottom = y + h - pad - 12;
    const avail = Math.max(24, textBottom - textTop);
    const lineH = isPortrait ? 26 : 24;
    const maxLines = Math.max(1, Math.floor(avail / lineH));
    let qSize = isPortrait ? 34 : 30;
    const qFont = displayFont(rc, qSize, { color: onBg });
    let lines = fitLines(ctx, q.text, w - pad * 2, maxLines, { ...qFont, size: qSize });
    // Shrink until the wrapped lines fit the height budget.
    while (lines.length * qSize * 0.92 > avail && qSize > 18) {
      qSize -= 2;
      lines = fitLines(ctx, q.text, w - pad * 2, maxLines, { ...qFont, size: qSize });
    }
    lines.forEach((line, i) => {
      const lp = easeOutExpo(phase(t, delay + 0.12 + i * 0.06, 0.6));
      if (lp <= 0) return;
      drawText(ctx, line, x + pad, textTop + i * qSize * 0.92 + qSize * CAP, {
        ...qFont,
        size: qSize,
        alpha: lp,
      });
    });

    drawText(ctx, basis, x + pad, y + h - pad, basisFont);
    ctx.restore();
  };

  // ---- Portrait / Landscape layouts ---------------------------------------
  if (portrait) {
    const titleTop = F.top + 64;
    const l1 = revealLine("YOUR DEVELOPER", mx, titleTop, cw, 128, 0.08 * k);
    const l2Top = titleTop + l1.size * 0.9;
    const l2 = revealLine("PERSONALITY.", mx, l2Top, cw, 128, 0.2 * k);
    const titleBottom = l2.bottom;

    const subIn = easeOutExpo(phase(t, 0.3 * k, 0.55 * k));
    if (subIn > 0) {
      const sub = `RULE-BASED, FROM MEASURABLE ${data.year} SIGNALS  ·  NO HOROSCOPES`;
      const sf = monoFont(rc, 19, { weight: 600, tracking: 0.06, alpha: 0.66 * subIn });
      drawText(ctx, sub, mx, titleBottom + 46, { ...sf, size: fitSize(ctx, sub, sf, cw, 12) });
    }

    // Rank strip: one honest line, explicitly not a percentile.
    const rankIn = easeOutExpo(phase(t, 0.36 * k, 0.55 * k));
    if (rankIn > 0) {
      const rk = highlights.rank;
      const rf = monoFont(rc, 17, { weight: 700, tracking: 0.14, alpha: 0.66 * rankIn });
      drawText(ctx, `${data.year} RANK`, mx, 592, rf);
      drawText(ctx, `${rk.label.toUpperCase()} · ${rk.score}/100`, mx + cw, 592, {
        ...rf,
        color: s.accent,
        alpha: rankIn,
        align: "right",
      });
      fillRoundRect(ctx, mx, 608, cw, 6, 3, withAlpha(s.fg, 0.14), 1);
      fillRoundRect(ctx, mx, 608, Math.max(6, ((cw * rk.score) / 100) * rankIn), 6, 3, s.accent, 1);
    }

    // Archetype card.
    drawArchetypeCard(mx, 638, cw, 330, 0.42 * k, true);

    // Reasons (top two keep the slide calm).
    drawReasons(mx, 998, cw, 0.82 * k, true, 2);

    // Traits.
    drawTraits(mx, 1210, cw, 260, 1.2 * k, 3, true);

    // Quote.
    drawQuoteCard(mx, 1500, cw, 198, 1.5 * k, true);
  } else {
    // Headline.
    const titleTop = F.top + 46;
    const l1 = revealLine("YOUR DEVELOPER PERSONALITY.", mx, titleTop, cw, 100, 0.08 * k);
    const subIn = easeOutExpo(phase(t, 0.24 * k, 0.55 * k));
    if (subIn > 0) {
      const sub = `RULE-BASED, FROM MEASURABLE ${data.year} SIGNALS  ·  NO HOROSCOPES`;
      const sf = monoFont(rc, 19, { weight: 600, tracking: 0.08, alpha: 0.66 * subIn });
      drawText(ctx, sub, mx, l1.bottom + 44, { ...sf, size: fitSize(ctx, sub, sf, cw, 12) });
    }

    // Left column: archetype card + reasons.
    const leftW = 880;
    drawArchetypeCard(mx, 386, leftW, 344, 0.42 * k, false);
    drawReasons(mx, 772, leftW, 0.8 * k, false);

    // Right column: traits card + confidence headline.
    const rightX = mx + 940;
    const rightW = cw - 940;
    drawTraits(rightX, 386, rightW, 344, 1.1 * k, 4, true);

    const confIn = easeOutExpo(phase(t, 1.5 * k, 0.6 * k));
    if (confIn > 0) {
      const cy = 806;
      drawText(ctx, "CONFIDENCE", rightX, cy, monoFont(rc, 18, {
        weight: 700,
        tracking: 0.16,
        color: s.bg,
        alpha: 0.9 * confIn,
      }));
      const label = `${personality.confidence.toUpperCase()} CONFIDENCE`;
      const cf = displayFont(rc, 58, { color: s.fg });
      drawText(ctx, label, rightX, cy + 62, {
        ...cf,
        size: fitSize(ctx, label, cf, rightW, 30),
        alpha: confIn,
      });
    }

    // Footnote.
    const footIn = easeOutExpo(phase(t, 1.7 * k, 0.6 * k));
    if (footIn > 0) {
      const foot = "SCORES 0–100 SHOW RULE STRENGTH — NOT PERCENTILES";
      const ff = monoFont(rc, 14.5, { weight: 600, tracking: 0.03, alpha: 0.6 * footIn });
      drawText(ctx, foot, rightX, 888, { ...ff, size: fitSize(ctx, foot, ff, rightW, 10) });
    }
  }

  ctx.restore();
}
