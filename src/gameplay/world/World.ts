import type { KillDef, LevelData, OneWayDef, PoleDef, Rect, SolidDef } from '../../levels/types';

const CELL = 64;

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * Static collision world with a uniform-grid broad phase. Pure data + queries;
 * no rendering dependencies so it can run headless in tests and AI rollouts.
 */
export class World {
  readonly solids: SolidDef[];
  readonly oneWays: OneWayDef[];
  readonly poles: PoleDef[];
  readonly kills: KillDef[];
  readonly width: number;
  readonly height: number;
  private grid = new Map<number, number[]>();
  private owGrid = new Map<number, number[]>();
  private stamp = 0;
  private marks: Uint32Array;

  constructor(level: Pick<LevelData, 'solids' | 'oneWays' | 'poles' | 'kills' | 'width' | 'height'>) {
    // invisible world boundaries so nobody can run off either end of the map
    this.solids = [
      ...level.solids,
      { id: '__wall_l', x: -40, y: -400, w: 40, h: level.height + 800, kind: 'wall', style: 'none', ledges: false },
      { id: '__wall_r', x: level.width, y: -400, w: 40, h: level.height + 800, kind: 'wall', style: 'none', ledges: false },
    ];
    this.oneWays = level.oneWays;
    this.poles = level.poles;
    this.kills = level.kills;
    this.width = level.width;
    this.height = level.height;
    this.marks = new Uint32Array(Math.max(1, this.solids.length));
    this.solids.forEach((s, i) => this.insert(this.grid, s, i));
    this.oneWays.forEach((o, i) => this.insert(this.owGrid, { x: o.x, y: o.y, w: o.w, h: 1 }, i));
  }

  private key(cx: number, cy: number): number {
    return (cy + 1024) * 4096 + (cx + 1024);
  }

  private insert(g: Map<number, number[]>, r: Rect, i: number): void {
    const x0 = Math.floor(r.x / CELL), x1 = Math.floor((r.x + r.w) / CELL);
    const y0 = Math.floor(r.y / CELL), y1 = Math.floor((r.y + r.h) / CELL);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const k = this.key(cx, cy);
        let arr = g.get(k);
        if (!arr) g.set(k, (arr = []));
        arr.push(i);
      }
    }
  }

  /** Solids overlapping the rect (allocation-light: reuses output array). */
  querySolids(r: Rect, out: SolidDef[] = []): SolidDef[] {
    out.length = 0;
    this.stamp = (this.stamp + 1) >>> 0;
    if (this.stamp === 0) { this.marks.fill(0); this.stamp = 1; }
    const x0 = Math.floor(r.x / CELL), x1 = Math.floor((r.x + r.w) / CELL);
    const y0 = Math.floor(r.y / CELL), y1 = Math.floor((r.y + r.h) / CELL);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const arr = this.grid.get(this.key(cx, cy));
        if (!arr) continue;
        for (const i of arr) {
          if (this.marks[i] === this.stamp) continue;
          this.marks[i] = this.stamp;
          const s = this.solids[i]!;
          if (overlaps(r, s)) out.push(s);
        }
      }
    }
    return out;
  }

  firstSolid(r: Rect): SolidDef | null {
    const hits = this.querySolids(r, tmp);
    return hits.length ? hits[0]! : null;
  }

  isFree(r: Rect): boolean {
    return this.querySolids(r, tmp).length === 0;
  }

  oneWaysNear(x0: number, x1: number, y: number): OneWayDef[] {
    const res: OneWayDef[] = [];
    const seen = new Set<number>();
    const cy = Math.floor(y / CELL);
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (const dy of [-1, 0, 1]) {
        const arr = this.owGrid.get(this.key(cx, cy + dy));
        if (!arr) continue;
        for (const i of arr) {
          if (seen.has(i)) continue;
          seen.add(i);
          res.push(this.oneWays[i]!);
        }
      }
    }
    return res;
  }

  /** Highest supporting surface whose top is within [y, y+maxDist] under the span [x0,x1]. */
  groundBelow(x0: number, x1: number, y: number, maxDist: number): { y: number; id: string; oneWay: boolean } | null {
    let best: { y: number; id: string; oneWay: boolean } | null = null;
    const hits = this.querySolids({ x: x0, y, w: x1 - x0, h: maxDist }, tmp2);
    for (const s of hits) {
      if (s.y >= y - 0.01 && (!best || s.y < best.y)) best = { y: s.y, id: s.id, oneWay: false };
    }
    for (const o of this.oneWaysNear(x0, x1, y + maxDist / 2)) {
      if (o.x < x1 && o.x + o.w > x0 && o.y >= y - 0.01 && o.y <= y + maxDist && (!best || o.y < best.y)) {
        best = { y: o.y, id: o.id, oneWay: true };
      }
    }
    return best;
  }

  inKill(r: Rect): KillDef | null {
    for (const k of this.kills) if (overlaps(r, k)) return k;
    return null;
  }

  oneWayById(id: string): OneWayDef | undefined {
    return this.oneWays.find((o) => o.id === id);
  }
}

const tmp: SolidDef[] = [];
const tmp2: SolidDef[] = [];
