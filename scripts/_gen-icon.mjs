import { chromium } from "playwright-core";
import fs from "node:fs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const dataUrl = await page.evaluate(async () => {
  await document.fonts.load('800 48px "Unbounded Variable"', "GTTP");
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const r = size * 0.27;
  ctx.fillStyle = "#262A33";
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(size, 0, size, size, r);
  ctx.arcTo(size, size, 0, size, r);
  ctx.arcTo(0, size, 0, 0, r);
  ctx.arcTo(0, 0, size, 0, r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(217,221,228,0.22)";
  ctx.lineWidth = size * 0.012;
  ctx.stroke();

  const font = (fs) => `800 ${fs}px "Unbounded Variable", Unbounded, system-ui, sans-serif`;
  let fontSize = size * 0.4;
  ctx.font = font(fontSize);
  let width = ctx.measureText("GTTP").width;
  if (width > size * 0.86) {
    fontSize *= (size * 0.86) / width;
    ctx.font = font(fontSize);
    width = ctx.measureText("GTTP").width;
  }
  const gWidth = ctx.measureText("G").width;
  const left = (size - width) / 2;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FF7A1F";
  ctx.fillText("G", left, size / 2);
  ctx.fillStyle = "#D9DDE4";
  ctx.fillText("TTP", left + gWidth, size / 2);
  return c.toDataURL("image/png");
});
const b64 = dataUrl.replace(/^data:image\/png;base64,/, "");
fs.writeFileSync("app/icon.png", Buffer.from(b64, "base64"));
console.log("wrote app/icon.png", fs.statSync("app/icon.png").size, "bytes");
await browser.close();
