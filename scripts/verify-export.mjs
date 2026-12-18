import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const YEAR = Number(process.env.YEAR) || new Date().getFullYear();
const OUT = process.env.OUT_DIR || "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/export-test";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1100 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text()}`);
});
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

const log = (...a) => console.log("[verify]", ...a);

// Full-screen story player: entering a username lands straight in the story.
await page.goto(`${BASE}/wrapped/sample?year=${YEAR}`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
const storyStarted = await page.locator('[aria-label="Pause story"]').first().isVisible().catch(() => false);
log("story autoplaying:", storyStarted);
log("story year label:", (await page.locator("header p").nth(1).innerText()).replace(/\s+/g, " "));
log("canvas aria:", await page.locator("canvas").first().getAttribute("aria-label"));
await page.screenshot({ path: path.join(OUT, "story-playing.png") });

// Open the download sheet from the story's bottom bar.
await page.getByRole("button", { name: "Download video" }).click();
const panel = page.locator("#download");
await panel.waitFor({ timeout: 15_000 });
await page.waitForTimeout(1200);

// Share + embed block lives in the same sheet.
const share = panel.getByRole("region", { name: "Share and embed this story" });
log("share panel visible:", await share.isVisible());
const storyLink = await panel.locator('a[href*="/wrapped/sample?year="]').first().getAttribute("href").catch(() => null);
const embedSnippet = await panel.locator("code").first().innerText();
log("embed snippet:", embedSnippet.slice(0, 150));
log("embed links to year:", embedSnippet.includes(`/embed/sample?year=${YEAR}`));

// Wait for encoder probe.
const exportButton = panel.getByRole("button", { name: /Export (MP4|WebM) video/ });
await exportButton.waitFor({ timeout: 30_000 });
log("button:", (await exportButton.innerText()).trim());
await page.screenshot({ path: path.join(OUT, "export-ready.png") });

// ------------------------------------------------------------------ 1) cancel test
log("starting export then cancelling…");
await exportButton.click();
await page.waitForTimeout(2600);
const runningText = await panel.innerText();
log("during export:", runningText.split("\n").filter(Boolean).slice(0, 14).join(" | "));
await page.screenshot({ path: path.join(OUT, "export-running.png") });
await panel.getByRole("button", { name: /Cancel export/ }).click();
await page.waitForTimeout(900);
const cancelled = await panel.innerText();
const cancelledOk = /cancelled/i.test(cancelled);
log("cancel state contains 'cancelled':", cancelledOk);
await page.screenshot({ path: path.join(OUT, "export-cancelled.png") });

// ------------------------------------------------------------------ 2) full export
log("starting full download-only export…");
const start = Date.now();
const again = panel.getByRole("button", { name: /Export (MP4|WebM) video/ }).first();
await again.click();
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(OUT, "export-progress.png") });

await panel.getByText("Your rewind is rendered").waitFor({ timeout: 300_000 });
const elapsed = ((Date.now() - start) / 1000).toFixed(1);
log(`export finished in ${elapsed}s`);
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, "export-done.png") });
log("panel:", (await panel.innerText()).replace(/\n+/g, " | ").slice(0, 800));

// Verify the in-page <video> plays the encoded file.
const videoInfo = await page.evaluate(async () => {
  const v = document.querySelector("#download video");
  if (!v) return { ok: false, reason: "no video element" };
  await new Promise((res) => {
    if (v.readyState >= 1) return res(null);
    v.addEventListener("loadedmetadata", () => res(null), { once: true });
    v.addEventListener("error", () => res(null), { once: true });
    setTimeout(() => res(null), 5000);
  });
  const meta = { duration: v.duration, width: v.videoWidth, height: v.videoHeight, error: v.error?.message ?? null };
  try {
    await v.play();
    await new Promise((r) => setTimeout(r, 1200));
    const t = v.currentTime;
    v.pause();
    return { ok: true, ...meta, advancedTo: t };
  } catch (e) {
    return { ok: false, ...meta, reason: String(e) };
  }
});
log("in-page video:", JSON.stringify(videoInfo));

// Save the actual download.
const link = panel.getByRole("link", { name: /Download (MP4|WebM)/i });
const filename = (await link.getAttribute("download")) || "export.mp4";
log("filename carries year:", filename.includes(`-${YEAR}.`), filename);
const outPath = path.join(OUT, filename);
const [download] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), link.click()]);
await download.saveAs(outPath);
const size = fs.statSync(outPath).size;
log(`saved ${outPath} (${(size / 1024 / 1024).toFixed(2)} MB)`);

log("errors:", JSON.stringify(errors));
fs.writeFileSync(
  path.join(OUT, "result.json"),
  JSON.stringify({ outPath, size, cancelledOk, storyStarted, videoInfo, errors }, null, 2),
);
await browser.close();
