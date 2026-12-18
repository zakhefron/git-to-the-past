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
await page.waitForTimeout(10000);

const volumeLabel = () =>
  page
    .locator('button[aria-label="Mute"], button[aria-label="Unmute"], button[aria-label="Enable sound"]')
    .first()
    .getAttribute("aria-label")
    .catch(() => "(none)");

for (const name of ["Neon", "Hyper", "Sunrise", "Midnight", "Rewind"]) {
  await page.locator('button[aria-haspopup="listbox"]').first().click();
  await page.waitForTimeout(120);
  await page.getByRole("option", { name: new RegExp(name) }).first().click();
  await page.waitForTimeout(900);
  const score = await page.locator('button[aria-haspopup="listbox"]').first().getAttribute("aria-label");
  console.log(`${name}: score="${score}" volume="${await volumeLabel()}" playing=${await page.locator('button[aria-label="Pause story"]').count() > 0}`);
}

console.log("errors:", JSON.stringify(errors));
await browser.close();
