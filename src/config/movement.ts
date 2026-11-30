/**
 * Centralised movement tuning. Paced for smooth, readable, slightly unhurried arcade motion
 * (v0.2 "flow" pass: lower top speed, softer acceleration, floatier arcs, longer trick timings).
 * These are original design values tuned by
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
  walkSpeed: 55,
  runSpeed: 108,
  sprintSpeed: 165,
  groundAccel: 420,
  sprintAccel: 200,
  groundDecel: 420,
  skidDecel: 600,
  gravity: 780,
  fallGravityScale: 1.05,
  maxFallSpeed: 820,
  jumpVelocity: -285,
  airControl: 0.3,
  coyoteTime: 0.12,
  jumpBuffer: 0.16,
  actionBuffer: 0.18,
  rollBuffer: 0.28,
  bodyWidth: 10,
  bodyHeight: 30,
  rollHeight: 14,
  hardLandingSpeed: 390,
  brutalLandingSpeed: 700,
  vaultReach: 34,
  lowVaultMax: 14,
  highVaultMax: 28,
  monkeyMinWidth: 26,
  vaultMomentum: 0.95,
  wallRunMinSpeed: 85,
  wallRunVelocity: 280,
  wallRunGravityScale: 0.45,
  wallRunDuration: 0.45,
  wallReach: 18,
  wallSlideMaxSpeed: 65,
  wallJumpVx: 150,
  wallJumpVy: -280,
  ledgeHangDrop: 36,
  ledgeClimbDuration: 0.8,
  poleRadius: 20,
  poleDamping: 0.25,
  polePump: 5,
  poleReleaseBoost: 1.2,
  flipDuration: 0.5,
  backFlipDuration: 0.55,
  rollDuration: 0.6,
  stumbleDuration: 0.7,
  recoveryDuration: 0.35,
  turnDuration: 0.3,
  railMaxSpeed: 95,
  stumbleSpeed: 95,
  respawnDelay: 1.0,
});

/** Fixed simulation step (seconds). Rendering interpolates independently. */
export const SIM_DT = 1 / 120;
