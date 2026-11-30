import Phaser from 'phaser';
import type { GameScene } from './GameScene';
import type { RawInput } from '../input/InputManager';
import type { MovementConfig } from '../config/movement';
import { txt } from '../ui/widgets';

const TUNABLE: (keyof MovementConfig)[] = ['runSpeed', 'sprintSpeed', 'groundAccel', 'gravity', 'jumpVelocity', 'airControl', 'wallRunVelocity', 'wallRunDuration', 'poleReleaseBoost', 'flipDuration', 'hardLandingSpeed', 'vaultReach'];

/**
 * Developer overlay (dev builds or ?dev): hitboxes, ledge/obstacle probes,
 * state readout, slow motion, frame stepping, free camera, checkpoint
 * teleport and live movement tuning. Keys: F3/` toggle · [ ] speed ·
 * P pause sim · N step · T teleport · F free cam · 1/2 select param · -/= tune.
 */
export class DebugOverlay {
  visible = false;
  paused = false;
  freeCam = false;
  private g: Phaser.GameObjects.Graphics;
  private info: Phaser.GameObjects.BitmapText;
  private param = 0;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private fpsT = 0;
  private fps = 0;
  private frames = 0;

  constructor(private s: GameScene) {
    this.g = s.add.graphics().setDepth(900);
    this.info = txt(s, 4, 40, '', 'small').setScrollFactor(0).setDepth(901);
    const kb = s.input.keyboard;
    if (kb) {
      for (const k of ['OPEN_BRACKET', 'CLOSED_BRACKET', 'P', 'N', 'T', 'F', 'ONE', 'TWO', 'MINUS', 'PLUS', 'I', 'J', 'K', 'L']) {
        this.keys[k] = kb.addKey(Phaser.Input.Keyboard.KeyCodes[k as keyof typeof Phaser.Input.Keyboard.KeyCodes] as number, false);
      }
    }
    this.toggle(false);
  }

  toggle(v = !this.visible): void {
    this.visible = v;
    this.g.setVisible(v);
    this.info.setVisible(v);
  }

  handle(_inp: RawInput): void {
    if (!this.visible) return;
    const J = (k: string) => this.keys[k] && Phaser.Input.Keyboard.JustDown(this.keys[k]!);
    if (J('OPEN_BRACKET')) this.s.timeScale = Math.max(0.1, this.s.timeScale / 2);
    if (J('CLOSED_BRACKET')) this.s.timeScale = Math.min(1, this.s.timeScale * 2);
    if (J('P')) this.paused = !this.paused;
    if (J('N')) this.s.stepOnce = true;
    if (J('F')) this.freeCam = !this.freeCam;
    if (J('T')) {
      const cp = this.s.mission.checkpointMarkers.find((c) => !this.s.mission.reachedCheckpoints.has(c.id)) ?? this.s.mission.checkpointMarkers[0];
      if (cp) { this.s.ctrl.x = cp.x; this.s.ctrl.y = cp.y; this.s.ctrl.vx = 0; this.s.ctrl.vy = 0; }
    }
    if (J('ONE')) this.param = (this.param + TUNABLE.length - 1) % TUNABLE.length;
    if (J('TWO')) this.param = (this.param + 1) % TUNABLE.length;
    const key = TUNABLE[this.param]!;
    const cfg = this.s.ctrl.cfg;
    const step = Math.abs(cfg[key]) > 10 ? 5 : 0.02;
    if (J('MINUS')) cfg[key] = Math.round((cfg[key] - step) * 1000) / 1000;
    if (J('PLUS')) cfg[key] = Math.round((cfg[key] + step) * 1000) / 1000;
    if (this.freeCam) {
      const cam = this.s.cameras.main;
      const sp = 6;
      if (this.keys.J?.isDown) cam.scrollX -= sp;
      if (this.keys.L?.isDown) cam.scrollX += sp;
      if (this.keys.I?.isDown) cam.scrollY -= sp;
      if (this.keys.K?.isDown) cam.scrollY += sp;
    }
  }

  render(): void {
    this.frames++;
    const now = performance.now();
    if (now - this.fpsT > 500) { this.fps = Math.round((this.frames * 1000) / (now - this.fpsT)); this.fpsT = now; this.frames = 0; }
    if (!this.visible) return;
    const c = this.s.ctrl;
    const g = this.g;
    g.clear();
    const cam = this.s.cameras.main;
    const view = { x: cam.scrollX - 20, y: cam.scrollY - 20, w: cam.width + 40, h: cam.height + 40 };
    g.lineStyle(1, 0x4ecdc4, 0.8);
    for (const so of this.s.world.querySolids(view, [])) g.strokeRect(so.x, so.y, so.w, so.h);
    g.lineStyle(1, 0xf6c843, 0.9);
    for (const o of this.s.level.oneWays) g.lineBetween(o.x, o.y, o.x + o.w, o.y);
    g.lineStyle(1, 0xe74c2c, 1);
    const b = c.body();
    g.strokeRect(b.x, b.y, b.w, b.h);
    g.fillStyle(0xffffff, 1).fillRect(c.x - 1, c.y - 1, 2, 2);
    // hand probe & look-ahead
    g.lineStyle(1, 0x8ece6a, 0.8);
    g.strokeRect(c.x + c.facing * c.hw - 1, c.y - c.cfg.bodyHeight - 10, 8 * c.facing, 24);
    g.lineBetween(c.x, c.y - 4, c.x + c.facing * (c.cfg.vaultReach + c.speed * 0.06), c.y - 4);
    for (const z of this.s.level.zones) { g.lineStyle(1, 0x9b5de5, 0.5); g.strokeRect(z.x, z.y, z.w, z.h); }
    if (this.s.rival) {
      g.lineStyle(1, 0xff00ff, 0.6);
      const wps = this.s.rival.bot.route.waypoints;
      for (let i = 0; i < wps.length - 1; i++) g.lineBetween(wps[i]!.x, wps[i]!.y - 2, wps[i + 1]!.x, wps[i + 1]!.y - 2);
    }
    const v = c.visual();
    const k = TUNABLE[this.param]!;
    this.info.setText([
      `FPS ${this.fps}  SIM x${this.s.timeScale}${this.paused ? ' PAUSED' : ''}${this.freeCam ? ' FREECAM' : ''}`,
      `POS ${c.x.toFixed(1)} ${c.y.toFixed(1)}  VEL ${c.vx.toFixed(0)} ${c.vy.toFixed(0)}`,
      `STATE ${c.state} ${c.stateTime.toFixed(2)}  GROUND ${c.grounded ? c.groundId : '-'}`,
      `ANIM ${v.anim} ${v.progress === null ? '' : v.progress.toFixed(2)}`,
      `FLOW x${this.s.flow.multiplier} ${this.s.flow.energy.toFixed(2)} COMBO ${this.s.flow.comboCount}`,
      `CAM ${cam.scrollX.toFixed(0)} ${cam.scrollY.toFixed(0)}`,
      `TUNE ${k} = ${c.cfg[k]}  (1/2 SELECT, -/= ADJUST)`,
    ].join('\n').toUpperCase());
  }

  destroy(): void {
    this.g.destroy();
    this.info.destroy();
  }
}
