/**
 * Movement states. The set follows the reference measurements of the
 * original (see references/FINDINGS.md): constant automatic running, a
 * crouched jump take-off, contextual direction keys, automatic wall/ledge
 * behaviour, tiger vaults, wall jumps/flips, vertical pole tricks.
 */
export const MOVE_STATES = [
  'IDLE', 'START_RUN', 'RUN', 'DECELERATE', 'TURN',
  'JUMP_START', 'AIRBORNE', 'FALL', 'LAND_SOFT', 'LAND_HARD', 'GET_UP', 'ROLL',
  'TIGER_START', 'TIGER_DIVE', 'DIVE_ROLL', 'DASH_VAULT',
  'MONKEY_VAULT', 'SPIDER_VAULT', 'MONKEY_TO_FLIP',
  'FRONT_FLIP', 'BACK_FLIP',
  'WALL_CONTACT', 'WALL_SLIDE', 'WALL_CLIMB', 'CLIMB_OVER', 'WALL_JUMP', 'WALL_FLIP', 'WALL_KICK',
  'LEDGE_GRAB', 'LEDGE_HANG', 'LEDGE_CLIMB', 'LEDGE_DROP',
  'POLE_SLIDE', 'POLE_SPIN',
  'RAIL_BALANCE', 'STUMBLE', 'CRASH', 'RECOVERY', 'RESPAWN',
] as const;
export type MoveState = (typeof MOVE_STATES)[number];

export const GROUND_STATES: ReadonlySet<MoveState> = new Set<MoveState>([
  'IDLE', 'START_RUN', 'RUN', 'DECELERATE', 'TURN', 'LAND_SOFT', 'LAND_HARD', 'GET_UP',
  'ROLL', 'TIGER_START', 'DIVE_ROLL', 'RAIL_BALANCE', 'STUMBLE', 'RECOVERY', 'WALL_CONTACT',
]);
/** Ballistic states (gravity, collisions, landing rules). */
export const AIR_STATES: ReadonlySet<MoveState> = new Set<MoveState>([
  'AIRBORNE', 'FALL', 'FRONT_FLIP', 'BACK_FLIP', 'WALL_JUMP', 'WALL_FLIP', 'WALL_KICK',
  'TIGER_DIVE', 'DASH_VAULT', 'MONKEY_VAULT', 'SPIDER_VAULT', 'MONKEY_TO_FLIP', 'POLE_SPIN', 'CRASH',
]);

/**
 * Abstract per-step intent produced by an input mapper or the AI.
 * fwd / back are RELATIVE to the runner's facing (as in the original).
 */
export interface Intent {
  /** run direction (-1, 0, 1). Classic: always the facing once the run starts. */
  dir: -1 | 0 | 1;
  /** edge-triggered presses */
  up: boolean;
  down: boolean;
  fwd: boolean;
  back: boolean;
  /** held */
  upHeld: boolean;
  downHeld: boolean;
}

export function emptyIntent(): Intent {
  return { dir: 0, up: false, down: false, fwd: false, back: false, upHeld: false, downHeld: false };
}

export type TrickId =
  | 'jump' | 'roll' | 'landing_roll' | 'tiger_vault' | 'dash_vault'
  | 'monkey_vault' | 'spider_vault' | 'monkey_to_flip'
  | 'front_flip' | 'back_flip' | 'double_flip'
  | 'fast_turn' | 'wall_jump' | 'wall_flip' | 'wall_climb' | 'ledge_climb'
  | 'pole_slide' | 'pole_jump' | 'pole_spin' | 'rail';

export type SimEvent =
  | { kind: 'trick'; trick: TrickId; obstacleId?: string; quality: number }
  | { kind: 'mistake'; severity: 'minor' | 'major'; reason: string }
  | { kind: 'sfx'; id: string }
  | { kind: 'land'; impact: number }
  | { kind: 'respawn' };

export interface VisualState {
  anim: string;
  /** 0..1 progress when the animation is driven by the simulation */
  progress: number | null;
  /** fps multiplier for looping animations (velocity-synced running) */
  speedScale: number;
  facing: 1 | -1;
  /** anchor point (world px) where the sprite origin must be placed */
  anchorX: number;
  anchorY: number;
  anchored: boolean;
}
