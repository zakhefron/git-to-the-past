import type { RenderContext } from "../types";
import type { Metric, RepoCard } from "@/types/wrapped";
import { drawText, fillRoundRect, fitSize, measureLine, withAlpha } from "../primitives";
import { clamp01, easeOutCubic, easeOutExpo, phase } from "../math";
import { formatInt, formatNumber } from "@/lib/format";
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

/** Flat rounded card with a hard offset shadow. */
function card(
  rc: RenderContext,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  shadow: string,
  alpha = 1,
  shadowAlpha = 0.9,
): void {
  if (alpha <= 0.002) return;
  const { ctx } = rc;
  ctx.save();
  ctx.globalAlpha *= clamp01(alpha);
  fillRoundRect(ctx, x + 10, y + 12, w, h, r, shadow, shadowAlpha);
  fillRoundRect(ctx, x, y, w, h, r, fill, 1);
  ctx.restore();
}

function revealLine(
  rc: RenderContext,
  text: string,
  x: number,
  top: number,
  maxW: number,
  baseSize: number,
  delay: number,
  color: string,
  align: "left" | "center" = "left",
): { size: number; bottom: number } {
  const { ctx, t } = rc;
  const base = displayFont(rc, baseSize, { color });
  const size = fitSize(ctx, text, base, maxW, 44);
  const p = easeOutExpo(phase(t, delay, 0.62));
  const capH = size * CAP;
  if (p > 0) {
    const anchorX = align === "center" ? x + maxW / 2 : x;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 20, top - 16, maxW + 40, capH + 32);
    ctx.clip();
    drawText(ctx, text, anchorX, top + capH + (1 - p) * size * 0.72, {
      ...base,
      size,
      align,
    });
    ctx.restore();
  }
  return { size, bottom: top + capH };
}

interface Satellite {
  label: string;
  metric: Metric;
  caption: string;
}

function satelliteValue(sat: Satellite, countV: number): { text: string; unavailable: boolean } {
  const unavailable = sat.metric.value == null || sat.metric.confidence === "unavailable";
  const value = sat.metric.value ?? 0;
  return { text: unavailable ? "—" : formatInt(value * countV), unavailable };
}

function drawSatelliteTile(
  rc: RenderContext,
  x: number,
  y: number,
  w: number,
  h: number,
  sat: Satellite,
  delay: number,
  portrait: boolean,
  period: number,
): void {
  const { ctx, t } = rc;
  const s = palette(rc);
  const appear = easeOutExpo(phase(t, delay, 0.56));
  if (appear <= 0) return;
  const countV = easeOutExpo(phase(t, delay + 0.04, 1.1));
  const { text, unavailable } = satelliteValue(sat, countV);
  const pad = portrait ? 22 : 20;

  ctx.save();
  ctx.globalAlpha *= appear;
  ctx.translate(0, (1 - appear) * 24);
  // Cream tile, ink type.
  const r = portrait ? 32 : 28;
  fillRoundRect(ctx, x + 7, y + 9, w, h, r, s.fg, 0.9);
  fillRoundRect(ctx, x, y, w, h, r, s.accent, 1);

  const labelFont = monoFont(rc, portrait ? 17 : 16, {
    weight: 700,
    tracking: 0.1,
    color: s.onAccent,
    alpha: 0.68,
  });
  drawText(ctx, sat.label.toUpperCase(), x + pad, y + (portrait ? 46 : 42), {
    ...labelFont,
    size: fitSize(ctx, sat.label.toUpperCase(), labelFont, w - pad * 2, 11),
  });

  const valBase = displayFont(rc, portrait ? 76 : 64, {
    color: unavailable ? withAlpha(s.onAccent, 0.4) : s.onAccent,
  });
  const valSize = fitSize(ctx, text, valBase, w - pad * 2, 28);
  drawText(ctx, text, x + pad - valSize * 0.02, y + (portrait ? h - 68 : h - 60), {
    ...valBase,
    size: valSize,
  });

  const capRaw = unavailable ? "Needs a GitHub token" : sat.caption;
  const capFont = bodyFont(rc, portrait ? 17 : 16, {
    weight: 600,
    color: s.onAccent,
    alpha: unavailable ? 0.5 : 0.62,
  });
  drawText(ctx, capRaw, x + pad, y + h - (portrait ? 22 : 20), {
    ...capFont,
    size: fitSize(ctx, capRaw, capFont, w - pad * 2, 11),
  });
  ctx.restore();
  void period;
}

function drawStarredCard(
  rc: RenderContext,
  x: number,
  y: number,
  w: number,
  h: number,
  repo: RepoCard | null,
  delay: number,
  portrait: boolean,
): void {
  const { ctx, t } = rc;
  const s = palette(rc);
  const appear = easeOutExpo(phase(t, delay, 0.62));
  if (appear <= 0) return;
  const pad = portrait ? 40 : 44;

  ctx.save();
  ctx.globalAlpha *= appear;
  ctx.translate(0, (1 - appear) * 30);

  // Cream card with an ink shadow.
  card(rc, x, y, w, h, 40, s.accent, s.accent2, 1, 1);

  drawText(ctx, "MOST-STARRED REPOSITORY", x + pad, y + (portrait ? 66 : 68), monoFont(rc, portrait ? 19 : 18, {
    weight: 700,
    tracking: 0.14,
    color: s.onAccent,
    alpha: 0.62,
  }));

  if (!repo) {
    const msg = "NO PUBLIC STARS YET.";
    const f = displayFont(rc, portrait ? 58 : 64, { color: s.onAccent });
    drawText(ctx, msg, x + pad, y + h * 0.56, {
      ...f,
      size: fitSize(ctx, msg, f, w - pad * 2, 25),
    });
    drawText(ctx, "Every project starts at zero.", x + pad, y + h - (portrait ? 56 : 54), bodyFont(rc, portrait ? 24 : 23, {
      weight: 600,
      color: s.onAccent,
      alpha: 0.66,
    }));
    ctx.restore();
    return;
  }

  // Stars pill on the right.
  const starsText = `${formatNumber(repo.stars)} STARS`;
  const pillSize = portrait ? 26 : 25;
  const pillFont = monoFont(rc, pillSize, { weight: 700, tracking: 0.02 });
  const pillW = measureLine(ctx, starsText, pillFont) + (portrait ? 44 : 42);
  const pillH = portrait ? 58 : 56;
  fillRoundRect(ctx, x + w - pad - pillW, y + (portrait ? 56 : 58), pillW, pillH, pillH / 2, s.onAccent, 1);
  drawText(ctx, starsText, x + w - pad - pillW / 2, y + (portrait ? 56 : 58) + pillH / 2 + pillSize * 0.36, {
    ...pillFont,
    color: s.accent,
    align: "center",
  });

  // Repo name — up to two lines.
  const nameBase = displayFont(rc, portrait ? 96 : 88, { color: s.onAccent });
  const nameMaxW = w - pad * 2;
  const lines = wrapText(ctx, repo.name, nameMaxW, nameBase, 2);
  const nameSize = Math.min(...lines.map((l) => fitSize(ctx, l, nameBase, nameMaxW, 34)));
  const nameTop = y + (portrait ? 126 : 128);
  lines.forEach((line, i) => {
    drawText(ctx, line, x + pad, nameTop + i * nameSize * 0.9 + nameSize * CAP, {
      ...nameBase,
      size: nameSize,
    });
  });
  const nameBottom = nameTop + (lines.length - 1) * nameSize * 0.9 + nameSize * CAP;

  // Meta line.
  const meta = `${formatNumber(repo.forks)} ${repo.forks === 1 ? "FORK" : "FORKS"}${repo.language ? `  ·  ${repo.language.toUpperCase()}` : ""}  ·  PUBLIC`;
  const metaFont = monoFont(rc, portrait ? 19 : 18, {
    weight: 700,
    tracking: 0.08,
    color: s.onAccent,
    alpha: 0.66,
  });
  drawText(ctx, meta, x + pad, Math.min(y + h - (portrait ? 56 : 54), nameBottom + (portrait ? 70 : 66)), {
    ...metaFont,
    size: fitSize(ctx, meta, metaFont, w - pad * 2, 11),
  });

  // Description (landscape card is tall enough to carry it).
  if (!portrait && repo.description) {
    const descFont = bodyFont(rc, 25, { weight: 600, color: s.onAccent, alpha: 0.76 });
    const descLines = wrapText(ctx, repo.description, w - pad * 2, descFont, 2);
    descLines.forEach((line, i) => {
      drawText(ctx, line, x + pad, nameBottom + 68 + i * 34, { ...descFont });
    });
  }

  ctx.restore();
}

/**
 * Chapter 05 — Your Open Source Impact.
 * Stars as the hero number on the coral sheet, three cream tiles for forks /
 * pull requests / issues, and the most-starred repository card.
 */
export function drawImpact(rc: RenderContext): void {
  const { ctx, w, t, duration, portrait, data } = rc;
  const s = palette(rc);
  const F = frame(rc);
  const { mx, cw, cx } = F;
  const k = Math.max(0.35, duration / 6);
  const out = outro(rc, 0.22);
  const stats = data.stats;
  const stars = stats.stars;
  const calendar = stats.contributions ?? stats.publicCalendar;
  const hasPrs = stats.prs.value != null && stats.prs.confidence !== "unavailable";
  const hasIssues = stats.issues.value != null && stats.issues.confidence !== "unavailable";

  const satellites: Satellite[] = [
    {
      label: "Forks",
      metric: { value: stats.forks, confidence: "verified", note: "Current total" },
      caption: "Current total",
    },
    // Prefer the real PR/issue counts; without a token, fall back to the
    // exact public calendar rather than showing a placeholder.
    hasPrs
      ? { label: "Pull requests", metric: stats.prs, caption: `Opened in ${data.year}` }
      : calendar
        ? {
            label: "Contributions",
            metric: { value: calendar.total, confidence: "verified", note: "Public calendar" },
            caption: `Public calendar · ${data.year}`,
          }
        : { label: "Pull requests", metric: stats.prs, caption: `Opened in ${data.year}` },
    hasIssues
      ? { label: "Issues", metric: stats.issues, caption: `Opened in ${data.year}` }
      : calendar
        ? {
            label: "Active days",
            metric: { value: calendar.activeDays, confidence: "verified", note: "Public calendar" },
            caption: `With contributions in ${data.year}`,
          }
        : { label: "Issues", metric: stats.issues, caption: `Opened in ${data.year}` },
  ];
  const provenance =
    hasPrs && hasIssues
      ? `STARS & FORKS ARE CURRENT TOTALS  ·  PULL REQUESTS & ISSUES OPENED IN ${data.year}`
      : `STARS & FORKS ARE CURRENT TOTALS  ·  CONTRIBUTIONS FROM GITHUB'S PUBLIC CALENDAR`;

  ctx.save();
  ctx.globalAlpha *= out;

  // ---- Kicker -------------------------------------------------------------
  const kickIn = easeOutExpo(phase(t, 0.03 * k, 0.5 * k));
  if (kickIn > 0) drawKicker(rc, "OPEN SOURCE IMPACT", mx, F.top + (portrait ? 22 : 18), { alpha: 0.72 * kickIn });

  // ---- Hero stars card ----------------------------------------------------
  const drawHero = (x: number, y: number, hw: number, hh: number, delay: number) => {
    const appear = easeOutExpo(phase(t, delay, 0.66));
    if (appear <= 0) return;
    ctx.save();
    ctx.globalAlpha *= appear;
    ctx.translate(0, (1 - appear) * 30);
    // Ink card, lime-gold numerals, hard cream-coral shadow.
    card(rc, x, y, hw, hh, 44, s.panel, s.fg, 1, 0.9);
    const pad = portrait ? 42 : 40;
    drawText(ctx, "STARS  ·  CURRENT TOTAL", x + pad, y + (portrait ? 70 : 66), monoFont(rc, portrait ? 21 : 19, {
      weight: 700,
      tracking: 0.18,
      color: s.panelAccent,
    }));

    const count = easeOutExpo(phase(t, delay + 0.08, 1.35));
    const starsStr = formatInt(stars * count);
    const heroBase = displayFont(rc, portrait ? 232 : 200, { color: s.panelAccent });
    const heroSize = fitSize(ctx, formatInt(stars), heroBase, hw - pad * 2, 64);
    const numBaseY = y + hh - (portrait ? 106 : 96);
    drawText(ctx, starsStr, x + pad - heroSize * 0.025, numBaseY, {
      ...heroBase,
      size: heroSize,
    });

    const note =
      stars === 0
        ? "No public stars yet — every project starts at zero."
        : `Across ${stats.publicRepos} public ${stats.publicRepos === 1 ? "repository" : "repositories"}`;
    const noteFont = bodyFont(rc, portrait ? 27 : 25, { weight: 600, color: s.onPanel, alpha: 0.78 });
    drawText(ctx, note, x + pad, y + hh - (portrait ? 46 : 42), {
      ...noteFont,
      size: fitSize(ctx, note, noteFont, hw - pad * 2, 15),
    });
    ctx.restore();
  };

  // ---- Layout -------------------------------------------------------------
  if (portrait) {
    // Headline.
    const titleTop = F.top + 64;
    const l1 = revealLine(rc, "YOUR OPEN", mx, titleTop, cw, 132, 0.08 * k, s.fg);
    const l2Top = titleTop + l1.size * 0.9;
    const l2 = revealLine(rc, "SOURCE IMPACT.", mx, l2Top, cw, 132, 0.2 * k, s.fg);
    const titleBottom = l2.bottom;

    // Provenance note.
    const noteIn = easeOutExpo(phase(t, 0.3 * k, 0.55 * k));
    if (noteIn > 0) {
      const nf = monoFont(rc, 19, { weight: 600, tracking: 0.05, alpha: 0.66 * noteIn, color: s.fg });
      drawText(ctx, provenance, mx, titleBottom + 44, { ...nf, size: fitSize(ctx, provenance, nf, cw, 12) });
    }

    // Hero card.
    drawHero(mx, 612, cw, 382, 0.42 * k);

    // Tiles.
    const tileGap = 16;
    const tileW = (cw - tileGap * 2) / 3;
    const tileY = 1030;
    const tileH = 204;
    satellites.forEach((sat, i) => {
      drawSatelliteTile(rc, mx + i * (tileW + tileGap), tileY, tileW, tileH, sat, (0.86 + i * 0.12) * k, true, k);
    });

    // Most-starred card.
    drawStarredCard(rc, mx, 1272, cw, 288, stats.mostStarred, 1.3 * k, true);

    // Footnote.
    const footIn = easeOutExpo(phase(t, 1.7 * k, 0.6 * k));
    if (footIn > 0) {
      const foot = hasPrs && hasIssues
        ? `STARS & FORKS CURRENT · PRS & ISSUES OPENED IN ${data.year}`
        : "STARS & FORKS CURRENT · CONTRIBUTIONS FROM THE PUBLIC CALENDAR";
      const ff = monoFont(rc, 14, { weight: 600, tracking: 0.04, alpha: 0.6 * footIn });
      drawText(ctx, foot, mx, F.bottom - 10, { ...ff, size: fitSize(ctx, foot, ff, cw, 10) });
    }
  } else {
    // ---- Landscape --------------------------------------------------------
    const titleTop = F.top + 46;
    const l1 = revealLine(rc, "YOUR OPEN SOURCE IMPACT.", mx, titleTop, cw, 104, 0.08 * k, s.fg);
    const noteIn = easeOutExpo(phase(t, 0.24 * k, 0.55 * k));
    if (noteIn > 0) {
      drawText(
        ctx,
        provenance,
        mx,
        l1.bottom + 46,
        monoFont(rc, 19, { weight: 600, tracking: 0.08, alpha: 0.66 * noteIn }),
      );
    }

    // Left column: hero + tiles.
    const leftW = 760;
    drawHero(mx, 392, leftW, 326, 0.42 * k);
    const tileGap = 14;
    const tileW = (leftW - tileGap * 2) / 3;
    const tileY = 748;
    const tileH = 172;
    satellites.forEach((sat, i) => {
      drawSatelliteTile(rc, mx + i * (tileW + tileGap), tileY, tileW, tileH, sat, (0.86 + i * 0.12) * k, false, k);
    });

    // Right column: most-starred card, full column height.
    const rightX = mx + 820;
    const rightW = cw - 820;
    drawStarredCard(rc, rightX, 392, rightW, 528, stats.mostStarred, 1.3 * k, false);

    // Footnote.
    const footIn = easeOutExpo(phase(t, 1.7 * k, 0.6 * k));
    if (footIn > 0) {
      const foot = hasPrs && hasIssues
        ? `STARS & FORKS CURRENT · PRS & ISSUES OPENED IN ${data.year}`
        : "STARS & FORKS CURRENT · CONTRIBUTIONS FROM THE PUBLIC CALENDAR";
      const ff = monoFont(rc, 13.5, { weight: 600, tracking: 0.03, alpha: 0.6 * footIn });
      drawText(ctx, foot, mx, 980, { ...ff, size: fitSize(ctx, foot, ff, cw, 10) });
    }
  }

  void cx;
  void easeOutCubic;
  ctx.restore();
}
