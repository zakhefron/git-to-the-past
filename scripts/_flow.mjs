import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/private/var/folders/4b/j4tt6f49563bhn5ytsz7t0rr0000gn/T/opencode/shots-web";
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

// --- 1. Landing form validation + direct routing
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
const input = page.locator('input[aria-label="GitHub username"]').first();
await page.locator('form[aria-label="Generate your GitToThePast"] button[type="submit"]').first().click();
await page.waitForTimeout(300);
console.log("empty submit error:", await page.locator('[role="alert"]').first().innerText());
await input.fill("not valid!!");
await page.locator('form[aria-label="Generate your GitToThePast"] button[type="submit"]').first().click();
await page.waitForTimeout(300);
console.log("invalid submit error:", await page.locator('[role="alert"]').first().innerText());
await input.fill("torvalds");
await Promise.all([
  page.waitForURL("**/wrapped/torvalds*", { timeout: 15000 }),
  page.locator('form[aria-label="Generate your GitToThePast"] button[type="submit"]').first().click(),
]);
console.log("routed to:", new URL(page.url()).pathname);
await page.waitForTimeout(6500);
const paused = await page.locator('button[aria-label="Pause story"]').count();
const storyCanvas = await page.locator("canvas").count();
console.log("live story: canvases", storyCanvas, "autoplaying controls", paused);
await page.screenshot({ path: path.join(OUT, "story-live-torvalds.png") });
// Try pausing + next chapter tapping right zone
if (paused > 0) {
  const before = await page.locator('input[aria-label="Seek through rewind"]').inputValue();
  await page.locator('button[aria-label="Next chapter"]').first().click();
  await page.waitForTimeout(700);
  const after = await page.locator('input[aria-label="Seek through rewind"]').inputValue();
  console.log("next chapter seek:", Number(before).toFixed(2), "->", Number(after).toFixed(2));
  await page.screenshot({ path: path.join(OUT, "story-live-torvalds-next.png") });
}

// --- 2. Landing quick chip -> sample story
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(1800);
await Promise.all([
  page.waitForURL("**/wrapped/sample*", { timeout: 15000 }),
  page.getByRole("button", { name: /@sample/ }).first().click(),
]);
console.log("chip routed to:", new URL(page.url()).pathname);

// --- 3. Story keyboard: pause, arrow next, swipe-like, mute button, ended, replay
await page.waitForTimeout(3200);
const seekVal = () => page.locator('input[aria-label="Seek through rewind"]').inputValue().then(Number);
console.log("playing at:", (await seekVal()).toFixed(2));
await page.locator('button[aria-label="Pause story"]').last().click(); // footer pause
await page.waitForTimeout(250);
const pausedAt = await seekVal();
await page.waitForTimeout(500);
console.log("paused holds time:", pausedAt.toFixed(2), "->", (await seekVal()).toFixed(2), "play button:", await page.locator('button[aria-label="Play story"]').count());
// ArrowRight while paused jumps chapters but must NOT resume playback.
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(500);
const afterArrow = await seekVal();
console.log("arrow right (paused) jumped to:", afterArrow.toFixed(2), "still paused:", await page.locator('button[aria-label="Play story"]').count() > 0, "pause button:", await page.locator('button[aria-label="Pause story"]').count());
// Resume, then ArrowRight must keep playing (no reset, time monotonic).
await page.locator('button[aria-label="Play story"]').first().click();
await page.waitForTimeout(300);
const beforeNext = await seekVal();
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(500);
const afterNext = await seekVal();
console.log("arrow right (playing):", beforeNext.toFixed(2), "->", afterNext.toFixed(2), "still playing:", await page.locator('button[aria-label="Pause story"]').count() > 0);
// mute toggle
await page.locator('button[aria-label="Mute"], button[aria-label="Enable sound"]').first().click();
await page.waitForTimeout(200);
// prev chapter while playing keeps playing
const cur = await seekVal();
await page.locator('main button[aria-label="Previous chapter"]').last().click();
await page.waitForTimeout(500);
console.log("prev chapter (playing):", cur.toFixed(2), "->", (await seekVal()).toFixed(2), "still playing:", await page.locator('button[aria-label="Pause story"]').count() > 0);
// seek near the end while playing: must not reset, must reach ended
await page.evaluate(() => {
  const el = document.querySelector('input[aria-label="Seek through rewind"]');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
  setter.call(el, "38.6");
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(300);
console.log("after seek seekVal:", (await seekVal()).toFixed(2), "playing:", await page.locator('button[aria-label="Pause story"]').count() > 0);
// wait for ended overlay
await page.locator('text=That\'s a wrap').first().waitFor({ timeout: 8000 }).catch(() => {});
await page.waitForTimeout(900);
const endedVisible = await page.getByRole("button", { name: /Replay story/ }).isVisible().catch(() => false);
console.log("ended overlay visible:", endedVisible);
if (endedVisible) {
  await page.screenshot({ path: path.join(OUT, "story-ended-live.png") });
  await page.getByRole("button", { name: /Replay story/ }).click();
  await page.waitForTimeout(700);
  console.log("after replay seek:", (await seekVal()).toFixed(2));
  await page.getByRole("button", { name: "Download video" }).click();
  await page.waitForTimeout(600);
  console.log("download dialog open:", await page.locator('[role="dialog"] #download').isVisible());
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  console.log("dialog closed via Escape:", (await page.locator('[role="dialog"]').count()) === 0);
}

console.log("errors:", JSON.stringify(errors, null, 2));
await browser.close();
