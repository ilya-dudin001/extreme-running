import type { SolidDef } from '../../levels/types';
import type { TrickId } from '../movement/types';
import type { World } from '../world/World';

/** Minimal view of the controller needed by the resolver (avoids circular state access). */
export interface BodyView {
  x: number;
  y: number;
  facing: 1 | -1;
  hw: number;
  h: number;
  vx: number;
  cfg: { bodyHeight: number; lowVaultMax: number; highVaultMax: number; monkeyMinWidth: number; bodyWidth: number };
}

export interface ObstacleInfo { solid: SolidDef; faceX: number; height: number; distance: number }
export interface WallInfo { solid: SolidDef; faceX: number; topY: number; distance: number }
export interface VaultPlan {
  trick: Extract<TrickId, 'vault_low' | 'vault_high' | 'monkey_vault'>;
  obstacle: SolidDef;
  x1: number;
  y1: number;
  peakY: number;
  endsAirborne: boolean;
}

const scratch: SolidDef[] = [];

/**
 * Vaultable obstacle directly ahead, resting on the runner's floor level,
 * no taller than a high vault. Obstacles advertise vaultability via `vault`.
 */
export function findObstacleAhead(world: World, b: BodyView, maxDist: number): ObstacleInfo | null {
  const front = b.x + b.facing * b.hw;
  const probe = b.facing === 1
    ? { x: front - 1, y: b.y - b.cfg.highVaultMax - 1, w: maxDist + 1, h: b.cfg.highVaultMax + 0.5 }
    : { x: front - maxDist, y: b.y - b.cfg.highVaultMax - 1, w: maxDist + 1, h: b.cfg.highVaultMax + 0.5 };
  let best: ObstacleInfo | null = null;
  for (const s of world.querySolids(probe, scratch)) {
    if (!s.vault) continue;
    const height = b.y - s.y;
    if (height <= 3 || height > b.cfg.highVaultMax + 0.5) continue;
    if (s.y + s.h < b.y - 1) continue; // floating — not standing on our floor
    const faceX = b.facing === 1 ? s.x : s.x + s.w;
    const distance = (faceX - front) * b.facing;
    if (distance < -2 || distance > maxDist) continue;
    if (!best || distance < best.distance) best = { solid: s, faceX, height, distance };
  }
  return best;
}

/** Tall wall face ahead (taller than a high vault). Returns the top of the contiguous face. */
export function findWallAhead(world: World, b: BodyView, maxDist: number): WallInfo | null {
  const front = b.x + b.facing * b.hw;
  const probe = b.facing === 1
    ? { x: front, y: b.y - b.h + 2, w: maxDist, h: b.h - 4 }
    : { x: front - maxDist, y: b.y - b.h + 2, w: maxDist, h: b.h - 4 };
  let best: WallInfo | null = null;
  for (const s of world.querySolids(probe, scratch)) {
    if (s.kind === 'prop' && s.vault) continue;
    const faceX = b.facing === 1 ? s.x : s.x + s.w;
    const distance = (faceX - front) * b.facing;
    if (distance < -1 || distance > maxDist) continue;
    if (b.y - s.y <= b.cfg.highVaultMax && s.y + s.h >= b.y - 1) continue; // that's an obstacle, not a wall
    if (!best || distance < best.distance) best = { solid: s, faceX, topY: s.y, distance };
  }
  if (!best) return null;
  // climb the contiguous face upward (stacked solids)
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

/** Validates landing space & clearance and chooses the vault variant from obstacle geometry. */
export function planVault(world: World, b: BodyView, o: ObstacleInfo): VaultPlan | null {
  const s = o.solid;
  const c = b.cfg;
  const farX = b.facing === 1 ? s.x + s.w : s.x;
  const x1 = farX + b.facing * (b.hw + 3);
  // clearance above the obstacle for the body to pass
  const clearH = Math.max(14, c.bodyHeight * 0.7);
  if (!world.isFree({ x: s.x, y: s.y - clearH, w: s.w, h: clearH - 0.5 })) return null;
  // landing
  const ground = world.groundBelow(x1 - b.hw, x1 + b.hw, s.y + 0.5, 240);
  let y1: number;
  let endsAirborne = false;
  if (ground && Math.abs(ground.y - b.y) <= 4) y1 = ground.y;
  else { y1 = Math.min(b.y, s.y + 4); endsAirborne = true; }
  if (!world.isFree({ x: x1 - b.hw, y: y1 - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight - 0.5 })) return null;
  let trick: VaultPlan['trick'];
  if (o.height <= c.lowVaultMax) trick = s.w >= c.monkeyMinWidth + 10 ? 'monkey_vault' : 'vault_low';
  else if (s.w >= c.monkeyMinWidth) trick = 'monkey_vault';
  else trick = 'vault_high';
  return { trick, obstacle: s, x1, y1, peakY: s.y + 3, endsAirborne };
}
