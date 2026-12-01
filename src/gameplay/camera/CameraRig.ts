import type Phaser from 'phaser';

export interface CameraTarget { x: number; y: number; facing: 1 | -1; vx: number; grounded: boolean; state: string }

/**
 * Side-scrolling camera: velocity-scaled look-ahead in the travel direction,
 * vertical dead zone, exponential smoothing, bounds clamping and pixel
 * rounding. No zoom changes, minimal shake.
 */
export class CameraRig {
  private look = 0;
  private cx = 0;
  private cy = 0;
  private baseY = 0;
  lookAhead = 120; // runner at ~25% of the width when running (reference)
  deadZone = 22;

  constructor(private cam: Phaser.Cameras.Scene2D.Camera, private worldW: number, private worldH: number) {}

  snap(t: CameraTarget): void {
    this.look = t.facing * this.lookAhead * 0.5;
    this.cx = t.x + this.look - this.cam.width / 2;
    this.baseY = t.y - this.cam.height * 0.62;
    this.cy = this.baseY;
    this.apply();
  }

  update(dt: number, t: CameraTarget): void {
    const W = this.cam.width, Hh = this.cam.height;
    const speedK = Math.min(1, Math.max(0.35, Math.abs(t.vx) / 58));
    const targetLook = t.facing * this.lookAhead * speedK;
    this.look += (targetLook - this.look) * (1 - Math.exp(-1.6 * dt));
    const desiredX = t.x + this.look - W / 2;
    this.cx += (desiredX - this.cx) * (1 - Math.exp(-4.5 * dt));
    // vertical: re-centre when grounded/hanging; follow falls immediately when leaving the frame band
    const stable = t.grounded || t.state === 'LEDGE_HANG' || t.state === 'WALL_SLIDE';
    const desiredBase = t.y - Hh * 0.62;
    if (stable || Math.abs(desiredBase - this.baseY) > this.deadZone * 2.5) {
      if (Math.abs(desiredBase - this.baseY) > (stable ? 2 : this.deadZone)) this.baseY += (desiredBase - this.baseY) * (1 - Math.exp(-(stable ? 2.6 : 4) * dt));
    }
    // keep the runner inside a safe vertical band even mid-air
    const top = t.y - 50 - Hh * 0.15;
    const bottom = t.y - Hh * 0.85;
    if (this.baseY > top) this.baseY = top;
    if (this.baseY < bottom) this.baseY = bottom;
    this.cy += (this.baseY - this.cy) * (1 - Math.exp(-6 * dt));
    this.apply();
  }

  private apply(): void {
    const W = this.cam.width, Hh = this.cam.height;
    const x = Math.max(0, Math.min(this.worldW - W, this.cx));
    const y = Math.max(0, Math.min(this.worldH - Hh, this.cy));
    this.cam.setScroll(Math.round(x), Math.round(y));
  }
}
