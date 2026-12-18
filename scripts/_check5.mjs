import { chromium } from "playwright-core";
import path from "node:path";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = "http://localhost:3000";
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-new3";
import fs from "node:fs"; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`landing-light: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  await page.addInitScript(() => localStorage.setItem("gittothepast:theme", "light"));
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2600);
  const btn = await page.locator('form[aria-label="Generate your GitToThePast"] button[type="submit"]').first().evaluate((el) => { const c = getComputedStyle(el); return { bg: c.backgroundImage, color: c.color }; });
  console.log("light submit:", btn);
  await page.locator("#themes").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(OUT, "landing-light-themes.png") });
  const themeAfterReload = await page.evaluate(() => document.documentElement.dataset.theme);
  console.log("theme on load (localStorage light):", themeAfterReload);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  await page.goto(`${BASE}/nope-nothing`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 400, height: 700 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("gittothepast:theme", "dark"));
  await page.goto(`${BASE}/embed/sample?year=2023`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3600);
  const linkVis = await page.locator('a[aria-label^="Open @sample"]').evaluate((el) => { const c = getComputedStyle(el); return { display: c.display, opacity: c.opacity }; });
  console.log("embed overlay link:", linkVis);
  await page.screenshot({ path: path.join(OUT, "embed-360.png") });
  await page.locator("main button").first().hover().catch(() => {});
  await ctx.close();
}
{
  // theme toggle persistence + click cycle
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const t0 = await page.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem("gittothepast:theme")]);
  await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).first().click();
  // The contribution-grid reveal runs ~680ms before the theme commits.
  await page.waitForTimeout(2300);
  const t1 = await page.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem("gittothepast:theme"), document.querySelector('meta[name="theme-color"]')?.content]);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const t2 = await page.evaluate(() => document.documentElement.dataset.theme);
  console.log("toggle:", t0, "->", t1, "after reload:", t2);
  await ctx.close();
}
console.log("errors:", errors);
await browser.close();
