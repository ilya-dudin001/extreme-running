import { SIM_DT } from '../../config/movement';
import type { BotRoute } from '../../levels/types';
import { mulberry32 } from '../../utils/rng';
import type { PlayerController } from '../movement/PlayerController';
import { emptyIntent, type Intent } from '../movement/types';

export type BotDifficulty = 'easy' | 'normal' | 'hard' | 'perfect';

interface DifficultyProfile {
  /** seconds between decisions (reaction) */
  interval: number;
  /** chance a chosen action is skipped (mistake) */
  slip: number;
  /** chance of sprinting on a decision */
  sprint: number;
  horizon: number;
}

const PROFILES: Record<BotDifficulty, DifficultyProfile> = {
  easy: { interval: 0.1, slip: 0.1, sprint: 0.0, horizon: 0.9 },
  normal: { interval: 0.08, slip: 0.04, sprint: 0.55, horizon: 1.0 },
  hard: { interval: 0.05, slip: 0.012, sprint: 0.9, horizon: 1.0 },
  perfect: { interval: 0.034, slip: 0, sprint: 1, horizon: 1.1 },
};

type Option = { action: 'none' | 'jump' | 'down' | 'context'; at: number; sprint: boolean };

/**
 * Authored-route AI. The bot follows a list of waypoints (an authored
 * navigation path) and chooses parkour actions by simulating short rollouts
 * of the *same* deterministic PlayerController the player uses — so it can
 * only do what the player can do: no teleporting, no ignored collisions.
 */
export class BotBrain {
  wp = 0;
  private cooldown = 0;
  private pending: Option | null = null;
  private pendingT = 0;
  private sprinting = false;
  private rng: () => number;
  private readonly prof: DifficultyProfile;
  finished = false;

  /** extra rollout reward per trick (QA bots use it to satisfy challenge objectives) */
  preferTricks: Record<string, number> = {};

  /** Reward the tricks a challenge mission asks for (used by QA and the demo autopilot). */
  preferObjectives(objectives: { kind: string; trick?: string }[] = []): this {
    for (const o of objectives) {
      if (o.kind !== 'trick' || !o.trick) continue;
      const names = o.trick === 'vault' ? ['vault_low', 'vault_high', 'monkey_vault'] : o.trick === 'any_roll' ? ['roll', 'landing_roll'] : [o.trick];
      for (const n of names) this.preferTricks[n] = 60;
    }
    return this;
  }

  constructor(readonly route: BotRoute, readonly difficulty: BotDifficulty, seed = 1) {
    this.prof = PROFILES[difficulty];
    this.rng = mulberry32(seed);
  }

  get target(): { x: number; y: number } | null {
    return this.route.waypoints[this.wp] ?? null;
  }

  private static advance(route: BotRoute, idx: number, c: PlayerController): number {
    let i = idx;
    while (i < route.waypoints.length) {
      const w = route.waypoints[i]!;
      const dx = w.x - c.x, dy = w.y - c.y;
      if (Math.abs(dx) < 14 && Math.abs(dy) < 24 && c.grounded) { i++; continue; }
      if (Math.abs(dx) < 10 && Math.abs(dy) < 16) { i++; continue; }
      // already beyond it (e.g. took a different line): continue along the route once stable
      const n = route.waypoints[i + 1];
      if (n && !route.strict && (c.grounded || c.state === 'LEDGE_HANG')) {
        const dn = Math.hypot(n.x - c.x, n.y - c.y);
        const wn = Math.hypot(n.x - w.x, n.y - w.y);
        if (dn < wn * 0.9 && Math.sign(n.x - w.x) * Math.sign(c.x - w.x) >= 0) { i++; continue; }
      }
      break;
    }
    return i;
  }

  /** Reflex layer: things a runner does without "deciding" (roll on hard landings, climb, pole release). */
  private static reflex(c: PlayerController, route: BotRoute, idx: number, sprint: boolean): Intent {
    const it = emptyIntent();
    let w = route.waypoints[Math.min(idx, route.waypoints.length - 1)];
    if (!w) return it;
    // airborne overshoot: aim for the following waypoint instead of reversing mid-air
    const nx = route.waypoints[idx + 1];
    if (!c.grounded && nx && Math.abs(w.x - c.x) < 48 && Math.sign(nx.x - w.x) === c.facing && Math.sign(w.x - c.x) === -c.facing) w = nx;
    const dx = w.x - c.x;
    it.dir = Math.abs(dx) < 3 ? 0 : dx > 0 ? 1 : -1;
    if (it.dir === 0 && c.grounded && c.state !== 'ROLL') it.dir = 0;
    it.sprint = sprint;
    it.forwardHeld = it.dir === c.facing;
    if (c.grounded && c.groundOneWay && w.y > c.y + 20 && Math.abs(dx) < 30 && c.state !== 'ROLL') it.down = true;
    switch (c.state) {
      case 'LEDGE_HANG':
        if (w.y < c.y - 8 || Math.abs(dx) > 30) it.upHeld = true;
        else if (w.y > c.y + 20) it.down = true;
        break;
      case 'FALL':
      case 'AIRBORNE':
        if (c.vy > 380) {
          const g = c.world.groundBelow(c.x - c.hw, c.x + c.hw, c.y, c.vy * 0.15 + 4);
          if (g) it.down = true;
        }
        break;
      case 'POLE_SWING': {
        const p = (c as unknown as { pole: { phi: number; omega: number } | null }).pole;
        if (p && p.phi * c.facing > 0.45 && p.omega * c.facing > 0) it.jump = true;
        break;
      }
      case 'WALL_SLIDE':
        if (Math.sign(dx) === -c.facing) it.jump = true;
        break;
    }
    return it;
  }

  private evaluate(c: PlayerController, opt: Option): number {
    const sim = c.clone();
    const route = this.route;
    let idx = this.wp;
    const steps = Math.round(this.prof.horizon / SIM_DT);
    let penalty = 0;
    let bonus = 0;
    for (let i = 0; i < steps; i++) {
      const t = i * SIM_DT;
      const it = BotBrain.reflex(sim, route, idx, opt.sprint);
      if (opt.action !== 'none' && t >= opt.at && t < opt.at + SIM_DT * 0.99) {
        if (opt.action === 'jump') it.jump = true;
        if (opt.action === 'down') it.down = true;
        if (opt.action === 'context') it.context = true;
      }
      sim.step(SIM_DT, it);
      for (const e of sim.drainEvents()) {
        if (e.kind === 'mistake') penalty += e.severity === 'major' ? 400 : 80;
        if (e.kind === 'respawn') penalty += 1000;
        if (e.kind === 'trick' && e.trick !== 'jump') bonus += 4 + (this.preferTricks[e.trick] ?? 0);
      }
      if (sim.state === 'RESPAWN') { penalty += 1500; break; }
      idx = BotBrain.advance(route, idx, sim);
    }
    const w = route.waypoints[Math.min(idx, route.waypoints.length - 1)];
    const dist = w ? Math.hypot(w.x - sim.x, (w.y - sim.y) * 1.4) : 0;
    return idx * 2000 - dist - penalty + bonus;
  }

  private nearWall(c: PlayerController): boolean {
    const b = c.body();
    return !c.world.isFree({ x: c.facing === 1 ? b.x + b.w : b.x - 3, y: b.y + 4, w: 3, h: b.h - 8 });
  }

  decide(c: PlayerController): Intent {
    this.wp = BotBrain.advance(this.route, this.wp, c);
    if (this.wp >= this.route.waypoints.length) {
      this.finished = true;
      const it = emptyIntent();
      it.dir = c.facing;
      return it;
    }
    const it = BotBrain.reflex(c, this.route, this.wp, this.sprinting);
    this.cooldown -= SIM_DT;
    if (this.pending) {
      this.pendingT -= SIM_DT;
      if (this.pendingT <= 0) {
        if (this.pending.action === 'jump') it.jump = true;
        if (this.pending.action === 'down') it.down = true;
        if (this.pending.action === 'context') it.context = true;
        this.pending = null;
      }
      return it;
    }
    const airWall = (c.state === 'FALL' || c.state === 'AIRBORNE') && (this.nearWall(c) || (c.state === 'FALL' && c.stateTime < 0.09));
    const decisionState = c.grounded || c.state === 'WALL_SLIDE' || airWall;
    if (this.cooldown <= 0 && decisionState && !it.down && c.state !== 'ROLL' && c.state !== 'STUMBLE') {
      this.cooldown = this.prof.interval;
      if (this.rng() < 0.15) this.sprinting = this.rng() < this.prof.sprint;
      const opts: Option[] = [
        { action: 'none', at: 0, sprint: this.sprinting },
        { action: 'jump', at: 0, sprint: this.sprinting },
        { action: 'jump', at: 0.08, sprint: this.sprinting },
        { action: 'jump', at: 0.17, sprint: this.sprinting },
        { action: 'jump', at: 0.26, sprint: this.sprinting },
        { action: 'jump', at: 0.35, sprint: this.sprinting },
      ];
      if (c.grounded) {
        opts.push({ action: 'down', at: 0, sprint: this.sprinting });
        opts.push({ action: 'context', at: 0, sprint: this.sprinting });
        opts.push({ action: 'down', at: 0.1, sprint: this.sprinting });
        opts.push({ action: 'context', at: 0.15, sprint: this.sprinting });
      }
      let best = opts[0]!;
      let bestScore = -Infinity;
      for (const o of opts) {
        // ties favour acting a little later (jump at the edge, vault in reach); plans are committed
        const s = this.evaluate(c, o) - (o.action === 'none' ? 0 : 1) + o.at * 20;
        if (s > bestScore) { bestScore = s; best = o; }
      }
      if (best.action !== 'none') {
        const slip = this.rng() < this.prof.slip;
        if (best.at > 0 || slip) {
          // commit to the planned timing (a slip = reacting late)
          this.pending = best;
          this.pendingT = best.at + (slip ? 0.1 + this.rng() * 0.12 : 0) - SIM_DT * 0.5;
        } else {
          if (best.action === 'jump') it.jump = true;
          if (best.action === 'down') it.down = true;
          if (best.action === 'context') it.context = true;
        }
      }
    }
    return it;
  }
}
