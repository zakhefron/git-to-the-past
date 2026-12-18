import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const YEAR = Number(process.env.YEAR) || new Date().getFullYear();
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/export-track";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1100 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(`${BASE}/wrapped/sample?year=${YEAR}`, { waitUntil: "networkidle" });
await page.waitForTimeout(3200);

// Switch the score to Hyper before exporting.
await page.locator('button[aria-haspopup="listbox"]').first().click();
await page.waitForTimeout(150);
await page.getByRole("option", { name: /Hyper/ }).first().click();
await page.waitForTimeout(900);

await page.locator('button[aria-label="Download video"]').click();
await page.waitForTimeout(600);
const panel = page.locator('[role="dialog"]');
console.log("[track-export] audio row:", (await panel.innerText()).match(/Audio[^\n]*\n[^\n]*/)?.[0]?.replace(/\n/g, " "));

await panel.getByRole("button", { name: /Export (MP4|WebM) video/ }).first().click();
await panel.getByText("Your rewind is rendered").waitFor({ timeout: 300_000 });
const link = panel.getByRole("link", { name: /Download (MP4|WebM)/i });
const filename = (await link.getAttribute("download")) || "export.mp4";
const outPath = path.join(OUT, filename);
const [download] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), link.click()]);
await download.saveAs(outPath);
console.log("[track-export] saved", outPath, fs.statSync(outPath).size, "bytes");
console.log("[track-export] errors:", JSON.stringify(errors));
await browser.close();
