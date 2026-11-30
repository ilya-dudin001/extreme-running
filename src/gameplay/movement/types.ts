export const MOVE_STATES = [
  'IDLE', 'START_RUN', 'RUN', 'SPRINT', 'DECELERATE', 'TURN',
  'JUMP_START', 'AIRBORNE', 'FALL', 'LAND_SOFT', 'LAND_HARD', 'ROLL',
  'VAULT_LOW', 'VAULT_HIGH', 'MONKEY_VAULT', 'FRONT_FLIP', 'BACK_FLIP',
  'WALL_CONTACT', 'WALL_SLIDE', 'WALL_RUN', 'WALL_JUMP',
  'LEDGE_GRAB', 'LEDGE_HANG', 'LEDGE_CLIMB',
  'POLE_GRAB', 'POLE_SWING', 'POLE_RELEASE',
  'RAIL_BALANCE', 'DROP_DOWN', 'STUMBLE', 'RECOVERY', 'RESPAWN',
] as const;
export type MoveState = (typeof MOVE_STATES)[number];

export const GROUND_STATES: ReadonlySet<MoveState> = new Set<MoveState>([
  'IDLE', 'START_RUN', 'RUN', 'SPRINT', 'DECELERATE', 'TURN', 'LAND_SOFT', 'LAND_HARD',
  'ROLL', 'RAIL_BALANCE', 'STUMBLE', 'RECOVERY', 'WALL_CONTACT',
]);
export const AIR_STATES: ReadonlySet<MoveState> = new Set<MoveState>([
  'JUMP_START', 'AIRBORNE', 'FALL', 'FRONT_FLIP', 'BACK_FLIP', 'WALL_JUMP', 'POLE_RELEASE',
]);

/** High-level intent produced by an input mapper (Classic / Modern) or the AI. */
export interface Intent {
  /** desired horizontal direction (-1, 0, 1) */
  dir: -1 | 0 | 1;
  sprint: boolean;
  /** edge-triggered presses */
  jump: boolean;
  down: boolean;
  action: boolean;
  flipFront: boolean;
  flipBack: boolean;
  /** request to turn around (Classic back-press) */
  turn: boolean;
  /** contextual-only action: vault / wall run if available, never a plain jump */
  context: boolean;
  /** holding toward the facing direction (ledge auto-climb) */
  forwardHeld: boolean;
  /** held states */
  upHeld: boolean;
  downHeld: boolean;
}

export function emptyIntent(): Intent {
  return { dir: 0, sprint: false, jump: false, down: false, action: false, flipFront: false, flipBack: false, turn: false, context: false, forwardHeld: false, upHeld: false, downHeld: false };
}

export type TrickId =
  | 'jump' | 'roll' | 'landing_roll' | 'vault_low' | 'vault_high' | 'monkey_vault'
  | 'wall_run' | 'wall_jump' | 'ledge_climb' | 'front_flip' | 'back_flip'
  | 'pole_swing' | 'perfect_landing' | 'rail' | 'drop';

export type SimEvent =
  | { kind: 'trick'; trick: TrickId; obstacleId?: string; quality: number }
  | { kind: 'mistake'; severity: 'minor' | 'major'; reason: string }
  | { kind: 'sfx'; id: string }
  | { kind: 'land'; impact: number }
  | { kind: 'respawn' };

export interface VisualState {
  anim: string;
  /** 0..1 progress when the animation is driven by the simulation (scripted moves, pole angle) */
  progress: number | null;
  /** fps multiplier for looping animations (velocity-synced running) */
  speedScale: number;
  facing: 1 | -1;
  /** anchor point (world px) where the sprite origin must be placed */
  anchorX: number;
  anchorY: number;
  anchored: boolean;
}
