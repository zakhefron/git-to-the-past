# GitToThePast

**Every commit has a story.**

GitToThePast turns a public GitHub profile's year in code into a six-chapter, Wrapped-style story video — rendered frame by frame in your browser and exported as a real MP4 (or WebM) with an original synth score. No backend, no upload, no render queue: GitHub requests go straight from your browser to `api.github.com`, and the video is encoded on your device.

Every story is also shareable as a link and embeddable as a compact 9:16 player.

<p>
  <a href="https://nextjs.org"><img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white"></a>
  <a href="https://react.dev"><img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white"></a>
  <a href="https://tailwindcss.com"><img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white"></a>
  <a href="https://developers.cloudflare.com/workers/"><img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white"></a>
</p>

---

## Overview

1. **Pick a year** — the current year by default, or any year back to 2008 from the year picker next to the username field. The same handle can have a different story every year.
2. **Read the receipts** — public profile, owned repositories, stars, forks, languages and the chosen year's activity from GitHub's REST and Search APIs. An optional token (kept in `sessionStorage`, sent only to GitHub) unlocks verified contribution totals and PR/issue counts.
3. **Tell it in six chapters** — Opening Credits, The Developer Journey, Your Coding DNA, The Projects You Built, Your Open Source Impact, and Your Developer Personality.
4. **Watch it full screen** — a canvas-rendered 9:16 film with per-chapter visual styles, five switchable scores, top progress ticks and a single corner watermark.
5. **Keep it** — frames are drawn deterministically, encoded with WebCodecs and muxed in memory with Mediabunny. MP4 (H.264 + AAC) is preferred; WebM (VP9/VP8 + Opus) is the fallback.
6. **Share or embed** — every story has a public URL, an embeddable player and an iframe snippet, with copy-link, social intents and native file sharing where supported.

The fictional `@sample` profile ships with the app, so the landing preview and `/wrapped/sample` work with no network requests at all.

## The look

- **Site chrome** supports dark and light themes. The first visit follows your system preference; the header toggle remembers your choice in `localStorage`.
- **The story keeps one look** — the player, loading screen, export sheet and embed always render the same Wrapped video theme, so the cut never changes. The per-chapter colour sheets, motifs and fonts live in `themes/wrapped.ts`.
- **One mark everywhere** — **GTTP** in Unbounded on a charcoal tile (orange **G**, pale-grey **TTP**), shared by the site logo (`components/Brand.tsx`) and the canvas renderer (`engine/rendering/yearMark.ts`) for the opening card, closing card and watermark pill.
- **Commit-graph loader** — while data or first frames are prepared, an animated git graph (rails, flowing commits, branch labels) stands in for a generic spinner.

## Data honesty

- Every reported number is labelled **Verified**, **Sampled** or **Unavailable** (`—`).
- Stars and forks are current totals; commits are sampled unless a token provides the contribution calendar.
- Rate limits, empty profiles and fetch errors each get an explanatory state instead of invented numbers.
- Personality is rule-based: the archetype shows its evidence list, signal scores (0–100, not percentiles) and confidence.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4 |
| Landing motion | GSAP + Three.js |
| Film rendering | Canvas 2D |
| Score | Web Audio |
| Video export | WebCodecs + Mediabunny |
| Deployment | Cloudflare Workers via `@opennextjs/cloudflare` |

## Getting started

**Prerequisites:** Node.js 20.9 or newer (required by Next.js 16) and npm.

```bash
npm install
npm run dev        # http://localhost:3000
```

Production build and checks:

```bash
npm run typecheck  # tsc --noEmit
npm run build      # next build
npm run start      # serve the production build
```

### Try it

| Route | What it is |
| --- | --- |
| `/` | Landing page — theme toggle, year picker, live hero preview, trending developers |
| `/wrapped/sample` | The demo story: play, seek, export, download, share or embed |
| `/wrapped/sample?year=2023` | The same demo replayed for another year |
| `/wrapped/<username>?year=<year>` | Story player for any public profile |
| `/embed/<username>?year=<year>` | Bare 9:16 player for iframes and social embeds |
| `/analyze/<username>?year=<year>` | Inspect what was read from GitHub and how confident each metric is |
| `/editor/<username>` | Redirects to `/wrapped/<username>` (the editor was retired) |

Export needs a Chromium-based browser with WebCodecs (recent Chrome or Edge). If no supported encoder is available, the download sheet explains why and disables the export button.

## Deployment

The app runs as a Cloudflare Worker through the OpenNext adapter. The Worker name in `wrangler.jsonc` must match the Worker in your Cloudflare account (`git-to-the-past`).

```bash
npm run cf:build     # next build + OpenNext bundle (.open-next/worker.js)
npm run cf:preview   # build and preview locally with wrangler
npm run cf:deploy    # build and deploy to Cloudflare
```

For Cloudflare's Workers Builds, use `npm run cf:build` as the build command and `npx wrangler deploy` as the deploy command. Configuration lives in `wrangler.jsonc` and `open-next.config.ts`.

## Project structure

```
app/                     routes (landing, wrapped, embed, analyze, editor redirect),
                         api/trending/developers, layout, 404
components/
  Brand.tsx              GTTP mark + wordmark
  ThemeToggle.tsx        dark/light site toggle with a wave transition
  GitGraphLoader.tsx     commit-graph loading animation
  landing/               landing page, hero preview, particle field, rewind form,
                         trending developers
  analyze/               data-honesty breakdown page
  wrapped/               story player, embed player, download and share panels
engine/
  github/                GitHub REST/Search clients
  analytics/             aggregation + highlights
  personality/           rule-based archetype classifier
  animation/             timeline builder + default settings
  audio/                 five synthesized scores + playback
  rendering/             deterministic canvas renderer, six scenes, primitives
  video/                 capability detection, WebCodecs export, muxing
  storage/               in-browser caches
themes/                  the Wrapped look (per-chapter palettes, motifs, fonts)
lib/demo.ts              fictional @sample dataset, generated per year
scripts/                 capture and export verification harnesses
wrangler.jsonc           Cloudflare Worker configuration
open-next.config.ts      OpenNext adapter configuration
```

## Verification scripts

The scripts use `playwright-core`, Google Chrome at the default macOS path, and a running server on `http://localhost:3000` (override with `BASE_URL`).

```bash
# Capture canvas frames from /wrapped/sample at specific timestamps
OUT_DIR=/tmp/gittothepast-shots node scripts/capture-scenes.mjs "2.6,8.2,13.6,26.0,32.0,38.1" scene

# Download flow: export → cancel → full export → play preview → save file
YEAR=2024 node scripts/verify-export.mjs
```

`scripts/verify-export.mjs` writes screenshots and `result.json` (plus the downloaded MP4/WebM) to `OUT_DIR`.

## Privacy

Your GitHub data is processed directly in your browser. Your video is generated on your device. Nothing is uploaded to our servers.

## Disclaimer

GitToThePast is not affiliated with or endorsed by GitHub, Inc.
