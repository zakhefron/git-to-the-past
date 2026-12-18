import type { RenderContext } from "../types";
import { drawText, fillRoundRect, fitSize, measureLine, withAlpha } from "../primitives";
import { clamp01, easeOutExpo, phase } from "../math";
import { formatInt, monthName, monthsShort } from "@/lib/format";
import { resolveHighlights } from "@/engine/analytics/highlights";
import type { StoryHighlights, WrappedStats } from "@/types/wrapped";
import {
  CAP,
  displayFont,
  drawKicker,
  frame,
  monoFont,
  outro,
  palette,
  rule,
} from "./common";

interface MetricItem {
  label: string;
  value: string;
  unit?: string;
  note: string;
  confidence: "verified" | "sampled" | "unavailable";
}

/** Four distinct tones, one per stat tile, drawn from the chapter's palette. */
function tileTone(rc: RenderContext, index: number): string {
  const s = palette(rc);
  const tones = [s.accent, s.accent2, s.panelAccent, s.fg];
  return tones[index % tones.length];
}

function buildMetrics(highlights: StoryHighlights): MetricItem[] {
  const h = highlights;
  return [
    {
      label: "Total commits",
      value: h.totalCommits.value,
      unit: undefined,
      note: h.totalCommits.note,
      confidence: h.totalCommits.confidence,
    },
    {
      label: "Longest streak",
      value: h.longestStreak.value,
      unit: h.longestStreak.unit,
      note: h.longestStreak.note,
      confidence: h.longestStreak.confidence,
    },
    {
      label: "Most productive month",
      value: h.bestMonth.value,
      unit: undefined,
      note: h.bestMonth.note,
      confidence: h.bestMonth.confidence,
    },
    {
      label: "Best-performance day",
      value: h.bestDay.value,
      unit: undefined,
      note: h.bestDay.note,
      confidence: h.bestDay.confidence,
    },
  ];
}

/** Chapter 02 — The Developer Journey. Four plain stat tiles and one bar chart. */
export function drawJourney(rc: RenderContext): void {
  const { ctx, t, duration, portrait, data } = rc;
  const s = palette(rc);
  const F = frame(rc);
  const { mx, cw } = F;
  const k = Math.max(0.35, duration / 6.5);
  const out = outro(rc, 0.22);
  const highlights = resolveHighlights(data);
  const metrics = buildMetrics(highlights);
  const activity = data.stats.activity;

  ctx.save();
  ctx.globalAlpha *= out;

  // ---- Headline -----------------------------------------------------------
  const kickIn = easeOutExpo(phase(t, 0.03 * k, 0.5 * k));
  drawKicker(rc, `JANUARY 1 — DECEMBER 31, ${data.year}`, mx, F.top + (portrait ? 22 : 18), { alpha: 0.72 * kickIn });

  const titleTop = F.top + (portrait ? 66 : 56);
  const titleBase = displayFont(rc, portrait ? 132 : 112);
  const titleLines = ["YOUR YEAR", "IN CODE."];
  const titleW = portrait ? cw : 1020;
  const titleSize = Math.min(
    ...titleLines.map((l) => fitSize(ctx, l, titleBase, titleW, 64)),
    portrait ? 136 : 114,
  );
  const capH = titleSize * CAP;
  const lineStep = titleSize * 0.9;

  titleLines.forEach((line, i) => {
    const p = easeOutExpo(phase(t, 0.08 * k + i * 0.11 * k, 0.62 * k));
    if (p <= 0) return;
    const baseY = titleTop + capH + i * lineStep;
    ctx.save();
    ctx.beginPath();
    ctx.rect(mx - 16, titleTop - 10 + i * lineStep, titleW + 32, capH + 26);
    ctx.clip();
    drawText(ctx, line, mx, baseY + (1 - p) * titleSize * 0.7, {
      ...titleBase,
      size: titleSize,
      color: s.fg,
    });
    ctx.restore();
  });
  const titleBottom = titleTop + capH + lineStep;

  const subIn = easeOutExpo(phase(t, 0.34 * k, 0.6 * k));
  const subY = titleBottom + (portrait ? 42 : 36);
  if (subIn > 0) {
    drawText(ctx, "EVERY NUMBER WAS REPORTED BY GITHUB — NEVER ESTIMATED", mx, subY, monoFont(rc, portrait ? 22 : 18, {
      weight: 600,
      tracking: 0.06,
      alpha: 0.66 * subIn,
    }));
  }

  // ---- Stat tiles ---------------------------------------------------------
  const gridGap = portrait ? 18 : 16;
  const tilesTop = subY + (portrait ? 32 : 30);
  const colW = portrait ? (cw - gridGap) / 2 : (1020 - gridGap) / 2;
  const tileH = portrait ? 172 : 156;
  const rowGap = portrait ? 18 : 16;
  const pad = portrait ? 22 : 20;

  metrics.forEach((m, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = mx + col * (colW + gridGap);
    const y = tilesTop + row * (tileH + rowGap);
    const delay = (0.42 + i * 0.11) * k;
    const appear = easeOutExpo(phase(t, delay, 0.62 * k));
    if (appear <= 0) return;
    const valueStr = m.value === "—" ? "—" : m.value;

    ctx.save();
    ctx.globalAlpha *= appear;
    ctx.translate(0, (1 - appear) * 24);
    fillRoundRect(ctx, x, y, colW, tileH, portrait ? 28 : 24, s.panel, 1);

    const innerW = colW - pad * 2;
    const labelFont = monoFont(rc, portrait ? 18 : 15, {
      weight: 600,
      tracking: 0.07,
      color: s.onPanel,
      alpha: 0.66,
    });
    drawText(ctx, m.label.toUpperCase(), x + pad, y + pad + (portrait ? 14 : 13), {
      ...labelFont,
      size: fitSize(ctx, m.label.toUpperCase(), labelFont, innerW, 12),
    });

    const valueBase = displayFont(rc, portrait ? 82 : 70, { color: tileTone(rc, i) });
    const valueSize = fitSize(ctx, valueStr, valueBase, innerW, 36);
    drawText(ctx, valueStr, x + pad - valueSize * 0.02, y + tileH - (portrait ? 54 : 50), {
      ...valueBase,
      size: valueSize,
    });

    const unit = m.unit ? `  ${m.unit}` : "";
    const noteFont = monoFont(rc, portrait ? 15 : 13.5, {
      weight: 500,
      tracking: 0.02,
      color: s.onPanel,
      alpha: 0.44,
    });
    drawText(ctx, m.note + unit, x + pad, y + tileH - (portrait ? 22 : 20), { ...noteFont, size: fitSize(ctx, m.note + unit, noteFont, innerW, 11) });
    ctx.restore();
  });

  // ---- Monthly activity chart ---------------------------------------------
  const hasActivity = activity.source !== "none" && activity.monthly.some((m) => m.count > 0);
  const chartTitle =
    activity.source === "contributions"
      ? "CONTRIBUTIONS BY MONTH"
      : activity.source === "commits-sample"
        ? "PUBLIC COMMITS BY MONTH · SAMPLED"
        : activity.source === "repo-creation"
          ? "REPOSITORIES CREATED BY MONTH"
          : "MONTHLY ACTIVITY";

  const chartX = portrait ? mx : mx + 1020 + 48;
  const chartW = portrait ? cw : cw - 1020 - 48;
  const chartTitleY = portrait ? 1126 : 262;
  const chartTop = portrait ? 1176 : 304;
  const baseY = portrait ? 1548 : 800;
  const chartH = baseY - chartTop;

  const chartIn = easeOutExpo(phase(t, 0.86 * k, 0.6 * k));
  if (chartIn > 0) {
    ctx.save();
    ctx.globalAlpha *= chartIn;

    const titleFont = monoFont(rc, portrait ? 21 : 18, { weight: 600, tracking: 0.1, alpha: 0.72 });
    const titleSize = fitSize(ctx, chartTitle, titleFont, chartW * (portrait ? 0.58 : 0.56), 12);
    drawText(ctx, chartTitle, chartX, chartTitleY, { ...titleFont, size: titleSize });

    if (hasActivity) {
      const peak = activity.monthly.reduce((a, b) => (b.count > a.count ? b : a));
      const peakLabel =
        activity.source === "repo-creation"
          ? `PEAK · ${monthName(peak.month).toUpperCase()} · ${peak.count}`
          : `PEAK · ${monthName(peak.month).toUpperCase()} · ${formatInt(peak.count)}`;
      drawText(ctx, peakLabel, chartX + chartW, chartTitleY, monoFont(rc, portrait ? 20 : 16.5, {
        weight: 700,
        tracking: 0.06,
        color: s.accent,
        align: "right",
      }));
    }

    // Baseline hairline.
    rule(rc, chartX, chartX + chartW, baseY, 0.24, 2);

    if (hasActivity) {
      const max = Math.max(1, ...activity.monthly.map((m) => m.count));
      const peak = activity.monthly.reduce((a, b) => (b.count > a.count ? b : a));
      const labels = monthsShort();
      const slot = chartW / 12;
      const barW = portrait ? 42 : 28;
      const radius = barW / 2;

      activity.monthly.forEach((m, i) => {
        const grow = easeOutExpo(phase(t, 0.98 * k + i * 0.05 * k, 0.85 * k));
        const cx = chartX + slot * (i + 0.5);
        const ratio = m.count / max;
        const hVal = m.count > 0 ? Math.max(barW, ratio * chartH) : 0;
        const h = hVal * grow;
        const isPeak = i === peak.month && m.count > 0 && m.count === peak.count;

        if (h > 0.5) {
          fillRoundRect(ctx, cx - barW / 2, baseY - h, barW, h, Math.min(radius, h / 2), isPeak ? s.accent : s.fg, isPeak ? 1 : 0.92);
        }
        if (isPeak && grow > 0.55) {
          drawText(ctx, formatInt(m.count), cx, baseY - h - (portrait ? 16 : 12), monoFont(rc, portrait ? 20 : 16, {
            weight: 700,
            tracking: 0.02,
            align: "center",
            alpha: clamp01((grow - 0.55) / 0.3),
          }));
        }

        drawText(ctx, labels[i].toUpperCase(), cx, baseY + (portrait ? 34 : 30), monoFont(rc, portrait ? 20 : 16, {
          weight: isPeak ? 700 : 500,
          tracking: 0.02,
          align: "center",
          alpha: isPeak ? 0.95 : 0.55,
        }));
      });

      // Source footnote.
      const footIn = easeOutExpo(phase(t, 1.5 * k, 0.6 * k));
      if (footIn > 0) {
        const src = activity.source === "contributions" ? `Source: GitHub contribution calendar for ${data.year}` : activity.label;
        const footFont = monoFont(rc, portrait ? 19 : 15.5, { weight: 500, tracking: 0.02, alpha: 0.58 * footIn });
        drawText(ctx, src, chartX, portrait ? 1640 : 902, {
          ...footFont,
          size: fitSize(ctx, src, footFont, chartW, 11),
        });
      }
    } else {
      // Honest empty state.
      const boxTop = chartTop;
      const boxH = baseY - chartTop + (portrait ? 96 : 70);
      fillRoundRect(ctx, chartX, boxTop, chartW, boxH, 28, withAlpha(s.fg, 0.08), 1);
      const head = "No public monthly activity to chart.";
      const headFont = displayFont(rc, portrait ? 38 : 30);
      const headSize = fitSize(ctx, head, { ...headFont, tracking: -0.02 }, chartW - 56, 20);
      drawText(ctx, head, chartX + 28, boxTop + (portrait ? 86 : 66), {
        size: headSize,
        family: headFont.family,
        weight: headFont.weight,
        tracking: -0.02,
        color: s.fg,
      });
      const sub = "We left the chart empty rather than invent a pattern.";
      const subFont = monoFont(rc, portrait ? 21 : 16.5, { weight: 500, tracking: 0.02, alpha: 0.64 });
      drawText(ctx, sub, chartX + 28, boxTop + (portrait ? 132 : 102), {
        ...subFont,
        size: fitSize(ctx, sub, subFont, chartW - 56, 11),
      });
    }
    ctx.restore();
  }

  // Keep helper imports referenced for future use.
  void measureLine;

  ctx.restore();
}
