# GitToThePast

**Every commit has a story. Let's rewind 2026.**

GitToThePast turns a public GitHub profile's year in code into a six-chapter, Spotify Wrapped-style story video — drawn frame by frame in your browser and downloaded as a real MP4 (or WebM) with an original synth-pop score. There is no backend: GitHub requests go straight from your browser to `api.github.com`, and the video is encoded on your device. You can also share a link to the story or embed a compact player on any page.

## What it does

1. **Picks a year** — current year by default, or any year back to 2008 from the year picker next to the username field. The same handle can have a different story every year.
2. **Reads the receipts** — public profile, owned repositories, stars, forks, languages, and the chosen year's activity from GitHub's REST/Search APIs. An optional token (kept in `sessionStorage`, sent only to GitHub) unlocks verified contribution totals and PR/issue counts.
3. **Tells the story in six chapters** — Opening Credits, The Developer Journey, Your Coding DNA, The Projects You Built, Your Open Source Impact, and Your Developer Personality.
4. **Uses a Wrapped look with a style per slide and five switchable scores** — each chapter gets its own colour sheet, background motif and display treatment, with top progress ticks and one corner watermark. No theme picker, no scene editor.
5. **Downloads a real video** — frames are drawn deterministically on a canvas, encoded with WebCodecs and muxed in memory with Mediabunny. MP4 (H.264 + AAC) is preferred; WebM (VP9/VP8 + Opus) is the fallback.
6. **Shares or embeds** — every story has a public URL (`/wrapped/<username>?year=<year>`), an embeddable 9:16 player (`/embed/<username>?year=<year>`) and an iframe snippet. The export sheet offers copy-link, social intents, native file sharing on supporting browsers, and a fallback download.

The fictional `@sample` profile ships with the app so the landing preview and `/wrapped/sample` work without any network requests.

## The look (and the logo)

- **Site theme** — the landing, analysis and error pages support dark and light themes. The first visit follows your system preference; the toggle in the header remembers your choice in `localStorage`.
- **The story itself stays Wrapped** — the player, loading screen, export sheet and embed always render the same Wrapped video theme so the cut never changes. The six look sheets are defined in `themes/wrapped.ts`.
- **One logo everywhere** — **GTTP** in Unbounded on a charcoal tile: an orange **G** and pale-grey **TTP**. The same mark feeds `components/Brand.tsx` (site logo), `engine/rendering/yearMark.ts` (in-video opening card, closing card and the single watermark pill).
- **One watermark** — a single small GitToThePast pill sits in the top-left corner of every frame, with the handle, year and chapter in the bottom credits.
- **Commit-graph loader** — while data or the first frames are being prepared, GitToThePast shows an animated git commit graph (rails, flowing commits, branch labels) instead of a generic spinner.

## Data honesty

- Every reported number is labelled with how it was obtained — **Verified**, **Sampled**, or **Unavailable** (`—`).
- Stars and forks are current totals; commits are sampled unless a token provides the contribution calendar.
- Rate limits, empty profiles and fetch errors each get an explanatory state instead of invented numbers.
- Personality is rule-based: the archetype shows its evidence list, signal scores (0–100, not percentiles) and confidence.

## Stack

- Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4
- GSAP + Three.js for the landing page
- Canvas 2D + Web Audio for the film and score
- WebCodecs + Mediabunny for frame-by-frame export

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000.

```bash
npm run typecheck   # tsc --noEmit
npm run build       # production build
npm run start       # serve the production build
```

### Try it

- `/` — landing page (dark/light theme toggle in the header, year picker in the form)
- `/wrapped/sample` — the demo story (play, seek, then **Export MP4 video** and download, or share/embed)
- `/wrapped/sample?year=2023` — the same demo replayed for another year
- `/wrapped/<username>?year=<year>` — story player for any public profile
- `/embed/<username>?year=<year>` — bare 9:16 player for iframes and social embeds
- `/analyze/<username>?year=<year>` — inspect what was read from GitHub and how confident each metric is
- `/editor/<username>` — redirects to `/wrapped/<username>` (the editor was retired)

Export needs a Chromium-based browser with WebCodecs (recent Chrome/Edge). If no supported encoder is available, the download card explains why and disables the export button.

## Verification scripts

The scripts use `playwright-core`, Google Chrome at the default macOS path, and a running dev server on `http://localhost:3000` (override with `BASE_URL`).

```bash
# Capture canvas frames from /wrapped/sample at specific timestamps
OUT_DIR=/tmp/gittothepast-shots node scripts/capture-scenes.mjs "2.6,8.2,13.6,26.0,32.0,38.1" scene

# Download-only flow: export → cancel → full export → play preview → save file
YEAR=2024 node scripts/verify-export.mjs

# Landing, story, embed and analyze screenshots
OUT_DIR=/tmp/gittothepast-shots node scripts/_shots.mjs
```

`scripts/verify-export.mjs` writes screenshots and `result.json` (plus the downloaded MP4/WebM) to `OUT_DIR` (defaults to a temp folder).

## Project layout

```
app/                 routes (landing, wrapped, embed, analyze, editor redirect), layout, 404
components/
  Brand.tsx          GY logo (orange G, grey Y, charcoal tile) + wordmark
  ThemeToggle.tsx    dark/light site toggle
  GitGraphLoader.tsx commit-graph loading animation
  landing/           landing page, hero preview, particle field, year-aware form
  analyze/           data-honesty breakdown page
  wrapped/           story player, embed player, DownloadPanel, SharePanel
engine/
  github/            GitHub REST/Search clients
  analytics/         aggregation + metrics
  personality/       rule-based archetype classifier
  animation/         timeline builder + default settings
  audio/             "Rewind" score synthesis + player
  rendering/         deterministic canvas renderer, scenes, primitives, GY mark
  video/             capability detection, WebCodecs export, muxing
  storage/, cache*   in-browser caches
themes/              the single `wrapped` look (palettes + fonts)
lib/demo.ts          fictional @sample dataset, generated per year
scripts/             capture-scenes.mjs, verify-export.mjs, _shots.mjs
```

## Privacy

Your GitHub data is processed directly in your browser. Your video is generated on your device. Nothing is uploaded to our servers. GitToThePast is not affiliated with or endorsed by GitHub, Inc.
