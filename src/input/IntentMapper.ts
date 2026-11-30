import { emptyIntent, type Intent } from '../gameplay/movement/types';
import type { RawInput } from './InputManager';

export interface ControllerView {
  facing: 1 | -1;
  grounded: boolean;
  state: string;
}

const AIR_LIKE = new Set(['JUMP_START', 'AIRBORNE', 'FALL', 'WALL_JUMP', 'POLE_RELEASE', 'FRONT_FLIP', 'BACK_FLIP']);

export interface IntentMapper {
  map(raw: RawInput, c: ControllerView): Intent;
  reset(): void;
}

/**
 * Classic (feature-phone style): the runner auto-runs once started; one
 * consistent rule set:
 *   ↑            → the move for what is in front of you: jump, vault, wall run,
 *                  climb (when hanging), wall jump (on a wall), release (on a bar)
 *   ↓            → roll · drop through / lower into a hang · landing roll
 *   ← / →        → start, turn around; hold forward = sprint
 *   ◎ (Space/E)  → TRICK: in the air a flip (front; hold back for a back flip);
 *                  on the ground the same contextual move as ↑
 * Flips are never triggered by direction or jump taps, so wall jumps and
 * climbs can't accidentally turn into somersaults.
 */
export class ClassicMapper implements IntentMapper {
  started = false;

  reset(): void { this.started = false; }

  map(raw: RawInput, c: ControllerView): Intent {
    const it = emptyIntent();
    const p = raw.pressed, h = raw.held;
    const air = AIR_LIKE.has(c.state);
    const fwdKey = c.facing === 1 ? 'right' : 'left';
    const backKey = c.facing === 1 ? 'left' : 'right';
    if (!this.started) {
      if (p.right || p.left) {
        this.started = true;
        const want = p.right ? 1 : -1;
        if (want !== c.facing) it.turn = true;
      }
    } else {
      if (p[fwdKey] && !air) it.context = true;
      if (p[backKey] && !air) it.turn = true;
    }
    if (p.up) it.jump = true;
    if (p.action || p.interact) {
      if (air) { if (h[backKey]) it.flipBack = true; else it.flipFront = true; }
      else it.action = true;
    }
    if (p.down) it.down = true;
    it.dir = this.started ? c.facing : 0;
    it.sprint = h[fwdKey] || h.sprint;
    it.forwardHeld = h[fwdKey];
    it.upHeld = h.up;
    it.downHeld = h.down;
    return it;
  }
}

/**
 * Modern: manual movement.
 *   A/D ←/→ move · Space or W/↑ jump / contextual move / climb · S/↓ roll/drop
 *   E or ◎ = TRICK (in the air: flip, hold back for a back flip; on the ground: contextual)
 *   Shift sprint
 */
export class ModernMapper implements IntentMapper {
  reset(): void { /* stateless */ }

  map(raw: RawInput, c: ControllerView): Intent {
    const it = emptyIntent();
    const p = raw.pressed, h = raw.held;
    const air = AIR_LIKE.has(c.state);
    const dir: -1 | 0 | 1 = h.left && !h.right ? -1 : h.right && !h.left ? 1 : 0;
    it.dir = dir;
    it.sprint = h.sprint;
    if (p.action || p.up) it.jump = true;
    if (p.interact) {
      if (air) { if (dir === -c.facing && dir !== 0) it.flipBack = true; else it.flipFront = true; }
      else it.context = true;
    }
    if (p.down) it.down = true;
    it.forwardHeld = dir === c.facing;
    it.upHeld = h.up;
    it.downHeld = h.down;
    return it;
  }
}
