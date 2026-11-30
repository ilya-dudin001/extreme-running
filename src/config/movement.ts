/**
 * Centralised movement tuning. These are original design values tuned by
 * playtesting — NOT constants extracted from the reference game.
 * Units: pixels, seconds. The debug overlay can mutate a live copy.
 */
export interface MovementConfig {
  walkSpeed: number;
  runSpeed: number;
  sprintSpeed: number;
  groundAccel: number;
  sprintAccel: number;
  groundDecel: number;
  skidDecel: number;
  gravity: number;
  fallGravityScale: number;
  maxFallSpeed: number;
  jumpVelocity: number;
  airControl: number;
  coyoteTime: number;
  jumpBuffer: number;
  actionBuffer: number;
  rollBuffer: number;
  bodyWidth: number;
  bodyHeight: number;
  rollHeight: number;
  hardLandingSpeed: number;
  brutalLandingSpeed: number;
  vaultReach: number;
  lowVaultMax: number;
  highVaultMax: number;
  monkeyMinWidth: number;
  vaultMomentum: number;
  wallRunMinSpeed: number;
  wallRunVelocity: number;
  wallRunGravityScale: number;
  wallRunDuration: number;
  wallReach: number;
  wallSlideMaxSpeed: number;
  wallJumpVx: number;
  wallJumpVy: number;
  ledgeHangDrop: number;
  ledgeClimbDuration: number;
  poleRadius: number;
  poleDamping: number;
  polePump: number;
  poleReleaseBoost: number;
  flipDuration: number;
  backFlipDuration: number;
  rollDuration: number;
  stumbleDuration: number;
  recoveryDuration: number;
  turnDuration: number;
  railMaxSpeed: number;
  stumbleSpeed: number;
  respawnDelay: number;
}

export const DEFAULT_MOVEMENT: Readonly<MovementConfig> = Object.freeze({
  walkSpeed: 65,
  runSpeed: 125,
  sprintSpeed: 190,
  groundAccel: 650,
  sprintAccel: 260,
  groundDecel: 500,
  skidDecel: 900,
  gravity: 900,
  fallGravityScale: 1.1,
  maxFallSpeed: 900,
  jumpVelocity: -300,
  airControl: 0.35,
  coyoteTime: 0.09,
  jumpBuffer: 0.11,
  actionBuffer: 0.12,
  rollBuffer: 0.2,
  bodyWidth: 10,
  bodyHeight: 30,
  rollHeight: 14,
  hardLandingSpeed: 430,
  brutalLandingSpeed: 780,
  vaultReach: 26,
  lowVaultMax: 14,
  highVaultMax: 28,
  monkeyMinWidth: 26,
  vaultMomentum: 0.95,
  wallRunMinSpeed: 95,
  wallRunVelocity: 300,
  wallRunGravityScale: 0.45,
  wallRunDuration: 0.4,
  wallReach: 18,
  wallSlideMaxSpeed: 75,
  wallJumpVx: 165,
  wallJumpVy: -290,
  ledgeHangDrop: 36,
  ledgeClimbDuration: 0.6,
  poleRadius: 20,
  poleDamping: 0.25,
  polePump: 5,
  poleReleaseBoost: 1.2,
  flipDuration: 0.42,
  backFlipDuration: 0.46,
  rollDuration: 0.45,
  stumbleDuration: 0.55,
  recoveryDuration: 0.3,
  turnDuration: 0.22,
  railMaxSpeed: 110,
  stumbleSpeed: 100,
  respawnDelay: 0.8,
});

/** Fixed simulation step (seconds). Rendering interpolates independently. */
export const SIM_DT = 1 / 120;
