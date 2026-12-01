import { DEFAULT_MOVEMENT, type MovementConfig } from '../../config/movement';
import type { PoleDef, Rect, SolidDef } from '../../levels/types';
import type { World } from '../world/World';
import { AIR_STATES, GROUND_STATES, type Intent, type MoveState, type SimEvent, type TrickId, type VisualState } from './types';
import { LOW_OBSTACLE_MAX, edgeAhead, findObstacleAhead, findObstacleBelow, findPole, findWallAhead } from '../interactions/ContextResolver';

interface Ledge { cx: number; cy: number; id: string }
interface WallRef { faceX: number; topY: number; id: string }
interface Climb { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; id: string; award: boolean }

export interface ControllerSnapshot {
  x: number; y: number; vx: number; vy: number; facing: 1 | -1; state: MoveState; stateTime: number;
}

export type Prompt = 'up' | 'down' | 'fwd' | 'back' | null;

const EPS = 0.001;
const FLIP_STATES: ReadonlySet<MoveState> = new Set<MoveState>(['FRONT_FLIP', 'BACK_FLIP', 'MONKEY_TO_FLIP']);

/**
 * Deterministic kinematic parkour controller modelled on frame measurements of
 * the original game (references/FINDINGS.md):
 *  * constant automatic run, slow ease-in, no air steering;
 *  * UP = crouched jump (take-off after 0.18 s), a quick low rise and a slow float down;
 *  * DOWN = roll / soft landing (any time in the air) / dash vault at an edge / drop from a ledge;
 *  * FORWARD = tiger vault on the ground, front flip early in a jump, wall flip at a wall;
 *  * BACK = turn / fast turn before a wall / back flip / wall jump / push off a ledge;
 *  * automatic: edge hop, stop-and-turn at walls, climbing over walls met high, ledge grab when met low.
 * Pure TypeScript, no randomness, no wall-clock time (AI rollouts, ghosts and tests replay it exactly).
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
  time = 0;
  respawnX = 0;
  respawnY = 0;
  /** seconds since the feet left the ground (flip window) */
  airTime = 0;

  private upBuf = 0;
  private downBuf = 0;
  private fwdBuf = 0;
  private backBuf = 0;
  private softArmed = false;
  private flipPending: 'front' | 'back' | null = null;
  private flipDur = 0;
  private flipsDone = 0;
  private fromJump = false;
  private fromTiger = false;
  private wallUps = 0;
  private wall: WallRef | null = null;
  private ledge: Ledge | null = null;
  private climb: Climb | null = null;
  private pole: PoleDef | null = null;
  private poleCooldown = 0;
  private poleDir: 1 | -1 = 1;
  private fastTurnArmed = false;
  private turnOnLand = false;
  /** visual only: the current TURN started at a wall (front-view turn) / the last landing was a DOWN landing */
  private wallTurn = false;
  private softLanding = false;
  private dropThroughId = '';
  private dropThroughT = 0;
  private rollStartX = 0;
  private railId = '';
  private railStartX = 0;
  private railScored = false;
  private brutal = false;
  private lastHitSpeed = 0;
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

  clone(): PlayerController {
    const c = Object.create(PlayerController.prototype) as PlayerController;
    Object.assign(c, this);
    c.events = [];
    c.wall = this.wall ? { ...this.wall } : null;
    c.ledge = this.ledge ? { ...this.ledge } : null;
    c.climb = this.climb ? { ...this.climb } : null;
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
  private trick(trick: TrickId, quality = 1, obstacleId?: string): void { this.emit({ kind: 'trick', trick, quality, obstacleId }); }
  private sfx(id: string): void { this.emit({ kind: 'sfx', id }); }
  private mistake(severity: 'minor' | 'major', reason: string): void { this.emit({ kind: 'mistake', severity, reason }); }

  private setState(s: MoveState): void {
    if (s === this.state) return;
    this.state = s;
    if (s === 'TURN') this.wallTurn = false;
    this.stateTime = 0;
  }

  private flipFacing(): void { this.facing = this.facing === 1 ? -1 : 1; }

  // =========================================================================
  // Main step
  // =========================================================================
  step(dt: number, intent: Intent): void {
    const c = this.cfg;
    this.time += dt;
    this.stateTime += dt;
    if (intent.up) this.upBuf = c.upBuffer;
    if (intent.down) { this.downBuf = c.downBuffer; if (!this.grounded) this.softArmed = true; }
    if (intent.fwd) this.fwdBuf = c.trickBuffer;
    if (intent.back) this.backBuf = c.trickBuffer;

    const s = this.state;
    if (s === 'RESPAWN') this.stepRespawn();
    else if (s === 'JUMP_START') this.stepJumpStart(dt, intent);
    else if (s === 'LEDGE_GRAB' || s === 'LEDGE_HANG' || s === 'LEDGE_CLIMB' || s === 'LEDGE_DROP') this.stepLedge(dt);
    else if (s === 'WALL_SLIDE' || s === 'WALL_CLIMB') this.stepWall(dt);
    else if (s === 'CLIMB_OVER') this.stepClimbOver(dt);
    else if (s === 'POLE_SLIDE') this.stepPoleSlide(dt);
    else if (s === 'POLE_SPIN' && this.pole) this.stepPoleSpin();
    else if (GROUND_STATES.has(s)) this.stepGround(dt, intent);
    else this.stepAir(dt);

    this.upBuf = Math.max(0, this.upBuf - dt);
    this.downBuf = Math.max(0, this.downBuf - dt);
    this.fwdBuf = Math.max(0, this.fwdBuf - dt);
    this.backBuf = Math.max(0, this.backBuf - dt);
    this.poleCooldown = Math.max(0, this.poleCooldown - dt);
    this.dropThroughT = Math.max(0, this.dropThroughT - dt);
    if (!this.grounded) this.airTime += dt;

    if (this.state !== 'RESPAWN' && (this.y > this.world.height + 40 || this.world.inKill(this.body()))) {
      this.mistake('major', 'fell');
      this.sfx('splash');
      this.vx = 0; this.vy = 0;
      this.setState('RESPAWN');
    }
  }

  // =========================================================================
  // Ground
  // =========================================================================
  private stepGround(dt: number, intent: Intent): void {
    const c = this.cfg;
    const s = this.state;

    if (s === 'STUMBLE' || s === 'RECOVERY') {
      this.vx = approach(this.vx, 0, 160 * dt);
      this.physics(dt, true);
      const dur = s === 'STUMBLE' ? c.stumbleDuration * (this.brutal ? 1.6 : 1) : c.recoveryDuration;
      if (this.stateTime >= dur) this.setState(s === 'STUMBLE' ? 'RECOVERY' : 'START_RUN');
      if (!this.grounded) this.leaveGround(false);
      return;
    }
    if (s === 'LAND_HARD') {
      this.vx = approach(this.vx, 0, 400 * dt);
      this.physics(dt, true);
      if (this.stateTime >= c.hardLandingTime) this.setState('GET_UP');
      return;
    }
    if (s === 'GET_UP') {
      this.vx = this.facing * c.getUpSpeed;
      this.physics(dt, true);
      if (this.stateTime >= c.getUpTime) this.setState('START_RUN');
      if (!this.grounded) this.leaveGround(false);
      return;
    }
    if (s === 'WALL_CONTACT') {
      this.vx = 0;
      if (this.upBuf > 0) {
        // standing at a wall: jump up it (UP presses in the air climb on)
        this.upBuf = 0;
        this.vx = this.facing * 12;
        this.vy = -c.jumpVelocity;
        this.grounded = false;
        this.airTime = 0;
        this.setState('AIRBORNE');
        this.sfx('jump');
        return;
      }
      this.physics(dt, false);
      if (this.stateTime >= c.wallBumpTime) { this.setState('TURN'); this.wallTurn = true; }
      return;
    }
    if (s === 'TURN') {
      this.vx = approach(this.vx, 0, (c.runSpeed / Math.max(0.05, c.turnDuration * 0.6)) * dt);
      this.physics(dt, true);
      if (this.stateTime >= c.turnDuration) {
        this.flipFacing();
        this.vx = 0;
        this.setState('START_RUN');
      }
      if (!this.grounded) this.leaveGround(false);
      return;
    }
    if (s === 'ROLL') { this.stepRoll(dt); return; }
    if (s === 'TIGER_START') {
      this.vx = approach(this.vx, this.facing * c.runSpeed, c.runAccel * dt);
      this.physics(dt, true);
      if (!this.grounded) { this.leaveGround(true); return; }
      if (this.stateTime >= c.tigerDelay) this.launchTiger();
      return;
    }
    if (s === 'DIVE_ROLL') {
      this.vx = this.facing * Math.max(c.runSpeed, c.tigerVelocityX - (c.tigerVelocityX - c.runSpeed) * (this.stateTime / c.diveRollDuration));
      this.h = c.rollHeight;
      const hit = this.physics(dt, true);
      if (!this.grounded) { this.standUp(true); this.leaveGround(false); return; }
      if (hit) { this.standUp(true); this.runInto(hit); return; }
      if (this.stateTime >= c.diveRollDuration && this.canStand()) { this.standUp(false); this.setState('RUN'); }
      return;
    }
    if (this.turnOnLand) { this.turnOnLand = false; this.setState('TURN'); return; }

    // ---------------- free running ----------------
    if (this.fastTurnArmed && !findWallAhead(this.world, this, c.fastTurnRange + 12)) this.fastTurnArmed = false;
    // turning
    if (this.backBuf > 0) {
      this.backBuf = 0;
      const wall = findWallAhead(this.world, this, c.fastTurnRange);
      if (wall && wall.distance > 2 && this.speed > 20) {
        this.fastTurnArmed = true;
      } else if (this.speed > 8) { this.setState('TURN'); return; }
      else this.flipFacing();
    }
    let dir = intent.dir;
    if (dir !== 0 && dir !== this.facing) {
      if (this.speed > 8) { this.setState('TURN'); return; }
      this.flipFacing();
    }
    if (this.fastTurnArmed && dir === 0) dir = this.facing;

    // contextual actions
    if (this.upBuf > 0) { this.upBuf = 0; this.startJump(); return; }
    if (this.fwdBuf > 0) { this.fwdBuf = 0; this.setState('TIGER_START'); this.sfx('vault'); return; }
    if (this.downBuf > 0) {
      this.downBuf = 0;
      if (this.groundOneWay) {
        this.dropThroughId = this.groundId;
        this.dropThroughT = 0.3;
        this.grounded = false;
        this.y += 1;
        this.leaveGround(false);
        return;
      }
      if (this.speed > 20 && edgeAhead(this.world, this, c.dashRange)) { this.launchDash(); return; }
      this.startRoll();
      return;
    }

    // speed
    const onRail = this.isRail();
    let target = dir * c.runSpeed;
    if (onRail) target = Math.sign(target) * Math.min(Math.abs(target), c.railMaxSpeed);
    if (target === 0) this.vx = approach(this.vx, 0, c.stopDecel * dt);
    else this.vx = approach(this.vx, target, c.runAccel * dt);

    const hit = this.physics(dt, true);
    if (!this.grounded) { this.leaveGround(false); return; }
    if (hit && this.runInto(hit)) return;

    if (onRail) {
      if (this.railId !== this.groundId) { this.railId = this.groundId; this.railStartX = this.x; this.railScored = false; }
      if (!this.railScored && Math.abs(this.x - this.railStartX) > 30) { this.railScored = true; this.trick('rail', 1, this.railId); }
    } else this.railId = '';

    const sp = this.speed;
    let next: MoveState;
    if (onRail && sp > 3) next = 'RAIL_BALANCE';
    else if (sp < 3 && dir === 0) next = 'IDLE';
    else if (dir === 0) next = 'DECELERATE';
    else if (sp < c.runSpeed * 0.75) next = 'START_RUN';
    else next = 'RUN';
    if (this.state === 'LAND_SOFT' && this.stateTime < c.softLandingTime) next = 'LAND_SOFT';
    this.setState(next);
  }

  private isRail(): boolean {
    if (!this.grounded || !this.groundOneWay) return false;
    const o = this.world.oneWayById(this.groundId);
    return !!o && o.kind === 'rail';
  }

  /** Ran into something while on the ground. Returns true if the state changed. */
  private runInto(hit: SolidDef): boolean {
    const height = this.y - hit.y;
    const overhang = hit.y + hit.h < this.y - 2;
    if (overhang || (height <= LOW_OBSTACLE_MAX + 0.5 && hit.vault)) {
      if (this.lastHitSpeed > 25) { this.stumble(overhang ? 'hit_head' : 'tripped', false); return true; }
      if (!overhang) {
        // walking into a waist-high obstacle: clamber over it (slow, no points)
        const W: WallRef = { faceX: this.facing === 1 ? hit.x : hit.x + hit.w, topY: hit.y, id: hit.id };
        if (this.roomOnTop(W)) { this.startClimbOver(W, false); return true; }
      }
      return false;
    }
    // a wall: fast turn (armed by BACK just before) or the automatic stop-and-turn
    if (this.fastTurnArmed) {
      this.fastTurnArmed = false;
      this.flipFacing();
      this.vx = this.facing * this.cfg.wallKickVelocityX;
      this.vy = -this.cfg.wallKickVelocityY;
      this.grounded = false;
      this.airTime = 0;
      this.setState('WALL_KICK');
      this.trick('fast_turn', 1, hit.id);
      this.sfx('walljump');
      return true;
    }
    this.setState('WALL_CONTACT');
    this.sfx('bump');
    return true;
  }

  stumble(reason: string, brutal: boolean, silent = false): void {
    this.brutal = brutal;
    this.vx = -this.facing * 25;
    this.h = this.cfg.bodyHeight;
    if (!this.world.isFree(this.body())) this.h = this.cfg.rollHeight;
    this.resetAir();
    this.setState('STUMBLE');
    if (!silent) this.mistake(brutal ? 'major' : 'minor', reason);
    this.sfx('stumble');
  }

  private startJump(): void {
    this.flipPending = null;
    this.setState('JUMP_START');
    this.sfx('jump');
  }

  private startRoll(): void {
    this.rollStartX = this.x;
    this.setState('ROLL');
    this.sfx('roll');
  }

  private stepRoll(dt: number): void {
    const c = this.cfg;
    const rolling = this.stateTime >= c.rollDelay;
    const target = this.facing * c.runSpeed * (rolling ? c.rollSpeedFactor : 1);
    this.vx = approach(this.vx, target, 300 * dt);
    if (rolling) this.h = c.rollHeight;
    const hit = this.physics(dt, true);
    if (!this.grounded) { this.standUp(true); this.leaveGround(false); return; }
    if (hit && !rolling) { if (this.runInto(hit)) return; }
    if (hit && rolling) { this.standUp(true); this.runInto(hit); return; }
    if (this.stateTime >= c.rollDelay + c.rollDuration && this.canStand()) {
      const under = !this.world.isFree({ x: this.x - this.hw, y: this.y - c.bodyHeight - 6, w: c.bodyWidth, h: 6 });
      if (Math.abs(this.x - this.rollStartX) >= 16) this.trick('roll', under ? 1.3 : 1);
      this.standUp(false);
      this.setState('RUN');
    }
  }

  private canStand(): boolean {
    const c = this.cfg;
    return this.world.isFree({ x: this.x - this.hw, y: this.y - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight - 0.5 });
  }

  private standUp(force: boolean): void {
    if (force || this.canStand()) this.h = this.cfg.bodyHeight;
  }

  private stepJumpStart(dt: number, intent: Intent): void {
    const c = this.cfg;
    // the crouch keeps running; FWD/BACK now queue an in-window flip
    if (this.fwdBuf > 0) { this.fwdBuf = 0; this.flipPending = 'front'; }
    if (this.backBuf > 0) { this.backBuf = 0; this.flipPending = 'back'; }
    const target = (intent.dir !== 0 ? this.facing : 0) * c.runSpeed;
    this.vx = approach(this.vx, target, c.runAccel * dt);
    const hit = this.physics(dt, true);
    if (hit && this.runInto(hit)) return;
    if (!this.grounded) { this.leaveGround(false); return; }
    if (this.stateTime >= c.jumpDelay) {
      this.fromJump = true;
      this.takeOff(this.flipPending ? c.flipJumpVelocity : c.jumpVelocity);
      if (this.flipPending) this.startFlip(this.flipPending, true);
      this.flipPending = null;
    }
  }

  private takeOff(v: number): void {
    this.vy = -v;
    this.grounded = false;
    this.airTime = 0;
    this.setState('AIRBORNE');
    this.trick('jump', 1);
  }

  private launchTiger(): void {
    const c = this.cfg;
    this.vx = this.facing * c.tigerVelocityX;
    this.vy = -c.tigerVelocityY;
    this.grounded = false;
    this.airTime = 0;
    this.fromTiger = true;
    this.fromJump = false;
    this.setState('TIGER_DIVE');
  }

  private launchDash(): void {
    const c = this.cfg;
    this.vx = this.facing * c.dashVelocityX;
    this.vy = -c.dashVelocityY;
    this.grounded = false;
    this.airTime = 0;
    this.fromJump = false;
    this.setState('DASH_VAULT');
    this.sfx('vault');
  }

  /** Feet left the floor without a jump (ran off an edge, dropped through). */
  private leaveGround(hop: boolean): void {
    this.airTime = 0;
    this.fromJump = false;
    if (this.speed > 20 && this.vy >= 0 && (hop || this.state === 'RUN' || this.state === 'START_RUN' || this.state === 'RAIL_BALANCE')) {
      // automatic little hop off roof edges
      this.vy = -this.cfg.edgeHopVelocity;
    }
    this.setState(this.vy < 0 ? 'AIRBORNE' : 'FALL');
  }

  private resetAir(): void {
    this.softArmed = false;
    this.flipsDone = 0;
    this.fromTiger = false;
    this.fromJump = false;
    this.wallUps = 0;
    this.flipPending = null;
  }

  // =========================================================================
  // Air
  // =========================================================================
  private startFlip(kind: 'front' | 'back', inWindow: boolean): void {
    const c = this.cfg;
    if (kind === 'front') this.flipDur = this.flipsDone > 0 ? c.flipDuration : inWindow ? c.flipDuration : c.lateFlipDuration;
    else this.flipDur = c.backFlipDuration;
    this.setState(kind === 'front' ? 'FRONT_FLIP' : 'BACK_FLIP');
    this.sfx('flip');
  }

  private stepAir(dt: number): void {
    const c = this.cfg;
    const s = this.state;
    const flipping = FLIP_STATES.has(s);

    // ---- tricks in the air ----
    if (s !== 'CRASH') {
      // vertical pole: DOWN = slide, FWD = pole jump, BACK = pole spin
      if (this.poleCooldown <= 0 && !flipping) {
        const p = findPole(this.world, this);
        if (p) {
          if (this.fwdBuf > 0 || this.backBuf > 0) {
            const back = this.backBuf > 0;
            this.fwdBuf = 0; this.backBuf = 0;
            this.grabPoleSpin(p, back);
            return;
          }
          if (this.downBuf > 0 || this.softArmed) {
            this.downBuf = 0;
            this.pole = p;
            this.x = p.x;
            this.vx = 0;
            this.setState('POLE_SLIDE');
            this.sfx('pole');
            return;
          }
        }
      }
      // over a low obstacle: UP = monkey (or spider after a tiger), DOWN after a tiger = monkey-to-flip
      if ((this.upBuf > 0 || (this.fromTiger && this.downBuf > 0)) && !flipping) {
        const ob = findObstacleBelow(this.world, this, c.monkeyReach);
        if (ob) {
          const up = this.upBuf > 0;
          this.upBuf = 0; this.downBuf = 0;
          this.vy = Math.min(this.vy, -95);
          this.vx = this.facing * Math.max(this.speed, c.runSpeed);
          if (this.fromTiger && up) { this.setState('SPIDER_VAULT'); this.trick('spider_vault', 1, ob.id); }
          else if (this.fromTiger) { this.softArmed = false; this.flipDur = c.flipDuration; this.setState('MONKEY_TO_FLIP'); this.sfx('flip'); }
          else { this.setState('MONKEY_VAULT'); this.trick('monkey_vault', 1, ob.id); }
          this.sfx('vault');
          return;
        }
      }
      // flips
      if (!flipping && s !== 'TIGER_DIVE' && s !== 'DASH_VAULT' && (this.fwdBuf > 0 || this.backBuf > 0)) {
        const back = this.backBuf > 0;
        // pressing toward a wall you are about to hit is a wall trick, handled at contact
        const nearWall = findWallAhead(this.world, this, 14);
        if (!nearWall) {
          this.fwdBuf = 0; this.backBuf = 0;
          const inWindow = this.fromJump && this.airTime <= c.flipWindow && this.vy < 0;
          if (back || this.flipsDone > 0 || this.airTime < 0.85) {
            if (inWindow) this.vy = Math.min(this.vy, -c.flipJumpVelocity + c.gravityUp * this.airTime);
            this.startFlip(back ? 'back' : 'front', inWindow);
          }
        }
      }
    }

    // ---- gravity ----
    let g = this.vy < 0 ? c.gravityUp : c.gravityDown;
    if (s === 'TIGER_DIVE') g = c.tigerGravity;
    this.vy = Math.min(c.maxFallSpeed, this.vy + g * dt);
    const preVy = this.vy;
    const hit = this.physics(dt, false);
    if (this.grounded) { this.land(preVy); return; }
    if (hit && this.hitWallInAir(hit)) return;

    // ---- timed air states ----
    if (FLIP_STATES.has(this.state) && this.stateTime >= this.flipDur) {
      if (this.state === 'MONKEY_TO_FLIP') this.trick('monkey_to_flip', 1);
      else if (this.flipsDone > 0 && this.state === 'FRONT_FLIP') this.trick('double_flip', 1);
      else this.trick(this.state === 'FRONT_FLIP' ? 'front_flip' : 'back_flip', 1);
      this.flipsDone++;
      this.setState(this.vy < 0 ? 'AIRBORNE' : 'FALL');
      return;
    }
    if ((this.state === 'WALL_JUMP' || this.state === 'WALL_KICK') && this.stateTime > 0.35) this.setState(this.vy < 0 ? 'AIRBORNE' : 'FALL');
    if (this.state === 'WALL_FLIP' && this.stateTime > 0.7) this.setState(this.vy < 0 ? 'AIRBORNE' : 'FALL');
    if ((this.state === 'MONKEY_VAULT' || this.state === 'SPIDER_VAULT') && this.stateTime > 0.45) this.setState(this.vy < 0 ? 'AIRBORNE' : 'FALL');
    if (this.state === 'AIRBORNE' && this.vy > 20) this.setState('FALL');
  }

  /** Air contact with a wall: wall jump / wall flip / climb over / grab / slide, or a crash mid-flip. */
  private hitWallInAir(hit: SolidDef): boolean {
    if (hit.vault && this.y - hit.y <= LOW_OBSTACLE_MAX + 0.5) {
      // clipped a low obstacle mid-air: tumble over it
      this.stumble('tripped', false);
      return true;
    }
    if (FLIP_STATES.has(this.state) || this.state === 'CRASH') {
      if (this.state !== 'CRASH') { this.setState('CRASH'); this.mistake('minor', 'wall_slam'); this.sfx('stumble'); }
      this.vx = -this.facing * 20;
      return true;
    }
    if (this.state === 'WALL_JUMP' || this.state === 'WALL_FLIP' || this.state === 'WALL_KICK' || this.state === 'POLE_SPIN') return false;
    const w = findWallAhead(this.world, this, 3);
    const faceX = this.facing === 1 ? hit.x : hit.x + hit.w;
    this.wall = { faceX, topY: w ? w.topY : hit.y, id: hit.id };
    this.vx = 0;
    if (this.backBuf > 0) { this.backBuf = 0; this.wallJump(); return true; }
    if (this.fwdBuf > 0) { this.fwdBuf = 0; this.wallFlip(); return true; }
    if (this.tryWallTop()) return true;
    this.setState('WALL_SLIDE');
    this.sfx('bump');
    return true;
  }

  /** Climb over / grab the top if it is within reach of the current height. */
  private tryWallTop(): boolean {
    const W = this.wall;
    if (!W) return false;
    const c = this.cfg;
    const above = this.y - W.topY; // how far the top is above the feet
    if (above <= c.climbOverReach + this.wallUps * c.wallClimbStep) {
      if (this.roomOnTop(W)) { this.startClimbOver(W); return true; }
    }
    if (above <= c.grabReach + this.wallUps * c.wallClimbStep) {
      if (this.grabLedge(W)) return true;
      // too close to the floor to hang: a low wall is simply climbed over
      if (this.roomOnTop(W)) { this.startClimbOver(W); return true; }
    }
    return false;
  }

  private roomOnTop(W: WallRef): boolean {
    const c = this.cfg;
    const tx = W.faceX + this.facing * 8;
    return this.world.isFree({ x: tx - this.hw, y: W.topY - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight - 0.5 });
  }

  private startClimbOver(W: WallRef, award = true): void {
    const c = this.cfg;
    this.climb = { x0: this.x, y0: this.y, x1: W.faceX + this.facing * 8, y1: W.topY, t: 0, dur: c.climbOverDuration * Math.max(0.5, Math.min(1.2, (this.y - W.topY) / 40)), id: W.id, award };
    this.vx = 0; this.vy = 0;
    this.setState('CLIMB_OVER');
    this.sfx('climb');
  }

  private stepClimbOver(dt: number): void {
    const C = this.climb;
    if (!C) { this.setState('FALL'); return; }
    C.t += dt;
    const u = Math.min(1, C.t / C.dur);
    // run up the face first, then roll over the top
    const uy = Math.min(1, u / 0.7);
    const ux = u < 0.6 ? 0 : (u - 0.6) / 0.4;
    this.y = C.y0 + (C.y1 - C.y0) * (1 - (1 - uy) * (1 - uy));
    this.x = C.x0 + (C.x1 - C.x0) * ux;
    if (u >= 1) {
      this.climb = null;
      this.x = C.x1; this.y = C.y1;
      this.grounded = this.checkGround();
      this.vx = this.facing * this.cfg.runSpeed * 0.6;
      this.resetAir();
      if (C.award) this.trick('wall_climb', 1, C.id);
      this.setState('START_RUN');
    }
  }

  private grabLedge(W: WallRef): boolean {
    const c = this.cfg;
    const hx = W.faceX - this.facing * (this.hw + 1);
    const hy = W.topY + c.ledgeHangDrop;
    if (!this.world.isFree({ x: hx - this.hw, y: hy - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight - 0.5 })) return false;
    this.ledge = { cx: W.faceX, cy: W.topY, id: W.id };
    this.x = hx; this.y = hy; this.vx = 0; this.vy = 0;
    this.setState('LEDGE_GRAB');
    this.sfx('grab');
    return true;
  }

  private wallJump(): void {
    const c = this.cfg;
    this.flipFacing();
    this.vx = this.facing * c.wallJumpVelocityX;
    this.vy = -c.wallJumpVelocityY;
    this.grounded = false;
    this.airTime = 0;
    this.fromJump = false;
    this.wall = null;
    this.setState('WALL_JUMP');
    this.trick('wall_jump', 1);
    this.sfx('walljump');
  }

  private wallFlip(): void {
    const c = this.cfg;
    this.flipFacing();
    this.vx = this.facing * c.wallJumpVelocityX;
    this.vy = -c.wallFlipVelocityY;
    this.grounded = false;
    this.airTime = 0;
    this.fromJump = false;
    this.wall = null;
    this.setState('WALL_FLIP');
    this.trick('wall_flip', 1);
    this.sfx('flip');
  }

  private land(impact: number): void {
    const c = this.cfg;
    this.emit({ kind: 'land', impact });
    this.vy = 0;
    const s = this.state;
    const wasSoft = this.softArmed;
    const tiger = s === 'TIGER_DIVE';
    const dash = s === 'DASH_VAULT';
    const flipFailed = FLIP_STATES.has(s);
    this.resetAir();
    if (s === 'CRASH') { this.stumble('wall_slam', false, true); return; }
    if (flipFailed) { this.stumble('bad_flip', false); return; }
    if (impact >= c.brutalLandingSpeed && !wasSoft) { this.stumble('brutal_landing', true); return; }
    if (tiger) {
      // the dive itself lands in a roll; only a tiger off a real drop needs DOWN
      if (impact >= Math.max(c.hardLandingSpeed, c.tigerVelocityY * 1.15) && !wasSoft) { this.hardLanding(); return; }
      this.trick('tiger_vault', 1);
      this.h = c.rollHeight;
      this.setState('DIVE_ROLL');
      this.sfx('roll');
      return;
    }
    this.softLanding = wasSoft;
    if (wasSoft) {
      if (impact > 50) this.trick('landing_roll', impact >= c.hardLandingSpeed ? 1.2 : 1);
      if (dash) this.trick('dash_vault', 1);
      this.setState('LAND_SOFT');
      this.sfx('land');
      return;
    }
    if (impact >= c.hardLandingSpeed) { this.hardLanding(); return; }
    if (dash) this.trick('dash_vault', 1);
    this.sfx('land');
    this.setState('LAND_SOFT');
  }

  private hardLanding(): void {
    this.mistake('minor', 'hard_landing');
    this.sfx('land_hard');
    this.setState('LAND_HARD');
  }

  // =========================================================================
  // Walls
  // =========================================================================
  private stepWall(dt: number): void {
    const c = this.cfg;
    const W = this.wall;
    if (!W) { this.setState('FALL'); return; }
    if (this.backBuf > 0) { this.backBuf = 0; this.wallJump(); return; }
    if (this.fwdBuf > 0) { this.fwdBuf = 0; this.wallFlip(); return; }
    if (this.upBuf > 0 && this.wallUps < 3) {
      this.upBuf = 0;
      this.wallUps++;
      this.vy = -Math.sqrt(2 * c.gravityUp * c.wallClimbStep);
      this.setState('WALL_CLIMB');
      this.sfx('wallrun');
    }
    if (this.state === 'WALL_CLIMB') {
      this.vy += c.gravityUp * dt;
      if (this.vy >= 0) { if (this.tryWallTop()) return; this.setState('WALL_SLIDE'); }
    } else {
      this.vy = Math.min(c.wallSlideSpeed, this.vy + c.gravityDown * dt);
      if (this.stateTime > 0.05 && this.tryWallTop()) return;
    }
    this.vx = this.facing * 5;
    this.physics(dt, false);
    if (this.grounded) {
      this.wall = null;
      this.resetAir();
      this.emit({ kind: 'land', impact: this.vy });
      this.setState('WALL_CONTACT');
      return;
    }
    if (!findWallAhead(this.world, this, 2)) {
      if (this.tryWallTop()) return;
      this.wall = null; this.setState('FALL');
    }
  }

  // =========================================================================
  // Ledges
  // =========================================================================
  private stepLedge(dt: number): void {
    const c = this.cfg;
    const L = this.ledge;
    if (this.state === 'LEDGE_DROP') {
      this.vy = Math.min(c.maxFallSpeed, this.vy + c.gravityDown * 1.6 * dt);
      this.physics(dt, false);
      if (this.grounded) {
        this.resetAir();
        this.emit({ kind: 'land', impact: this.vy });
        this.setState('TURN');
      }
      return;
    }
    if (!L) { this.setState('FALL'); return; }
    if (this.state === 'LEDGE_GRAB') { if (this.stateTime >= 0.2) this.setState('LEDGE_HANG'); return; }
    if (this.state === 'LEDGE_HANG') {
      if (this.upBuf > 0 || this.fwdBuf > 0) {
        this.upBuf = 0; this.fwdBuf = 0;
        if (this.world.isFree({ x: L.cx + this.facing * 8 - this.hw, y: L.cy - c.bodyHeight, w: c.bodyWidth, h: c.bodyHeight - 0.5 })) {
          this.setState('LEDGE_CLIMB'); this.sfx('climb');
        }
        return;
      }
      if (this.downBuf > 0) {
        this.downBuf = 0;
        this.ledge = null;
        this.vy = 0;
        this.x -= this.facing * 1;
        this.setState('LEDGE_DROP');
        return;
      }
      if (this.backBuf > 0) {
        this.backBuf = 0;
        this.ledge = null;
        this.flipFacing();
        this.vx = this.facing * c.ledgePushVelocityX;
        this.vy = -c.ledgePushVelocityY;
        this.airTime = 0;
        this.setState('WALL_JUMP');
        this.trick('wall_jump', 1, L.id);
        this.sfx('walljump');
      }
      return;
    }
    if (this.state === 'LEDGE_CLIMB' && this.stateTime >= c.ledgeClimbDuration) {
      this.x = L.cx + this.facing * 8;
      this.y = L.cy;
      this.vy = 0;
      this.vx = this.facing * c.runSpeed * 0.4;
      this.ledge = null;
      this.grounded = this.checkGround();
      this.resetAir();
      this.trick('ledge_climb', 1, L.id);
      this.setState('START_RUN');
    }
  }

  // =========================================================================
  // Poles
  // =========================================================================
  private grabPoleSpin(p: PoleDef, back: boolean): void {
    this.pole = p;
    this.poleDir = back ? (this.facing === 1 ? -1 : 1) : this.facing;
    this.x = p.x;
    this.vx = 0; this.vy = 0;
    this.setState('POLE_SPIN');
    this.sfx('pole');
  }

  private stepPoleSpin(): void {
    const c = this.cfg;
    const p = this.pole!;
    this.x = p.x;
    if (this.stateTime >= c.poleSpinTime) {
      const back = this.poleDir !== this.facing;
      this.facing = this.poleDir;
      this.vx = this.facing * c.poleLaunchVelocityX;
      this.vy = -c.poleLaunchVelocityY;
      this.pole = null;
      this.poleCooldown = 0.4;
      this.airTime = 0;
      this.fromJump = false;
      this.setState('WALL_JUMP');
      this.trick(back ? 'pole_spin' : 'pole_jump', 1, p.id);
      this.sfx('jump');
    }
  }

  private stepPoleSlide(dt: number): void {
    const c = this.cfg;
    const p = this.pole;
    if (!p) { this.setState('FALL'); return; }
    if (this.fwdBuf > 0 || this.backBuf > 0) {
      const back = this.backBuf > 0;
      this.fwdBuf = 0; this.backBuf = 0;
      this.grabPoleSpin(p, back);
      return;
    }
    this.x = p.x;
    this.vx = 0;
    this.vy = c.poleSlideSpeed;
    this.physics(dt, false);
    if (this.grounded || this.y > p.y + p.h + c.bodyHeight) {
      const id = p.id;
      this.pole = null;
      this.poleCooldown = 0.4;
      if (this.grounded) {
        this.resetAir();
        this.trick('pole_slide', 1, id);
        this.setState('START_RUN');
      } else this.setState('FALL');
    }
  }

  // =========================================================================
  private stepRespawn(): void {
    if (this.stateTime >= this.cfg.respawnDelay) {
      this.x = this.respawnX; this.y = this.respawnY;
      this.vx = 0; this.vy = 0;
      this.h = this.cfg.bodyHeight;
      this.ledge = null; this.pole = null; this.climb = null; this.wall = null;
      this.fastTurnArmed = false;
      this.resetAir();
      this.grounded = this.checkGround();
      this.emit({ kind: 'respawn' });
      this.setState('IDLE');
    }
  }

  // =========================================================================
  // Collision
  // =========================================================================
  private physics(dt: number, allowStepUp: boolean): SolidDef | null {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(this.vx), Math.abs(this.vy)) * dt / 3));
    let hitX: SolidDef | null = null;
    const wasGrounded = this.grounded;
    this.grounded = false;
    const sdt = dt / n;
    for (let i = 0; i < n; i++) {
      const hx = this.moveX(this.vx * sdt, allowStepUp && wasGrounded);
      if (hx) hitX = hx;
      this.moveY(this.vy === 0 && wasGrounded ? 1 : this.vy * sdt);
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

  // =========================================================================
  // Context prompt (on-screen arrow, like the route arrows of the original's warm-up)
  // =========================================================================
  prompt(): Prompt {
    const c = this.cfg;
    const s = this.state;
    if (s === 'LEDGE_HANG') return 'up';
    if (s === 'WALL_SLIDE' || s === 'WALL_CLIMB') return 'back';
    if (s === 'JUMP_START') return 'fwd';
    if (AIR_STATES.has(s) && !FLIP_STATES.has(s) && s !== 'CRASH') {
      if (findPole(this.world, this)) return 'down';
      const w = findWallAhead(this.world, this, 26);
      if (w && w.topY < this.y - c.climbOverReach) return 'back';
      if (findObstacleBelow(this.world, this, c.monkeyReach + 8)) return 'up';
      if (this.fromJump && this.airTime <= c.flipWindow && this.vy < 0) return 'fwd';
      if (this.vy > 40 && !this.softArmed) {
        const g = this.world.groundBelow(this.x - this.hw, this.x + this.hw, this.y, 400);
        if (g) {
          const v = Math.sqrt(this.vy * this.vy + 2 * c.gravityDown * (g.y - this.y));
          if (v >= c.hardLandingSpeed) return 'down';
        }
      }
      return null;
    }
    if (GROUND_STATES.has(s) && this.grounded && (s === 'RUN' || s === 'START_RUN' || s === 'RAIL_BALANCE')) {
      const w = findWallAhead(this.world, this, c.fastTurnRange);
      if (w && w.distance > 4 && !this.fastTurnArmed) return 'back';
      const ob = findObstacleAhead(this.world, this, 30);
      if (ob) return 'up';
    }
    return null;
  }

  // =========================================================================
  // Visual mapping
  // =========================================================================
  visual(): VisualState {
    const c = this.cfg;
    const v: VisualState = { anim: 'idle', progress: null, speedScale: 1, facing: this.facing, anchorX: this.x, anchorY: this.y, anchored: false };
    const prog = (d: number) => Math.min(0.999, this.stateTime / d);
    switch (this.state) {
      case 'IDLE': v.anim = 'idle'; break;
      case 'START_RUN': v.anim = 'run'; v.speedScale = Math.max(0.5, this.speed / c.runSpeed); break;
      case 'RUN': v.anim = 'run'; v.speedScale = Math.max(0.6, this.speed / c.runSpeed); break;
      case 'DECELERATE': v.anim = 'decelerate'; v.progress = prog(0.3); break;
      case 'RAIL_BALANCE': v.anim = 'rail_balance'; v.speedScale = Math.max(0.5, this.speed / c.railMaxSpeed); break;
      case 'TURN': v.anim = this.wallTurn ? 'wall_turn' : 'turn'; v.progress = prog(c.turnDuration); break;
      case 'WALL_CONTACT': v.anim = 'wall_contact'; v.progress = prog(c.wallBumpTime); break;
      case 'JUMP_START': v.anim = 'jump_start'; v.progress = prog(c.jumpDelay); break;
      case 'AIRBORNE': v.anim = 'airborne'; v.progress = Math.min(0.999, Math.max(0, 1 + this.vy / c.jumpVelocity) * 0.999); break;
      case 'FALL': v.anim = 'fall'; break;
      case 'LAND_SOFT':
        // a normal landing goes straight into the run; only a DOWN landing crouches
        if (this.softLanding) { v.anim = 'land_soft'; v.progress = prog(c.softLandingTime); } else { v.anim = 'run'; }
        break;
      case 'LAND_HARD': v.anim = 'land_hard'; v.progress = prog(c.hardLandingTime); break;
      case 'GET_UP': v.anim = 'get_up'; v.progress = prog(c.getUpTime); break;
      case 'ROLL': v.anim = 'roll'; v.progress = prog(c.rollDelay + c.rollDuration); break;
      case 'TIGER_START': v.anim = 'tiger_start'; v.progress = prog(c.tigerDelay); break;
      case 'TIGER_DIVE': v.anim = 'tiger_dive'; v.progress = Math.min(0.999, this.stateTime / 0.52); break;
      case 'DIVE_ROLL': v.anim = 'dive_roll'; v.progress = prog(c.diveRollDuration); break;
      case 'DASH_VAULT': v.anim = 'dash_vault'; v.progress = prog(0.55); break;
      case 'MONKEY_VAULT': v.anim = 'monkey_vault'; v.progress = prog(0.45); break;
      case 'SPIDER_VAULT': v.anim = 'spider_vault'; v.progress = prog(0.45); break;
      case 'MONKEY_TO_FLIP': v.anim = 'front_flip'; v.progress = prog(this.flipDur); break;
      case 'FRONT_FLIP': v.anim = 'front_flip'; v.progress = prog(this.flipDur); break;
      case 'BACK_FLIP': v.anim = 'back_flip'; v.progress = prog(this.flipDur); break;
      case 'CRASH': v.anim = 'crash'; v.progress = prog(0.5); break;
      case 'WALL_SLIDE': v.anim = 'wall_slide'; break;
      case 'WALL_CLIMB': v.anim = 'wall_climb'; break;
      case 'CLIMB_OVER': v.anim = 'climb_over'; v.progress = this.climb ? Math.min(0.999, this.climb.t / this.climb.dur) : 0.999; break;
      case 'WALL_JUMP': v.anim = 'wall_jump'; v.progress = prog(0.35); break;
      case 'WALL_KICK': v.anim = 'wall_jump'; v.progress = prog(0.3); break;
      case 'WALL_FLIP': v.anim = 'back_flip'; v.progress = prog(0.7); break;
      case 'LEDGE_GRAB': case 'LEDGE_HANG': case 'LEDGE_CLIMB':
        v.anim = this.state === 'LEDGE_GRAB' ? 'ledge_grab' : this.state === 'LEDGE_HANG' ? 'ledge_hang' : 'ledge_climb';
        if (this.state === 'LEDGE_CLIMB') v.progress = prog(c.ledgeClimbDuration);
        if (this.state === 'LEDGE_GRAB') v.progress = prog(0.2);
        if (this.ledge) { v.anchored = true; v.anchorX = this.ledge.cx; v.anchorY = this.ledge.cy; }
        break;
      case 'LEDGE_DROP': v.anim = 'fall'; break;
      case 'POLE_SLIDE': v.anim = 'pole_slide'; break;
      case 'POLE_SPIN':
        v.anim = 'pole_spin';
        v.progress = prog(c.poleSpinTime);
        v.facing = this.poleDir;
        break;
      case 'STUMBLE': v.anim = 'stumble'; v.progress = prog(c.stumbleDuration * (this.brutal ? 1.6 : 1)); break;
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
