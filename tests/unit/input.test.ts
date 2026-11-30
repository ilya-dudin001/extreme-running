import { describe, expect, it } from 'vitest';
import { ClassicMapper, ModernMapper } from '../../src/input/IntentMapper';
import { InputManager, VKEYS, type RawInput, type VKey } from '../../src/input/InputManager';

const raw = (held: VKey[] = [], pressed: VKey[] = []): RawInput => {
  const h = Object.fromEntries(VKEYS.map((k) => [k, held.includes(k)])) as RawInput['held'];
  const p = Object.fromEntries(VKEYS.map((k) => [k, pressed.includes(k)])) as RawInput['pressed'];
  return { held: h, pressed: p };
};
const ground = { facing: 1 as const, grounded: true, state: 'RUN' };
const air = { facing: 1 as const, grounded: false, state: 'AIRBORNE' };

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
    m.press('right', 'kb:ArrowRight'); // already held by touch: no new edge
    expect(m.poll().pressed.right).toBe(false);
    m.release('right', 'touch:1');
    expect(m.poll().held.right).toBe(true);
    m.releaseAll();
    expect(m.poll().held.right).toBe(false);
  });

  it('Classic: first press starts auto-run; back tap turns; forward tap is contextual; tricks only on the trick button', () => {
    const c = new ClassicMapper();
    expect(c.map(raw(), ground).dir).toBe(0);
    let it = c.map(raw(['right'], ['right']), ground);
    expect(it.dir).toBe(1);
    expect(it.turn).toBe(false);
    it = c.map(raw(['right'], ['right']), ground);
    expect(it.context).toBe(true);
    expect(it.jump).toBe(false);
    expect(c.map(raw([], ['left']), ground).turn).toBe(true);
    // directions and ↑ never flip in the air (no accidental somersaults)
    expect(c.map(raw([], ['left']), air)).toMatchObject({ flipBack: false, turn: false });
    expect(c.map(raw([], ['up']), air)).toMatchObject({ jump: true, flipFront: false });
    expect(c.map(raw([], ['action']), air).flipFront).toBe(true);
    expect(c.map(raw(['left'], ['interact']), air).flipBack).toBe(true);
    expect(c.map(raw([], ['action']), ground)).toMatchObject({ action: true, flipFront: false });
    expect(c.map(raw(['right']), ground)).toMatchObject({ sprint: true, forwardHeld: true });
    expect(c.map(raw([], ['down']), ground).down).toBe(true);
  });

  it('Classic: starting toward the left turns the runner', () => {
    const c = new ClassicMapper();
    expect(c.map(raw(['left'], ['left']), ground).turn).toBe(true);
  });

  it('Modern: manual direction, space jumps, W/E contextual, flips in air', () => {
    const m = new ModernMapper();
    expect(m.map(raw(['left']), ground).dir).toBe(-1);
    expect(m.map(raw(['left', 'right']), ground).dir).toBe(0);
    expect(m.map(raw([], ['action']), ground).jump).toBe(true);
    expect(m.map(raw([], ['up']), ground).jump).toBe(true);
    expect(m.map(raw([], ['up']), air).flipFront).toBe(false);
    expect(m.map(raw([], ['interact']), ground).context).toBe(true);
    expect(m.map(raw([], ['interact']), air).flipFront).toBe(true);
    expect(m.map(raw(['left'], ['interact']), air).flipBack).toBe(true);
    expect(m.map(raw(['sprint', 'right']), ground).sprint).toBe(true);
  });
});
