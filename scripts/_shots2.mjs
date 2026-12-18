import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-verify";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(`${BASE}/wrapped/sample?year=2024`, { waitUntil: "networkidle" });
// The story starts only once the score is composed; wait for playback.
await page.locator('button[aria-label="Pause story"]').first().waitFor({ timeout: 40000 });
// Pause so we control the frame.
await page.locator('button[aria-label="Pause story"]').last().click();
await page.waitForTimeout(300);
// Hide the paused badge so the frame is inspected as it plays.
const hideBadge = () =>
  page.evaluate(() => {
    document.querySelectorAll("main span").forEach((el) => {
      if (/Paused · tap to resume|Tap to play story/.test(el.textContent ?? "")) {
        const outer = el.closest(".z-20");
        if (outer) outer.style.display = "none";
      }
    });
  });
await hideBadge();

async function seek(t) {
  await page.evaluate((v) => {
    const el = document.querySelector('input[aria-label="Seek through rewind"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, String(v));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, t);
  await page.waitForTimeout(350);
}

const times = [6.5, 8.5, 12, 18, 24, 30.5, 32.5];
for (const t of times) {
  await seek(t);
  await hideBadge();
  const canvas = page.locator("main canvas").first();
  await canvas.screenshot({ path: path.join(OUT, `frame-${String(t).replace(".", "_")}.png`) });
}
// Top bar / logo.
await page.locator("header").first().screenshot({ path: path.join(OUT, "header.png") });
// Music selector open.
await page.locator('button[aria-haspopup="listbox"]').first().click();
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, "music-selector.png") });
console.log("errors:", JSON.stringify(errors));
await browser.close();
