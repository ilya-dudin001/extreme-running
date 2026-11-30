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
 * Classic (feature-phone style): the runner auto-runs in the travel
 * direction once started; directions are contextual.
 *   forward tap  → contextual move (vault / wall run) · in air: front flip
 *   back tap     → turn around · in air: back flip
 *   up           → jump / climb / wall jump · in air: front flip
 *   down         → roll / drop / landing roll
 *   space        → contextual alias
 *   hold forward → sprint · hanging: climb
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
      if (p[fwdKey]) {
        if (air) it.flipFront = true;
        else it.context = true;
      }
      if (p[backKey]) {
        if (air) it.flipBack = true;
        else it.turn = true;
      }
    }
    if (p.up) {
      it.jump = true;
      if (air) it.flipFront = true;
    }
    if (p.action || p.interact) {
      if (air) it.flipFront = true;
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
 * Modern: manual left/right movement.
 *   A/D ←/→ move · Space jump · W/↑/E contextual (vault, climb; in air flip)
 *   S/↓ roll/drop · Shift sprint · in air, contextual + back direction = back flip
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
    if (p.action) it.jump = true;
    if (p.up || p.interact) {
      if (air) {
        if (dir === -c.facing && dir !== 0) it.flipBack = true;
        else it.flipFront = true;
        it.jump = it.jump || p.up; // allows wall jump with W
      } else {
        it.context = true;
        if (p.up) it.jump = c.state === 'LEDGE_HANG';
      }
    }
    if (p.down) it.down = true;
    it.forwardHeld = dir === c.facing;
    it.upHeld = h.up;
    it.downHeld = h.down;
    return it;
  }
}
