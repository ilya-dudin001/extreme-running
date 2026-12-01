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
  /** vertical lamp post standing on the surface (h = height above the surface) */
  | { t: 'pole'; at: number; h?: number; dy?: number };

export interface Waypoint { x: number; y: number }

export class LevelBuilder {
  readonly level: LevelData;
  x = 0;
  /** current walking surface (roof) height */
  R = GROUND;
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
  /** vertical pole: centre x, top y, height h (lamp posts / pipes) */
  pole(x: number, y: number, h: number, style: 'lamp' | 'pipe' = 'lamp'): void {
    this.level.poles.push({ id: this.id('p'), x: Math.round(x), y: Math.round(y), h: Math.round(h), style });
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
  /** finish zone (the banner is drawn by the game for the active mission only) */
  finish(id: string, x: number, floorY: number): void {
    this.zone(id, x, floorY - 60, 24, 60);
    this.all(x + 12, floorY);
    this.mark(id);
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
        case 'pole': { const h = it.h ?? Math.max(64, (it.dy ?? 58) + 22); this.pole(x, floorY - h, h, 'lamp'); break; }
        default: this.prop(it.t, x, floorY);
      }
    }
  }

  // ---------------------------------------------------------------- routes
  /** main = fastest upper line · safe = street/lower alternatives · flags = main + flag detours */
  routes: Record<'main' | 'safe' | 'flags', Waypoint[]> = { main: [], safe: [], flags: [] };
  private marks = new Map<string, number>();

  private wp(which: ('main' | 'safe' | 'flags')[], x: number, y: number): void {
    for (const r of which) this.routes[r].push({ x: Math.round(x), y: Math.round(y) });
  }
  private all(x: number, y: number): void { this.wp(['main', 'safe', 'flags'], x, y); }

  /** Remember the current position in the routes (for missions starting/ending mid-level). */
  mark(name: string): void { this.marks.set(name, this.routes.main.length); this.marks.set(`${name}:safe`, this.routes.safe.length); this.marks.set(`${name}:flags`, this.routes.flags.length); }
  slice(which: 'main' | 'safe' | 'flags', from?: string, to?: string): Waypoint[] {
    const a = from ? this.marks.get(which === 'main' ? from : `${from}:${which}`) ?? 0 : 0;
    const b = to ? this.marks.get(which === 'main' ? to : `${to}:${which}`) ?? this.routes[which].length : this.routes[which].length;
    return this.routes[which].slice(a, b);
  }

  /** spawn marker standing at the current cursor surface (dx back from the cursor) */
  spawnHere(id: string, dx: number): void { this.spawn(id, this.x - dx, this.R); this.mark(id); }

  // ---------------------------------------------------------------- segments
  /** Start: first building / ground at the left edge. Places the 'start' spawn. */
  start(roofY: number, len: number, style?: string, items: Item[] = []): this {
    this.x = 0;
    this.R = roofY;
    if (roofY < GROUND) this.building(len, 0, style, items, { first: true });
    else this.ground(len, items, style ?? 'street');
    this.spawn('start', 40, roofY);
    return this;
  }

  /** Building adjacent to the cursor with roof at R+dy (dy<0 = higher → ledge grab ≤72 / wall run ≤110). */
  building(len: number, dy: number, style = this.facade(), items: Item[] = [], opts: { first?: boolean; flag?: { id: string; at: number } } = {}): this {
    const roof = this.R + dy;
    if (roof > GROUND - 24) throw new Error(`${this.level.id}: building roof ${roof} at x=${this.x} is below street level`);
    const x = this.x;
    const metal = style === 'warehouse';
    this.solid(x, roof, len, H - roof + 20, 'building', style, { roof: metal ? 'roof_metal' : 'roof' });
    if (!opts.first) this.all(x + 14, roof);
    this.roofDecor(x, len, roof, items);
    this.items(x, roof, items);
    if (opts.flag) { this.flag(opts.flag.id, x + opts.flag.at, roof); this.wp(['flags'], x + opts.flag.at, roof); }
    this.R = roof;
    this.x = x + len;
    this.all(this.x - 10, roof);
    return this;
  }

  private roofDecor(x: number, len: number, roof: number, items: Item[]): void {
    const n = Math.floor(len / 90);
    const busy = (dx: number) => items.some((it) => Math.abs(x + it.at - dx) < 40);
    for (let i = 0; i < n; i++) {
      if (this.rand() < 0.55) {
        const key = this.pick(['antenna', 'dish', 'chimney', 'water_tank', 'antenna', 'dish']);
        const sizes: Record<string, [number, number]> = { antenna: [16, 30], dish: [16, 16], chimney: [12, 26], water_tank: [28, 40] };
        const [w, h] = sizes[key]!;
        const dx = x + 20 + i * 90 + this.rand() * 40;
        if (dx + w < x + len - 10 && !busy(dx)) this.decor(key, dx, roof - h, 'back');
      }
    }
    if (this.rand() < 0.6 && H - roof > 60) {
      const tag = `tag${Math.floor(this.rand() * 5)}`;
      this.decor(tag, x + 10 + this.rand() * Math.max(10, len - 60), Math.min(GROUND - 30, roof + 40 + this.rand() * 60), 'back');
    }
  }

  /** Narrow alley (gap) between buildings with fire-escape balconies (recovery route). */
  alley(w: number, nextDy: number, nextLen: number, style?: string, items: Item[] = [], opts: { flag?: string } = {}): this {
    const x = this.x;
    const from = this.R;
    // balconies every 40px up to 30px below the lower roof: from the top one both roofs are reachable
    const lowerRoof = Math.max(this.R, this.R + nextDy);
    const balconies: number[] = [];
    for (let y = lowerRoof + 36; y <= GROUND - 24; y += 40) { this.oneWay(x + 2, y, w - 4, 'slab'); balconies.unshift(y); }
    this.solid(x, GROUND, w, H - GROUND + 20, 'ground', 'street');
    this.decor('fire_escape', x + w / 2 - 16, GROUND - 32, 'back');
    if (opts.flag) {
      this.flag(opts.flag, x + w / 2, GROUND);
      this.wp(['flags'], x - 6, from);
      for (const by of [...balconies].reverse()) this.wp(['flags'], x + w / 2, by);
      this.wp(['flags'], x + w / 2, GROUND);
      for (const by of balconies) this.wp(['flags'], x + w / 2, by);
    }
    this.x = x + w;
    return this.building(nextLen, nextDy, style, items);
  }

  /** Flat ground section (street / park / yard) at GROUND. */
  ground(len: number, items: Item[] = [], style = 'street', opts: { flag?: { id: string; at: number } } = {}): this {
    const x = this.x;
    this.solid(x, GROUND, len, H - GROUND + 20, 'ground', style);
    this.items(x, GROUND, items);
    if (opts.flag) { this.flag(opts.flag.id, x + opts.flag.at, GROUND); this.wp(['flags'], x + opts.flag.at, GROUND); }
    this.R = GROUND;
    this.x = x + len;
    this.all(this.x - 8, GROUND);
    return this;
  }

  /** Stepped stairs on the ground going up (+rise) or down (-rise); 4px risers so you can run them. */
  stairs(len: number, rise: number, style = 'stone'): this {
    const steps = Math.max(1, Math.round(Math.abs(rise) / 4));
    const sw = len / steps;
    const base = this.R;
    for (let i = 0; i < steps; i++) {
      const top = rise > 0 ? base - (i + 1) * 4 : base + (i + 1) * 4;
      this.solid(Math.round(this.x + i * sw), top, Math.ceil(sw) + 1, H - top + 20, 'block', style, { ledges: false });
    }
    this.x += len;
    this.R = base - rise;
    this.all(this.x - 6, this.R);
    return this;
  }

  /**
   * Street crossing between two building blocks. Upper route: pole(s) / beam /
   * rail / long jump at roof height. Lower route: drop to the street (roll!),
   * vault street furniture, climb a stepped annex back up.
   */
  street(len: number, nextDy: number, crossing: 'pole' | 'beam' | 'rail' | 'poles' | 'jump', streetItems: Item[] = [], opts: { flag?: string; flagAt?: number; style?: string } = {}): this {
    const x0 = this.x;
    const startRoof = this.R;
    const nextRoof = startRoof + nextDy;
    this.solid(x0, GROUND, len, H - GROUND + 20, 'ground', opts.style ?? 'street');
    this.decor('sign', x0 + len * 0.6, GROUND - 40, 'back');
    const ax1 = x0 + len;
    const steps: number[] = [];
    for (let ay = GROUND - 48; ay > nextRoof + 40; ay -= 48) steps.push(ay);
    const annexes = steps.map((yy, i) => ({ x: ax1 - (steps.length - i) * 44, y: yy, w: 44 }));
    for (const a of annexes) this.solid(a.x, a.y, a.w, GROUND - a.y + 40, 'building', 'shop', { roof: 'roof' });
    const annexStart = annexes.length ? annexes[0]!.x : ax1;
    // street furniture must leave a run-up in front of the annex steps
    this.items(x0, GROUND, streetItems.filter((it) => x0 + it.at + 40 <= annexStart - 36 || it.t === 'flag' || it.t === 'decor' || it.t === 'checkpoint'));
    // upper
    const upper: Waypoint[] = [];
    let poleWp: Waypoint | null = null;
    if (crossing === 'beam' || crossing === 'rail') {
      this.oneWay(x0, startRoof, len, crossing === 'beam' ? 'beam' : 'rail');
      upper.push({ x: x0 + len / 2, y: startRoof });
    } else if (crossing === 'pole' || crossing === 'poles') {
      // lamp posts: jump from the roof edge onto the first one and slide down (or spin off)
      const span = annexStart - x0;
      const count = crossing === 'poles' ? Math.max(2, Math.round(span / 120)) : 1;
      for (let i = 0; i < count; i++) {
        const px = x0 + 30 + i * 120;
        if (px > annexStart - 30) break;
        const top = i === 0 ? startRoof - 22 : GROUND - 76;
        if (this.level.solids.some((so) => px + 3 > so.x && px - 3 < so.x + so.w && top < so.y + so.h && GROUND > so.y + 1)) continue;
        this.pole(px, top, GROUND - top, 'lamp');
        if (i === 0) poleWp = { x: px, y: startRoof };
      }
    } else {
      this.decor('lamp', x0 + len * 0.35, GROUND - 56, 'back');
    }
    // lower
    const lower: Waypoint[] = [{ x: x0 + 24, y: GROUND }];
    if (opts.flag) {
      const fx = x0 + Math.min(opts.flagAt ?? len / 2, annexStart - x0 - 24);
      this.flag(opts.flag, fx, GROUND);
      lower.push({ x: fx, y: GROUND });
    }
    lower.push({ x: annexStart - 16, y: GROUND });
    for (const a of annexes) lower.push({ x: a.x + a.w / 2, y: a.y });
    const main = upper.length ? upper : [...(poleWp ? [poleWp] : []), ...lower];
    for (const p of main) this.wp(['main'], p.x, p.y);
    for (const p of lower) this.wp(['safe'], p.x, p.y);
    for (const p of opts.flag ? lower : main) this.wp(['flags'], p.x, p.y);
    this.R = nextRoof;
    this.x = ax1;
    return this;
  }

  /** Container yard on the ground: stacks of 1–3 containers to climb / vault across. */
  containers(len: number, stacks: { at: number; h: 1 | 2 | 3; color?: 'red' | 'blue' | 'yellow' }[], items: Item[] = [], opts: { flag?: { id: string; stack: number } } = {}): this {
    const x0 = this.x;
    this.solid(x0, GROUND, len, H - GROUND + 20, 'ground', 'dock');
    this.items(x0, GROUND, items);
    stacks.forEach((st, i) => {
      const top = GROUND - 28 * st.h;
      this.solid(x0 + st.at, top, 64, 28 * st.h, 'container', `container_${st.color ?? this.pick(['red', 'blue', 'yellow'] as const)}`, st.h === 1 ? { vault: true } : {});
      this.all(x0 + st.at + 32, top);
      if (opts.flag && opts.flag.stack === i) { this.flag(opts.flag.id, x0 + st.at + 40, top); this.wp(['flags'], x0 + st.at + 40, top); }
    });
    this.x = x0 + len;
    this.R = GROUND;
    this.all(this.x - 8, GROUND);
    return this;
  }

  /** Scaffold: zig-zag planks climbing `levels`×40px; exits onto the next building at that height. */
  scaffold(len: number, levels: number, items: Item[] = [], opts: { flag?: string } = {}): this {
    const x0 = this.x;
    this.solid(x0, GROUND, len, H - GROUND + 20, 'ground', 'gravel');
    this.items(x0, GROUND, items);
    this.all(x0 + 20, GROUND);
    // planks every 20px (a standing jump clears ~22px), alternating sides
    for (let i = 1; i <= levels * 2; i++) {
      const y = GROUND - i * 20;
      const left = i % 2 === 1;
      const px = left ? x0 + 8 : x0 + len / 2 - 8;
      this.oneWay(px, y, len / 2, 'plank');
      if (i % 2 === 0) this.decor('pipe', left ? x0 + 8 : x0 + len - 14, y, 'back');
      this.all(px + len / 4, y);
      if (opts.flag && i === levels * 2) { this.flag(opts.flag, px + len / 4 + 10, y); this.wp(['flags'], px + len / 4 + 10, y); }
    }
    this.decor('crane', x0 + len / 2 - 48, GROUND - 40 * levels - 130, 'back');
    this.x = x0 + len;
    this.R = GROUND - levels * 40;
    return this;
  }

  /** Water gap with piers. Falling in = respawn at the last checkpoint. */
  water(len: number, piers: { at: number; w: number; dy: number }[], crossing: 'beam' | 'poles' | 'none' = 'none', opts: { flag?: { id: string; pier: number } } = {}): this {
    const x0 = this.x;
    const startRoof = this.R;
    this.level.kills.push({ id: this.id('k'), kind: 'water', x: x0, y: GROUND + 14, w: len, h: H - GROUND });
    const lower: Waypoint[] = [];
    piers.forEach((p, i) => {
      this.solid(x0 + p.at, GROUND - p.dy, p.w, H - GROUND + p.dy + 20, 'block', 'dock', { roof: 'dock' });
      lower.push({ x: x0 + p.at + p.w / 2, y: GROUND - p.dy });
      if (opts.flag && opts.flag.pier === i) this.flag(opts.flag.id, x0 + p.at + p.w / 2, GROUND - p.dy);
    });
    const upper: Waypoint[] = [];
    if (crossing === 'beam') { this.oneWay(x0, startRoof, len, 'beam'); upper.push({ x: x0 + len / 2, y: startRoof }); }
    if (crossing === 'poles') {
      // mooring lamp posts on the piers: slide / spin tricks, the route stays on the piers
      piers.forEach((p) => { if (p.w >= 30) this.pole(x0 + p.at + p.w / 2, GROUND - p.dy - 70, 70, 'lamp'); });
    }
    for (const p of crossing !== 'beam' ? lower : upper) this.wp(['main'], p.x, p.y);
    for (const p of lower) this.wp(['safe'], p.x, p.y);
    for (const p of opts.flag || crossing !== 'beam' ? lower : upper) this.wp(['flags'], p.x, p.y);
    this.x = x0 + len;
    return this;
  }

  /** Route helper: add a waypoint to chosen routes explicitly. */
  via(x: number, y: number, which: ('main' | 'safe' | 'flags')[] = ['main', 'safe', 'flags']): this { this.wp(which, x, y); return this; }

  /** Finish the level width at the cursor (+ margin). */
  end(margin = 0): LevelData {
    this.level.width = Math.ceil((this.x + margin) / 16) * 16;
    return this.level;
  }

  route(points: Waypoint[]): BotRoute { return { waypoints: points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })) }; }
}
