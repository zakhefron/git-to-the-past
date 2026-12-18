import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-new2";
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
for (const theme of ["light", "dark"]) {
  const { ctx, page } = await open(1440, 960);
  await page.addInitScript((t) => localStorage.setItem("gittothepast:theme", t), theme);
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2800);
  await page.screenshot({ path: path.join(OUT, `landing-${theme}-hero.png`) });
  for (const [name, sel] of [["how", "#how"], ["chapters", "#chapters"], ["themes", "#themes"], ["privacy", "#privacy"]]) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `landing-${theme}-${name}.png`) });
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, `landing-${theme}-footer.png`) });
  await ctx.close();
}
// Analyze light + dark
for (const theme of ["light", "dark"]) {
  const { ctx, page } = await open(1440, 960);
  await page.addInitScript((t) => localStorage.setItem("gittothepast:theme", t), theme);
  await page.goto(`${BASE}/analyze/sample?year=2024`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, `analyze-${theme}.png`) });
  await ctx.close();
}
// Loading state (network delayed for API)
{
  const { ctx, page } = await open(1440, 960);
  await page.addInitScript(() => localStorage.setItem("gittothepast:theme", "dark"));
  await page.route("**/api.github.com/**", async (route) => { await new Promise((r) => setTimeout(r, 5000)); await route.continue(); });
  await page.goto(`${BASE}/wrapped/torvalds?year=2025`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(OUT, "story-loading.png") });
  console.log("loading status:", await page.getByRole("status").first().innerText().catch(() => "no status"));
  await ctx.close();
}
// Analyze redirect for sample with year
{
  const { ctx, page } = await open(1280, 800);
  await page.goto(`${BASE}/analyze/sample?year=2023`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);
  console.log("sample redirect url:", page.url());
  console.log("sub:", await page.locator("header p").nth(1).innerText().catch(() => "?"));
  await page.screenshot({ path: path.join(OUT, "story-sample-2023.png") });
  await ctx.close();
}
// 404 light
{
  const { ctx, page } = await open(1280, 800);
  await page.addInitScript(() => localStorage.setItem("gittothepast:theme", "light"));
  await page.goto(`${BASE}/nope-nothing-here`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, "notfound-light.png") });
  await ctx.close();
}
console.log("errors:", errors);
await browser.close();
