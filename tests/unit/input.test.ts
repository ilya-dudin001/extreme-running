import { describe, expect, it } from 'vitest';
import { ClassicMapper, ModernMapper } from '../../src/input/IntentMapper';
import { InputManager, VKEYS, type RawInput, type VKey } from '../../src/input/InputManager';

const raw = (held: VKey[] = [], pressed: VKey[] = []): RawInput => {
  const h = Object.fromEntries(VKEYS.map((k) => [k, held.includes(k)])) as RawInput['held'];
  const p = Object.fromEntries(VKEYS.map((k) => [k, pressed.includes(k)])) as RawInput['pressed'];
  return { held: h, pressed: p };
};
const right = { facing: 1 as const, grounded: true, state: 'RUN' };
const left = { facing: -1 as const, grounded: true, state: 'RUN' };

describe('input', () => {
  it('InputManager: multitouch sources, edges, release on blur', () => {
    const m = new InputManager();
    m.press('right', 'touch:1');
    m.press('up', 'touch:2');
    let r = m.poll();
    expect(r.held.right && r.held.up).toBe(true);
    expect(r.pressed.right && r.pressed.up).toBe(true);
    r = m.poll();
    expect(r.pressed.right).toBe(false);
    m.press('right', 'kb:ArrowRight');
    expect(m.poll().pressed.right).toBe(false);
    m.release('right', 'touch:1');
    expect(m.poll().held.right).toBe(true);
    m.releaseAll();
    expect(m.poll().held.right).toBe(false);
  });

  it('Classic = the original four directions; runs by itself; forward/back are relative to facing', () => {
    const c = new ClassicMapper();
    expect(c.map(raw(), right).dir).toBe(1);
    expect(c.map(raw(), left).dir).toBe(-1);
    expect(c.map(raw([], ['right']), right)).toMatchObject({ fwd: true, back: false });
    expect(c.map(raw([], ['left']), right)).toMatchObject({ fwd: false, back: true });
    expect(c.map(raw([], ['left']), left)).toMatchObject({ fwd: true, back: false });
    expect(c.map(raw([], ['right']), left)).toMatchObject({ fwd: false, back: true });
    expect(c.map(raw([], ['up']), right).up).toBe(true);
    expect(c.map(raw([], ['down']), right).down).toBe(true);
    // Space / E / touch ◎ are aliases of FORWARD
    expect(c.map(raw([], ['action']), right).fwd).toBe(true);
    expect(c.map(raw([], ['interact']), left).fwd).toBe(true);
  });

  it('Modern: manual run, Space/W = UP, E = forward trick, Q = back trick', () => {
    const m = new ModernMapper();
    expect(m.map(raw(['left']), right).dir).toBe(-1);
    expect(m.map(raw(['left', 'right']), right).dir).toBe(0);
    expect(m.map(raw(), right).dir).toBe(0);
    expect(m.map(raw([], ['action']), right).up).toBe(true);
    expect(m.map(raw([], ['up']), right).up).toBe(true);
    expect(m.map(raw([], ['interact']), right).fwd).toBe(true);
    expect(m.map(raw([], ['back2']), right).back).toBe(true);
  });
});
