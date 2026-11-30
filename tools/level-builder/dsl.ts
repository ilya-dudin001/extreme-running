/**
 * Level construction DSL. Levels are composed from handcrafted architectural
 * segments (building blocks, alleys, street crossings, scaffolds, container
 * yards, parks, waterfronts). Every pit has an exit (stacked fire-escape
 * one-ways), and every segment records waypoints for its upper and lower
 * routes so AI rivals and automated QA can traverse it.
 */
import type { BotRoute, DecorDef, LevelData, MissionDef, OneWayKind, Theme, TimeOfDay } from '../../src/levels/types';
import { mulberry32 } from '../../src/utils/rng';

export const H = 540;
export const GROUND = 500;

export type PropKind = 'bench' | 'barrier' | 'low_wall' | 'ac_unit' | 'vent' | 'crate' | 'dumpster' | 'planter' | 'railing' | 'fence';
/** draw size = image size; collision box offset inside the image */
export const PROPS: Record<PropKind, { iw: number; ih: number; dx: number; dy: number; w: number; h: number }> = {
  bench: { iw: 28, ih: 12, dx: 2, dy: 1, w: 24, h: 11 },
  barrier: { iw: 24, ih: 12, dx: 0, dy: 0, w: 24, h: 12 },
  low_wall: { iw: 16, ih: 14, dx: 0, dy: 0, w: 16, h: 14 },
  ac_unit: { iw: 20, ih: 16, dx: 0, dy: 0, w: 20, h: 16 },
  vent: { iw: 28, ih: 20, dx: 0, dy: 4, w: 28, h: 16 },
  crate: { iw: 16, ih: 16, dx: 0, dy: 0, w: 16, h: 16 },
  dumpster: { iw: 32, ih: 20, dx: 0, dy: 0, w: 32, h: 20 },
  planter: { iw: 24, ih: 18, dx: 0, dy: 6, w: 24, h: 12 },
  railing: { iw: 32, ih: 12, dx: 0, dy: 0, w: 32, h: 12 },
  fence: { iw: 32, ih: 28, dx: 0, dy: 0, w: 32, h: 26 },
};

export type Item =
  | { t: PropKind; at: number }
  | { t: 'overhang'; at: number; w?: number }
  | { t: 'crates2'; at: number }
  | { t: 'container'; at: number; color?: 'red' | 'blue' | 'yellow'; stack?: number }
  | { t: 'flag'; at: number; id: string; dy?: number }
  | { t: 'decor'; at: number; key: string; dy?: number; front?: boolean }
  | { t: 'checkpoint'; at: number; id: string }
  | { t: 'pole'; at: number; dy: number; w?: number };

export interface Waypoint { x: number; y: number }

export class LevelBuilder {
  readonly level: LevelData;
  x = 0;
  /** current walking surface (roof) height */
  R = GROUND;
  upper: Waypoint[] = [];
  lower: Waypoint[] = [];
  private n = 0;
  private rng: () => number;
  private facadeCycle: string[];

  constructor(opts: { id: string; theme: Theme; timeOfDay: TimeOfDay; width: number; music: string; ambient: string; unlockStars: number; facades: string[]; seed: number }) {
    this.level = {
      id: opts.id, nameKey: `loc.${opts.id}`, theme: opts.theme, timeOfDay: opts.timeOfDay,
      width: opts.width, height: H, music: opts.music, ambient: opts.ambient, unlockStars: opts.unlockStars,
      solids: [], oneWays: [], poles: [], kills: [], spawns: [], flags: [], checkpoints: [], zones: [], decor: [], missions: [],
    };
    this.rng = mulberry32(opts.seed);
    this.facadeCycle = opts.facades;
  }

  id(p: string): string { return `${p}${this.n++}`; }
  rand(): number { return this.rng(); }
  pick<T>(a: T[]): T { return a[Math.floor(this.rng() * a.length)]!; }
  facade(): string { return this.pick(this.facadeCycle); }

  // ---------------------------------------------------------------- primitives
  solid(x: number, y: number, w: number, h: number, kind: LevelData['solids'][number]['kind'], style: string, extra: { roof?: string; vault?: boolean; ledges?: boolean } = {}): string {
    const id = this.id(kind[0]!);
    this.level.solids.push({ id, x, y, w, h, kind, style, ...extra });
    return id;
  }
  oneWay(x: number, y: number, w: number, kind: OneWayKind): void {
    this.level.oneWays.push({ id: this.id('o'), x, y, w, kind });
  }
  pole(x: number, y: number, w = 24, style: 'bar' | 'lamp' | 'pipe' = 'bar'): void {
    this.level.poles.push({ id: this.id('p'), x, y, w, style });
  }
  decor(key: string, x: number, y: number, layer: DecorDef['layer'] = 'back', flip = false): void {
    this.level.decor.push({ key, x: Math.round(x), y: Math.round(y), layer, ...(flip ? { flip } : {}) });
  }
  prop(kind: PropKind, x: number, floorY: number): void {
    const p = PROPS[kind];
    const id = this.id('v');
    this.level.solids.push({ id, x: x + p.dx, y: floorY - p.ih + p.dy, w: p.w, h: p.h, kind: 'prop', style: kind, vault: true, ledges: false });
  }
  flag(id: string, x: number, y: number): void { this.level.flags.push({ id, x: Math.round(x), y: Math.round(y) }); }
  checkpoint(id: string, x: number, y: number): void { this.level.checkpoints.push({ id, x: Math.round(x), y: Math.round(y) }); }
  spawn(id: string, x: number, y: number): void { this.level.spawns.push({ id, x: Math.round(x), y: Math.round(y) }); }
  zone(id: string, x: number, y: number, w: number, h: number): void { this.level.zones.push({ id, x, y, w, h }); }
  finish(id: string, x: number, floorY: number): void {
    this.zone(id, x, floorY - 60, 24, 60);
    this.decor('finish', x - 8, floorY - 56, 'back');
  }
  mission(m: MissionDef): void { this.level.missions.push(m); }

  /** place items on a surface starting at x0 */
  items(x0: number, floorY: number, items: Item[]): void {
    for (const it of items) {
      const x = x0 + it.at;
      switch (it.t) {
        case 'overhang': {
          const w = it.w ?? 48;
          this.solid(x, floorY - 46, w, 26, 'block', 'duct', { ledges: false });
          this.decor('pipe', x + 2, floorY - 32, 'back');
          this.decor('pipe', x + w - 8, floorY - 32, 'back');
          break;
        }
        case 'crates2':
          this.solid(x, floorY - 32, 16, 32, 'block', 'crate');
          break;
        case 'container': {
          const st = it.stack ?? 1;
          const col = it.color ?? this.pick(['red', 'blue', 'yellow'] as const);
          this.solid(x, floorY - 28 * st, 64, 28 * st, 'container', `container_${col}`);
          break;
        }
        case 'flag': this.flag(it.id, x, floorY - (it.dy ?? 0)); break;
        case 'checkpoint': this.checkpoint(it.id, x, floorY); break;
        case 'decor': this.decor(it.key, x, floorY - (it.dy ?? 0), it.front ? 'front' : 'back'); break;
        case 'pole': this.pole(x, floorY - it.dy, it.w ?? 24, 'bar'); break;
        default: this.prop(it.t, x, floorY);
      }
    }
  }

  // ---------------------------------------------------------------- segments
  /** Start: first building / ground at the left edge. */
  start(roofY: number, len: number, style?: string, items: Item[] = []): this {
    this.x = 0;
    this.R = roofY;
    if (roofY < GROUND) this.building(len, 0, style, items, true);
    else { this.ground(len, items); }
    return this;
  }

  /** Building adjacent to the cursor with roof at R+dy (dy<0 = higher → ledge/wall-run step). */
  building(len: number, dy: number, style = this.facade(), items: Item[] = [], first = false): this {
    const roof = this.R + dy;
    const x = this.x;
    const metal = style === 'warehouse';
    this.solid(x, roof, len, H - roof + 20, 'building', style, { roof: metal ? 'roof_metal' : 'roof' });
    if (!first) this.upper.push({ x: x + 14, y: roof });
    this.roofDecor(x, len, roof);
    this.items(x, roof, items);
    this.R = roof;
    this.x = x + len;
    this.upper.push({ x: this.x - 10, y: roof });
    return this;
  }

  private roofDecor(x: number, len: number, roof: number): void {
    const n = Math.floor(len / 90);
    for (let i = 0; i < n; i++) {
      if (this.rand() < 0.55) {
        const key = this.pick(['antenna', 'dish', 'chimney', 'water_tank', 'antenna', 'dish']);
        const sizes: Record<string, [number, number]> = { antenna: [16, 30], dish: [16, 16], chimney: [12, 26], water_tank: [28, 40] };
        const [w, h] = sizes[key]!;
        const dx = x + 20 + i * 90 + this.rand() * 40;
        if (dx + w < x + len - 10) this.decor(key === 'chimney' || key === 'water_tank' ? `${key}` : key, dx, roof - h, 'back');
      }
    }
    if (this.rand() < 0.6 && H - roof > 60) {
      const tag = `tag${Math.floor(this.rand() * 5)}`;
      this.decor(tag, x + 10 + this.rand() * Math.max(10, len - 60), Math.min(GROUND - 30, roof + 40 + this.rand() * 60), 'back');
    }
  }

  /** Narrow alley between buildings with a fire-escape ladder of one-ways (recovery route). */
  alley(w: number, nextDy: number, nextLen: number, style?: string, items: Item[] = []): this {
    const x = this.x;
    // ladder stops ~30px below the LOWER of the two roofs so it never catches roof-to-roof jumps
    const top = Math.max(this.R, this.R + nextDy) + 10;
    const bottom = GROUND;
    // fire escape: full-width balconies every 40px (one-ways: jump up through them)
    let y = bottom - 40;
    while (y > top + 20) {
      this.oneWay(x + 2, y, w - 4, 'slab');
      y -= 40;
    }
    this.solid(x, GROUND, w, H - GROUND + 20, 'ground', 'street');
    this.decor('fire_escape', x + w / 2 - 16, bottom - 32, 'back');
    this.lower.push({ x: x + w / 2, y: bottom });
    this.x = x + w;
    return this.building(nextLen, nextDy, style, items);
  }

  /** Flat ground section (street/park/yard) at GROUND. */
  ground(len: number, items: Item[] = [], style = 'street'): this {
    const x = this.x;
    this.solid(x, GROUND, len, H - GROUND + 20, 'ground', style);
    this.items(x, GROUND, items);
    this.R = GROUND;
    this.x = x + len;
    this.lower.push({ x: this.x - 8, y: GROUND });
    return this;
  }

  /**
   * Street crossing between two building blocks. The upper route crosses at
   * roof level (pole / beam / rail / long jump); the lower route drops to the
   * street (roll!), vaults street furniture and climbs a stepped annex.
   */
  street(len: number, nextDy: number, crossing: 'pole' | 'beam' | 'rail' | 'poles' | 'jump', streetItems: Item[] = [], style = 'street'): this {
    const x0 = this.x;
    const startRoof = this.R;
    const nextRoof = startRoof + nextDy;
    this.solid(x0, GROUND, len, H - GROUND + 20, 'ground', style);
    this.items(x0, GROUND, streetItems);
    this.decor('lamp', x0 + len * 0.35, GROUND - 56, 'back');
    // stepped annex at the far end so the street route can climb back up
    const annexes: { x: number; y: number; w: number }[] = [];
    let ay = GROUND - 48;
    const aw = 44;
    const ax1 = x0 + len;
    const steps: number[] = [];
    while (ay > nextRoof + 40) { steps.push(ay); ay -= 48; }
    steps.forEach((yy, i) => {
      const w = aw;
      const xx = ax1 - (steps.length - i) * w;
      annexes.push({ x: xx, y: yy, w });
    });
    // annex blocks extend down to the ground; last one adjacent to the next building
    for (const a of annexes) this.solid(a.x, a.y, a.w, GROUND - a.y + 40, 'building', 'shop', { roof: 'roof' });
    const annexStart = annexes.length ? annexes[0]!.x : ax1;
    // crossing structures (upper route)
    const midY = Math.min(startRoof, nextRoof);
    if (crossing === 'beam' || crossing === 'rail') {
      this.oneWay(x0, startRoof, len, crossing === 'beam' ? 'beam' : 'rail');
      this.upper.push({ x: x0 + len / 2, y: startRoof });
    } else if (crossing === 'pole' || crossing === 'poles') {
      const span = annexStart - x0;
      const count = crossing === 'poles' ? Math.max(2, Math.round(span / 140)) : 1;
      for (let i = 0; i < count; i++) {
        const px = x0 + 78 + i * 140;
        this.pole(px, midY - 40, 36, 'bar');
        this.decor('pipe', px + 15, midY - 40 - 32, 'back');
      }
      this.upper.push({ x: x0 + 96 + (count - 1) * 140, y: midY - 10 });
    }
    // lower route waypoints
    this.lower.push({ x: x0 + 30, y: GROUND });
    for (const a of annexes) this.lower.push({ x: a.x + a.w / 2, y: a.y });
    this.R = nextRoof;
    this.x = ax1;
    return this;
  }

  /** Scaffold tower: planks (one-ways) and beams climbing to height. */
  scaffold(len: number, levels: number, items: Item[] = []): this {
    const x0 = this.x;
    this.solid(x0, GROUND, len, H - GROUND + 20, 'ground', 'gravel');
    for (let i = 1; i <= levels; i++) {
      const y = GROUND - i * 40;
      const left = i % 2 === 1;
      this.oneWay(left ? x0 + 8 : x0 + len / 2 - 8, y, len / 2, 'plank');
      this.decor('pipe', x0 + (left ? 8 : len - 14), y, 'back');
    }
    this.items(x0, GROUND, items);
    this.lower.push({ x: x0 + len - 10, y: GROUND });
    this.x = x0 + len;
    this.R = GROUND;
    return this;
  }

  /** Water gap with piers (one-ways). Falling in = respawn. */
  water(len: number, piers: { at: number; w: number; dy: number }[], crossing: 'beam' | 'poles' | 'none' = 'none'): this {
    const x0 = this.x;
    const startRoof = this.R;
    this.level.kills.push({ id: this.id('k'), kind: 'water', x: x0, y: GROUND + 14, w: len, h: H - GROUND });
    for (const p of piers) {
      this.solid(x0 + p.at, GROUND - p.dy, p.w, H - GROUND + p.dy + 20, 'block', 'dock', { roof: 'dock' });
      this.lower.push({ x: x0 + p.at + p.w / 2, y: GROUND - p.dy });
    }
    if (crossing === 'beam') this.oneWay(x0, startRoof, len, 'beam');
    if (crossing === 'poles') {
      for (let px = x0 + 78; px < x0 + len - 60; px += 140) this.pole(px, startRoof - 40, 36, 'bar');
    }
    this.x = x0 + len;
    return this;
  }

  /** Finish the level width at the cursor (+ margin). */
  end(margin = 0): LevelData {
    this.level.width = Math.ceil((this.x + margin) / 16) * 16;
    return this.level;
  }

  route(points: Waypoint[]): BotRoute { return { waypoints: points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })) }; }
}
