import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = process.env.OUT_DIR || "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots";
fs.mkdirSync(OUT, { recursive: true });

const TIMES = (process.argv[2] || "1.2,3.2,5.5,8.5,10.6,13.2,16.0,19.5,21.8,24.0,26.5,29.5,32.0,35.0,37.8")
  .split(",")
  .map(Number);
const PREFIX = process.argv[3] || "scene";

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(`${BASE}/wrapped/sample`, { waitUntil: "networkidle" });
// The story autoplays; wait for the first chapter to start, then pause it so
// every captured frame sits on an exact seek time.
await page.locator('[aria-label="Pause story"]').first().waitFor({ timeout: 30_000 });
await page.waitForTimeout(350);
await page.keyboard.press("Space");
await page.waitForTimeout(250);
const canvas = page.locator("canvas").first();
await page.locator('input[aria-label="Seek through rewind"]').waitFor({ state: "attached", timeout: 15_000 });

for (const t of TIMES) {
  await page.evaluate((val) => {
    const el = document.querySelector('input[aria-label="Seek through rewind"]');
    if (!el) throw new Error("seek slider not found");
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, String(val));
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, t);
  await page.waitForTimeout(320);
  const name = `${PREFIX}-${t.toFixed(1).padStart(4, "0")}.png`;
  // Read the canvas itself so player chrome (tap zones, paused badge) never
  // leaks into reference frames — this is the same bitmap the exporter encodes.
  const dataUrl = await canvas.evaluate((el) => el.toDataURL("image/png"));
  fs.writeFileSync(path.join(OUT, name), Buffer.from(dataUrl.split(",")[1], "base64"));
  console.log("captured", name);
}
console.log("errors:", errors);
await browser.close();
