/**
 * Reference conformance: the controller must reproduce the frame measurements
 * of the original (references/measurements.json), converted to the remake's
 * scale (×37/55). Tolerances are generous where the capture itself was ±1 tick.
 */
import { describe, expect, it } from 'vitest';
import { PlayerController } from '../../src/gameplay/movement/PlayerController';
import { DEFAULT_MOVEMENT } from '../../src/config/movement';
import { makeWorld, run, solid, tricks } from '../helpers/sim';
import { SIM_DT } from '../../src/config/movement';

const K = 37 / 55;
const FLOOR = 400;
const floor = (x = -200, w = 4000) => solid(x, FLOOR, w, 100, { kind: 'ground' });
/** one-step press at time t0 */
const at = (t: number, t0: number) => t >= t0 && t < t0 + SIM_DT * 0.99;
const runner = (parts: Parameters<typeof makeWorld>[0], x = 100, y = FLOOR) => new PlayerController(makeWorld(parts), x, y);

/** Runs at full speed first (classic auto-run), then applies the script; returns a trace. */
function trace(c: PlayerController, seconds: number, script: (t: number, c: PlayerController) => Partial<{ up: boolean; down: boolean; fwd: boolean; back: boolean; dir: -1 | 0 | 1 }>) {
  const pts: { t: number; x: number; y: number; s: string; g: boolean }[] = [];
  const r = run(c, seconds, (t, cc) => ({ dir: cc.facing, ...script(t, cc) }), (t, cc) => pts.push({ t, x: cc.x, y: cc.y, s: cc.state, g: cc.grounded }));
  return { ...r, pts };
}

describe('run (original: constant 90 px/s, full speed in ~0.6–0.8 s, no sprint)', () => {
  it('reaches 61 px/s in about 0.65 s and stays there', () => {
    const c = runner({ solids: [floor()] });
    const r = trace(c, 2, () => ({}));
    const v = (t: number) => { const a = r.pts.find((p) => p.t >= t)!, b = r.pts.find((p) => p.t >= t + 0.1)!; return (b.x - a.x) / (b.t - a.t); };
    expect(v(0.15)).toBeLessThan(30);
    expect(v(0.45)).toBeGreaterThan(30);
    expect(c.vx).toBeCloseTo(90 * K, 0);
    expect(v(1.5)).toBeCloseTo(61, 0);
  });
});

describe('jump (original: take-off 0.18 s after UP, rise 33 px, airtime ≈ 1.0 s, ≈ 80 px)', () => {
  const jump = () => {
    const c = runner({ solids: [floor()] });
    run(c, 1.5, (_t, cc) => ({ dir: cc.facing }));
    const x0 = c.x;
    const r = trace(c, 2, (t) => ({ up: at(t, 0) }));
    const air = r.pts.filter((p) => !p.g);
    const apex = air.reduce((a, p) => (p.y < a.y ? p : a));
    return { r, takeoff: air[0]!.t, apexH: FLOOR - apex.y, apexT: apex.t, land: air[air.length - 1]!.t, dx: air[air.length - 1]!.x - air[0]!.x, x0 };
  };
  it('crouches 0.18 s before leaving the ground', () => { expect(jump().takeoff).toBeCloseTo(0.18, 1); });
  it('rises ≈ 22 px (33 × 0.673), quickly', () => {
    const j = jump();
    expect(j.apexH).toBeGreaterThan(20);
    expect(j.apexH).toBeLessThan(25);
    expect(j.apexT - j.takeoff).toBeLessThan(0.42);
  });
  it('floats down slower than it rose; ≈ 1.0 s airtime and ≈ 54 px distance', () => {
    const j = jump();
    expect(j.land - j.apexT).toBeGreaterThan((j.apexT - j.takeoff) * 1.4);
    expect(j.land - j.takeoff).toBeGreaterThan(0.85);
    expect(j.land - j.takeoff).toBeLessThan(1.1);
    expect(j.dx).toBeGreaterThan(48);
    expect(j.dx).toBeLessThan(64);
  });
  it('has no air steering: holding back in the air does not change the arc', () => {
    const mk = (dir: -1 | 1) => { const c = runner({ solids: [floor()] }); run(c, 1.5, (_t, cc) => ({ dir: cc.facing })); run(c, 0.3, (t) => ({ dir: 1, up: at(t, 0) })); run(c, 0.4, () => ({ dir })); return c.x; };
    expect(mk(-1)).toBeCloseTo(mk(1), 1);
  });
});

describe('landing (original: drop 95 px without DOWN = hard landing; DOWN any time in the air = soft)', () => {
  const dropWorld = () => ({ solids: [solid(-200, 300, 500, 300), floor(300)] });
  it('runs off the roof edge with a small automatic hop', () => {
    const c = runner(dropWorld(), 260, 300);
    const r = trace(c, 3, () => ({}));
    const minY = Math.min(...r.pts.filter((p) => p.x > 300).map((p) => p.y));
    expect(300 - minY).toBeGreaterThan(5);
    expect(300 - minY).toBeLessThan(14);
  });
  it('a 100 px drop without DOWN is a hard landing that costs progress', () => {
    const c = runner(dropWorld(), 250, 300);
    const r = trace(c, 3, () => ({}));
    expect(r.states).toContain('LAND_HARD');
    expect(r.events.some((e) => e.kind === 'mistake')).toBe(true);
  });
  it('DOWN early in the fall (0.45 s before touchdown) still gives the soft landing at full speed', () => {
    const c = runner(dropWorld(), 250, 300);
    const r = trace(c, 3, (_t, cc) => ({ down: !cc.grounded && cc.y < 320 && cc.y > 312 }));
    expect(r.states).not.toContain('LAND_HARD');
    expect(r.states).toContain('LAND_SOFT');
    expect(tricks(r.events)).toContain('landing_roll');
    expect(Math.abs(c.vx)).toBeGreaterThan(55);
  });
  it('a normal jump with DOWN before landing also gives a landing roll', () => {
    const c = runner({ solids: [floor()] });
    run(c, 1.5, (_t, cc) => ({ dir: cc.facing }));
    const r = trace(c, 2, (t, cc) => ({ up: at(t, 0), down: !cc.grounded && cc.vy > 30 && cc.vy < 34 }));
    expect(tricks(r.events)).toContain('landing_roll');
  });
});

describe('flips (original: FORWARD 0.13–0.27 s after UP = clean +100; from 0.33 s = bad landing)', () => {
  const flipAt = (dt: number, key: 'fwd' | 'back' = 'fwd') => {
    const c = runner({ solids: [floor()] });
    run(c, 1.5, (_t, cc) => ({ dir: cc.facing }));
    return trace(c, 2.5, (t) => ({ up: at(t, 0), [key]: at(t, dt) }));
  };
  it.each([0.13, 0.2, 0.27])('FORWARD at %s s after UP completes a front flip', (dt) => {
    const r = flipAt(dt);
    expect(tricks(r.events)).toContain('front_flip');
    expect(r.events.some((e) => e.kind === 'mistake')).toBe(false);
  });
  it.each([0.4, 0.6])('FORWARD at %s s after UP (too late) ends in a bad landing, no points', (dt) => {
    const r = flipAt(dt);
    expect(tricks(r.events)).not.toContain('front_flip');
    expect(r.events.some((e) => e.kind === 'mistake' && e.reason === 'bad_flip')).toBe(true);
  });
  it('a back flip on flat ground fails (as the Moves page warns)', () => {
    const r = flipAt(0.2, 'back');
    expect(tricks(r.events)).not.toContain('back_flip');
    expect(r.events.some((e) => e.kind === 'mistake')).toBe(true);
  });
  it('a back flip off a roof (enough airtime) succeeds', () => {
    const c = runner({ solids: [solid(-200, 300, 500, 300), floor(300)] }, 260, 300);
    const r = trace(c, 3, (_t, cc) => ({ up: cc.x > 285 && cc.x < 287 && cc.grounded, back: cc.state === 'AIRBORNE' && cc.airTime < 0.05, down: cc.state === 'FALL' && cc.y > 360 }));
    expect(tricks(r.events)).toContain('back_flip');
  });
});

describe('ground moves', () => {
  it('DOWN = roll at ~72% speed, +points', () => {
    const c = runner({ solids: [floor()] });
    run(c, 1.5, (_t, cc) => ({ dir: cc.facing }));
    const r = trace(c, 1.2, (t) => ({ down: at(t, 0) }));
    expect(r.states).toContain('ROLL');
    expect(tricks(r.events)).toContain('roll');
  });
  it('FORWARD = tiger vault: a dive that covers more ground than running', () => {
    const mk = (fwd: boolean) => { const c = runner({ solids: [floor()] }); run(c, 1.5, (_t, cc) => ({ dir: cc.facing })); const x0 = c.x; const r = trace(c, 1, (t) => ({ fwd: fwd && at(t, 0) })); return { dx: c.x - x0, r }; };
    const tiger = mk(true), plain = mk(false);
    expect(tiger.r.states).toContain('TIGER_DIVE');
    expect(tricks(tiger.r.events)).toContain('tiger_vault');
    expect(tiger.dx).toBeGreaterThan(plain.dx * 1.1);
  });
  it('BACK on open ground turns around in about 1 s', () => {
    const c = runner({ solids: [floor()] });
    run(c, 1.5, (_t, cc) => ({ dir: cc.facing }));
    const r = trace(c, 2, (t) => ({ back: at(t, 0) }));
    const back = r.pts.find((p, i) => i > 0 && p.x < r.pts[i - 1]!.x && c.facing === -1 && Math.abs(p.x - r.pts[i - 1]!.x) / SIM_DT > 55);
    expect(c.facing).toBe(-1);
    expect(back!.t).toBeGreaterThan(0.7);
    expect(back!.t).toBeLessThan(1.25);
  });
  it('running into a low obstacle without a move trips you', () => {
    const c = runner({ solids: [floor(), solid(300, FLOOR - 12, 24, 12, { kind: 'prop', vault: true })] });
    const r = trace(c, 5, () => ({}));
    expect(r.states).toContain('STUMBLE');
  });
});

describe('walls (original: auto stop-and-turn ~1.5 s; BACK before the wall = fast turn ~0.57 s, +50)', () => {
  const wallWorld = () => ({ solids: [floor(), solid(400, 0, 60, FLOOR)] });
  it('without a key he stops at the wall and turns by himself', () => {
    const c = runner(wallWorld(), 300);
    const r = trace(c, 4, () => ({}));
    expect(r.states).toContain('WALL_CONTACT');
    expect(c.facing).toBe(-1);
    const contact = r.pts.find((p) => p.s === 'WALL_CONTACT')!.t;
    const fast = r.pts.find((p) => p.t > contact && c.facing === -1 && p.s === 'RUN')!.t;
    expect(fast - contact).toBeGreaterThan(1.1);
    expect(fast - contact).toBeLessThan(1.9);
  });
  it('BACK ~0.5 s before the wall kicks off it and runs back (+fast turn)', () => {
    const c = runner(wallWorld(), 300);
    const r = trace(c, 4, (_t, cc) => ({ back: cc.x > 360 && cc.x < 362 && cc.facing === 1 }));
    expect(tricks(r.events)).toContain('fast_turn');
    expect(r.states).not.toContain('WALL_CONTACT');
  });
  it('UP ~47 px before a tall wall then BACK at the wall = wall jump (rise ≈ 42, back ≈ 48)', () => {
    const c = runner(wallWorld(), 250);
    let x0 = 0, minY = FLOOR, landX = 0;
    const r = trace(c, 4, (_t, cc) => {
      if (cc.state === 'WALL_JUMP' && !x0) x0 = cc.x;
      if (x0 && !landX) { minY = Math.min(minY, cc.y); if (cc.grounded) landX = cc.x; }
      return { up: cc.x > 347 && cc.x < 349 && cc.grounded, back: cc.state === 'WALL_SLIDE' };
    });
    expect(tricks(r.events)).toContain('wall_jump');
    expect(FLOOR - minY).toBeGreaterThan(30);
    expect(x0 - landX).toBeGreaterThan(30);
    expect(c.facing).toBe(-1);
  });
  it('FORWARD at the wall = wall flip (+250)', () => {
    const c = runner(wallWorld(), 250);
    const r = trace(c, 4, (_t, cc) => ({ up: cc.x > 347 && cc.x < 349 && cc.grounded, fwd: cc.state === 'WALL_SLIDE' }));
    expect(tricks(r.events)).toContain('wall_flip');
  });
  it('a flip that runs into a wall slams him into it', () => {
    const c = runner(wallWorld(), 330);
    const r = trace(c, 3, (_t, cc) => ({ up: cc.x > 366 && cc.x < 368 && cc.grounded, fwd: cc.state === 'JUMP_START' }));
    expect(r.states).toContain('CRASH');
  });
});

describe('ledges (original: wall 70 px met low = hang with feet 21 px up; UP climbs ~1.0 s; DOWN drops 0.4 s; met high = climbs over)', () => {
  const H = Math.round(70 * K); // 47
  const ledgeWorld = () => ({ solids: [floor(), solid(400, FLOOR - H, 300, H)] });
  it('a jump from ~54 px meets the wall low: grabs the top and hangs, waiting', () => {
    const c = runner(ledgeWorld(), 250);
    const r = trace(c, 5, (_t, cc) => ({ up: cc.x > 339 && cc.x < 341 && cc.grounded }));
    expect(r.states).toContain('LEDGE_HANG');
    expect(c.state).toBe('LEDGE_HANG');
    expect(FLOOR - c.y).toBeCloseTo(21 * K, -1);
  });
  it('a jump from ~35 px meets it high: climbs over by itself', () => {
    const c = runner(ledgeWorld(), 250);
    const r = trace(c, 5, (_t, cc) => ({ up: cc.x > 358 && cc.x < 360 && cc.grounded }));
    expect(r.states).toContain('CLIMB_OVER');
    expect(c.y).toBe(FLOOR - H);
    expect(tricks(r.events)).toContain('wall_climb');
  });
  it('hanging: UP climbs up in ~1 s, DOWN drops and turns away, BACK pushes off', () => {
    const hang = () => { const c = runner(ledgeWorld(), 250); run(c, 5, (_t, cc) => ({ dir: cc.facing, up: cc.x > 339 && cc.x < 341 && cc.grounded })); return c; };
    const a = hang();
    const ra = trace(a, 1.5, (t) => ({ up: at(t, 0) }));
    expect(tricks(ra.events)).toContain('ledge_climb');
    expect(a.y).toBe(FLOOR - H);
    const b = hang();
    trace(b, 2, (t) => ({ down: at(t, 0) }));
    expect(b.y).toBe(FLOOR);
    expect(b.facing).toBe(-1);
    const d = hang();
    const rd = trace(d, 2, (t) => ({ back: at(t, 0) }));
    expect(tricks(rd.events)).toContain('wall_jump');
    expect(d.facing).toBe(-1);
  });
  it('UP presses at a tall wall climb higher (1–3 presses)', () => {
    const tall = { solids: [floor(), solid(400, FLOOR - 75, 300, 75)] };
    const none = runner(tall, 250);
    trace(none, 5, (_t, cc) => ({ up: cc.x > 352 && cc.x < 354 && cc.grounded }));
    expect(none.y).toBe(FLOOR);
    const c = runner(tall, 250);
    trace(c, 6, (_t, cc) => ({ up: (cc.x > 352 && cc.x < 354 && cc.grounded) || ((cc.state === 'WALL_SLIDE') && cc.stateTime < 0.02) }));
    expect(c.y).toBeLessThan(FLOOR - 70);
  });
});

describe('obstacles & poles (from the Moves pages)', () => {
  it('UP over a low obstacle mid-jump = monkey vault', () => {
    const c = runner({ solids: [floor(), solid(400, FLOOR - 14, 30, 14, { kind: 'prop', vault: true })] }, 300);
    const r = trace(c, 4, (_t, cc) => ({ up: (cc.x > 372 && cc.x < 374 && cc.grounded) || (!cc.grounded && cc.x > 400 && cc.x < 403) }));
    expect(tricks(r.events)).toContain('monkey_vault');
  });
  it('tiger vault then UP over the obstacle = spider vault; then DOWN = monkey-to-flip', () => {
    const w = () => ({ solids: [floor(), solid(400, FLOOR - 12, 30, 12, { kind: 'prop', vault: true })] });
    const a = runner(w(), 300);
    const ra = trace(a, 4, (_t, cc) => ({ fwd: cc.x > 366 && cc.x < 368 && cc.grounded, up: cc.state === 'TIGER_DIVE' && cc.x > 400 && cc.x < 410 }));
    expect(tricks(ra.events)).toContain('spider_vault');
    const b = runner(w(), 300);
    const rb = trace(b, 4, (_t, cc) => ({ fwd: cc.x > 366 && cc.x < 368 && cc.grounded, down: cc.state === 'TIGER_DIVE' && cc.x > 400 && cc.x < 410 }));
    expect(rb.states).toContain('MONKEY_TO_FLIP');
  });
  it('DOWN at a roof edge = dash vault across the gap', () => {
    const c = runner({ solids: [solid(-200, 300, 500, 300), solid(370, 300, 400, 300)] }, 250, 300);
    const r = trace(c, 3, (_t, cc) => ({ down: cc.x > 290 && cc.x < 292 && cc.grounded }));
    expect(r.states).toContain('DASH_VAULT');
    expect(c.y).toBe(300);
    expect(c.x).toBeGreaterThan(370);
  });
  it('lamp post: DOWN = slide down, FORWARD = pole jump, BACK = pole spin (reverses)', () => {
    const w = () => ({ solids: [floor()], poles: [{ id: 'p', x: 360, y: FLOOR - 60, h: 60 }] });
    const a = runner(w(), 250);
    const ra = trace(a, 4, (_t, cc) => ({ up: cc.x > 330 && cc.x < 332 && cc.grounded, fwd: !cc.grounded && Math.abs(cc.x - 360) < 3 }));
    expect(tricks(ra.events)).toContain('pole_jump');
    const b = runner(w(), 250);
    const rb = trace(b, 4, (_t, cc) => ({ up: cc.x > 330 && cc.x < 332 && cc.grounded, back: !cc.grounded && Math.abs(cc.x - 360) < 3 }));
    expect(tricks(rb.events)).toContain('pole_spin');
    expect(b.facing).toBe(-1);
  });
});

describe('determinism', () => {
  it('same inputs → same trajectory', () => {
    const mk = () => runner({ solids: [floor(), solid(400, FLOOR - 47, 300, 47)] });
    const a = mk(), b = mk();
    const s = (t: number) => ({ dir: 1 as const, up: at(t, 3.1) || at(t, 6), fwd: at(t, 1) });
    run(a, 8, s); run(b, 8, s);
    expect(a.x).toBe(b.x);
    expect(a.y).toBe(b.y);
    expect(a.state).toBe(b.state);
  });
  it('defaults are the measured scale (runner 37 px ↔ 55 px)', () => {
    expect(DEFAULT_MOVEMENT.runSpeed).toBeCloseTo(90 * K, 0);
  });
});
