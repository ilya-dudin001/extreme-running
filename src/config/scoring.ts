import type { TrickId } from '../gameplay/movement/types';

/** Base trick values (original design values, configurable). */
export const TRICK_SCORES: Record<TrickId, number> = {
  jump: 25,
  roll: 50,
  landing_roll: 90,
  vault_low: 100,
  vault_high: 140,
  monkey_vault: 180,
  wall_run: 120,
  wall_jump: 150,
  ledge_climb: 120,
  front_flip: 180,
  back_flip: 200,
  pole_swing: 220,
  perfect_landing: 75,
  rail: 80,
  drop: 40,
};

/** FLOW energy gained per trick (fraction of one multiplier level). */
export const TRICK_FLOW: Record<TrickId, number> = {
  jump: 0.04,
  roll: 0.15,
  landing_roll: 0.3,
  vault_low: 0.3,
  vault_high: 0.35,
  monkey_vault: 0.45,
  wall_run: 0.3,
  wall_jump: 0.35,
  ledge_climb: 0.25,
  front_flip: 0.45,
  back_flip: 0.5,
  pole_swing: 0.5,
  perfect_landing: 0.25,
  rail: 0.25,
  drop: 0.1,
};

export interface FlowConfig {
  maxMultiplier: number;
  idleGrace: number;
  idleDrainPerSecond: number;
  speedGainPerSecond: number;
  comboWindow: number;
  minorPenalty: number;
  majorMultiplierLoss: number;
  repetitionFactors: number[];
  historySize: number;
  sameObstacleWindow: number;
  sameObstacleFactor: number;
  /** energy kept after levelling up */
  carryOver: number;
}

export const FLOW_CONFIG: FlowConfig = {
  maxMultiplier: 8,
  idleGrace: 1.5,
  idleDrainPerSecond: 0.45,
  speedGainPerSecond: 0.05,
  comboWindow: 3.5,
  minorPenalty: 0.6,
  majorMultiplierLoss: 2,
  repetitionFactors: [1, 0.75, 0.5, 0.3, 0.2],
  historySize: 6,
  sameObstacleWindow: 8,
  sameObstacleFactor: 0.25,
  carryOver: 0.15,
};

/** Tricks too basic to count as "variety" in a combo chain. */
export const FILLER_TRICKS: ReadonlySet<TrickId> = new Set<TrickId>(['jump', 'drop']);
