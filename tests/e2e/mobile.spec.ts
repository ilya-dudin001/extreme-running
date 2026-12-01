import { expect, test } from '@playwright/test';
import { boot, gameState, waitScene } from './helpers';

const VIEWPORTS: [number, number][] = [[1366, 768], [1920, 1080], [390, 844], [844, 390], [360, 800], [800, 360], [768, 1024]];

for (const [w, h] of VIEWPORTS) {
  test(`layout ${w}x${h}: canvas fits, keeps 16:9, no page scroll`, async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 900 });
    await boot(page);
    await page.waitForTimeout(300);
    const box = await page.locator('canvas').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(w + 1);
    expect(box!.height).toBeLessThanOrEqual(h + 1);
    expect(Math.abs(box!.width / box!.height - 16 / 9)).toBeLessThan(0.02);
    const scroll = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
    expect(scroll[0]).toBeLessThanOrEqual(w);
    expect(scroll[1]).toBeLessThanOrEqual(h);
    const portrait = await page.evaluate(() => document.body.classList.contains('portrait'));
    expect(portrait).toBe(h > w * 1.1);
    await page.close();
  });
}

test('orientation change re-lays out portrait ↔ landscape', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await boot(page);
  expect(await page.evaluate(() => document.body.classList.contains('portrait'))).toBe(true);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.body.classList.contains('portrait'))).toBe(false);
  const box = await page.locator('canvas').boundingBox();
  expect(box!.height).toBeGreaterThan(300);
  await page.close();
});

test('touch controls: multitouch run + jump, pointer cancel releases', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await boot(page, 'mission=rooftops_1&autostart');
  await expect(page.locator('#touch')).toBeVisible();
  await page.waitForFunction(() => (window as any).__URBAN_FLOW__?.state?.().running);
  const right = page.locator('.tbtn[data-key="right"]');
  const upBtn = page.locator('.tbtn[data-key="up"]');
  await right.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
  await page.waitForTimeout(1400);
  await upBtn.dispatchEvent('pointerdown', { pointerId: 2 });
  await expect(right).toHaveClass(/down/);
  await expect(upBtn).toHaveClass(/down/);
  await upBtn.dispatchEvent('pointerup', { pointerId: 2 });
  await right.dispatchEvent('pointercancel', { pointerId: 1 });
  await expect(right).not.toHaveClass(/down/);
  await page.waitForTimeout(500);
  const s = await gameState(page);
  expect(s.x).toBeGreaterThan(60);
  expect(s.events.join(',')).toMatch(/trick:/);
  await page.close();
});

test('touch pause button pauses the game', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await boot(page, 'mission=rooftops_1&autostart');
  await page.waitForFunction(() => (window as any).__URBAN_FLOW__?.state?.().running);
  await page.locator('.tbtn[data-key="pause"]').dispatchEvent('pointerdown', { pointerId: 5 });
  await waitScene(page, 'Pause');
  await page.close();
});
