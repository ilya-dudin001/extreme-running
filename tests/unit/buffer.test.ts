import { describe, expect, it } from 'vitest';
import { PlayerController } from '../../src/gameplay/movement/PlayerController';
import { makeWorld, run, solid } from '../helpers/sim';

const FLOOR = 400;
describe('input buffering & coyote time', () => {
  it('a jump pressed shortly before landing is executed on landing', () => {
    const c = new PlayerController(makeWorld({ solids: [solid(-100, FLOOR, 3000, 100)] }), 100, FLOOR - 60);
    let pressedAt = -1;
    const r = run(c, 1.5, (t, cc) => {
      if (pressedAt < 0 && cc.vy > 0 && cc.y > FLOOR - 12) { pressedAt = t; return { jump: true }; }
      return {};
    });
    expect(pressedAt).toBeGreaterThan(0);
    expect(r.states.filter((s) => s === 'JUMP_START').length).toBe(1);
  });

  it('a jump pressed too early (outside the buffer) is ignored', () => {
    const c = new PlayerController(makeWorld({ solids: [solid(-100, FLOOR, 3000, 100)] }), 100, FLOOR - 120);
    let done = false;
    const r = run(c, 1.5, (_t, cc) => {
      if (!done && cc.vy > 0 && cc.y > FLOOR - 90 && cc.y < FLOOR - 60) { done = true; return { jump: true }; }
      return {};
    });
    expect(done).toBe(true);
    expect(r.states).not.toContain('JUMP_START');
  });

  it('coyote time allows a jump just after running off an edge', () => {
    const c = new PlayerController(makeWorld({ solids: [solid(0, FLOOR, 300, 200), solid(360, FLOOR, 300, 200)] }), 200, FLOOR);
    let jumped = false;
    run(c, 3, (_t, cc) => {
      if (!jumped && cc.state === 'FALL' && cc.x > 300 + cc.hw && cc.stateTime > 0.03) { jumped = true; return { dir: 1, jump: true }; }
      return { dir: 1, forwardHeld: true };
    });
    expect(jumped).toBe(true);
    expect(c.y).toBe(FLOOR);
    expect(c.x).toBeGreaterThan(360);
  });

  it('losing focus mid-action: releasing all input leaves a valid state', () => {
    const c = new PlayerController(makeWorld({ solids: [solid(-100, FLOOR, 3000, 100)] }), 100, FLOOR);
    run(c, 0.5, () => ({ dir: 1, sprint: true }));
    run(c, 1.5, () => ({}));
    expect(['IDLE', 'DECELERATE']).toContain(c.state);
    expect(Math.abs(c.vx)).toBeLessThan(5);
  });
});
