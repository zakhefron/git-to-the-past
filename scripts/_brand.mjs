import { chromium } from "playwright-core";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-verify";
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 400 }, deviceScaleFactor: 4 });
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await page.locator("header a[aria-label='GitToThePast home']").first().screenshot({ path: `${OUT}/brand-4x.png` });
// Favicon as served, rendered large for inspection.
const fav = await ctx.newPage();
await fav.setViewportSize({ width: 512, height: 512 });
await fav.goto(`${BASE}/icon.svg`);
await fav.waitForTimeout(600);
await fav.screenshot({ path: `${OUT}/favicon-512.png` });
console.log("done");
await browser.close();
