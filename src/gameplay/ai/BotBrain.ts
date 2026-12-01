import { SIM_DT } from '../../config/movement';
import type { BotRoute } from '../../levels/types';
import { mulberry32 } from '../../utils/rng';
import type { PlayerController } from '../movement/PlayerController';
import { AIR_STATES, emptyIntent, type Intent, type TrickId } from '../movement/types';
import { trickMatches } from '../missions/MissionRuntime';

export type BotDifficulty = 'easy' | 'normal' | 'hard' | 'perfect';

interface DifficultyProfile {
  /** seconds between decisions (reaction) */
  interval: number;
  /** chance a chosen action comes late (mistake) */
  slip: number;
  /** chance to use optional tricks (tiger vault) when they don't cost anything */
  flair: number;
  horizon: number;
}

const PROFILES: Record<BotDifficulty, DifficultyProfile> = {
  easy: { interval: 0.12, slip: 0.12, flair: 0, horizon: 1.3 },
  normal: { interval: 0.08, slip: 0.05, flair: 0.4, horizon: 1.4 },
  hard: { interval: 0.06, slip: 0.015, flair: 0.8, horizon: 1.5 },
  perfect: { interval: 0.045, slip: 0, flair: 1, horizon: 1.6 },
};

type Action = 'none' | 'up' | 'down' | 'fwd' | 'back';
type Option = { action: Action; at: number };

const ALL_TRICKS: TrickId[] = ['jump', 'roll', 'landing_roll', 'tiger_vault', 'dash_vault', 'monkey_vault', 'spider_vault', 'monkey_to_flip', 'front_flip', 'back_flip', 'double_flip', 'fast_turn', 'wall_jump', 'wall_flip', 'wall_climb', 'ledge_climb', 'pole_slide', 'pole_jump', 'pole_spin', 'rail'];

/**
 * Authored-route AI. The bot follows a list of waypoints (an authored
 * navigation path) and chooses parkour actions (the same four contextual
 * directions a player has) by simulating short rollouts of the *same*
 * deterministic PlayerController — it can only do what the player can do.
 */
export class BotBrain {
  wp = 0;
  private cooldown = 0;
  private pending: Option | null = null;
  private pendingT = 0;
  private rng: () => number;
  private readonly prof: DifficultyProfile;
  finished = false;

  /** extra rollout reward per trick (QA bots use it to satisfy challenge objectives) */
  preferTricks: Record<string, number> = {};
  /** reward for any scoring trick in a rollout (score runs / show-off rivals); 0 = pure racing line */
  style = 0;

  /** Reward the tricks a challenge mission asks for (used by QA and the demo autopilot); done = objectives already met. */
  preferObjectives(objectives: { kind: string; trick?: string }[] = [], done: boolean[] = []): this {
    this.preferTricks = {};
    objectives = objectives.filter((_o, i) => !done[i]);
    for (const o of objectives) {
      if (o.kind !== 'trick' || !o.trick) continue;
      for (const n of ALL_TRICKS) if (trickMatches(o.trick, n) && n !== 'jump') this.preferTricks[n] = 60;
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

  private static stable(c: PlayerController): boolean {
    return c.grounded || c.state === 'LEDGE_HANG';
  }

  private static advance(route: BotRoute, idx: number, c: PlayerController): number {
    let i = idx;
    while (i < route.waypoints.length) {
      const w = route.waypoints[i]!;
      const dx = w.x - c.x, dy = w.y - c.y;
      if (Math.abs(dx) < 12 && Math.abs(dy) < 20 && c.grounded) { i++; continue; }
      if (Math.abs(dx) < 8 && Math.abs(dy) < 12) { i++; continue; }
      const n = route.waypoints[i + 1];
      if (n && !route.strict && BotBrain.stable(c)) {
        const dn = Math.hypot(n.x - c.x, n.y - c.y);
        const wn = Math.hypot(n.x - w.x, n.y - w.y);
        if (dn < wn * 0.9 && Math.sign(n.x - w.x) * Math.sign(c.x - w.x) >= 0) { i++; continue; }
      }
      break;
    }
    return i;
  }

  /** Reflexes: things a runner does without deciding (soft landing, climbing, wall jumps toward the route). */
  private static reflex(c: PlayerController, route: BotRoute, idx: number): Intent {
    const it = emptyIntent();
    let w = route.waypoints[Math.min(idx, route.waypoints.length - 1)];
    if (!w) return it;
    const nx = route.waypoints[idx + 1];
    if (!c.grounded && nx && Math.abs(w.x - c.x) < 40 && Math.sign(nx.x - w.x) === c.facing && Math.sign(w.x - c.x) === -c.facing) w = nx;
    const dx = w.x - c.x;
    it.dir = Math.abs(dx) < 3 ? 0 : dx > 0 ? 1 : -1;
    switch (c.state) {
      case 'LEDGE_HANG':
        if (w.y < c.y - 6 || Math.abs(dx) > 24) {
          if (Math.sign(dx) === -c.facing && Math.abs(dx) > 24 && w.y > c.y - 40) it.back = true;
          else it.up = true;
        } else if (w.y > c.y + 16) it.down = true;
        break;
      case 'WALL_SLIDE':
        if (w.y < c.y - 24 && Math.sign(dx) !== -c.facing) it.up = true;
        else if (Math.sign(dx) === -c.facing) it.back = true;
        break;
      default:
        if (AIR_STATES.has(c.state) && c.vy > 30) it.down = true; // always soften the landing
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
      const it = BotBrain.reflex(sim, route, idx);
      if (opt.action !== 'none' && t >= opt.at && t < opt.at + SIM_DT * 0.99) it[opt.action] = true;
      sim.step(SIM_DT, it);
      for (const e of sim.drainEvents()) {
        if (e.kind === 'mistake') penalty += e.severity === 'major' ? 500 : 150;
        if (e.kind === 'respawn') penalty += 1000;
        if (e.kind === 'trick' && e.trick !== 'jump') bonus += this.style + (this.preferTricks[e.trick] ?? 0);
      }
      if (sim.state === 'RESPAWN') { penalty += 1500; break; }
      idx = BotBrain.advance(route, idx, sim);
      // route done inside the rollout: earlier arrival is better, nothing after it counts
      if (idx >= route.waypoints.length) { bonus += (steps - i) * 0.5; break; }
    }
    const w = route.waypoints[Math.min(idx, route.waypoints.length - 1)];
    const dist = w ? Math.hypot(w.x - sim.x, (w.y - sim.y) * 1.5) : 0;
    // a runner that ends the rollout stuck at a wall or turning away is worse than one still running
    if (sim.state === 'WALL_CONTACT' || sim.state === 'TURN') penalty += 25;
    return idx * 2000 - dist - penalty + bonus;
  }

  decide(c: PlayerController): Intent {
    this.wp = BotBrain.advance(this.route, this.wp, c);
    if (this.wp >= this.route.waypoints.length) {
      this.finished = true;
      const it = emptyIntent();
      it.dir = c.facing;
      return it;
    }
    const it = BotBrain.reflex(c, this.route, this.wp);
    this.cooldown -= SIM_DT;
    if (this.pending) {
      this.pendingT -= SIM_DT;
      if (this.pendingT <= 0) {
        if (this.pending.action !== 'none') it[this.pending.action] = true;
        this.pending = null;
      }
      return it;
    }
    const s = c.state;
    const busy = s === 'ROLL' || s === 'STUMBLE' || s === 'RECOVERY' || s === 'LAND_HARD' || s === 'GET_UP' || s === 'CLIMB_OVER' || s === 'LEDGE_CLIMB' || s === 'LEDGE_GRAB' || s === 'TIGER_START' || s === 'DIVE_ROLL' || s === 'POLE_SPIN' || s === 'TURN';
    if (this.cooldown > 0 || busy) return it;
    this.cooldown = this.prof.interval;
    const opts: Option[] = [{ action: 'none', at: 0 }];
    if (c.grounded) {
      for (const at of [0, 0.1, 0.2, 0.32]) opts.push({ action: 'up', at });
      opts.push({ action: 'down', at: 0 }, { action: 'down', at: 0.15 });
      opts.push({ action: 'back', at: 0 }, { action: 'back', at: 0.2 });
      if (this.rng() < this.prof.flair || Object.keys(this.preferTricks).length) opts.push({ action: 'fwd', at: 0 }, { action: 'fwd', at: 0.15 });
    } else if (s === 'JUMP_START' || AIR_STATES.has(s) || s === 'POLE_SLIDE') {
      opts.push({ action: 'up', at: 0 }, { action: 'back', at: 0 }, { action: 'back', at: 0.12 }, { action: 'fwd', at: 0 }, { action: 'fwd', at: 0.12 });
    } else return it;
    let best = opts[0]!;
    let bestScore = -Infinity;
    for (const o of opts) {
      const sc = this.evaluate(c, o) - (o.action === 'none' ? 0 : 1) + o.at * 15;
      if (sc > bestScore) { bestScore = sc; best = o; }
    }
    if (best.action !== 'none') {
      const slip = this.rng() < this.prof.slip;
      if (best.at > 0 || slip) {
        this.pending = best;
        this.pendingT = best.at + (slip ? 0.1 + this.rng() * 0.12 : 0) - SIM_DT * 0.5;
      } else it[best.action] = true;
    }
    return it;
  }
}
