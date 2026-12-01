import type { PoleDef, SolidDef } from '../../levels/types';
import type { World } from '../world/World';

/** Minimal view of the controller needed by the resolver. */
export interface BodyView {
  x: number;
  y: number;
  facing: 1 | -1;
  hw: number;
  h: number;
  vx: number;
  cfg: { bodyHeight: number; bodyWidth: number };
}

export interface ObstacleInfo { solid: SolidDef; faceX: number; height: number; distance: number }
export interface WallInfo { solid: SolidDef; faceX: number; topY: number; distance: number }

/** Obstacles at most this tall (above the floor) are "low obstacles" you can jump/vault; taller = wall. */
export const LOW_OBSTACLE_MAX = 20;

const scratch: SolidDef[] = [];

/** Low vaultable obstacle ahead on the runner's floor. */
export function findObstacleAhead(world: World, b: BodyView, maxDist: number): ObstacleInfo | null {
  const front = b.x + b.facing * b.hw;
  const probe = b.facing === 1
    ? { x: front - 1, y: b.y - LOW_OBSTACLE_MAX - 1, w: maxDist + 1, h: LOW_OBSTACLE_MAX + 0.5 }
    : { x: front - maxDist, y: b.y - LOW_OBSTACLE_MAX - 1, w: maxDist + 1, h: LOW_OBSTACLE_MAX + 0.5 };
  let best: ObstacleInfo | null = null;
  for (const s of world.querySolids(probe, scratch)) {
    if (!s.vault) continue;
    const height = b.y - s.y;
    if (height <= 3 || height > LOW_OBSTACLE_MAX + 0.5) continue;
    if (s.y + s.h < b.y - 1) continue;
    const faceX = b.facing === 1 ? s.x : s.x + s.w;
    const distance = (faceX - front) * b.facing;
    if (distance < -2 || distance > maxDist) continue;
    if (!best || distance < best.distance) best = { solid: s, faceX, height, distance };
  }
  return best;
}

/** Wall face ahead (anything taller than a low obstacle). Returns the top of the contiguous face. */
export function findWallAhead(world: World, b: BodyView, maxDist: number): WallInfo | null {
  const front = b.x + b.facing * b.hw;
  const probe = b.facing === 1
    ? { x: front, y: b.y - b.h + 2, w: maxDist, h: b.h - 4 }
    : { x: front - maxDist, y: b.y - b.h + 2, w: maxDist, h: b.h - 4 };
  let best: WallInfo | null = null;
  for (const s of world.querySolids(probe, scratch)) {
    if (s.vault && b.y - s.y <= LOW_OBSTACLE_MAX + 0.5) continue;
    const faceX = b.facing === 1 ? s.x : s.x + s.w;
    const distance = (faceX - front) * b.facing;
    if (distance < -1 || distance > maxDist) continue;
    if (b.y - s.y <= LOW_OBSTACLE_MAX && s.y + s.h >= b.y - 1) continue;
    if (!best || distance < best.distance) best = { solid: s, faceX, topY: s.y, distance };
  }
  if (!best) return null;
  let top = best.topY;
  for (let guard = 0; guard < 16; guard++) {
    const above = world.querySolids({ x: best.faceX + (b.facing === 1 ? 0.5 : -1.5), y: top - 2, w: 1, h: 2 }, []);
    const next = above.find((s) => s.y < top);
    if (!next) break;
    top = next.y;
  }
  best.topY = top;
  return best;
}

/** Low obstacle directly below the airborne runner (monkey / spider / monkey-to-flip). */
export function findObstacleBelow(world: World, b: BodyView, reach: number): SolidDef | null {
  for (const s of world.querySolids({ x: b.x - 3, y: b.y - 1, w: 6, h: reach + 1 }, scratch)) {
    if (!s.vault) continue;
    if (s.y >= b.y - 0.5 && s.y <= b.y + reach && b.x > s.x - 2 && b.x < s.x + s.w + 2) return s;
  }
  return null;
}

/** True when the floor ends within `range` ahead (a real drop of at least `minDrop`). */
export function edgeAhead(world: World, b: BodyView, range: number, minDrop = 20): boolean {
  const x0 = b.facing === 1 ? b.x + b.hw : b.x - b.hw - range;
  for (let dx = 2; dx <= range; dx += 2) {
    const px = b.facing === 1 ? x0 + dx : b.x - b.hw - dx;
    const g = world.groundBelow(px - 1, px + 1, b.y - 0.5, minDrop);
    if (!g) return world.isFree({ x: px - 1, y: b.y - b.h, w: 2, h: b.h - 1 });
  }
  return false;
}

/** Vertical pole the runner's body is passing (hands height within the pole). */
export function findPole(world: World, b: BodyView): PoleDef | null {
  for (const p of world.poles) {
    if (Math.abs(p.x - b.x) > 4) continue;
    const hands = b.y - b.cfg.bodyHeight;
    if (hands >= p.y - 4 && b.y - 6 <= p.y + p.h) return p;
  }
  return null;
}
