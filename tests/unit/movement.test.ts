import { describe, expect, it } from 'vitest';
import { PlayerController } from '../../src/gameplay/movement/PlayerController';
import { DEFAULT_MOVEMENT } from '../../src/config/movement';
import { makeWorld, run, solid, tricks } from '../helpers/sim';

const FLOOR = 400;
const floor = (x = -100, w = 3000) => solid(x, FLOOR, w, 100, { kind: 'ground' });
/** press once at time t0 (one sim step wide) */
const tap = (t: number, t0: number) => t >= t0 && t < t0 + 0.009;

describe('running', () => {
  it('accelerates to run speed and sprint speed', () => {
    const c = new PlayerController(makeWorld({ solids: [floor()] }), 100, FLOOR);
    run(c, 1, () => ({ dir: 1 }));
    expect(c.vx).toBeCloseTo(DEFAULT_MOVEMENT.runSpeed, 0);
    expect(c.state).toBe('RUN');
    run(c, 1, () => ({ dir: 1, sprint: true }));
    expect(c.vx).toBeCloseTo(DEFAULT_MOVEMENT.sprintSpeed, 0);
    expect(c.state).toBe('SPRINT');
  });

  it('turns with a skid and runs the other way', () => {
    const c = new PlayerController(makeWorld({ solids: [floor()] }), 300, FLOOR);
    run(c, 1, () => ({ dir: 1 }));
    const { states } = run(c, 1, () => ({ dir: -1 }));
    expect(states).toContain('TURN');
    expect(c.facing).toBe(-1);
    expect(c.vx).toBeLessThan(-100);
  });

  it('is deterministic', () => {
    const mk = () => new PlayerController(makeWorld({ solids: [floor(), solid(400, FLOOR - 12, 24, 12, { kind: 'prop', vault: true })] }), 100, FLOOR);
    const a = mk(), b = mk();
    const s = (t: number) => ({ dir: 1 as const, jump: tap(t, 0.5) || tap(t, 1.4) });
    run(a, 3, s); run(b, 3, s);
    expect(a.x).toBe(b.x);
    expect(a.y).toBe(b.y);
  });
});

describe('jumping and landing', () => {
  it('clears a 70px rooftop gap with a running jump', () => {
    const w = makeWorld({ solids: [solid(0, FLOOR, 300, 200), solid(370, FLOOR, 300, 200)] });
    const c = new PlayerController(w, 100, FLOOR);
    run(c, 5, (_t, cc) => ({ dir: 1, jump: cc.x > 292 && cc.x < 298 && cc.grounded }));
    expect(c.x).toBeGreaterThan(400);
    expect(c.y).toBe(FLOOR);
  });

  it('hard landing without roll causes LAND_HARD; with roll becomes landing roll', () => {
    const mk = () => new PlayerController(makeWorld({ solids: [solid(0, 200, 200, 400), floor(0)] }), 150, 200);
    const a = mk();
    const ra = run(a, 2, () => ({ dir: 1 }));
    expect(ra.states).toContain('LAND_HARD');
    expect(ra.events.some((e) => e.kind === 'mistake')).toBe(true);
    const b = mk();
    const rb = run(b, 2, (_t, cc) => ({ dir: 1, down: cc.state === 'FALL' && cc.y > FLOOR - 40 && cc.y < FLOOR - 30 }));
    expect(rb.states).toContain('ROLL');
    expect(tricks(rb.events)).toContain('landing_roll');
    expect(rb.states).not.toContain('LAND_HARD');
  });

  it('does not tunnel through a thin one-way platform at max fall speed', () => {
    const w = makeWorld({ solids: [floor()], oneWays: [{ id: 'p', x: 0, y: 390, w: 400, kind: 'slab' }] });
    const c = new PlayerController(w, 100, -400);
    run(c, 2, () => ({ dir: 0 }));
    expect(c.y).toBe(390);
  });

  it('drops through a one-way platform on down', () => {
    const w = makeWorld({ solids: [floor()], oneWays: [{ id: 'p', x: 0, y: 360, w: 400, kind: 'slab' }] });
    const c = new PlayerController(w, 100, 360);
    run(c, 1.5, (t) => ({ dir: 0, down: tap(t, 0.2) }));
    expect(c.y).toBe(FLOOR);
  });

  it('jumping into a ceiling stops upward motion', () => {
    const w = makeWorld({ solids: [floor(), solid(50, FLOOR - 50, 200, 10)] });
    const c = new PlayerController(w, 100, FLOOR);
    run(c, 0.5, (t) => ({ dir: 0, jump: tap(t, 0.05) }));
    expect(c.y - c.h).toBeGreaterThanOrEqual(FLOOR - 40);
  });
});

describe('vaults', () => {
  it('vaults a bench, preserving momentum', () => {
    const bench = solid(400, FLOOR - 12, 24, 12, { kind: 'prop', vault: true, id: 'bench' });
    const c = new PlayerController(makeWorld({ solids: [floor(), bench] }), 100, FLOOR);
    const r = run(c, 5, (_t, cc) => ({ dir: 1, jump: cc.x > 372 && cc.x < 380 }));
    expect(r.states).toContain('VAULT_LOW');
    expect(tricks(r.events)).toContain('vault_low');
    expect(c.x).toBeGreaterThan(450);
    expect(Math.abs(c.vx)).toBeGreaterThan(95);
  });

  it('monkey vaults a wide medium obstacle', () => {
    const box = solid(400, FLOOR - 20, 40, 20, { kind: 'prop', vault: true });
    const c = new PlayerController(makeWorld({ solids: [floor(), box] }), 100, FLOOR);
    const r = run(c, 4, (_t, cc) => ({ dir: 1, jump: cc.x > 370 && cc.x < 378 }));
    expect(r.states).toContain('MONKEY_VAULT');
    expect(c.x).toBeGreaterThan(460);
  });

  it('trips when running into an obstacle without vaulting', () => {
    const bench = solid(400, FLOOR - 12, 24, 12, { kind: 'prop', vault: true });
    const c = new PlayerController(makeWorld({ solids: [floor(), bench] }), 100, FLOOR);
    const r = run(c, 3, () => ({ dir: 1 }));
    expect(r.states).toContain('STUMBLE');
    expect(c.x).toBeLessThan(400);
  });

  it('does not vault from an unreasonable distance', () => {
    const bench = solid(400, FLOOR - 12, 24, 12, { kind: 'prop', vault: true });
    const c = new PlayerController(makeWorld({ solids: [floor(), bench] }), 100, FLOOR);
    const r = run(c, 2.4, (_t, cc) => ({ dir: 1, jump: cc.x > 300 && cc.x < 304 }));
    expect(r.states).not.toContain('VAULT_LOW');
    expect(r.states).toContain('JUMP_START');
  });
});

describe('walls and ledges', () => {
  it('jump-grabs a 64px ledge, hangs, and climbs on top', () => {
    const block = solid(400, FLOOR - 64, 200, 64);
    const c = new PlayerController(makeWorld({ solids: [floor(), block] }), 100, FLOOR);
    const r = run(c, 4, (_t, cc) => ({ dir: 1, jump: cc.x > 340 && cc.x < 344 && cc.grounded, upHeld: cc.state === 'LEDGE_HANG' }));
    expect(r.states).toContain('LEDGE_HANG');
    expect(r.states).toContain('LEDGE_CLIMB');
    expect(tricks(r.events)).toContain('ledge_climb');
    expect(c.y).toBe(FLOOR - 64);
    expect(c.x).toBeGreaterThan(400);
  });

  it('wall-runs up a 104px wall and climbs it', () => {
    const block = solid(400, FLOOR - 104, 200, 104);
    const c = new PlayerController(makeWorld({ solids: [floor(), block] }), 100, FLOOR);
    let onTop = false;
    const r = run(c, 6, (_t, cc) => { if (cc.grounded && cc.y === FLOOR - 104) onTop = true; return { dir: 1, forwardHeld: true, jump: cc.x > 384 && cc.x < 390 && cc.grounded }; });
    expect(r.states).toContain('WALL_RUN');
    expect(r.states).toContain('LEDGE_CLIMB');
    expect(onTop).toBe(true);
  });

  it('cannot wall-run infinitely high', () => {
    const block = solid(400, FLOOR - 300, 200, 300);
    const c = new PlayerController(makeWorld({ solids: [floor(), block] }), 100, FLOOR);
    let minY = FLOOR;
    run(c, 4, (_t, cc) => { minY = Math.min(minY, cc.y); return { dir: 1, jump: cc.x > 384 && cc.x < 390 && cc.grounded }; });
    expect(FLOOR - minY).toBeLessThan(150);
  });

  it('wall jumps away from a wall during a slide', () => {
    const block = solid(400, 0, 40, FLOOR);
    const c = new PlayerController(makeWorld({ solids: [floor(), block] }), 100, FLOOR);
    const r = run(c, 4, (_t, cc) => ({ dir: 1, jump: (cc.x > 384 && cc.x < 390 && cc.grounded) || (cc.state === 'WALL_SLIDE') }));
    expect(tricks(r.events)).toContain('wall_jump');
  });

  it('does not grab a ledge from an invalid position (too far below)', () => {
    const block = solid(400, FLOOR - 150, 200, 150);
    const c = new PlayerController(makeWorld({ solids: [floor(), block] }), 300, FLOOR);
    const r = run(c, 2, (t) => ({ dir: 1, jump: tap(t, 0.6) }));
    expect(r.states).not.toContain('LEDGE_HANG');
  });

  it('controlled drop from a roof edge into a hang', () => {
    const roof = solid(0, 200, 300, 400);
    const c = new PlayerController(makeWorld({ solids: [roof, floor(400)] }), 280, 200);
    const r = run(c, 0.6, (t) => ({ dir: 0, down: tap(t, 0.1) }));
    expect(r.states).toContain('LEDGE_HANG');
    expect(c.facing).toBe(-1);
  });
});

describe('roll and poles and flips', () => {
  it('rolls under a low overhang without getting stuck', () => {
    const over = solid(300, FLOOR - 60, 80, 40);
    const c = new PlayerController(makeWorld({ solids: [floor(), over] }), 100, FLOOR);
    const r = run(c, 5, (_t, cc) => ({ dir: 1, down: cc.x > 270 && cc.x < 276 }));
    expect(r.states).toContain('ROLL');
    expect(c.x).toBeGreaterThan(400);
    expect(c.h).toBe(DEFAULT_MOVEMENT.bodyHeight);
  });

  it('hits its head when running into the overhang upright', () => {
    const over = solid(300, FLOOR - 60, 80, 40);
    const c = new PlayerController(makeWorld({ solids: [floor(), over] }), 100, FLOOR);
    const r = run(c, 2, () => ({ dir: 1 }));
    expect(r.states).toContain('STUMBLE');
  });

  it('grabs a pole, swings and releases forward', () => {
    const w = makeWorld({ solids: [solid(0, FLOOR, 300, 200), solid(480, FLOOR, 300, 200)], poles: [{ id: 'p1', x: 360, y: FLOOR - 40, w: 24 }] }, 2000, 800);
    const c = new PlayerController(w, 100, FLOOR);
    const r = run(c, 4, (_t, cc) => {
      const p = (cc as unknown as { pole: { phi: number; omega: number } | null }).pole;
      return { dir: 1, jump: (cc.x > 290 && cc.x < 300 && cc.grounded) || (cc.state === 'POLE_SWING' && !!p && p.phi > 0.4 && p.omega > 0) };
    });
    expect(r.states).toContain('POLE_SWING');
    expect(tricks(r.events)).toContain('pole_swing');
    expect(c.x).toBeGreaterThan(520);
    expect(c.y).toBe(FLOOR);
  });

  it('completes a front flip off a drop and lands perfectly', () => {
    const w = makeWorld({ solids: [solid(0, 370, 300, 300), floor(0)] });
    const c = new PlayerController(w, 100, 370);
    const r = run(c, 4, (_t, cc) => ({ dir: 1, jump: cc.x > 285 && cc.x < 295 && cc.grounded, flipFront: cc.state === 'AIRBORNE' && cc.vy < 0 }));
    expect(tricks(r.events)).toContain('front_flip');
    expect(tricks(r.events)).toContain('perfect_landing');
  });

  it('flip interrupted by landing is a major mistake', () => {
    const w = makeWorld({ solids: [floor()] });
    const c = new PlayerController(w, 100, FLOOR);
    c.cfg.flipDuration = 2; // impossible to complete
    const r = run(c, 2, (t, cc) => ({ dir: 1, jump: tap(t, 0.3), flipFront: cc.state === 'AIRBORNE' }));
    expect(r.events.some((e) => e.kind === 'mistake' && e.severity === 'major')).toBe(true);
  });
});
