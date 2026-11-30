import { expect, test } from '@playwright/test';

test('PWA: service worker precaches the game and it boots offline', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __URBAN_FLOW_READY__?: boolean }).__URBAN_FLOW_READY__ === true);
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg?.active) return false;
    const keys = await caches.keys();
    if (!keys.length) return false;
    const c = await caches.open(keys[0]!);
    return (await c.keys()).length > 100;
  }, null, { timeout: 30_000 });
  const manifest = await page.evaluate(() => fetch('manifest.webmanifest').then((r) => r.json()));
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => (window as unknown as { __URBAN_FLOW_READY__?: boolean }).__URBAN_FLOW_READY__ === true, null, { timeout: 20_000 });
  // a level JSON (lazy-loaded at runtime) is also available offline
  const ok = await page.evaluate(() => fetch('assets/levels/harbor.json').then((r) => r.ok));
  expect(ok).toBe(true);
  await context.close();
});
