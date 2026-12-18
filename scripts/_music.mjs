import { chromium } from "playwright-core";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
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
await page.waitForTimeout(3000);

const seekVal = () => page.locator('input[aria-label="Seek through rewind"]').inputValue().then(Number);
const playing = () => page.locator('button[aria-label="Pause story"]').count().then((n) => n > 0);
const volumeBtn = () => page.locator('button[aria-label="Mute"], button[aria-label="Unmute"], button[aria-label="Enable sound"]').count();

async function pick(name) {
  await page.locator('button[aria-haspopup="listbox"]').first().click();
  await page.waitForTimeout(150);
  await page.getByRole("option", { name: new RegExp(name) }).first().click();
  await page.waitForTimeout(700);
}

console.log("start playing:", await playing(), "t:", (await seekVal()).toFixed(2), "volume btn:", await volumeBtn());
await pick("Hyper");
const t1 = await seekVal();
await page.waitForTimeout(600);
const t2 = await seekVal();
console.log("after Hyper -> playing:", await playing(), "t advanced:", t1.toFixed(2), "->", t2.toFixed(2), "monotonic:", t2 > t1);
console.log("score aria:", await page.locator('button[aria-haspopup="listbox"]').first().getAttribute("aria-label"));

await pick("None");
console.log("after None -> playing:", await playing(), "t:", (await seekVal()).toFixed(2), "volume btn:", await volumeBtn());
await page.waitForTimeout(400);
console.log("None keeps video running:", await playing(), "t:", (await seekVal()).toFixed(2));

await pick("Midnight");
console.log("after Midnight -> volume btn:", await volumeBtn(), "playing:", await playing());

// Rapid next/prev while playing: playing must stay true, no restart to 0, clock keeps moving.
const before = await seekVal();
for (let i = 0; i < 4; i++) {
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(120);
}
for (let i = 0; i < 3; i++) {
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(120);
}
const after = await seekVal();
await page.waitForTimeout(500);
const later = await seekVal();
console.log("rapid nav: playing:", await playing(), "before:", before.toFixed(2), "after:", after.toFixed(2), "later:", later.toFixed(2), "still moving:", later > after);

// Paused + switch track: stays paused, time holds.
await page.locator('button[aria-label="Pause story"]').last().click();
await page.waitForTimeout(250);
const pt = await seekVal();
await pick("Neon");
await page.waitForTimeout(500);
console.log("paused + switch: playing:", await playing(), "t holds:", pt.toFixed(2), "->", (await seekVal()).toFixed(2));

console.log("errors:", JSON.stringify(errors));
await browser.close();
