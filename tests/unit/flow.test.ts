import { describe, expect, it } from 'vitest';
import { FlowSystem } from '../../src/gameplay/flow/FlowSystem';
import { TRICK_SCORES } from '../../src/config/scoring';

describe('FLOW & scoring', () => {
  it('scores base × multiplier × variety × quality (rounded to 5)', () => {
    const f = new FlowSystem();
    const r = f.registerTrick('monkey_vault', 1, 'a');
    expect(r.points).toBe(TRICK_SCORES.monkey_vault);
    expect(f.score).toBe(180);
    const q = f.registerTrick('back_flip', 1.2);
    expect(q.points).toBe(Math.round((200 * q.multiplier * q.variety * 1.2) / 5) * 5);
    expect(q.multiplier).toBe(1);
  });

  it('varied clean tricks raise the multiplier; it caps at x8', () => {
    const f = new FlowSystem();
    const seq = ['monkey_vault', 'back_flip', 'pole_swing', 'front_flip', 'wall_jump', 'vault_high', 'ledge_climb', 'landing_roll'] as const;
    for (let k = 0; k < 6; k++) for (const t of seq) { f.registerTrick(t, 1); f.update(0.3, 160, true); }
    expect(f.multiplier).toBe(8);
    expect(f.maxMultiplierReached).toBe(8);
  });

  it('repeating the same trick gives diminishing returns', () => {
    const f = new FlowSystem();
    const a = f.registerTrick('vault_low', 1, 'x');
    const b = f.registerTrick('vault_low', 1, 'y');
    const c = f.registerTrick('vault_low', 1, 'z');
    expect(b.variety).toBeLessThan(a.variety);
    expect(c.variety).toBeLessThan(b.variety);
  });

  it('repeating a trick on the same obstacle (farming) scores nothing after a couple of tries', () => {
    const f = new FlowSystem();
    const pts: number[] = [];
    for (let i = 0; i < 6; i++) { pts.push(f.registerTrick('wall_jump', 1, 'wall1').points); f.update(0.2, 0, true); }
    expect(pts[0]).toBeGreaterThan(0);
    expect(pts[1]).toBeLessThan(pts[0]!);
    expect(pts.slice(2).every((p) => p === 0)).toBe(true);
  });

  it('inactivity drains FLOW and drops the multiplier', () => {
    const f = new FlowSystem();
    for (const t of ['monkey_vault', 'back_flip', 'pole_swing', 'front_flip'] as const) f.registerTrick(t);
    const m = f.multiplier;
    expect(m).toBeGreaterThan(1);
    for (let i = 0; i < 600; i++) f.update(1 / 60, 0, false);
    expect(f.multiplier).toBeLessThan(m);
  });

  it('minor mistakes cost energy; major mistakes cut 2 levels and break the combo', () => {
    const f = new FlowSystem();
    for (const t of ['monkey_vault', 'back_flip', 'pole_swing', 'front_flip', 'wall_jump', 'vault_high', 'landing_roll']) f.registerTrick(t as never);
    const m = f.multiplier;
    const e = f.energy;
    f.registerMistake('minor', 'hard_landing');
    expect(f.multiplier * 10 + f.energy).toBeLessThan(m * 10 + e);
    const before = f.multiplier;
    const r = f.registerMistake('major', 'bad_flip');
    expect(f.multiplier).toBe(Math.max(1, before - 2));
    expect(r.comboBroken).toBe(true);
    expect(f.comboCount).toBe(0);
  });

  it('is deterministic', () => {
    const run = () => {
      const f = new FlowSystem();
      for (let i = 0; i < 40; i++) { f.registerTrick((['roll', 'vault_low', 'jump', 'pole_swing'] as const)[i % 4], 1, `o${i % 3}`); f.update(0.25, 140, true); if (i % 13 === 0) f.registerMistake('minor', 'x'); }
      return [f.score, f.multiplier, f.energy];
    };
    expect(run()).toEqual(run());
  });
});
