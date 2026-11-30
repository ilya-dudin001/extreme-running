import Phaser from 'phaser';
import type { VisualState } from '../gameplay/movement/types';

export interface CharMeta {
  frameWidth: number;
  frameHeight: number;
  columns: number;
  animations: Record<string, { row: number; frames: number; fps: number; loop: boolean; originX: number; originY: number }>;
}

/**
 * Renders a runner from the simulation's VisualState: chooses the frame
 * (looping animations run at a velocity-scaled rate; scripted moves use
 * simulation progress), mirrors by facing, and places the sprite origin on
 * the correct anchor (feet / ledge corner / pole) so hands and feet stay put.
 */
export class RunnerSprite {
  readonly sprite: Phaser.GameObjects.Sprite;
  private anim = '';
  private t = 0;

  constructor(scene: Phaser.Scene, readonly key: string, readonly meta: CharMeta) {
    this.sprite = scene.add.sprite(0, 0, key, 0);
  }

  frameOf(v: { anim: string; progress: number | null; speedScale: number }, dt: number): number {
    const a = this.meta.animations[v.anim] ?? this.meta.animations.idle!;
    if (v.anim !== this.anim) { this.anim = v.anim; this.t = 0; }
    let f: number;
    if (v.progress !== null) f = Math.min(a.frames - 1, Math.floor(v.progress * a.frames));
    else {
      this.t += dt * a.fps * v.speedScale;
      f = a.loop ? Math.floor(this.t) % a.frames : Math.min(a.frames - 1, Math.floor(this.t));
    }
    return a.row * this.meta.columns + f;
  }

  update(v: VisualState, x: number, y: number, dt: number): void {
    const a = this.meta.animations[v.anim] ?? this.meta.animations.idle!;
    const frame = this.frameOf(v, dt);
    const fw = this.meta.frameWidth, fh = this.meta.frameHeight;
    const flip = v.facing === -1;
    this.sprite.setFrame(frame);
    this.sprite.setFlipX(flip);
    const ox = flip ? fw - a.originX : a.originX;
    this.sprite.setOrigin(ox / fw, a.originY / fh);
    const px = v.anchored ? v.anchorX : x;
    const py = v.anchored ? v.anchorY : y;
    this.sprite.setPosition(Math.round(px), Math.round(py));
  }

  /** Direct placement (ghost playback). */
  place(anim: string, progress: number, facing: 1 | -1, x: number, y: number, dt: number): void {
    const a = this.meta.animations[anim] ?? this.meta.animations.idle!;
    const loopLike = a.loop && anim !== 'pole_swing';
    const frame = this.frameOf({ anim, progress: loopLike ? null : progress, speedScale: 1 }, dt);
    const fw = this.meta.frameWidth, fh = this.meta.frameHeight;
    this.sprite.setFrame(frame).setFlipX(facing === -1);
    const ox = facing === -1 ? fw - a.originX : a.originX;
    this.sprite.setOrigin(ox / fw, a.originY / fh);
    this.sprite.setPosition(Math.round(x), Math.round(y));
  }
}
