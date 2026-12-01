import { emptyIntent, type Intent } from '../gameplay/movement/types';
import type { RawInput } from './InputManager';

export interface ControllerView {
  facing: 1 | -1;
  grounded: boolean;
  state: string;
}

export interface IntentMapper {
  map(raw: RawInput, c: ControllerView): Intent;
  reset(): void;
}

/**
 * Classic — the original's four-direction scheme (Help → Controls / Moves):
 * the runner starts and keeps running by himself; every key is contextual.
 *   ↑ / 2  jump · climb a wall (1–3 presses) · climb up from a hang · monkey/spider vault over an obstacle
 *   ↓ / 8  roll · soft landing (any time in the air) · dash vault at an edge · drop from a hang · pole slide
 *   FORWARD (→ when running right)  tiger vault · front flip (early in the jump) · wall flip · pole jump
 *   BACKWARD (← when running right) turn · fast turn just before a wall · back flip · wall jump · push off a ledge · pole spin
 * Space / E / touch ◎ are aliases of FORWARD.
 */
export class ClassicMapper implements IntentMapper {
  reset(): void { /* stateless */ }

  map(raw: RawInput, c: ControllerView): Intent {
    const it = emptyIntent();
    const p = raw.pressed, h = raw.held;
    const fwdKey = c.facing === 1 ? 'right' : 'left';
    const backKey = c.facing === 1 ? 'left' : 'right';
    it.dir = c.facing;
    it.up = p.up;
    it.down = p.down;
    it.fwd = p[fwdKey] || p.action || p.interact;
    it.back = p[backKey] || p.back2;
    it.upHeld = h.up;
    it.downHeld = h.down;
    return it;
  }
}

/**
 * Modern — manual running for keyboard players, same moves:
 *   A/D or ←/→ run (release to stop; the opposite key turns)
 *   Space / W / ↑ = UP · S / ↓ = DOWN · E / ◎ = FORWARD trick · Q = BACKWARD trick
 */
export class ModernMapper implements IntentMapper {
  reset(): void { /* stateless */ }

  map(raw: RawInput, _c: ControllerView): Intent {
    const it = emptyIntent();
    const p = raw.pressed, h = raw.held;
    it.dir = h.left && !h.right ? -1 : h.right && !h.left ? 1 : 0;
    it.up = p.up || p.action;
    it.down = p.down;
    it.fwd = p.interact;
    it.back = p.back2;
    it.upHeld = h.up || h.action;
    it.downHeld = h.down;
    return it;
  }
}
