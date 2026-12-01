import type { LevelData, MarkerDef, MissionDef, Objective, Rect, ZoneDef } from '../../levels/types';
import type { TrickId } from '../movement/types';
import { overlaps } from '../world/World';

export type Medal = 'none' | 'bronze' | 'silver' | 'gold';
export const MEDAL_STARS: Record<Medal, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };

export type MissionEvent =
  | { kind: 'flag'; id: string; collected: number; total: number }
  | { kind: 'checkpoint'; id: string; x: number; y: number }
  | { kind: 'objective'; index: number; done: boolean }
  | { kind: 'complete' }
  | { kind: 'failed'; reason: 'time' | 'rival' }
  | { kind: 'timeWarning' };

export interface MissionResult {
  missionId: string;
  type: MissionDef['type'];
  success: boolean;
  time: number;
  score: number;
  flags: number;
  totalFlags: number;
  medal: Medal;
  stars: number;
  rivalTime: number | null;
  failReason?: string;
  maxMultiplier: number;
  bestCombo: number;
  stumbles: number;
}

export function medalFor(def: MissionDef, time: number, score: number): Medal {
  const m = def.medals;
  if (def.type === 'score') {
    if (score >= m.gold) return 'gold';
    if (score >= m.silver) return 'silver';
    if (score >= m.bronze) return 'bronze';
    return 'none';
  }
  if (time <= m.gold) return 'gold';
  if (time <= m.silver) return 'silver';
  if (time <= m.bronze) return 'bronze';
  return 'none';
}

/** Mission rules, independent from rendering. */
export class MissionRuntime {
  time = 0;
  readonly flagMarkers: MarkerDef[];
  readonly collected = new Set<string>();
  readonly reachedCheckpoints = new Set<string>();
  readonly checkpointMarkers: MarkerDef[];
  readonly finishZone: ZoneDef | null;
  objectiveProgress: number[];
  objectiveDone: boolean[];
  finished = false;
  failed = false;
  failReason: 'time' | 'rival' | undefined;
  rivalTime: number | null = null;
  stumbled = false;
  private warned = false;

  constructor(readonly def: MissionDef, level: LevelData) {
    this.flagMarkers = (def.flags ?? []).map((id) => level.flags.find((f) => f.id === id)).filter((f): f is MarkerDef => !!f);
    this.checkpointMarkers = (def.checkpoints ?? []).map((id) => level.checkpoints.find((c) => c.id === id)).filter((c): c is MarkerDef => !!c);
    this.finishZone = def.finish ? level.zones.find((z) => z.id === def.finish) ?? null : null;
    const objs = def.objectives ?? [];
    this.objectiveProgress = objs.map(() => 0);
    this.objectiveDone = objs.map(() => false);
  }

  get objectives(): Objective[] { return this.def.objectives ?? []; }
  get timeLeft(): number { return Math.max(0, this.def.timeLimit - this.time); }
  get over(): boolean { return this.finished || this.failed; }

  update(dt: number, body: Rect, score: number, multiplier: number): MissionEvent[] {
    const ev: MissionEvent[] = [];
    if (this.over) return ev;
    this.time += dt;
    for (const f of this.flagMarkers) {
      if (this.collected.has(f.id)) continue;
      if (overlaps(body, { x: f.x - 7, y: f.y - 20, w: 14, h: 22 })) {
        this.collected.add(f.id);
        ev.push({ kind: 'flag', id: f.id, collected: this.collected.size, total: this.flagMarkers.length });
      }
    }
    for (const c of this.checkpointMarkers) {
      if (this.reachedCheckpoints.has(c.id)) continue;
      if (Math.abs(body.x + body.w / 2 - c.x) < 10 && body.y < c.y + 2 && body.y + body.h > c.y - 34) {
        this.reachedCheckpoints.add(c.id);
        ev.push({ kind: 'checkpoint', id: c.id, x: c.x, y: c.y });
      }
    }
    this.objectives.forEach((o, i) => {
      if (o.kind === 'multiplier' && !this.objectiveDone[i] && multiplier >= o.value) {
        this.objectiveProgress[i] = o.value;
        this.objectiveDone[i] = true;
        ev.push({ kind: 'objective', index: i, done: true });
      }
    });
    const inFinish = !!this.finishZone && overlaps(body, this.finishZone);
    if (this.isComplete(inFinish, score)) {
      this.finished = true;
      ev.push({ kind: 'complete' });
      return ev;
    }
    if (this.rivalTime !== null && this.def.type === 'sprint') {
      this.failed = true;
      this.failReason = 'rival';
      ev.push({ kind: 'failed', reason: 'rival' });
      return ev;
    }
    if (!this.warned && this.timeLeft <= 10) {
      this.warned = true;
      ev.push({ kind: 'timeWarning' });
    }
    if (this.time >= this.def.timeLimit) {
      this.failed = true;
      this.failReason = 'time';
      ev.push({ kind: 'failed', reason: 'time' });
    }
    return ev;
  }

  private isComplete(inFinish: boolean, score: number): boolean {
    switch (this.def.type) {
      case 'sprint':
        return inFinish;
      case 'flags':
        return this.flagMarkers.length > 0 && this.collected.size === this.flagMarkers.length;
      case 'score':
        return inFinish && score >= (this.def.targetScore ?? 0);
      case 'challenge': {
        const objs = this.objectives;
        for (let i = 0; i < objs.length; i++) {
          const o = objs[i]!;
          if (o.kind === 'reachFinish') { if (!inFinish) return false; continue; }
          if (o.kind === 'noStumble') continue;
          if (!this.objectiveDone[i]) return false;
        }
        if (objs.some((o) => o.kind === 'noStumble') && this.stumbled) return false;
        if (!objs.some((o) => o.kind === 'reachFinish') && this.finishZone && !inFinish) return false;
        return true;
      }
    }
  }

  onTrick(trick: TrickId): MissionEvent[] {
    const ev: MissionEvent[] = [];
    this.objectives.forEach((o, i) => {
      if (o.kind !== 'trick' || this.objectiveDone[i]) return;
      const match = trickMatches(o.trick, trick);
      if (!match) return;
      this.objectiveProgress[i] = (this.objectiveProgress[i] ?? 0) + 1;
      if (this.objectiveProgress[i]! >= o.count) this.objectiveDone[i] = true;
      ev.push({ kind: 'objective', index: i, done: this.objectiveDone[i]! });
    });
    return ev;
  }

  onMistake(): void {
    this.stumbled = true;
    // a "no stumble" objective resets its chain on mistakes
  }

  onRivalFinished(time: number): void {
    if (this.rivalTime === null) this.rivalTime = time;
  }

  /** Latest reached checkpoint (or null). */
  lastCheckpoint(): MarkerDef | null {
    let last: MarkerDef | null = null;
    for (const c of this.checkpointMarkers) if (this.reachedCheckpoints.has(c.id)) last = c;
    return last;
  }

  result(score: number, stats: { maxMultiplier: number; bestCombo: number; stumbles: number }): MissionResult {
    const success = this.finished && !this.failed;
    const time = Math.round(this.time * 100) / 100;
    const medal = success ? medalFor(this.def, time, score) : 'none';
    return {
      missionId: this.def.id, type: this.def.type, success, time, score,
      flags: this.collected.size, totalFlags: this.flagMarkers.length,
      medal, stars: MEDAL_STARS[medal], rivalTime: this.rivalTime, failReason: this.failReason,
      maxMultiplier: stats.maxMultiplier, bestCombo: stats.bestCombo, stumbles: stats.stumbles,
    };
  }
}

/** Objective / tutorial trick groups: 'vault', 'flip', 'wall', 'any_roll', 'move' (anything) or an exact trick id. */
export function trickMatches(want: string, got: TrickId): boolean {
  if (want === got || want === 'move') return true;
  switch (want) {
    case 'vault': return got === 'tiger_vault' || got === 'dash_vault' || got === 'monkey_vault' || got === 'spider_vault' || got === 'monkey_to_flip';
    case 'flip': return got === 'front_flip' || got === 'back_flip' || got === 'double_flip' || got === 'wall_flip' || got === 'monkey_to_flip';
    case 'wall': return got === 'wall_jump' || got === 'wall_flip' || got === 'fast_turn';
    case 'pole': return got === 'pole_slide' || got === 'pole_jump' || got === 'pole_spin';
    case 'any_roll': return got === 'roll' || got === 'landing_roll';
    default: return false;
  }
}
