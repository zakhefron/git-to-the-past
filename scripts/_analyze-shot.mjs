import { chromium } from "playwright-core";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-verify";
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
for (const theme of ["dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await ctx.newPage();
  await page.addInitScript((t) => localStorage.setItem("gittothepast:theme", t), theme);
  await page.goto(`${BASE}/analyze/torvalds?year=2025`, { waitUntil: "networkidle" });
  await page.waitForTimeout(10000);
  await page.screenshot({ path: path.join(OUT, `analyze-detail-${theme}.png`), fullPage: true });
  await ctx.close();
}
await browser.close();
console.log("done");
