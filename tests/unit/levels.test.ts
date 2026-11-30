import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromTiled, toTiled } from '../../src/levels/tiled';
import { validateLevel } from '../../src/levels/validate';
import type { LevelData, TiledMap } from '../../src/levels/types';
import { simulateMission } from '../../tools/level-builder/simulate';

const dir = join(__dirname, '..', '..', 'public', 'assets', 'levels');
const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) as { locations: { id: string; missions: { id: string }[] }[] };
const load = (id: string): LevelData => fromTiled(JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')) as TiledMap);

describe('level data', () => {
  it('ships 12 locations and 45 missions covering all 4 mission types', () => {
    expect(index.locations.length).toBe(12);
    const all = index.locations.flatMap((l) => l.missions);
    expect(all.length).toBe(45);
    const types = new Set(index.locations.flatMap((l) => load(l.id).missions.map((m) => m.type)));
    expect([...types].sort()).toEqual(['challenge', 'flags', 'score', 'sprint']);
  });

  it.each(index.locations.map((l) => l.id))('%s validates and round-trips through the Tiled format', (id) => {
    const l = load(id);
    expect(validateLevel(l).filter((i) => i.severity === 'error')).toEqual([]);
    expect(fromTiled(toTiled(l))).toEqual(l);
  });

  it('validator reports broken data clearly', () => {
    const l = load('rooftops');
    const broken: LevelData = { ...l, spawns: [{ id: 'start', x: 10, y: 10 }], missions: [{ ...l.missions[0]!, finish: 'nope', flags: ['zz'] }] };
    const msgs = validateLevel(broken).map((i) => i.message).join('\n');
    expect(msgs).toMatch(/spawn start is not standing on ground/);
    expect(msgs).toMatch(/unknown finish zone nope/);
    expect(msgs).toMatch(/unknown flag zz/);
  });
});

describe('AI completability (headless play-through with the player controller)', () => {
  // one mission per location keeps the suite fast; `npm run levels` checks all 45
  it.each(index.locations.map((l) => l.id))('%s: first mission is completable', (id) => {
    const l = load(id);
    const def = l.missions[0]!;
    const out = simulateMission(l, def, def.parRoute!, 'perfect', def.parSeed ?? 7);
    expect(out.success).toBe(true);
    expect(out.respawns).toBe(0);
    expect(out.time).toBeLessThanOrEqual(def.timeLimit);
  });

  it('rival AI uses the same mechanics and finishes the rooftop race', () => {
    const l = load('rooftops');
    const def = l.missions.find((m) => m.rival)!;
    const out = simulateMission(l, { ...def, spawn: def.rival!.spawn }, def.rival!.route, def.rival!.difficulty, 3);
    expect(out.success).toBe(true);
    expect(out.time).toBeGreaterThan(def.medals.gold);
  });
});
