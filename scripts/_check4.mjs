import { chromium } from "playwright-core";
import path from "node:path";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = "http://localhost:3000";
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-new2";
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];
for (const theme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.addInitScript((t) => localStorage.setItem("gittothepast:theme", t), theme);
  await page.goto(`${BASE}/analyze/torvalds?year=2025`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(9000);
  console.log(theme, "phase text:", await page.locator("main").innerText().then((t) => t.slice(0, 260).replace(/\n+/g, " | ")));
  await page.screenshot({ path: path.join(OUT, `analyze-torvalds-${theme}.png`) });
  await ctx.close();
}
console.log("errors:", errors);
await browser.close();
