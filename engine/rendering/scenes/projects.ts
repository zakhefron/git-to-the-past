import type { RenderContext } from "../types";
import type { RepoCard } from "@/types/wrapped";
import { drawText, fillRoundRect, fitSize, measureLine, withAlpha } from "../primitives";
import { clamp01, easeOutCubic, easeOutExpo, phase } from "../math";
import { formatDate, formatNumber } from "@/lib/format";
import {
  CAP,
  bodyFont,
  displayFont,
  drawKicker,
  drawTag,
  frame,
  monoFont,
  outro,
  palette,
  rule,
  wrapText,
} from "./common";

const INK = "#121216";

function monogram(name: string): string {
  const parts = name.split(/[-_.\s]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

/** Flat rounded poster card with a slight tilt and a coloured offset shadow. */
function drawPoster(
  rc: RenderContext,
  repo: RepoCard,
  year: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
  alpha: number,
  rot: number,
  lift: number,
): void {
  if (alpha <= 0.002) return;
  const { ctx } = rc;
  const s = palette(rc);
  const r = 46;

  ctx.save();
  ctx.globalAlpha *= clamp01(alpha);
  ctx.translate(cx, cy + lift);
  ctx.rotate(rot);

  // Offset colour block shadow.
  fillRoundRect(ctx, -w / 2 + 15, -h / 2 + 19, w, h, r, s.accent2, 1);
  // Poster body.
  fillRoundRect(ctx, -w / 2, -h / 2, w, h, r, s.panel, 1);

  const pad = w > 420 ? 36 : 30;
  drawText(ctx, "PUBLIC REPO", -w / 2 + pad, -h / 2 + pad + 14, {
    ...monoFont(rc, 19, { weight: 600, tracking: 0.14, color: s.onPanel, alpha: 0.55 }),
  });

  if (repo.language) {
    drawTag(rc, repo.language.toUpperCase(), w / 2 - pad, -h / 2 + pad + 16, {
      align: "right",
      size: 16,
      fill: s.panelAccent,
      color: INK,
      weight: 700,
      tracking: 0.08,
    });
  }

  // Giant monogram.
  const monoText = monogram(repo.name);
  const monoBase = displayFont(rc, 230, { color: s.panelAccent });
  const monoSize = fitSize(ctx, monoText, monoBase, w - pad * 2 - 10, 90);
  drawText(ctx, monoText, 0, -h * 0.04, {
    ...monoBase,
    size: monoSize,
    align: "center",
    baseline: "middle",
  });

  // Bottom row: year + stars.
  const bottomBase = h / 2 - pad - 6;
  drawText(ctx, String(year), -w / 2 + pad, bottomBase, {
    ...displayFont(rc, 50, { color: s.onPanel }),
  });
  drawText(ctx, `${formatNumber(repo.stars)} ${repo.stars === 1 ? "STAR" : "STARS"}`, w / 2 - pad, bottomBase - 4, {
    ...monoFont(rc, 20, { weight: 700, tracking: 0.08, color: s.panelAccent, align: "right" }),
  });

  ctx.restore();
}

/**
 * Chapter 04 — The Projects You Built.
 * A timed carousel of flat posters: one repository per beat, with honest
 * empty and pushed-only states.
 */
export function drawProjects(rc: RenderContext): void {
  const { ctx, w, t, duration, portrait, data } = rc;
  const s = palette(rc);
  const F = frame(rc);
  const { mx, cw } = F;
  const out = outro(rc, 0.22);

  const created = data.stats.createdRepos;
  const totalCreated = data.stats.reposCreated;
  const mode: "created" | "pushed" | "empty" =
    created.length > 0 ? "created" : data.stats.recentRepos.length > 0 ? "pushed" : "empty";
  const pool: RepoCard[] = mode === "created" ? created : mode === "pushed" ? data.stats.recentRepos : [];
  const maxByDuration = Math.max(1, Math.min(4, Math.floor((duration - 1.35) / 1.55)));
  const shown = pool.slice(0, Math.min(4, maxByDuration, pool.length));
  const kickerText = mode === "pushed" ? `PUSHED IN ${data.year}` : `SHIPPED IN ${data.year}`;

  ctx.save();
  ctx.globalAlpha *= out;

  const kickIn = easeOutExpo(phase(t, 0.03, 0.5));
  drawKicker(rc, kickerText, mx, F.top + (portrait ? 22 : 18), { alpha: 0.72 * kickIn });

  const drawRevealLine = (
    text: string,
    x: number,
    top: number,
    base: ReturnType<typeof displayFont>,
    maxW: number,
    delay: number,
    color: string,
  ): number => {
    const size = fitSize(ctx, text, base, maxW, 48);
    const p = easeOutExpo(phase(t, delay, 0.7));
    if (p <= 0) return size;
    const capH = size * CAP;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 14, top - 14, maxW + 28, capH + 28);
    ctx.clip();
    drawText(ctx, text, x, top + capH + (1 - p) * size * 0.8, { ...base, size, color });
    ctx.restore();
    return size;
  };

  // ---- Empty state --------------------------------------------------------
  if (mode === "empty" || shown.length === 0) {
    const base = displayFont(rc, portrait ? 124 : 150, { color: s.fg });
    let y: number;
    if (portrait) {
      const top = F.top + 118;
      const s1 = drawRevealLine("NOTHING NEW", mx, top, base, cw, 0.1, s.fg);
      drawRevealLine(`IN ${data.year}.`, mx, top + s1 * 0.92, base, cw, 0.22, s.fg);
      y = top + s1 * 0.92 + s1 * CAP + 80;
    } else {
      const top = F.top + 120;
      const s1 = drawRevealLine(`NOTHING NEW IN ${data.year}.`, mx, top, base, cw, 0.1, s.fg);
      y = top + s1 * CAP + 84;
    }
    const lines =
      data.stats.publicRepos === 0
        ? ["Your public profile has no repositories yet.", "The next chapter starts with a single push."]
        : [
            `Your profile lists ${formatNumber(data.stats.publicRepos)} public ${data.stats.publicRepos === 1 ? "repository" : "repositories"},`,
            `but none were created in ${data.year} and none show a ${data.year} push.`,
            "We would rather leave this scene quiet than invent a project.",
          ];
    const bodyBase = bodyFont(rc, portrait ? 30 : 28, { weight: 500, color: s.fg, alpha: 0.82 });
    lines.forEach((line, i) => {
      const p = easeOutCubic(phase(t, 0.6 + i * 0.12, 0.7));
      const f = { ...bodyBase, alpha: 0.82 * p };
      drawText(ctx, line, mx, y + i * (portrait ? 46 : 42), {
        ...f,
        size: fitSize(ctx, line, f, cw, 18),
      });
    });
    fillRoundRect(ctx, mx, y + lines.length * (portrait ? 46 : 42) + 18, 160, 14, 7, s.accent, 1);
    ctx.restore();
    return;
  }

  // ---- Title --------------------------------------------------------------
  let titleBottom: number;
  if (portrait) {
    const titleTop = F.top + 64;
    const base = displayFont(rc, 92, { color: s.fg });
    const s1 = drawRevealLine("THE PROJECTS", mx, titleTop, base, cw, 0.08, s.fg);
    const s2 = drawRevealLine("YOU BUILT.", mx, titleTop + s1 * 0.9, base, cw, 0.2, s.fg);
    titleBottom = titleTop + s1 * 0.9 + s2 * CAP;
  } else {
    const titleTop = F.top + 52;
    const base = displayFont(rc, 92, { color: s.fg });
    const s1 = drawRevealLine("THE PROJECTS YOU BUILT.", mx, titleTop, base, cw, 0.08, s.fg);
    titleBottom = titleTop + s1 * CAP;
  }

  // ---- Carousel timing ----------------------------------------------------
  const start = 0.78;
  const end = duration - 0.5;
  const per = Math.max(0.4, (end - start) / shown.length);
  const rawIndex = Math.floor((t - start) / per);
  const activeIndex = Math.max(0, Math.min(shown.length - 1, rawIndex));
  const local = t - start - activeIndex * per;
  const active = shown[activeIndex];
  const inP = easeOutExpo(phase(local, 0, 0.52));
  const outP = easeOutCubic(phase(local, Math.max(0.01, per - 0.26), 0.26));
  const vis = clamp01(inP) * (1 - outP);
  const hasPrev = t >= start;

  if (hasPrev && vis > 0.002) {
    const leftX = mx;
    const textW = portrait ? cw : 1010;

    ctx.save();
    ctx.globalAlpha *= vis;
    ctx.translate(portrait ? 0 : (1 - inP) * 30 - outP * 20, portrait ? (1 - inP) * 20 - outP * 14 : 0);

    // Index + language capsule.
    const portraitLabelY = Math.max(titleBottom + 74, 508);
    const labelY = portrait ? portraitLabelY : 404;
    drawText(ctx, `PROJECT ${String(activeIndex + 1).padStart(2, "0")} / ${String(shown.length).padStart(2, "0")}`, leftX, labelY, {
      ...monoFont(rc, portrait ? 22 : 19, { weight: 700, tracking: 0.12, color: s.fg }),
    });
    if (active.language) {
      drawTag(rc, active.language.toUpperCase(), leftX + cw, labelY - 8, {
        align: "right",
        size: portrait ? 17 : 15,
        fill: s.fg,
        color: s.bg,
        weight: 700,
        tracking: 0.08,
      });
    }

    // Repo name (single bold line, fit to the text column).
    const nameTop = labelY + (portrait ? 42 : 38);
    const nameBase = displayFont(rc, portrait ? 122 : 128, { color: s.fg });
    const nameSize = fitSize(ctx, active.name, nameBase, textW, 52);
    const nameBaseY = nameTop + nameSize * CAP;
    ctx.save();
    ctx.beginPath();
    ctx.rect(leftX - 12, nameTop - 16, textW + 40, nameSize * CAP + 34);
    ctx.clip();
    drawText(ctx, active.name, leftX + (1 - inP) * 70, nameBaseY, {
      ...nameBase,
      size: nameSize,
    });
    ctx.restore();
    const nameBottom = nameTop + nameSize * CAP;

    // Description (up to two lines).
    const desc = active.description?.trim() || "No description on GitHub.";
    const descFont = bodyFont(rc, portrait ? 28 : 26, {
      weight: 500,
      color: s.fg,
      alpha: 0.86,
      italic: !active.description,
    });
    const descTop = nameBottom + (portrait ? 32 : 28);
    const descLines = wrapText(ctx, desc, textW, descFont, 2);
    const descIn = easeOutCubic(phase(local, 0.1, 0.5));
    drawText(ctx, descLines.join("\n"), leftX, descTop + 32 * 0.74, {
      ...descFont,
      lineHeight: 1.32,
      alpha: (active.description ? 0.86 : 0.6) * descIn,
    });
    const descBottom = descTop + descLines.length * 40;

    // Meta row: stars, forks, created date.
    const metaY = portrait ? Math.max(descBottom + 46, 798) : 752;
    const metaIn = easeOutCubic(phase(local, 0.2, 0.55));
    ctx.save();
    ctx.globalAlpha *= metaIn;
    const numFont = displayFont(rc, portrait ? 30 : 28, { color: s.fg });
    const unitFont = monoFont(rc, portrait ? 16 : 15, { weight: 600, tracking: 0.1, color: s.fg, alpha: 0.66 });
    let mX = leftX;
    const starsStr = formatNumber(active.stars);
    drawText(ctx, starsStr, mX, metaY, numFont);
    mX += measureLine(ctx, starsStr, numFont) + 9;
    drawText(ctx, active.stars === 1 ? "STAR" : "STARS", mX, metaY - 2, unitFont);
    mX += measureLine(ctx, active.stars === 1 ? "STAR" : "STARS", unitFont) + (portrait ? 26 : 24);

    const forksStr = formatNumber(active.forks);
    drawText(ctx, forksStr, mX, metaY, numFont);
    mX += measureLine(ctx, forksStr, numFont) + 9;
    drawText(ctx, active.forks === 1 ? "FORK" : "FORKS", mX, metaY - 2, unitFont);
    mX += measureLine(ctx, active.forks === 1 ? "FORK" : "FORKS", unitFont) + (portrait ? 24 : 22);

    const dateStr = `CREATED ${formatDate(active.createdAt, { month: "short", day: "numeric" }).toUpperCase()}`;
    const dateFont = monoFont(rc, portrait ? 16 : 15, { weight: 600, tracking: 0.08, color: s.fg, alpha: 0.66 });
    drawText(ctx, dateStr, mX, metaY - 2, {
      ...dateFont,
      size: fitSize(ctx, dateStr, dateFont, leftX + textW - mX, 12),
    });
    ctx.restore();

    // Topics (landscape, under the meta row).
    if (!portrait && active.topics.length > 0) {
      const tags = active.topics.slice(0, 4).map((topic) => `#${topic}`).join("   ");
      drawText(ctx, tags, leftX, metaY + 46, monoFont(rc, 18, {
        weight: 500,
        tracking: 0.02,
        color: s.fg,
        alpha: 0.62 * metaIn,
      }));
    }

    // Poster card.
    const posterIn = easeOutExpo(phase(local, 0.06, 0.6));
    const posterOut = easeOutCubic(phase(local, Math.max(0.01, per - 0.24), 0.24));
    const pAlpha = clamp01(posterIn) * (1 - posterOut);
    const posterW = portrait ? 424 : 440;
    const posterH = portrait ? 494 : 500;
    const posterCX = portrait ? F.cx : w - mx - posterW / 2;
    const posterCY = portrait ? 1258 : 566;
    const lift = (1 - posterIn) * 46 - posterOut * 34;
    const rot = -0.035 + (1 - posterIn) * 0.06 - posterOut * 0.02;
    drawPoster(rc, active, data.year, posterCX, posterCY, posterW, posterH, pAlpha, rot, lift);

    ctx.restore();
  }

  // ---- Progress rail + caption -------------------------------------------
  const railIn = easeOutCubic(phase(t, 0.55, 0.7));
  if (railIn > 0) {
    const railY = portrait ? 1612 : 866;
    const segW = portrait ? 46 : 52;
    const segH = 6;
    const segGap = 10;
    ctx.save();
    ctx.globalAlpha *= railIn;
    for (let i = 0; i < shown.length; i++) {
      const x = mx + i * (segW + segGap);
      const isActive = i === activeIndex && t >= start;
      const isDone = i < activeIndex;
      let prog = isDone ? 1 : isActive ? clamp01(local / per) : 0;
      if (isActive) prog = easeOutCubic(prog);
      fillRoundRect(ctx, x, railY, segW, segH, segH / 2, s.fg, 0.2);
      if (prog > 0) {
        fillRoundRect(ctx, x, railY, Math.max(segH, segW * prog), segH, segH / 2, s.fg, 0.94);
      }
    }
    const railEnd = mx + shown.length * (segW + segGap);
    const caption =
      mode === "created"
        ? `${shown.length} OF ${totalCreated} PUBLIC REPOS CREATED IN ${data.year}`
        : `${shown.length} OF ${data.stats.reposPushed} PUBLIC REPOS PUSHED IN ${data.year}`;
    const capFont = monoFont(rc, portrait ? 17 : 15, { weight: 600, tracking: 0.06, color: s.fg, alpha: 0.66 });
    drawText(ctx, caption, railEnd + 16, railY + segH / 2 + 6, {
      ...capFont,
      size: fitSize(ctx, caption, capFont, cw - (railEnd - mx) - 16, 11),
    });
    ctx.restore();
  }

  void rule;
  void INK;

  ctx.restore();
}
