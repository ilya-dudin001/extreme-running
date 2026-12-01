import { describe, expect, it } from 'vitest';
import { MissionRuntime, medalFor } from '../../src/gameplay/missions/MissionRuntime';
import { completionPercent, isLocationUnlocked, isMissionUnlocked, nextMission, type LocationSummary } from '../../src/gameplay/missions/Progression';
import type { LevelData, MissionDef } from '../../src/levels/types';

const level = (): LevelData => ({
  id: 't', nameKey: 'x', theme: 'city', timeOfDay: 'day', width: 1000, height: 540, music: '', ambient: '', unlockStars: 0,
  solids: [], oneWays: [], poles: [], kills: [], spawns: [{ id: 's', x: 10, y: 100 }],
  flags: [{ id: 'f1', x: 100, y: 100 }, { id: 'f2', x: 200, y: 100 }], checkpoints: [{ id: 'c1', x: 150, y: 100 }],
  zones: [{ id: 'fin', x: 500, y: 40, w: 24, h: 60 }], decor: [], missions: [],
});
const body = (x: number) => ({ x: x - 5, y: 70, w: 10, h: 30 });
const base = (m: Partial<MissionDef>): MissionDef => ({ id: 'm', type: 'sprint', nameKey: '', briefKey: '', spawn: 's', timeLimit: 30, medals: { gold: 10, silver: 15, bronze: 30 }, ...m });

describe('missions', () => {
  it('sprint completes at the finish; loses to a rival who arrives first', () => {
    const m = new MissionRuntime(base({ finish: 'fin' }), level());
    expect(m.update(1, body(100), 0, 1)).toEqual([]);
    expect(m.update(1, body(510), 0, 1).some((e) => e.kind === 'complete')).toBe(true);
    const r = new MissionRuntime(base({ finish: 'fin' }), level());
    r.onRivalFinished(1);
    expect(r.update(1, body(100), 0, 1).some((e) => e.kind === 'failed')).toBe(true);
    expect(r.failReason).toBe('rival');
  });

  it('flag hunt collects flags in any order and completes with all of them', () => {
    const m = new MissionRuntime(base({ type: 'flags', flags: ['f1', 'f2'] }), level());
    expect(m.update(0.1, body(200), 0, 1)[0]).toMatchObject({ kind: 'flag', id: 'f2', collected: 1 });
    const ev = m.update(0.1, body(100), 0, 1);
    expect(ev.map((e) => e.kind)).toEqual(['flag', 'complete']);
  });

  it('score mission requires the target at the finish', () => {
    const m = new MissionRuntime(base({ type: 'score', finish: 'fin', targetScore: 1000, medals: { bronze: 1000, silver: 2000, gold: 3000 } }), level());
    expect(m.update(0.1, body(510), 500, 1)).toEqual([]);
    expect(m.update(0.1, body(510), 1500, 1).some((e) => e.kind === 'complete')).toBe(true);
    expect(m.result(1500, { maxMultiplier: 3, bestCombo: 4, stumbles: 0 }).medal).toBe('bronze');
  });

  it('challenge objectives: tricks, multiplier, no-stumble, finish', () => {
    const def = base({ type: 'challenge', finish: 'fin', objectives: [{ kind: 'trick', trick: 'vault', count: 2 }, { kind: 'multiplier', value: 3 }, { kind: 'noStumble' }, { kind: 'reachFinish' }] });
    const m = new MissionRuntime(def, level());
    m.onTrick('tiger_vault');
    m.onTrick('monkey_vault');
    expect(m.objectiveDone[0]).toBe(true);
    expect(m.update(0.1, body(510), 0, 2).some((e) => e.kind === 'complete')).toBe(false);
    expect(m.update(0.1, body(510), 0, 3).some((e) => e.kind === 'complete')).toBe(true);
    const m2 = new MissionRuntime(def, level());
    m2.onTrick('tiger_vault'); m2.onTrick('spider_vault'); m2.onMistake();
    expect(m2.update(0.1, body(510), 0, 5).some((e) => e.kind === 'complete')).toBe(false);
  });

  it('times out and records checkpoints', () => {
    const m = new MissionRuntime(base({ finish: 'fin', checkpoints: ['c1'], timeLimit: 2 }), level());
    expect(m.update(0.5, body(150), 0, 1)[0]).toMatchObject({ kind: 'checkpoint', id: 'c1' });
    expect(m.lastCheckpoint()?.id).toBe('c1');
    const ev = m.update(2, body(160), 0, 1);
    expect(ev.some((e) => e.kind === 'failed')).toBe(true);
  });

  it('medals: lower time is better, higher score is better', () => {
    expect(medalFor(base({}), 9, 0)).toBe('gold');
    expect(medalFor(base({}), 14, 0)).toBe('silver');
    expect(medalFor(base({}), 29, 0)).toBe('bronze');
    expect(medalFor(base({}), 31, 0)).toBe('none');
    expect(medalFor(base({ type: 'score', medals: { bronze: 100, silver: 200, gold: 300 } }), 99, 250)).toBe('silver');
  });
});

describe('progression', () => {
  const locs: LocationSummary[] = [0, 3, 6].map((u, i) => ({
    id: `l${i}`, nameKey: '', theme: 'city', timeOfDay: 'day', unlockStars: u,
    missions: [0, 1, 2, 3].map((k) => ({ id: `l${i}_${k}`, type: 'sprint', nameKey: '', briefKey: '', timeLimit: 30, medals: { bronze: 30, silver: 20, gold: 10 } })),
  }));
  it('locations unlock by stars', () => {
    expect(isLocationUnlocked(locs[0]!, 0)).toBe(true);
    expect(isLocationUnlocked(locs[1]!, 2)).toBe(false);
    expect(isLocationUnlocked(locs[1]!, 3)).toBe(true);
  });
  it('missions: first two open; each completion opens one more; no need to finish all', () => {
    const recs: Record<string, { completed: boolean; medal: 'gold' | 'none'; bestTime: number | null; bestScore: number; attempts: number }> = {};
    const look = (id: string) => recs[id];
    expect([0, 1, 2, 3].map((i) => isMissionUnlocked(locs[0]!, i, look))).toEqual([true, true, false, false]);
    recs.l0_1 = { completed: true, medal: 'gold', bestTime: 1, bestScore: 0, attempts: 1 };
    expect(isMissionUnlocked(locs[0]!, 2, look)).toBe(true);
    expect(isMissionUnlocked(locs[0]!, 3, look)).toBe(false);
    expect(completionPercent(locs, look)).toBe(Math.floor((3 / 36) * 100));
    expect(nextMission(locs, 'l0_3')?.loc.id).toBe('l1');
    expect(nextMission(locs, 'l2_3')).toBeNull();
  });
});
