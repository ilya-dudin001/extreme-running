/* global process, document, console */
// Native-resolution frames of the remake (canvas pixels, no browser scaling).
// usage: node tools/reference-capture/remake_shots.mjs URL OUT_DIR SECONDS [EVERY_MS] [KEYS]
//   KEYS: "ArrowUp@1.2,ArrowDown@3.0,g@0.5" (key presses at seconds from load)
// Uses the system Microsoft Edge through Playwright (channel "msedge"), so no browser download.
// Output: OUT_DIR/r_<ms>.png (element screenshot; the viewport is 480x270 so the canvas shows 1:1). Keep in references/private/.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const [url, out, secs = '10', every = '200', keys = ''] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
await page.goto(url);
await page.waitForSelector('canvas', { timeout: 60000 });
const plan = keys ? keys.split(',').map((k) => { const [n, t] = k.split('@'); return { n, t: parseFloat(t) * 1000, done: false }; }) : [];
const t0 = Date.now();
let size = null;
while (Date.now() - t0 < parseFloat(secs) * 1000) {
  const t = Date.now() - t0;
  for (const p of plan) if (!p.done && t >= p.t) { p.done = true; await page.keyboard.press(p.n); }
  // WebGL canvas: toDataURL is blank, so screenshot the element (viewport = 480x270 -> 1:1)
  const c = await page.$('canvas');
  size = await page.evaluate(() => { const c = document.querySelector('canvas'); return [c.width, c.height, c.clientWidth, c.clientHeight]; });
  await c.screenshot({ path: path.join(out, `r_${String(t).padStart(6, '0')}.png`) });
  await page.waitForTimeout(parseInt(every, 10));
}
console.log('canvas', size);
await browser.close();
