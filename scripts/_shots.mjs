import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = process.env.OUT_DIR || "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-web";
fs.mkdirSync(OUT, { recursive: true });

const which = (process.argv[2] || "all").split(",");
const want = (k) => which.includes("all") || which.includes(k);

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];

async function open(width, height, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  return { ctx, page };
}

if (want("landing")) {
  const { ctx, page } = await open(1440, 960);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3200);
  await page.screenshot({ path: path.join(OUT, "landing-desktop-hero.png") });
  const full = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log("landing desktop height:", full);
  for (const [name, sel] of [["how", "#how"], ["chapters", "#chapters"], ["themes", "#themes"], ["privacy", "#privacy"]]) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    await page.waitForTimeout(1300);
    await page.screenshot({ path: path.join(OUT, `landing-desktop-${name}.png`) });
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, "landing-desktop-footer.png") });
  await ctx.close();

  const m = await open(390, 844, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await m.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await m.page.waitForTimeout(3200);
  await m.page.screenshot({ path: path.join(OUT, "landing-mobile-hero.png") });
  console.log("mobile overflow:", await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  await m.ctx.close();
}

if (want("story")) {
  const { ctx, page } = await open(1440, 900);
  await page.goto(`${BASE}/wrapped/sample`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3800);
  await page.screenshot({ path: path.join(OUT, "story-desktop.png") });
  // pause mid-chapter
  await page.keyboard.press("Space");
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, "story-desktop-paused.png") });
  // open download sheet
  await page.getByRole("button", { name: "Download video" }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, "story-desktop-download.png") });
  await page.getByRole("button", { name: "Close download panel" }).click();
  await page.waitForTimeout(300);
  // jump near the end to see ended state via hidden seek slider
  await page.evaluate(() => {
    const el = document.querySelector('input[aria-label="Seek through rewind"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, String(38.72));
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  await page.keyboard.press("Space");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, "story-desktop-ended.png") });
  await ctx.close();

  const m = await open(390, 844, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await m.page.goto(`${BASE}/wrapped/sample`, { waitUntil: "networkidle" });
  await m.page.waitForTimeout(3800);
  await m.page.screenshot({ path: path.join(OUT, "story-mobile.png") });
  await m.page.getByRole("button", { name: "Download video" }).click();
  await m.page.waitForTimeout(1200);
  await m.page.screenshot({ path: path.join(OUT, "story-mobile-download.png") });
  await m.ctx.close();

  const d = await open(1440, 900);
  await d.page.goto(`${BASE}/wrapped/sample#download`, { waitUntil: "networkidle" });
  await d.page.waitForTimeout(2200);
  await d.page.screenshot({ path: path.join(OUT, "story-desktop-deeplink-download.png") });
  await d.ctx.close();
}

if (want("misc")) {
  const { ctx, page } = await open(1440, 900);
  await page.goto(`${BASE}/nope-nope`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, "not-found.png") });
  await ctx.close();

  const a = await open(1440, 900);
  await a.page.goto(`${BASE}/analyze/torvalds`, { waitUntil: "domcontentloaded" });
  await a.page.waitForTimeout(9000);
  await a.page.screenshot({ path: path.join(OUT, "analyze-torvalds.png") });
  await a.page.evaluate(() => window.scrollTo(0, 700));
  await a.page.waitForTimeout(600);
  await a.page.screenshot({ path: path.join(OUT, "analyze-torvalds-2.png") });
  await a.ctx.close();
}

console.log("errors:", JSON.stringify(errors, null, 2));
await browser.close();
