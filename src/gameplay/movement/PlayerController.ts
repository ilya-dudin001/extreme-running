import { DEFAULT_MOVEMENT, type MovementConfig } from '../../config/movement';
import type { Rect, SolidDef } from '../../levels/types';
import type { World } from '../world/World';
import { AIR_STATES, GROUND_STATES, type Intent, type MoveState, type SimEvent, type TrickId, type VisualState } from './types';
import { findObstacleAhead, findWallAhead, planVault, type VaultPlan } from '../interactions/ContextResolver';

interface Script {
  t: number;
  dur: number;
  x0: number; y0: number; x1: number; y1: number;
  peakY: number;
  trick: TrickId;
  obstacleId: string;
  endSpeed: number;
  endsAirborne: boolean;
}
interface Ledge { cx: number; cy: number; id: string }
interface Pole { ax: number; ay: number; phi: number; omega: number; id: string }

export interface ControllerSnapshot {
  x: number; y: number; vx: number; vy: number; facing: 1 | -1; state: MoveState; stateTime: number;
}

const EPS = 0.001;
/** pole_swing orientations in the sprite sheet */
export const POLE_FRAMES = 24;

/**
 * Deterministic kinematic parkour controller. Position is the feet centre.
 * Pure TypeScript: no Phaser, no wall-clock time, no Math.random — the same
 * inputs always produce the same trajectory (required for AI rollouts,
 * ghosts and scripted tests).
 */
export class PlayerController {
  cfg: MovementConfig;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = 1;
  h: number;
  state: MoveState = 'IDLE';
  stateTime = 0;
  grounded = false;
  groundId = '';
  groundOneWay = false;
  events: SimEvent[] = [];
  /** total simulated time */
  time = 0;
  respawnX = 0;
  respawnY = 0;

  private coyote = 0;
  private jumpBuf = 0;
  private downBuf = 0;
  private actionBuf = 0;
  private flipFrontBuf = 0;
  private flipBackBuf = 0;
  private turnBuf = 0;
  private contextBuf = 0;
  private dropThroughId = '';
  private dropThroughT = 0;
  private grabCooldown = 0;
  private poleCooldown = 0;
  private lastPoleId = '';
  private wallRunUsed = false;
  private wallId = '';
  private script: Script | null = null;
  private ledge: Ledge | null = null;
  private pole: Pole | null = null;
  private flipDone = false;
  private landImpact = 0;
  private railId = '';
  private railStartX = 0;
  private railScored = false;
  private rollUnder = false;
  private brutal = false;
  private hold = 0;
  private readonly hits: SolidDef[] = [];

  constructor(readonly world: World, x: number, y: number, cfg: MovementConfig = { ...DEFAULT_MOVEMENT }) {
    this.cfg = cfg;
    this.h = cfg.bodyHeight;
    this.x = x;
    this.y = y;
    this.respawnX = x;
    this.respawnY = y;
    this.grounded = this.checkGround();
  }

  get hw(): number { return this.cfg.bodyWidth / 2; }
  get speed(): number { return Math.abs(this.vx); }
  body(): Rect { return { x: this.x - this.hw, y: this.y - this.h, w: this.cfg.bodyWidth, h: this.h }; }

  snapshot(): ControllerSnapshot {
    return { x: this.x, y: this.y, vx: this.vx, vy: this.vy, facing: this.facing, state: this.state, stateTime: this.stateTime };
  }

  /** Deep copy for AI rollouts (shares the immutable world). */
  clone(): PlayerController {
    const c = Object.create(PlayerController.prototype) as PlayerController;
    Object.assign(c, this);
    c.events = [];
    c.script = this.script ? { ...this.script } : null;
    c.ledge = this.ledge ? { ...this.ledge } : null;
    c.pole = this.pole ? { ...this.pole } : null;
    (c as unknown as { hits: SolidDef[] }).hits = [];
    return c;
  }

  setRespawn(x: number, y: number): void { this.respawnX = x; this.respawnY = y; }

  drainEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  private emit(e: SimEvent): void { this.events.push(e); }
  private trick(trick: TrickId, quality = 1, obstacleId?: string): void {
    this.emit({ kind: 'trick', trick, quality, obstacleId });
  }
  private sfx(id: string): void { this.emit({ kind: 'sfx', id }); }

  private setState(s: MoveState): void {
    if (s === this.state) return;
    this.state = s;
    this.stateTime = 0;
  }

  // -------------------------------------------------------------------------
  // Main step
  // -------------------------------------------------------------------------
  step(dt: number, intent: Intent): void {
    this.time += dt;
    this.stateTime += dt;
    const c = this.cfg;
    if (intent.jump || intent.action) this.jumpBuf = Math.max(intent.jump ? c.jumpBuffer : 0, intent.action ? c.actionBuffer : 0);
    if (intent.action) this.actionBuf = c.actionBuffer;
    if (intent.down) this.downBuf = c.rollBuffer;
    if (intent.flipFront) this.flipFrontBuf = c.actionBuffer;
    if (intent.flipBack) this.flipBackBuf = c.actionBuffer;
    if (intent.turn) this.turnBuf = c.actionBuffer;
    if (intent.context) this.contextBuf = c.actionBuffer;

    switch (this.state) {
      case 'VAULT_LOW': case 'VAULT_HIGH': case 'MONKEY_VAULT':
        this.stepScript(dt); break;
      case 'LEDGE_GRAB': case 'LEDGE_HANG': case 'LEDGE_CLIMB': case 'DROP_DOWN':
        this.stepLedge(dt, intent); break;
      case 'POLE_GRAB': case 'POLE_SWING':
        this.stepPole(dt, intent); break;
      case 'WALL_RUN': case 'WALL_SLIDE':
        this.stepWall(dt, intent); break;
      case 'RESPAWN':
        this.stepRespawn(); break;
      default:
        if (GROUND_STATES.has(this.state)) this.stepGround(dt, intent);
        else this.stepAir(dt, intent);
    }

    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.actionBuf = Math.max(0, this.actionBuf - dt);
    this.downBuf = Math.max(0, this.downBuf - dt);
    this.flipFrontBuf = Math.max(0, this.flipFrontBuf - dt);
    this.flipBackBuf = Math.max(0, this.flipBackBuf - dt);
    this.turnBuf = Math.max(0, this.turnBuf - dt);
    this.contextBuf = Math.max(0, this.contextBuf - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    this.grabCooldown = Math.max(0, this.grabCooldown - dt);
    this.poleCooldown = Math.max(0, this.poleCooldown - dt);
    this.dropThroughT = Math.max(0, this.dropThroughT - dt);

    if (this.state !== 'RESPAWN') {
      const b = this.body();
      if (this.y > this.world.height + 40 || this.world.inKill(b)) {
        this.emit({ kind: 'mistake', severity: 'major', reason: 'fell' });
        this.sfx('splash');
        this.vx = 0; this.vy = 0;
        this.setState('RESPAWN');
      }
    }
  }

  // -------------------------------------------------------------------------
  // Ground
  // -------------------------------------------------------------------------
  private stepGround(dt: number, intent: Intent): void {
    const c = this.cfg;
    const s = this.state;

    // timed ground states
    if (s === 'STUMBLE') {
      this.vx = approach(this.vx, 0, 400 * dt);
      this.physics(dt, false);
      if (this.stateTime >= c.stumbleDuration * (this.brutal ? 1.5 : 1)) this.setState('RECOVERY');
      if (!this.grounded) this.enterAir();
      return;
    }
    if (s === 'RECOVERY') {
      this.vx = approach(this.vx, 0, 400 * dt);
      this.physics(dt, false);
      if (this.stateTime >= c.recoveryDuration) this.setState('IDLE');
      if (!this.grounded) this.enterAir();
      return;
    }
    if (s === 'LAND_HARD') {
      // late roll rescue
      if (this.downBuf > 0 && this.stateTime < 0.08 && this.landImpact < c.brutalLandingSpeed) {
        this.downBuf = 0;
        this.startRoll(true);
        return;
      }
      this.vx = approach(this.vx, 0, 600 * dt);
      this.physics(dt, false);
      if (this.stateTime >= 0.45) this.setState(this.speed > 20 ? 'RUN' : 'IDLE');
      return;
    }
    if (s === 'ROLL') {
      this.stepRoll(dt);
      return;
    }
    if (s === 'TURN') {
      this.vx = approach(this.vx, 0, c.skidDecel * dt);
      this.physics(dt, false);
      if (this.stateTime >= c.turnDuration || this.speed < 5) {
        this.facing = (this.facing === 1 ? -1 : 1);
        this.vx = this.facing * Math.min(60, c.runSpeed);
        this.setState('START_RUN');
      }
      if (!this.grounded) this.enterAir();
      return;
    }
    if (s === 'WALL_CONTACT') {
      this.vx = 0;
      this.physics(dt, false);
      if (this.jumpBuf > 0 || this.contextBuf > 0) {
        // forgiving late wall run: momentum from the run-in is remembered briefly
        if (this.stateTime < 0.25 && this.lastHitSpeed >= c.wallRunMinSpeed && !this.wallRunUsed) {
          const w = findWallAhead(this.world, this, 3);
          if (w && w.topY < this.y - 50) { this.jumpBuf = 0; this.contextBuf = 0; this.startWallRun(w.solid.id, this.lastHitSpeed * 0.9); return; }
        }
        if (this.jumpBuf > 0) { this.jumpBuf = 0; this.actionBuf = 0; this.doJump(); return; }
      }
      if ((intent.dir === -this.facing && intent.dir !== 0) || this.turnBuf > 0) {
        this.turnBuf = 0;
        this.facing = this.facing === 1 ? -1 : 1;
        this.setState('START_RUN');
        return;
      }
      if (this.stateTime > 0.15 && this.wallAhead(4) === null) this.setState('IDLE');
      return;
    }

    // direction & turning
    const dir = intent.dir;
    if (this.turnBuf > 0) {
      this.turnBuf = 0;
      if (this.speed > 60) { this.setState('TURN'); return; }
      this.facing = this.facing === 1 ? -1 : 1;
    }
    if (dir !== 0 && dir !== this.facing) {
      if (this.speed > 60 && Math.sign(this.vx) === this.facing) { this.setState('TURN'); return; }
      this.facing = dir;
    }

    // contextual actions (buffered)
    if (this.jumpBuf > 0) {
      const used = this.groundAction(true);
      if (used) return;
    } else if (this.contextBuf > 0) {
      if (this.groundAction(false)) { this.contextBuf = 0; return; }
    }
    if (this.downBuf > 0) {
      this.downBuf = 0;
      if (this.groundOneWay) {
        this.dropThroughId = this.groundId;
        this.dropThroughT = 0.3;
        this.grounded = false;
        this.y += 1;
        this.enterAir();
        return;
      }
      if (this.tryEdgeDrop()) return;
      this.startRoll(false);
      return;
    }

    // horizontal speed
    const onRail = this.isRail();
    let target = 0;
    if (dir !== 0) target = dir * (intent.sprint ? c.sprintSpeed : c.runSpeed);
    if (onRail) target = Math.sign(target) * Math.min(Math.abs(target), c.railMaxSpeed);
    const accel = Math.abs(this.vx) >= c.runSpeed - 1 && Math.abs(target) > Math.abs(this.vx) ? c.sprintAccel : c.groundAccel;
    if (target === 0) this.vx = approach(this.vx, 0, c.groundDecel * dt);
    else if (Math.abs(this.vx) > Math.abs(target) && Math.sign(this.vx) === Math.sign(target)) this.vx = approach(this.vx, target, c.groundDecel * 0.6 * dt);
    else this.vx = approach(this.vx, target, accel * dt);

    const hit = this.physics(dt, true);
    if (!this.grounded) {
      this.coyote = c.coyoteTime;
      this.enterAir();
      return;
    }
    if (hit) {
      if (this.handleRunInto(hit)) return;
    }

    // rail tracking
    if (onRail) {
      if (this.railId !== this.groundId) { this.railId = this.groundId; this.railStartX = this.x; this.railScored = false; }
      if (!this.railScored && Math.abs(this.x - this.railStartX) > 40) {
        this.railScored = true;
        this.trick('rail', 1, this.railId);
      }
    } else this.railId = '';

    // pick locomotion state
    const sp = this.speed;
    let next: MoveState;
    if (onRail && sp > 5) next = 'RAIL_BALANCE';
    else if (sp < 4 && dir === 0) next = 'IDLE';
    else if (dir === 0) next = 'DECELERATE';
    else if (sp > 150) next = 'SPRINT';
    else if (sp < c.runSpeed * 0.7 && (this.state === 'IDLE' || this.state === 'START_RUN')) next = 'START_RUN';
    else next = 'RUN';
    if (this.state === 'LAND_SOFT' && this.stateTime < 0.16) next = 'LAND_SOFT';
    if (this.state === 'SPRINT' && sp > 140 && next === 'RUN') next = 'SPRINT';
    this.setState(next);
  }

  private isRail(): boolean {
    if (!this.grounded || !this.groundOneWay) return false;
    const o = this.world.oneWayById(this.groundId);
    return !!o && o.kind === 'rail';
  }

  /** Jump-button on the ground: vault / wall run / jump. Returns true if consumed. */
  private groundAction(allowJump: boolean): boolean {
    const c = this.cfg;
    const obs = findObstacleAhead(this.world, this, c.vaultReach + this.speed * 0.06);
    if (obs) {
      const plan = planVault(this.world, this, obs);
      if (plan) {
        this.jumpBuf = 0; this.actionBuf = 0;
        this.startVault(plan);
        return true;
      }
    }
    const wall = findWallAhead(this.world, this, c.wallReach);
    if (wall && this.speed >= c.wallRunMinSpeed && !this.wallRunUsed && wall.topY < this.y - 50) {
      this.jumpBuf = 0; this.actionBuf = 0;
      this.x = this.facing === 1 ? wall.faceX - this.hw - EPS : wall.faceX + this.hw + EPS;
      this.startWallRun(wall.solid.id, this.speed);
      return true;
    }
    if (allowJump && (this.grounded || this.coyote > 0)) {
      this.jumpBuf = 0; this.actionBuf = 0;
      this.doJump();
      return true;
    }
    return false;
  }

  private startWallRun(wallId: string, speed: number): void {
    const c = this.cfg;
    this.wallId = wallId;
    this.wallRunUsed = true;
    this.vy = -c.wallRunVelocity * Math.min(1.15, 0.75 + speed / 500);
    this.vx = 0;
    this.grounded = false;
    this.setState('WALL_RUN');
    this.trick('wall_run', 1, wallId);
    this.sfx('wallrun');
  }

  private doJump(): void {
    this.vy = this.cfg.jumpVelocity;
    this.grounded = false;
    this.coyote = 0;
    this.flipDone = false;
    this.setState('JUMP_START');
    this.trick('jump', 1);
    this.sfx('jump');
  }

  private startRoll(landing: boolean): void {
    this.h = this.cfg.rollHeight;
    this.vx = this.facing * Math.max(this.speed, 110);
    this.rollUnder = false;
    this.rollStartX = this.x;
    this.landedRoll = landing;
    this.setState('ROLL');
    this.sfx('roll');
    if (landing) {
      this.trick('landing_roll', this.landImpact > 600 ? 1.3 : 1.1);
    }
  }

  private stepRoll(dt: number): void {
    const c = this.cfg;
    this.vx = this.facing * Math.max(90, this.speed - 40 * dt);
    this.physics(dt, true);
    if (!this.grounded) {
      this.standUp(true);
      this.enterAir();
      return;
    }
    const standRect = { x: this.x - this.hw, y: this.y - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight - this.h };
    const blocked = !this.world.isFree(standRect);
    if (blocked) this.rollUnder = true;
    if (this.stateTime >= c.rollDuration && !blocked) {
      const moved = Math.abs(this.x - this.rollStartX) >= 24;
      if (this.rollUnder && moved) this.trick('roll', 1.3);
      else if (!this.landedRoll && moved) this.trick('roll', 1);
      this.standUp(false);
      this.setState(this.speed > 150 ? 'SPRINT' : 'RUN');
    }
  }

  private landedRoll = false;
  private rollStartX = 0;

  private standUp(force: boolean): void {
    const c = this.cfg;
    if (force || this.world.isFree({ x: this.x - this.hw, y: this.y - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight })) this.h = c.bodyHeight;
    this.landedRoll = false;
  }

  /** Ran into something while grounded. */
  private handleRunInto(hit: SolidDef): boolean {
    const c = this.cfg;
    const height = this.y - hit.y;
    const impactSpeed = this.lastHitSpeed;
    const overhang = hit.y + hit.h < this.y - 2;
    if ((height <= c.highVaultMax + 0.5 || overhang) && impactSpeed >= c.stumbleSpeed) {
      this.stumble(overhang ? 'hit_head' : 'tripped', false);
      return true;
    }
    if (height > c.highVaultMax && !overhang) {
      if (impactSpeed > 160) this.emit({ kind: 'mistake', severity: 'minor', reason: 'wall_slam' });
      this.setState('WALL_CONTACT');
      this.sfx('bump');
      return true;
    }
    return false;
  }

  stumble(reason: string, brutal: boolean): void {
    this.brutal = brutal;
    this.vx = -this.facing * 40;
    this.flipDone = false;
    this.h = this.cfg.bodyHeight;
    if (!this.world.isFree(this.body())) this.h = this.cfg.rollHeight;
    this.setState('STUMBLE');
    this.emit({ kind: 'mistake', severity: brutal || reason === 'bad_flip' ? 'major' : 'minor', reason });
    this.sfx('stumble');
  }

  private tryEdgeDrop(): boolean {
    // standing at the edge of a solid roof, facing outward: lower down into a hang
    if (this.groundOneWay) return false;
    const ground = this.world.solids.find((s) => s.id === this.groundId);
    if (!ground || ground.ledges === false) return false;
    const edgeX = this.facing === 1 ? ground.x + ground.w : ground.x;
    const front = this.x + this.facing * this.hw;
    if (Math.abs(edgeX - front) > 18) return false;
    // below must be open (a real drop)
    const below = this.world.groundBelow(edgeX + this.facing * 8 - this.hw, edgeX + this.facing * 8 + this.hw, this.y + 1, 48);
    if (below) return false;
    const hangFacing = (this.facing === 1 ? -1 : 1) as 1 | -1;
    const hx = edgeX - hangFacing * (this.hw + 1);
    const hy = ground.y + this.cfg.ledgeHangDrop;
    if (!this.world.isFree({ x: hx - this.hw, y: hy - this.cfg.bodyHeight, w: this.cfg.bodyWidth, h: this.cfg.bodyHeight })) return false;
    this.ledge = { cx: edgeX, cy: ground.y, id: ground.id };
    this.facing = hangFacing;
    this.x = hx;
    this.y = hy;
    this.vx = 0; this.vy = 0;
    this.grounded = false;
    this.setState('DROP_DOWN');
    this.sfx('grab');
    return true;
  }

  // -------------------------------------------------------------------------
  // Air
  // -------------------------------------------------------------------------
  private enterAir(): void {
    if (!AIR_STATES.has(this.state)) {
      this.setState(this.vy < 0 ? 'AIRBORNE' : 'FALL');
    }
  }

  private stepAir(dt: number, intent: Intent): void {
    const c = this.cfg;
    // coyote jump
    if (this.jumpBuf > 0 && this.coyote > 0 && this.state === 'FALL') {
      this.jumpBuf = 0;
      this.doJump();
    }
    // touching a wall + jump = wall jump (takes priority over flips)
    if ((this.jumpBuf > 0 || this.flipFrontBuf > 0) && this.state !== 'FRONT_FLIP' && this.state !== 'BACK_FLIP') {
      const w = findWallAhead(this.world, this, 3);
      if (w) { this.jumpBuf = 0; this.flipFrontBuf = 0; this.wallJump(w.solid.id); return; }
    }
    // flips
    const canFlip = (this.state === 'AIRBORNE' || this.state === 'JUMP_START' || this.state === 'FALL' || this.state === 'WALL_JUMP' || this.state === 'POLE_RELEASE')
      && this.vy < 160 && this.clearanceBelow() > 26;
    if (canFlip && (this.flipFrontBuf > 0 || this.flipBackBuf > 0)) {
      const back = this.flipBackBuf > 0;
      this.flipFrontBuf = 0; this.flipBackBuf = 0; this.jumpBuf = 0; this.actionBuf = 0;
      this.flipDone = false;
      if (back) this.vx *= 0.85;
      this.vy = Math.min(this.vy, -60);
      this.setState(back ? 'BACK_FLIP' : 'FRONT_FLIP');
      this.sfx('flip');
    }

    // air control
    let dir = intent.dir;
    if (this.state === 'FRONT_FLIP' || this.state === 'BACK_FLIP') dir = 0;
    if (dir !== 0) {
      const target = dir * Math.max(c.runSpeed, Math.abs(this.vx));
      this.vx = approach(this.vx, target, c.groundAccel * c.airControl * dt);
      if (this.state !== 'WALL_JUMP' || this.stateTime > 0.15) this.facing = dir;
    }
    // gravity
    const g = c.gravity * (this.vy > 0 ? c.fallGravityScale : 1);
    this.vy = Math.min(c.maxFallSpeed, this.vy + g * dt);

    const preVy = this.vy;
    const hit = this.physics(dt, false);
    if (this.grounded) { this.land(preVy); return; }

    // timed air states
    if (this.state === 'FRONT_FLIP' || this.state === 'BACK_FLIP') {
      const dur = this.state === 'FRONT_FLIP' ? c.flipDuration : c.backFlipDuration;
      if (this.stateTime >= dur) {
        this.flipDone = true;
        this.trick(this.state === 'FRONT_FLIP' ? 'front_flip' : 'back_flip', 1);
        this.setState(this.vy < 0 ? 'AIRBORNE' : 'FALL');
      }
      return;
    }
    if (this.state === 'JUMP_START' && this.stateTime > 0.14) this.setState('AIRBORNE');
    if (this.state === 'WALL_JUMP' && this.stateTime > 0.25) this.setState('AIRBORNE');
    if (this.state === 'POLE_RELEASE' && this.stateTime > 0.2) this.setState('AIRBORNE');
    if (this.state === 'AIRBORNE' && this.vy > 40) this.setState('FALL');

    // automatic grabs
    if (!intent.downHeld && this.tryLedgeGrab()) return;
    if (!intent.downHeld && this.tryPoleGrab()) return;

    // pressing into a wall while airborne → wall contact/slide
    if (hit && dir === Math.sign(hit.x + hit.w / 2 - this.x) && this.y - hit.y > 20 && this.vy > -80) {
      this.wallId = hit.id;
      this.setState('WALL_SLIDE');
      this.sfx('bump');
    }
  }

  private land(impact: number): void {
    const c = this.cfg;
    this.wallRunUsed = false;
    this.wallJumps = 0;
    this.landImpact = impact;
    this.emit({ kind: 'land', impact });
    this.vy = 0;
    const flipping = this.state === 'FRONT_FLIP' || this.state === 'BACK_FLIP';
    if (flipping) {
      this.stumble('bad_flip', false);
      return;
    }
    if (impact >= c.brutalLandingSpeed) {
      this.stumble('brutal_landing', true);
      return;
    }
    if (impact >= c.hardLandingSpeed) {
      if (this.downBuf > 0) {
        this.downBuf = 0;
        this.startRoll(true);
        if (this.flipDone) this.trick('perfect_landing', 1.2);
        this.flipDone = false;
        return;
      }
      this.flipDone = false;
      this.emit({ kind: 'mistake', severity: 'minor', reason: 'hard_landing' });
      this.sfx('land_hard');
      this.setState('LAND_HARD');
      return;
    }
    if (this.flipDone) this.trick('perfect_landing', impact < 250 ? 1.2 : 1);
    this.flipDone = false;
    this.sfx('land');
    if (this.downBuf > 0 && this.speed > 40) {
      this.downBuf = 0;
      this.startRoll(false);
      return;
    }
    this.setState('LAND_SOFT');
  }

  private clearanceBelow(): number {
    const g = this.world.groundBelow(this.x - this.hw, this.x + this.hw, this.y, 60);
    return g ? g.y - this.y : 999;
  }

  /** wall jumps since last touching the ground (anti-farming: max 3, only 2 score) */
  private wallJumps = 0;

  private wallJump(wallId: string): void {
    const c = this.cfg;
    if (this.wallJumps >= 3) {
      // too many in a row: you just slide off
      this.grabCooldown = 0.2;
      this.setState('FALL');
      return;
    }
    this.wallJumps++;
    this.facing = this.facing === 1 ? -1 : 1;
    this.vx = this.facing * c.wallJumpVx;
    this.vy = c.wallJumpVy;
    this.flipDone = false;
    this.grabCooldown = 0.15;
    this.setState('WALL_JUMP');
    if (this.wallJumps <= 2) this.trick('wall_jump', this.wallJumps === 1 ? 1 : 0.6, wallId);
    this.sfx('walljump');
  }

  // -------------------------------------------------------------------------
  // Walls
  // -------------------------------------------------------------------------
  private stepWall(dt: number, intent: Intent): void {
    const c = this.cfg;
    const touching = findWallAhead(this.world, this, 2);
    if (this.state === 'WALL_RUN') {
      this.vy += c.gravity * c.wallRunGravityScale * dt;
      this.vx = this.facing * 20;
      const hit = this.physics(dt, false);
      void hit;
      if (this.grounded) { this.land(this.vy); return; }
      if (this.tryLedgeGrab()) return;
      if (this.jumpBuf > 0 && this.stateTime > 0.08) { this.jumpBuf = 0; this.wallJump(this.wallId); return; }
      if (!touching) { this.setState('FALL'); return; }
      if (this.stateTime >= c.wallRunDuration || this.vy >= 0) this.setState('WALL_SLIDE');
      return;
    }
    // WALL_SLIDE
    this.vy = Math.min(c.wallSlideMaxSpeed, this.vy + c.gravity * dt);
    this.vx = this.facing * 10;
    this.physics(dt, false);
    if (this.grounded) { this.land(this.vy); return; }
    if (this.tryLedgeGrab()) return;
    if (this.jumpBuf > 0) { this.jumpBuf = 0; this.wallJump(touching?.solid.id ?? this.wallId); return; }
    if (!touching || this.downBuf > 0 || (intent.dir !== 0 && intent.dir !== this.facing)) {
      this.downBuf = 0;
      this.grabCooldown = 0.2;
      this.vx = -this.facing * 30;
      this.setState('FALL');
    }
  }

  // -------------------------------------------------------------------------
  // Ledges
  // -------------------------------------------------------------------------
  private tryLedgeGrab(): boolean {
    if (this.grabCooldown > 0) return false;
    const c = this.cfg;
    if (this.vy < -60 && this.state !== 'WALL_RUN') return false;
    const handY = this.y - c.bodyHeight - 4;
    const front = this.x + this.facing * this.hw;
    const probe = { x: Math.min(front, front + this.facing * 6) - 1, y: handY - 6, w: 8, h: 24 };
    const cands = this.world.querySolids(probe, this.hits);
    for (const s of cands) {
      if (s.ledges === false || s.kind === 'prop' || s.kind === 'ground') continue;
      const cx = this.facing === 1 ? s.x : s.x + s.w;
      const cy = s.y;
      if (this.facing === 1 ? (front < cx - 6 || front > cx + 2) : (front > cx + 6 || front < cx - 2)) continue;
      if (cy < handY - 6 || cy > handY + 16) continue;
      // top must be open (a real ledge, not a wall that continues)
      const topFree = this.world.isFree({ x: this.facing === 1 ? cx : cx - 12, y: cy - 20, w: 12, h: 19.5 });
      if (!topFree) continue;
      const hx = cx - this.facing * (this.hw + 1);
      const hy = cy + c.ledgeHangDrop;
      if (!this.world.isFree({ x: hx - this.hw, y: hy - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight })) continue;
      this.ledge = { cx, cy, id: s.id };
      this.x = hx; this.y = hy; this.vx = 0; this.vy = 0;
      this.h = c.bodyHeight;
      this.flipDone = false;
      this.setState('LEDGE_GRAB');
      this.sfx('grab');
      return true;
    }
    return false;
  }

  private stepLedge(dt: number, intent: Intent): void {
    const c = this.cfg;
    const L = this.ledge;
    if (!L) { this.setState('FALL'); return; }
    if (this.state === 'DROP_DOWN') {
      if (this.stateTime >= 0.2) { this.setState('LEDGE_HANG'); this.trick('drop', 0.6); }
      return;
    }
    if (this.state === 'LEDGE_GRAB') {
      if (this.stateTime >= 0.15) this.setState('LEDGE_HANG');
      return;
    }
    if (this.state === 'LEDGE_HANG') {
      if (intent.forwardHeld) this.hold += dt; else this.hold = 0;
      if (this.jumpBuf > 0 || intent.upHeld || this.hold > 0.12) {
        this.jumpBuf = 0; this.hold = 0;
        const topFree = this.world.isFree({ x: L.cx + this.facing * 8 - this.hw, y: L.cy - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight - 0.5 });
        if (topFree) { this.setState('LEDGE_CLIMB'); this.sfx('climb'); return; }
      }
      if (this.downBuf > 0) {
        this.downBuf = 0;
        this.releaseLedge(0);
        return;
      }
      if (this.turnBuf > 0 || (intent.dir !== 0 && intent.dir !== this.facing && this.stateTime > 0.1)) {
        this.turnBuf = 0;
        this.wallJump(L.id);
        this.ledge = null;
        return;
      }
      return;
    }
    if (this.state === 'LEDGE_CLIMB') {
      if (this.stateTime >= c.ledgeClimbDuration) {
        this.x = L.cx + this.facing * 8;
        this.y = L.cy;
        this.vy = 0;
        this.vx = this.facing * (intent.dir === this.facing ? 80 : 0);
        this.ledge = null;
        this.grounded = this.checkGround();
        this.trick('ledge_climb', 1, L.id);
        this.setState(this.vx !== 0 ? 'START_RUN' : 'IDLE');
      }
    }
  }

  private releaseLedge(vx: number): void {
    this.ledge = null;
    this.grabCooldown = 0.35;
    this.vx = vx;
    this.vy = 0;
    this.setState('FALL');
  }

  // -------------------------------------------------------------------------
  // Poles
  // -------------------------------------------------------------------------
  private tryPoleGrab(): boolean {
    if (this.poleCooldown > 0) return false;
    const handX = this.x + this.facing * 2;
    const handY = this.y - this.cfg.bodyHeight - 4;
    for (const p of this.world.poles) {
      if (handX < p.x - 3 || handX > p.x + p.w + 3) continue;
      if (Math.abs(handY - p.y) > 9) continue;
      if (p.id === this.lastPoleId && this.poleCooldown > -0.4) { /* allow regrab after cooldown */ }
      const ax = Math.max(p.x, Math.min(p.x + p.w, handX));
      const ay = p.y;
      const r = this.cfg.poleRadius;
      const comX = this.x, comY = this.y - this.cfg.bodyHeight / 2;
      const phi = Math.atan2(comX - ax, Math.max(1, comY - ay));
      const omega = (this.vx * Math.cos(phi) - this.vy * Math.sin(phi)) / r;
      this.pole = { ax, ay, phi, omega, id: p.id };
      this.lastPoleId = p.id;
      this.vx = 0; this.vy = 0;
      this.flipDone = false;
      this.setState('POLE_GRAB');
      this.sfx('pole');
      return true;
    }
    return false;
  }

  private stepPole(dt: number, intent: Intent): void {
    const P = this.pole;
    const c = this.cfg;
    if (!P) { this.setState('FALL'); return; }
    const r = c.poleRadius;
    let alpha = -(c.gravity / r) * Math.sin(P.phi) - c.poleDamping * P.omega;
    const pumpDir = intent.dir !== 0 ? intent.dir : 0;
    if (pumpDir !== 0 && Math.sign(P.omega) === pumpDir && Math.abs(P.phi) < 1.4) alpha += c.polePump * pumpDir;
    const prevPhi = P.phi, prevOmega = P.omega;
    P.omega = Math.max(-10, Math.min(10, P.omega + alpha * dt));
    P.phi += P.omega * dt;
    if (P.phi > Math.PI) P.phi -= 2 * Math.PI;
    if (P.phi < -Math.PI) P.phi += 2 * Math.PI;
    // place body
    const comX = P.ax + r * Math.sin(P.phi);
    const comY = P.ay + r * Math.cos(P.phi);
    const nx = comX, ny = comY + c.bodyHeight / 2;
    if (!this.world.isFree({ x: nx - this.hw, y: ny - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight })) {
      P.phi = prevPhi;
      P.omega = -prevOmega * 0.3;
    } else {
      this.x = nx; this.y = ny;
    }
    if (this.state === 'POLE_GRAB' && this.stateTime > 0.08) this.setState('POLE_SWING');
    const canRelease = this.stateTime > 0.18 || this.state === 'POLE_SWING';
    if (canRelease && this.jumpBuf > 0) {
      this.jumpBuf = 0;
      const tangent = r * Math.abs(P.omega);
      const forward = Math.sign(P.omega) === this.facing && P.phi * this.facing > -0.35;
      if (forward) {
        // arcade launch: a forward release converts swing energy into a reliable leap
        this.vx = this.facing * Math.max(150, Math.min(235, tangent * c.poleReleaseBoost));
        this.vy = -Math.max(220, Math.min(330, 170 + tangent * 0.7));
      } else {
        this.vx = r * P.omega * Math.cos(P.phi);
        this.vy = Math.min(-r * P.omega * Math.sin(P.phi), -60);
      }
      if (Math.abs(this.vx) > 20) this.facing = this.vx > 0 ? 1 : -1;
      const quality = forward ? Math.min(1.5, 0.7 + tangent / 200) : 0.6;
      this.pole = null;
      this.poleCooldown = 0.35;
      this.setState('POLE_RELEASE');
      this.trick('pole_swing', quality, P.id);
      this.sfx('jump');
      return;
    }
    if (this.downBuf > 0) {
      this.downBuf = 0;
      this.vx = r * P.omega * Math.cos(P.phi) * 0.5;
      this.vy = 0;
      this.pole = null;
      this.poleCooldown = 0.4;
      this.setState('FALL');
    }
  }

  // -------------------------------------------------------------------------
  // Vaults (scripted displacement)
  // -------------------------------------------------------------------------
  private startVault(plan: VaultPlan): void {
    const sp = Math.max(this.speed, 100);
    const dist = Math.abs(plan.x1 - this.x);
    let dur = Math.max(0.4, Math.min(0.78, (dist / sp) * 1.15));
    if (plan.trick === 'monkey_vault') dur *= 1.1;
    this.script = {
      t: 0, dur, x0: this.x, y0: this.y, x1: plan.x1, y1: plan.y1, peakY: plan.peakY,
      trick: plan.trick, obstacleId: plan.obstacle.id, endSpeed: sp * this.cfg.vaultMomentum, endsAirborne: plan.endsAirborne,
    };
    this.grounded = false;
    this.setState(plan.trick === 'vault_low' ? 'VAULT_LOW' : plan.trick === 'vault_high' ? 'VAULT_HIGH' : 'MONKEY_VAULT');
    this.sfx('vault');
  }

  private stepScript(dt: number): void {
    const S = this.script;
    if (!S) { this.setState('FALL'); return; }
    S.t += dt;
    const u = Math.min(1, S.t / S.dur);
    // eased horizontal travel: slight push-off and soft touchdown instead of a constant slide
    const ux = u + 0.12 * Math.sin(Math.PI * u) * (1 - u);
    this.x = S.x0 + (S.x1 - S.x0) * Math.min(1, ux);
    const base = S.y0 + (S.y1 - S.y0) * u;
    const mid = S.y0 + (S.y1 - S.y0) * 0.5;
    const arc = Math.max(0, mid - S.peakY);
    this.y = base - arc * Math.sin(Math.PI * u);
    if (u >= 1) {
      this.script = null;
      this.vx = this.facing * S.endSpeed;
      this.vy = 0;
      this.trick(S.trick, quality(S), S.obstacleId);
      this.grounded = this.checkGround();
      if (this.grounded && !S.endsAirborne) this.setState(this.speed > 150 ? 'SPRINT' : 'RUN');
      else this.setState('FALL');
    }
  }

  // -------------------------------------------------------------------------
  private stepRespawn(): void {
    if (this.stateTime >= this.cfg.respawnDelay) {
      this.x = this.respawnX; this.y = this.respawnY;
      this.vx = 0; this.vy = 0;
      this.h = this.cfg.bodyHeight;
      this.ledge = null; this.pole = null; this.script = null;
      this.grounded = this.checkGround();
      this.emit({ kind: 'respawn' });
      this.setState('IDLE');
    }
  }

  // -------------------------------------------------------------------------
  // Collision
  // -------------------------------------------------------------------------
  private lastHitSpeed = 0;

  /** Integrates velocity with substeps; returns the solid hit horizontally (if any). */
  private physics(dt: number, allowStepUp: boolean): SolidDef | null {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(this.vx), Math.abs(this.vy)) * dt / 3));
    let hitX: SolidDef | null = null;
    const wasGrounded = this.grounded;
    this.grounded = false;
    const sdt = dt / n;
    for (let i = 0; i < n; i++) {
      const hx = this.moveX(this.vx * sdt, allowStepUp && wasGrounded);
      if (hx) hitX = hx;
      this.moveY((this.vy === 0 && wasGrounded ? 1 : this.vy * sdt));
    }
    if (!this.grounded && this.vy >= 0) this.grounded = this.checkGround();
    if (this.grounded && this.vy > 0) this.vy = 0;
    return hitX;
  }

  private moveX(dx: number, allowStepUp: boolean): SolidDef | null {
    if (dx === 0) return null;
    this.x += dx;
    const b = this.body();
    const hits = this.world.querySolids(b, this.hits);
    if (!hits.length) return null;
    // step-up for small ledges (stairs, curbs)
    if (allowStepUp) {
      let top = Infinity;
      for (const s of hits) top = Math.min(top, s.y);
      const rise = this.y - top;
      if (rise > 0 && rise <= 4.5 && this.world.isFree({ x: b.x, y: top - this.h, w: b.w, h: this.h - 0.01 })) {
        this.y = top;
        return null;
      }
    }
    let hit: SolidDef = hits[0]!;
    if (dx > 0) {
      let edge = Infinity;
      for (const s of hits) if (s.x < edge) { edge = s.x; hit = s; }
      this.x = edge - this.hw - EPS;
    } else {
      let edge = -Infinity;
      for (const s of hits) if (s.x + s.w > edge) { edge = s.x + s.w; hit = s; }
      this.x = edge + this.hw + EPS;
    }
    this.lastHitSpeed = Math.abs(this.vx);
    this.vx = 0;
    return hit;
  }

  private moveY(dy: number): void {
    if (dy === 0) return;
    const prevBottom = this.y;
    this.y += dy;
    const b = this.body();
    const hits = this.world.querySolids(b, this.hits);
    if (hits.length) {
      if (dy > 0) {
        let top = Infinity;
        let id = '';
        for (const s of hits) if (s.y < top) { top = s.y; id = s.id; }
        this.y = top;
        this.grounded = true;
        this.groundId = id;
        this.groundOneWay = false;
      } else {
        let bottom = -Infinity;
        for (const s of hits) bottom = Math.max(bottom, s.y + s.h);
        this.y = bottom + this.h + EPS;
        if (this.vy < 0) { this.vy = 0; this.sfx('bump'); }
      }
      return;
    }
    if (dy > 0) {
      for (const o of this.world.oneWaysNear(b.x, b.x + b.w, this.y)) {
        if (o.id === this.dropThroughId && this.dropThroughT > 0) continue;
        if (b.x < o.x + o.w && b.x + b.w > o.x && prevBottom <= o.y + EPS && this.y >= o.y) {
          this.y = o.y;
          this.grounded = true;
          this.groundId = o.id;
          this.groundOneWay = true;
          return;
        }
      }
    }
  }

  private checkGround(): boolean {
    const g = this.world.groundBelow(this.x - this.hw + 0.01, this.x + this.hw - 0.01, this.y - 0.01, 1.2);
    if (!g) return false;
    if (g.oneWay && g.id === this.dropThroughId && this.dropThroughT > 0) return false;
    if (Math.abs(g.y - this.y) > 1.2) return false;
    this.y = g.y;
    this.groundId = g.id;
    this.groundOneWay = g.oneWay;
    return true;
  }

  private wallAhead(dist: number) {
    return findWallAhead(this.world, this, dist);
  }

  // -------------------------------------------------------------------------
  // Context prompt (UI hint: which button does something useful right now)
  // -------------------------------------------------------------------------
  prompt(): 'up' | 'down' | 'trick' | null {
    const c = this.cfg;
    if (this.state === 'LEDGE_HANG') return 'up';
    if (this.state === 'WALL_SLIDE') return 'up';
    if (this.state === 'POLE_SWING' && this.pole) {
      const ph = this.pole.phi * this.facing, om = this.pole.omega * this.facing;
      return ph > 0.35 && om > 0 ? 'up' : null;
    }
    if (GROUND_STATES.has(this.state) && this.grounded && this.state !== 'ROLL' && this.state !== 'STUMBLE') {
      const obs = findObstacleAhead(this.world, this, c.vaultReach + this.speed * 0.06);
      if (obs && planVault(this.world, this, obs)) return 'up';
      const wall = findWallAhead(this.world, this, c.wallReach + 6);
      if (wall && this.speed >= c.wallRunMinSpeed && !this.wallRunUsed && wall.topY < this.y - 50) return 'up';
      return null;
    }
    if (this.state === 'FALL' || this.state === 'AIRBORNE') {
      if (this.vy > c.hardLandingSpeed * 0.8) {
        const g = this.world.groundBelow(this.x - this.hw, this.x + this.hw, this.y, this.vy * 0.3 + 6);
        if (g) return 'down';
      }
      if (this.vy < 120 && this.clearanceBelow() > 60) return 'trick';
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Visual mapping
  // -------------------------------------------------------------------------
  visual(): VisualState {
    const c = this.cfg;
    const v: VisualState = { anim: 'idle', progress: null, speedScale: 1, facing: this.facing, anchorX: this.x, anchorY: this.y, anchored: false };
    const prog = (d: number) => Math.min(0.999, this.stateTime / d);
    switch (this.state) {
      case 'IDLE': v.anim = 'idle'; break;
      case 'START_RUN': v.anim = 'start_run'; v.progress = prog(0.2); break;
      case 'RUN': v.anim = 'run'; v.speedScale = Math.max(0.55, this.speed / c.runSpeed); break;
      case 'SPRINT': v.anim = 'sprint'; v.speedScale = Math.max(0.8, this.speed / c.sprintSpeed); break;
      case 'RAIL_BALANCE': v.anim = 'rail_balance'; v.speedScale = Math.max(0.5, this.speed / 100); break;
      case 'DECELERATE': v.anim = 'decelerate'; v.progress = prog(0.25); break;
      case 'TURN': v.anim = 'turn'; v.progress = prog(c.turnDuration); break;
      case 'JUMP_START': v.anim = 'jump_start'; v.progress = prog(0.14); break;
      case 'AIRBORNE': case 'POLE_RELEASE': v.anim = 'airborne'; break;
      case 'FALL': v.anim = 'fall'; break;
      case 'LAND_SOFT': v.anim = 'land_soft'; v.progress = prog(0.2); break;
      case 'LAND_HARD': v.anim = 'land_hard'; v.progress = prog(0.45); break;
      case 'ROLL': v.anim = 'roll'; v.progress = prog(c.rollDuration); break;
      case 'VAULT_LOW': case 'VAULT_HIGH': case 'MONKEY_VAULT':
        v.anim = this.state === 'VAULT_LOW' ? 'vault_low' : this.state === 'VAULT_HIGH' ? 'vault_high' : 'monkey_vault';
        v.progress = this.script ? Math.min(0.999, this.script.t / this.script.dur) : 0.999;
        break;
      case 'FRONT_FLIP': v.anim = 'front_flip'; v.progress = prog(c.flipDuration); break;
      case 'BACK_FLIP': v.anim = 'back_flip'; v.progress = prog(c.backFlipDuration); break;
      case 'WALL_CONTACT': v.anim = 'wall_contact'; v.progress = prog(0.15); break;
      case 'WALL_SLIDE': v.anim = 'wall_slide'; break;
      case 'WALL_RUN': v.anim = 'wall_run'; break;
      case 'WALL_JUMP': v.anim = 'wall_jump'; v.progress = prog(0.25); break;
      case 'LEDGE_GRAB': case 'LEDGE_HANG': case 'LEDGE_CLIMB': case 'DROP_DOWN':
        v.anim = this.state === 'LEDGE_GRAB' || this.state === 'DROP_DOWN' ? 'ledge_grab' : this.state === 'LEDGE_HANG' ? 'ledge_hang' : 'ledge_climb';
        if (this.state === 'LEDGE_CLIMB') v.progress = prog(c.ledgeClimbDuration);
        if (this.state === 'LEDGE_GRAB' || this.state === 'DROP_DOWN') v.progress = prog(0.15);
        if (this.ledge) { v.anchored = true; v.anchorX = this.ledge.cx; v.anchorY = this.ledge.cy; }
        break;
      case 'POLE_GRAB': case 'POLE_SWING':
        v.anim = 'pole_swing';
        if (this.pole) {
          v.anchored = true; v.anchorX = this.pole.ax; v.anchorY = this.pole.ay;
          const rel = this.pole.phi * this.facing;
          const idx = ((Math.round(rel / ((2 * Math.PI) / POLE_FRAMES)) % POLE_FRAMES) + POLE_FRAMES) % POLE_FRAMES;
          v.progress = (idx + 0.5) / POLE_FRAMES;
        }
        break;
      case 'STUMBLE': v.anim = 'stumble'; v.progress = prog(c.stumbleDuration * (this.brutal ? 1.5 : 1)); break;
      case 'RECOVERY': v.anim = 'recovery'; v.progress = prog(c.recoveryDuration); break;
      case 'RESPAWN': v.anim = 'fall'; break;
    }
    return v;
  }
}

function approach(v: number, target: number, delta: number): number {
  if (v < target) return Math.min(target, v + delta);
  return Math.max(target, v - delta);
}

function quality(s: Script): number {
  // faster entry = cleaner execution
  return Math.max(0.8, Math.min(1.3, s.endSpeed / 108));
}
