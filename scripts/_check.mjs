import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-new";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];
async function open(w, h, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  return { ctx, page };
}
// Landing dark
{
  const { ctx, page } = await open(1440, 960);
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);
  console.log("theme initial:", await page.evaluate(() => document.documentElement.dataset.theme));
  await page.screenshot({ path: path.join(OUT, "landing-dark.png") });
  // toggle light
  await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).first().click();
  await page.waitForTimeout(600);
  console.log("theme after toggle:", await page.evaluate(() => document.documentElement.dataset.theme), "stored:", await page.evaluate(() => localStorage.getItem("gittothepast:theme")));
  await page.screenshot({ path: path.join(OUT, "landing-light.png") });
  for (const [name, sel] of [["how", "#how"], ["chapters", "#chapters"], ["themes", "#themes"], ["privacy", "#privacy"]]) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(OUT, `landing-light-${name}.png`) });
  }
  // year select
  console.log("year options count:", await page.locator('select[aria-label="Story year"]').first().evaluate((el) => el.options.length));
  await page.locator('select[aria-label="Story year"]').first().selectOption("2024");
  await page.locator('input[aria-label="GitHub username"]').first().fill("sample");
  await page.locator('form[aria-label="Generate your GitToThePast"] button[type="submit"]').first().click();
  await page.waitForURL(/\/wrapped\/sample\?year=2024/);
  console.log("navigated:", page.url());
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, "story-light-2024.png") });
  // wait for story
  await page.locator('[aria-label="Pause story"]').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, "story-2024-playing.png") });
  console.log("story sub label:", await page.locator("header p").nth(1).innerText());
  // open download
  await page.getByRole("button", { name: "Download video" }).click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, "story-2024-download.png") });
  console.log("has share panel:", await page.getByRole("region", { name: "Share and embed this story" }).count());
  console.log("embed code:", (await page.locator("#download code").first().innerText()).slice(0, 140));
  await ctx.close();
}
// Embed
{
  const { ctx, page } = await open(360, 640);
  await page.goto(`${BASE}/embed/sample?year=2023`, { waitUntil: "networkidle" });
  await page.waitForTimeout(4200);
  await page.screenshot({ path: path.join(OUT, "embed-playing.png") });
  console.log("embed canvas:", await page.locator("canvas").evaluate((c) => [c.width, c.height]));
  await ctx.close();
}
// Mobile landing light
{
  const { ctx, page } = await open(390, 844, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.addInitScript(() => localStorage.setItem("gittothepast:theme", "light"));
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(OUT, "landing-mobile-light.png") });
  console.log("mobile overflow:", await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  await ctx.close();
}
console.log("errors:", errors);
await browser.close();
