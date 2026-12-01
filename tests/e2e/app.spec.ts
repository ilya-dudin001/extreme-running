import { expect, test } from '@playwright/test';
import { boot, gameState, scene, tap, waitScene } from './helpers';

test('starts, shows splash, reaches the main menu without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await boot(page);
  await waitScene(page, 'Splash');
  await page.keyboard.press('Enter');
  await waitScene(page, 'MainMenu');
  expect(errors).toEqual([]);
  await expect(page.locator('canvas')).toBeVisible();
});

test('menu navigation: play → character → location → mission → briefing → game', async ({ page }) => {
  await boot(page);
  await page.keyboard.press('Enter');
  await waitScene(page, 'MainMenu');
  await page.keyboard.press('Enter');
  await waitScene(page, 'Character');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await waitScene(page, 'Location');
  await page.keyboard.press('Enter');
  await waitScene(page, 'Mission');
  await page.keyboard.press('Enter');
  await waitScene(page, 'Briefing');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await waitScene(page, 'Game');
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('urbanflow.save') ?? '{}'));
  expect(save.character).toBe('nova');
});

test('keyboard controls move the runner (classic auto-run, jump), pause/resume and restart', async ({ page }) => {
  await boot(page, 'mission=rooftops_1&autostart');
  await waitScene(page, 'Game');
  await page.waitForFunction(() => (window as any).__URBAN_FLOW__.state().running);
  const s0 = await gameState(page);
  // classic: the runner sets off by himself (original behaviour)
  await page.waitForTimeout(1200);
  const s1 = await gameState(page);
  expect(s1.x).toBeGreaterThan(s0.x + 40);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(450);
  expect((await gameState(page)).events.join(',')).toMatch(/trick:/);
  await page.keyboard.press('Escape');
  await waitScene(page, 'Pause');
  const paused = await page.evaluate(() => (window as any).__URBAN_FLOW_GAME__.scene.isPaused('Game'));
  expect(paused).toBe(true);
  await page.keyboard.press('Escape');
  await waitScene(page, 'Game');
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  const s2 = await gameState(page);
  expect(s2.time).toBeLessThan(0.5);
  expect(s2.x).toBeLessThan(s1.x);
});

test('modern controls: manual movement', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('urbanflow.save', JSON.stringify({ version: 3, settings: { controls: 'modern', lang: 'en' } })));
  await boot(page, 'mission=rooftops_1&autostart');
  await page.waitForFunction(() => (window as any).__URBAN_FLOW__?.state?.().running);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(1300);
  await page.keyboard.up('KeyD');
  const a = await gameState(page);
  await page.waitForTimeout(600);
  const b = await gameState(page);
  expect(a.x).toBeGreaterThan(60);
  expect(b.x - a.x).toBeLessThan(60); // stops without input (no auto-run)
});

test('completing a mission saves progress and shows results', async ({ page }) => {
  await boot(page, 'mission=rooftops_1&autostart&demo');
  await waitScene(page, 'Results');
  const r = await page.evaluate(() => (window as any).__URBAN_FLOW__.result);
  expect(r.success).toBe(true);
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('urbanflow.save') ?? '{}'));
  expect(save.missions.rooftops_1.completed).toBe(true);
  expect(['gold', 'silver', 'bronze']).toContain(save.missions.rooftops_1.medal);
  expect(Object.keys(save.ghosts)).toContain('rooftops_1');
});

test('settings: switching language to English persists', async ({ page }) => {
  await boot(page);
  await page.keyboard.press('Enter');
  await waitScene(page, 'MainMenu');
  await tap(page, 'ArrowDown', 4);
  await page.keyboard.press('Enter');
  await waitScene(page, 'Settings');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('urbanflow.save') ?? '{}'));
  expect(save.settings.lang).toBe('en');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
  await page.reload();
  await page.waitForFunction(() => (window as any).__URBAN_FLOW_READY__ === true);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
});

test('losing focus while running pauses the game and releases held keys', async ({ page }) => {
  await boot(page, 'mission=rooftops_2&autostart');
  await page.waitForFunction(() => (window as any).__URBAN_FLOW__?.state?.().running);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(300);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.evaluate(() => (window as any).__URBAN_FLOW_GAME__.events.emit('blur'));
  await waitScene(page, 'Pause');
  expect(await scene(page)).toBe('Pause');
  await page.keyboard.up('ArrowRight');
});
