import { chromium } from "playwright-core";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
await page.addInitScript(() => localStorage.setItem("gittothepast:theme", "light"));
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
const read = () => page.evaluate(() => ({
  theme: document.documentElement.dataset.theme,
  body: getComputedStyle(document.body).backgroundColor,
  text: getComputedStyle(document.body).color,
}));
console.log("before:", await read());
await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).first().click();
await page.waitForTimeout(1300);
console.log("after 1.3s:", await read());
await page.waitForTimeout(1500);
console.log("after 2.8s:", await read());
await browser.close();
