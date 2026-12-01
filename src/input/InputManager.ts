export type VKey = 'left' | 'right' | 'up' | 'down' | 'action' | 'interact' | 'back2' | 'sprint' | 'pause' | 'restart' | 'confirm' | 'back' | 'debug';
export const VKEYS: VKey[] = ['left', 'right', 'up', 'down', 'action', 'interact', 'back2', 'sprint', 'pause', 'restart', 'confirm', 'back', 'debug'];

export interface RawInput {
  held: Record<VKey, boolean>;
  pressed: Record<VKey, boolean>;
}

export type ControlScheme = 'classic' | 'modern';

const KEYMAP: Record<string, VKey[]> = {
  ArrowLeft: ['left'], KeyA: ['left'], Numpad4: ['left'], Digit4: ['left'],
  ArrowRight: ['right'], KeyD: ['right'], Numpad6: ['right'], Digit6: ['right'],
  ArrowUp: ['up'], KeyW: ['up'], Numpad8: ['up'], Digit2: ['up'],
  ArrowDown: ['down'], KeyS: ['down'], Numpad2: ['down'], Digit8: ['down'],
  KeyQ: ['back2'],
  Space: ['action'],
  KeyE: ['interact'],
  ShiftLeft: ['sprint'], ShiftRight: ['sprint'],
  Escape: ['pause', 'back'], KeyP: ['pause'],
  KeyR: ['restart'],
  Enter: ['confirm'], NumpadEnter: ['confirm'],
  Backspace: ['back'],
  F3: ['debug'], Backquote: ['debug'],
};

function blank(): Record<VKey, boolean> {
  return Object.fromEntries(VKEYS.map((k) => [k, false])) as Record<VKey, boolean>;
}

/**
 * Unified input: keyboard (DOM), touch (virtual buttons call press/release
 * with a source id so multitouch works), and gamepad polling. Edge presses are
 * accumulated until consumed by poll().
 */
export class InputManager {
  private sources = new Map<string, Set<VKey>>();
  private pressedAcc = blank();
  private gpPrev = blank();
  private attached = false;
  private listeners: [string, EventListener, EventTarget][] = [];
  /** last device used — drives HUD hints */
  lastDevice: 'keyboard' | 'touch' | 'gamepad' = 'keyboard';

  attach(target: Window = window): void {
    if (this.attached) return;
    this.attached = true;
    const down = (e: Event) => {
      const ke = e as KeyboardEvent;
      const keys = KEYMAP[ke.code];
      if (!keys) return;
      if (ke.code === 'Space' || ke.code.startsWith('Arrow')) ke.preventDefault();
      if (ke.repeat) return;
      this.lastDevice = 'keyboard';
      for (const k of keys) this.press(k, 'kb:' + ke.code);
    };
    const up = (e: Event) => {
      const ke = e as KeyboardEvent;
      const keys = KEYMAP[ke.code];
      if (!keys) return;
      for (const k of keys) this.release(k, 'kb:' + ke.code);
    };
    const blur = () => this.releaseAll();
    this.on(target, 'keydown', down);
    this.on(target, 'keyup', up);
    this.on(target, 'blur', blur);
    this.on(document, 'visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  private on(t: EventTarget, ev: string, fn: EventListener): void {
    t.addEventListener(ev, fn, { passive: false });
    this.listeners.push([ev, fn, t]);
  }

  detach(): void {
    for (const [ev, fn, t] of this.listeners) t.removeEventListener(ev, fn);
    this.listeners = [];
    this.attached = false;
  }

  press(k: VKey, source: string): void {
    let set = this.sources.get(source);
    if (!set) this.sources.set(source, (set = new Set()));
    if (!this.isHeld(k)) this.pressedAcc[k] = true;
    set.add(k);
  }

  release(k: VKey, source: string): void {
    this.sources.get(source)?.delete(k);
  }

  releaseSource(source: string): void {
    this.sources.delete(source);
  }

  releaseAll(): void {
    this.sources.clear();
    this.pressedAcc = blank();
  }

  isHeld(k: VKey): boolean {
    for (const s of this.sources.values()) if (s.has(k)) return true;
    return false;
  }

  /** Read held state + presses since last poll (then clears presses). */
  poll(): RawInput {
    this.pollGamepad();
    const held = blank();
    for (const s of this.sources.values()) for (const k of s) held[k] = true;
    const pressed = this.pressedAcc;
    this.pressedAcc = blank();
    return { held, pressed };
  }

  /** Clear accumulated presses without reading (e.g. after a menu). */
  flush(): void { this.pressedAcc = blank(); }

  private pollGamepad(): void {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && Array.from(pads).find((p) => p && p.connected);
    if (!pad) return;
    const b = (i: number) => !!pad.buttons[i]?.pressed;
    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    const now = blank();
    now.left = b(14) || ax < -0.5;
    now.right = b(15) || ax > 0.5;
    now.up = b(12) || ay < -0.6 || b(3);
    now.down = b(13) || ay > 0.6 || b(1);
    now.action = b(0);
    now.interact = b(2);
    now.back2 = b(4);
    now.sprint = b(5) || b(7);
    now.pause = b(9);
    now.confirm = b(0);
    now.back = b(1);
    now.restart = b(8);
    for (const k of VKEYS) {
      if (now[k] && !this.gpPrev[k]) { this.press(k, 'gp'); this.lastDevice = 'gamepad'; }
      if (!now[k] && this.gpPrev[k]) this.release(k, 'gp');
    }
    this.gpPrev = now;
  }
}
