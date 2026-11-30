import type { Page } from '@playwright/test';

export async function boot(page: Page, query = ''): Promise<void> {
  await page.goto(`/?test${query ? '&' + query : ''}`);
  await page.waitForFunction(() => (window as unknown as { __URBAN_FLOW_READY__?: boolean }).__URBAN_FLOW_READY__ === true);
}

/** Taps a key n times; edges are latched per frame, so taps are spaced like a human would. */
export async function tap(page: Page, key: string, n = 1): Promise<void> {
  for (let i = 0; i < n; i++) { await page.keyboard.press(key); await page.waitForTimeout(60); }
}

export async function scene(page: Page): Promise<string> {
  return page.evaluate(() => ((window as unknown as { __URBAN_FLOW__?: { scene: string } }).__URBAN_FLOW__?.scene ?? ''));
}

export async function waitScene(page: Page, name: string): Promise<void> {
  await page.waitForFunction((n) => (window as unknown as { __URBAN_FLOW__?: { scene: string } }).__URBAN_FLOW__?.scene === n, name);
}

export interface GameState { x: number; y: number; state: string; score: number; time: number; running: boolean; ended: boolean; events: string[] }
export async function gameState(page: Page): Promise<GameState> {
  return page.evaluate(() => (window as unknown as { __URBAN_FLOW__: { state: () => GameState } }).__URBAN_FLOW__.state());
}
