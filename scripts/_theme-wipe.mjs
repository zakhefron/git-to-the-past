import { chromium } from "playwright-core";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-verify";
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
const btn = page.getByRole("button", { name: /Switch to (light|dark) theme/ }).first();
console.log("before:", await page.evaluate(() => document.documentElement.dataset.theme));
const box = await btn.boundingBox();
await btn.click();
await page.waitForTimeout(650);
await page.screenshot({ path: path.join(OUT, "theme-wipe-early.png") });
await page.waitForTimeout(550);
await page.screenshot({ path: path.join(OUT, "theme-wipe-mid.png") });
await page.waitForTimeout(1300);
await page.screenshot({ path: path.join(OUT, "theme-wipe-done.png") });
console.log("after:", await page.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem("gittothepast:theme")]), "button at", box && [Math.round(box.x), Math.round(box.y)]);
// Toggle back to dark.
await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).first().click();
await page.waitForTimeout(2500);
console.log("back:", await page.evaluate(() => document.documentElement.dataset.theme));
console.log("errors:", JSON.stringify(errors));
await browser.close();
