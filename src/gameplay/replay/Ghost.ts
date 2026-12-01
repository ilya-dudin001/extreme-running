import type { GhostFrame } from '../../storage/SaveManager';

const ANIMS = ['idle', 'run', 'decelerate', 'turn', 'wall_contact', 'jump_start', 'airborne', 'fall', 'land_soft', 'land_hard', 'get_up', 'roll', 'tiger_start', 'tiger_dive', 'dive_roll', 'dash_vault', 'monkey_vault', 'spider_vault', 'front_flip', 'back_flip', 'crash', 'wall_climb', 'wall_slide', 'climb_over', 'wall_jump', 'ledge_grab', 'ledge_hang', 'ledge_climb', 'pole_slide', 'pole_spin', 'rail_balance', 'stumble', 'recovery', 'victory', 'wall_turn'];

/** Records position/animation against the mission timeline (no collisions on playback). */
export class GhostRecorder {
  frames: GhostFrame[] = [];
  private acc = 0;
  constructor(private interval = 1 / 20) {}

  record(dt: number, t: number, f: Omit<GhostFrame, 't'>): void {
    this.acc += dt;
    if (this.acc < this.interval && this.frames.length) return;
    this.acc = 0;
    this.frames.push({ t: Math.round(t * 1000) / 1000, ...f });
  }
}

/** Compact text encoding: t,x,y as ints (ms/px*2) delta-coded; anim index; progress byte; facing. */
export function encodeGhost(frames: GhostFrame[]): string {
  let pt = 0, px = 0, py = 0;
  const parts: string[] = [];
  for (const f of frames) {
    const t = Math.round(f.t * 1000), x = Math.round(f.x * 2), y = Math.round(f.y * 2);
    const a = Math.max(0, ANIMS.indexOf(f.a));
    parts.push(`${(t - pt).toString(36)},${(x - px).toString(36)},${(y - py).toString(36)},${a.toString(36)},${Math.round(f.p * 35).toString(36)},${f.f === 1 ? 1 : 0}`);
    pt = t; px = x; py = y;
  }
  return 'g2;' + parts.join(';');
}

export function decodeGhost(s: string): GhostFrame[] {
  if (!s.startsWith('g2;')) return [];
  const out: GhostFrame[] = [];
  let t = 0, x = 0, y = 0;
  for (const p of s.slice(3).split(';')) {
    if (!p) continue;
    const [dt, dx, dy, a, pr, f] = p.split(',');
    t += parseInt(dt!, 36); x += parseInt(dx!, 36); y += parseInt(dy!, 36);
    out.push({ t: t / 1000, x: x / 2, y: y / 2, a: ANIMS[parseInt(a!, 36)] ?? 'run', p: parseInt(pr!, 36) / 35, f: f === '1' ? 1 : -1 });
  }
  return out;
}

export class GhostPlayer {
  private i = 0;
  constructor(readonly frames: GhostFrame[]) {}
  sample(t: number): GhostFrame | null {
    const fr = this.frames;
    if (!fr.length || t > fr[fr.length - 1]!.t + 1) return null;
    while (this.i < fr.length - 2 && fr[this.i + 1]!.t <= t) this.i++;
    const a = fr[this.i]!, b = fr[Math.min(this.i + 1, fr.length - 1)]!;
    const span = b.t - a.t;
    const k = span > 0 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0;
    return { t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, a: a.a, p: a.p, f: a.f };
  }
}
