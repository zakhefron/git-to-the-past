import { chromium } from "playwright-core";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = "http://localhost:3000";
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
await page.goto(`${BASE}/analyze/sample?year=2023`, { waitUntil: "networkidle" });
await page.waitForTimeout(3200);
console.log("url:", page.url());
console.log("header sub:", await page.locator("header p").nth(1).innerText());
const yearInput = page.locator('input[aria-label="Seek through rewind"]');
// sample opening title from canvas not text; check aria-label canvas
console.log("canvas aria:", await page.locator("canvas").getAttribute("aria-label"));
await ctx.close(); await browser.close();
