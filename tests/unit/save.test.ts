import { describe, expect, it } from 'vitest';
import { SaveManager, SAVE_KEY, SAVE_VERSION, migrate, type StorageLike } from '../../src/storage/SaveManager';

const mem = (init: Record<string, string> = {}): StorageLike & { m: Map<string, string> } => {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

describe('save data', () => {
  it('starts with defaults (Russian, classic controls)', () => {
    const s = new SaveManager(mem());
    expect(s.data.version).toBe(SAVE_VERSION);
    expect(s.data.settings.lang).toBe('ru');
    expect(s.data.settings.controls).toBe('classic');
  });

  it('migrates v1 → current', () => {
    const v1 = { version: 1, lang: 'en', scheme: 'modern', records: { rooftops_1: { time: 12.5, score: 800, medal: 'silver' } } };
    const d = migrate(v1);
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.settings.lang).toBe('en');
    expect(d.settings.controls).toBe('modern');
    expect(d.missions.rooftops_1).toMatchObject({ completed: true, medal: 'silver', bestTime: 12.5, bestScore: 800 });
    expect(d.ghosts).toEqual({});
  });

  it('survives corrupted JSON (backs it up) and sanitises bad fields', () => {
    const st = mem({ [SAVE_KEY]: '{not json' });
    const s = new SaveManager(st);
    expect(s.corrupted).toBe(true);
    expect(st.m.get(SAVE_KEY + '.corrupt')).toBe('{not json');
    const d = migrate({ version: SAVE_VERSION, settings: { lang: 'de', music: 7 }, missions: { a: { medal: 'platinum', bestTime: 'x' } } });
    expect(d.settings.lang).toBe('ru');
    expect(d.settings.music).toBe(0.6);
    expect(d.missions.a!.medal).toBe('none');
    expect(d.missions.a!.bestTime).toBeNull();
  });

  it('refuses saves from a newer version', () => {
    expect(() => migrate({ version: SAVE_VERSION + 1 })).toThrow();
  });

  it('records results, keeps best time/score and best medal; counts stars', () => {
    const s = new SaveManager(mem());
    const base = { missionId: 'm1', type: 'sprint' as const, success: true, score: 100, flags: 0, totalFlags: 0, rivalTime: null, maxMultiplier: 2, bestCombo: 3, stumbles: 0 };
    s.applyResult({ ...base, time: 20, medal: 'bronze', stars: 1 });
    expect(s.applyResult({ ...base, time: 15, medal: 'gold', stars: 3 }).newRecord).toBe(true);
    s.applyResult({ ...base, time: 30, medal: 'bronze', stars: 1 });
    expect(s.record('m1')).toMatchObject({ bestTime: 15, medal: 'gold', attempts: 3, completed: true });
    expect(s.totalStars()).toBe(3);
  });

  it('exports and imports; rejects foreign files; reset keeps settings', () => {
    const a = new SaveManager(mem());
    a.data.settings.lang = 'en';
    a.data.missions.x = { completed: true, medal: 'gold', bestTime: 1, bestScore: 2, attempts: 1 };
    const json = a.export();
    const b = new SaveManager(mem());
    expect(b.import('{"hello":1}')).toBe(false);
    expect(b.import(json)).toBe(true);
    expect(b.data.missions.x!.medal).toBe('gold');
    b.reset();
    expect(b.data.missions).toEqual({});
    expect(b.data.settings.lang).toBe('en');
  });
});
