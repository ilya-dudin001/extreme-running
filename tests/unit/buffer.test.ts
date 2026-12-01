import { describe, expect, it } from 'vitest';
import { PlayerController } from '../../src/gameplay/movement/PlayerController';
import { makeWorld, run, solid } from '../helpers/sim';

const FLOOR = 400;
describe('input buffering', () => {
  it('UP pressed shortly before landing jumps again right after touching down', () => {
    const c = new PlayerController(makeWorld({ solids: [solid(-100, FLOOR, 3000, 100)] }), 100, FLOOR);
    run(c, 1.5);
    let pressed = false;
    const r = run(c, 2.5, (t, cc) => {
      if (t < 0.01) return { dir: cc.facing, up: true };
      if (!pressed && !cc.grounded && cc.vy > 0 && cc.y > FLOOR - 4) { pressed = true; return { dir: cc.facing, up: true }; }
      return { dir: cc.facing };
    });
    expect(pressed).toBe(true);
    expect(r.states.filter((s) => s === 'JUMP_START').length).toBe(2);
  });

  it('UP pressed too early (outside the buffer) is ignored', () => {
    const c = new PlayerController(makeWorld({ solids: [solid(-100, FLOOR, 3000, 100)] }), 100, FLOOR);
    run(c, 1.5);
    let pressed = false;
    const r = run(c, 2.5, (t, cc) => {
      if (t < 0.01) return { dir: cc.facing, up: true };
      if (!pressed && !cc.grounded && cc.vy > 0 && cc.y < FLOOR - 15) { pressed = true; return { dir: cc.facing, up: true }; }
      return { dir: cc.facing };
    });
    expect(pressed).toBe(true);
    expect(r.states.filter((s) => s === 'JUMP_START').length).toBe(1);
  });

  it('losing focus (no input, Modern) brings the runner to a stop in a valid state', () => {
    const c = new PlayerController(makeWorld({ solids: [solid(-100, FLOOR, 3000, 100)] }), 100, FLOOR);
    run(c, 1);
    run(c, 1.5, () => ({}));
    expect(['IDLE', 'DECELERATE']).toContain(c.state);
    expect(Math.abs(c.vx)).toBeLessThan(5);
  });
});
