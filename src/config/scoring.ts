import type { TrickId } from '../gameplay/movement/types';

/** Base trick values (original design values, configurable). */
export const TRICK_SCORES: Record<TrickId, number> = {
  jump: 0,
  roll: 20,
  landing_roll: 40,
  tiger_vault: 100,
  dash_vault: 80,
  monkey_vault: 200,
  spider_vault: 250,
  monkey_to_flip: 300,
  front_flip: 100,
  back_flip: 200,
  double_flip: 250,
  fast_turn: 50,
  wall_jump: 50,
  wall_flip: 250,
  wall_climb: 40,
  ledge_climb: 30,
  pole_slide: 40,
  pole_jump: 150,
  pole_spin: 150,
  rail: 60,
};

/** FLOW energy gained per trick (fraction of one multiplier level). */
export const TRICK_FLOW: Record<TrickId, number> = {
  jump: 0,
  roll: 0.1,
  landing_roll: 0.15,
  tiger_vault: 0.3,
  dash_vault: 0.25,
  monkey_vault: 0.45,
  spider_vault: 0.5,
  monkey_to_flip: 0.55,
  front_flip: 0.3,
  back_flip: 0.45,
  double_flip: 0.5,
  fast_turn: 0.2,
  wall_jump: 0.25,
  wall_flip: 0.55,
  wall_climb: 0.15,
  ledge_climb: 0.1,
  pole_slide: 0.15,
  pole_jump: 0.4,
  pole_spin: 0.4,
  rail: 0.2,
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
  speedGainPerSecond: 0.02,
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
export const FILLER_TRICKS: ReadonlySet<TrickId> = new Set<TrickId>(['jump']);
