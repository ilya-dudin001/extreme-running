/**
 * Movement tuning, fitted to frame-by-frame measurements of the original game
 * (references/measurements.json, FreeJ2ME capture at 30 Hz) and converted to
 * the remake's scale: original runner 55 px tall, remake runner 37 px tall
 * → factor 0.673 on every distance / speed / acceleration.
 * Units: remake pixels and seconds. The debug overlay edits a live copy.
 */
export interface MovementConfig {
  /** constant automatic run speed (original 90 px/s) */
  runSpeed: number;
  /** acceleration to run speed (original reaches it in ~0.6–0.8 s) */
  runAccel: number;
  /** braking when a Modern player releases the direction */
  stopDecel: number;
  /** delay between UP and take-off (crouch), original 0.18 s */
  jumpDelay: number;
  /** take-off speed: apex ≈ 22 px (original 33) */
  jumpVelocity: number;
  /** gravity while rising (fast rise, ~0.35 s to apex) */
  gravityUp: number;
  /** gravity while falling (slow float, original ≈ 200 → 135) */
  gravityDown: number;
  maxFallSpeed: number;
  /** automatic little hop when running off a roof edge (original 13 px) */
  edgeHopVelocity: number;
  bodyWidth: number;
  bodyHeight: number;
  rollHeight: number;
  /** impact speed above which a landing without DOWN is a hard landing (≈ 55 px drop) */
  hardLandingSpeed: number;
  /** a fall this hard is a crash even with DOWN */
  brutalLandingSpeed: number;
  hardLandingTime: number;
  getUpTime: number;
  getUpSpeed: number;
  softLandingTime: number;
  rollDelay: number;
  rollDuration: number;
  rollSpeedFactor: number;
  tigerDelay: number;
  tigerVelocityX: number;
  tigerVelocityY: number;
  tigerGravity: number;
  diveRollDuration: number;
  /** flips: FWD/BACK must come during the take-off crouch or this soon after take-off */
  flipWindow: number;
  /** boosted take-off of an in-window flip (apex ≈ 31 px, original 46) */
  flipJumpVelocity: number;
  flipDuration: number;
  lateFlipDuration: number;
  backFlipDuration: number;
  /** ground turn (BACK): skid and face the other way, then accelerate */
  turnDuration: number;
  /** stop at a wall before the automatic turn */
  wallBumpTime: number;
  /** BACK this close before a wall arms the fast turn */
  fastTurnRange: number;
  wallKickVelocityX: number;
  wallKickVelocityY: number;
  /** air contact with a wall: window for BACK/FWD (buffer before + time at the wall) */
  wallTrickWindow: number;
  wallJumpVelocityX: number;
  wallJumpVelocityY: number;
  wallFlipVelocityY: number;
  /** top of the wall this far above the feet at contact → climbs over by itself */
  climbOverReach: number;
  /** … this far → grabs the ledge and hangs */
  grabReach: number;
  /** each UP at the wall (max 3) lets him climb this much higher */
  wallClimbStep: number;
  wallSlideSpeed: number;
  climbOverDuration: number;
  ledgeHangDrop: number;
  ledgeClimbDuration: number;
  ledgeDropTime: number;
  ledgePushVelocityX: number;
  ledgePushVelocityY: number;
  dashRange: number;
  dashVelocityX: number;
  dashVelocityY: number;
  monkeyReach: number;
  poleSlideSpeed: number;
  poleLaunchVelocityX: number;
  poleLaunchVelocityY: number;
  poleSpinTime: number;
  railMaxSpeed: number;
  stumbleDuration: number;
  crashDuration: number;
  recoveryDuration: number;
  respawnDelay: number;
  /** input buffers */
  upBuffer: number;
  downBuffer: number;
  trickBuffer: number;
}

const K = 37 / 55; // original → remake scale

export const DEFAULT_MOVEMENT: Readonly<MovementConfig> = Object.freeze({
  runSpeed: 61,
  runAccel: 95,
  stopDecel: 160,
  jumpDelay: 0.18,
  jumpVelocity: 125,
  gravityUp: 355,
  gravityDown: 128,
  maxFallSpeed: 300,
  edgeHopVelocity: 80,
  bodyWidth: 10,
  bodyHeight: 30,
  rollHeight: 14,
  hardLandingSpeed: 118,
  brutalLandingSpeed: 250,
  hardLandingTime: 0.5,
  getUpTime: 0.55,
  getUpSpeed: 22,
  softLandingTime: 0.25,
  rollDelay: 0.12,
  rollDuration: 0.47,
  rollSpeedFactor: 0.72,
  tigerDelay: 0.3,
  tigerVelocityX: 74,
  tigerVelocityY: 169,
  tigerGravity: 650,
  diveRollDuration: 0.35,
  flipWindow: 0.1,
  flipJumpVelocity: 148,
  flipDuration: 0.5,
  lateFlipDuration: 0.9,
  backFlipDuration: 1.15,
  turnDuration: 0.35,
  wallBumpTime: 0.55,
  fastTurnRange: 46,
  wallKickVelocityX: 50,
  wallKickVelocityY: 88,
  wallTrickWindow: 0.22,
  wallJumpVelocityX: 36,
  wallJumpVelocityY: 173,
  wallFlipVelocityY: 185,
  climbOverReach: 28,
  grabReach: 42,
  wallClimbStep: 15,
  wallSlideSpeed: 55,
  climbOverDuration: 0.9,
  ledgeHangDrop: 33,
  ledgeClimbDuration: 1.0,
  ledgeDropTime: 0.4,
  ledgePushVelocityX: Math.round(62 * K),
  ledgePushVelocityY: 133,
  dashRange: 16,
  dashVelocityX: 86,
  dashVelocityY: 70,
  monkeyReach: 14,
  poleSlideSpeed: 70,
  poleLaunchVelocityX: 72,
  poleLaunchVelocityY: 150,
  poleSpinTime: 0.35,
  railMaxSpeed: 55,
  stumbleDuration: 0.55,
  crashDuration: 0.9,
  recoveryDuration: 0.45,
  respawnDelay: 1.0,
  upBuffer: 0.12,
  downBuffer: 0.12,
  trickBuffer: 0.12,
});

/** Fixed simulation step (seconds). Rendering interpolates independently. */
export const SIM_DT = 1 / 120;
