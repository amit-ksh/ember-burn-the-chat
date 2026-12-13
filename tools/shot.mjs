// Headless check of the app: screenshots each stage and prints console errors.
// Usage: node shot.mjs [url] [outDir] [question|chip]
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:5199/';
const out = process.argv[3] ?? '.';
const chip = process.argv[4] ?? process.argv[4] ?? 'Make me a pasta recipe for 4';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text().slice(0, 300)}`);
});
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(5000);
await page.screenshot({ path: `${out}/1-idle.png` });
await page.getByRole('button', { name: chip }).click();
await page.waitForTimeout(9000);
await page.screenshot({ path: `${out}/2-scroll.png` });
const info = () => page.evaluate(() => { const e = window.__ember; const c = e?.camera; return c ? `cam ${c.position.toArray().map((v) => v.toFixed(2))}` : 'no hook'; });
console.log(await info());
const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
console.log('fps', fps);
await page.getByRole('button', { name: /Toss it into the fire/ }).click({ force: true });
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/3-burning.png` });
await page.waitForTimeout(Number(process.env.RISE_WAIT ?? 14000));
await page.screenshot({ path: `${out}/4-risen.png` });
await page.getByRole('button', { name: /Show OpenUI/ }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/5-code.png` });
console.log(errors.slice(0, 30).join('\n') || 'no console errors');
await browser.close();
