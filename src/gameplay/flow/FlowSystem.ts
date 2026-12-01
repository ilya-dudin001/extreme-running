import { FILLER_TRICKS, FLOW_CONFIG, TRICK_FLOW, TRICK_SCORES, type FlowConfig } from '../../config/scoring';
import type { TrickId } from '../movement/types';

export interface TrickResult {
  trick: TrickId;
  base: number;
  multiplier: number;
  variety: number;
  quality: number;
  points: number;
  repeated: boolean;
  comboCount: number;
  levelUp: boolean;
}

export interface MistakeResult {
  severity: 'minor' | 'major';
  reason: string;
  comboBroken: boolean;
  multiplier: number;
}

/**
 * FLOW: an energy bar that fills with clean, varied, connected movement and
 * raises the score multiplier (×1…×8). Inactivity drains it; mistakes cut it.
 * Fully deterministic — driven only by simulation time and events.
 */
export class FlowSystem {
  energy = 0;
  multiplier = 1;
  score = 0;
  comboCount = 0;
  comboPoints = 0;
  bestCombo = 0;
  maxMultiplierReached = 1;
  timeSinceTrick = 0;
  idleTime = 0;
  stumbles = 0;
  trickCounts: Partial<Record<TrickId, number>> = {};
  private history: { trick: TrickId; obstacleId?: string; time: number }[] = [];
  private time = 0;

  constructor(readonly cfg: FlowConfig = FLOW_CONFIG) {}

  /** Advance FLOW passive dynamics. speed = horizontal speed px/s. */
  update(dt: number, speed: number, moving: boolean): void {
    this.time += dt;
    this.timeSinceTrick += dt;
    if (!moving || speed < 30) this.idleTime += dt;
    else this.idleTime = 0;
    if (speed >= 55) this.addEnergy(this.cfg.speedGainPerSecond * dt);
    if (this.idleTime > this.cfg.idleGrace) this.addEnergy(-this.cfg.idleDrainPerSecond * dt);
    if (this.timeSinceTrick > this.cfg.comboWindow && this.comboCount > 0) this.endCombo();
  }

  varietyFactor(trick: TrickId, obstacleId?: string): { factor: number; repeated: boolean } {
    const recent = this.history.slice(-this.cfg.historySize);
    const same = recent.filter((h) => h.trick === trick).length;
    let factor = this.cfg.repetitionFactors[Math.min(same, this.cfg.repetitionFactors.length - 1)]!;
    let repeated = same > 0;
    if (obstacleId) {
      const sameObstacle = this.history.some((h) => h.trick === trick && h.obstacleId === obstacleId && this.time - h.time < this.cfg.sameObstacleWindow);
      if (sameObstacle) { factor *= this.cfg.sameObstacleFactor; repeated = true; }
    }
    return { factor, repeated };
  }

  registerTrick(trick: TrickId, quality = 1, obstacleId?: string): TrickResult {
    let { factor, repeated } = this.varietyFactor(trick, obstacleId);
    // spam guard: the same trick 4+ times in the recent window (or the same obstacle 3+ times) scores
    // nothing and drains FLOW instead of filling it
    const recent = this.history.slice(-this.cfg.historySize);
    const sameTrick = recent.filter((h) => h.trick === trick).length;
    const sameObstacle = obstacleId ? this.history.filter((h) => h.obstacleId === obstacleId && this.time - h.time < this.cfg.sameObstacleWindow).length : 0;
    const spam = !FILLER_TRICKS.has(trick) && (sameTrick >= 4 || sameObstacle >= 2);
    if (spam) { factor = 0; repeated = true; this.addEnergy(-0.1); }
    const base = TRICK_SCORES[trick];
    const points = Math.round((base * this.multiplier * factor * quality) / 5) * 5;
    this.history.push({ trick, obstacleId, time: this.time });
    if (this.history.length > 32) this.history.shift();
    this.trickCounts[trick] = (this.trickCounts[trick] ?? 0) + 1;
    const before = this.multiplier;
    this.addEnergy(TRICK_FLOW[trick] * factor * quality);
    if (!FILLER_TRICKS.has(trick)) {
      this.comboCount++;
      this.timeSinceTrick = 0;
    }
    this.score += points;
    this.comboPoints += points;
    this.bestCombo = Math.max(this.bestCombo, this.comboCount);
    this.idleTime = 0;
    return { trick, base, multiplier: before, variety: factor, quality, points, repeated, comboCount: this.comboCount, levelUp: this.multiplier > before };
  }

  registerMistake(severity: 'minor' | 'major', reason: string): MistakeResult {
    let comboBroken = false;
    if (severity === 'minor') {
      // as in the original: a stumble or bad landing empties the FLOW bar and ends the chain
      this.energy = 0;
      comboBroken = this.comboCount > 0;
      this.endCombo();
    } else {
      this.multiplier = Math.max(1, this.multiplier - this.cfg.majorMultiplierLoss);
      this.energy = 0;
      comboBroken = this.comboCount > 0;
      this.endCombo();
    }
    if (reason !== 'fell') this.stumbles++;
    return { severity, reason, comboBroken, multiplier: this.multiplier };
  }

  /** Bonus points not affected by the multiplier (flags, finish bonuses). */
  addBonus(points: number): void { this.score += points; }

  private endCombo(): void {
    this.comboCount = 0;
    this.comboPoints = 0;
  }

  private addEnergy(delta: number): void {
    this.energy += delta;
    while (this.energy >= 1) {
      if (this.multiplier < this.cfg.maxMultiplier) {
        this.multiplier++;
        this.energy = Math.max(this.energy - 1, this.cfg.carryOver);
        this.maxMultiplierReached = Math.max(this.maxMultiplierReached, this.multiplier);
      } else {
        this.energy = 1;
        break;
      }
    }
    while (this.energy < 0) {
      if (this.multiplier > 1) {
        this.multiplier--;
        this.energy += 1;
        this.energy = Math.min(this.energy, 0.7);
      } else {
        this.energy = 0;
        break;
      }
    }
  }
}
