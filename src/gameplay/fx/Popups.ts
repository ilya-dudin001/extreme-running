import Phaser from 'phaser';
import { DEPTH } from '../../rendering/LevelRenderer';
import { txt } from '../../ui/widgets';

/** Pooled world-space feedback: trick names, points, dust particles. */
export class Fx {
  private poolSmall: Phaser.GameObjects.BitmapText[] = [];
  private poolBig: Phaser.GameObjects.BitmapText[] = [];
  private dust: Phaser.GameObjects.Image[] = [];
  private live: { o: Phaser.GameObjects.BitmapText; t: number; vy: number; big: boolean }[] = [];
  private dustLive: { o: Phaser.GameObjects.Image; t: number; vx: number; vy: number }[] = [];
  private stackY = 0;
  private stackT = 0;

  constructor(private scene: Phaser.Scene) {}

  private scoreLive: { o: Phaser.GameObjects.BitmapText; t: number; y0: number; leaving: number }[] = [];

  /**
   * Score pop-up like the reference: "+N" appears ~14 px below its spot, rises
   * into place in ~0.1 s and stays there until the next one pushes it up and out
   * (at most two visible).
   */
  score(x: number, y: number, text: string, tint: number): void {
    for (const p of this.scoreLive) if (p.leaving < 0) p.leaving = 0;
    const o = this.poolBig.pop() ?? txt(this.scene, 0, 0, '', 'big');
    o.setText(text.toLocaleUpperCase('ru-RU')).setTint(tint).setOrigin(0.5, 1).setPosition(Math.round(x), Math.round(y + 14)).setDepth(DEPTH.fx).setAlpha(1).setVisible(true);
    this.scoreLive.push({ o, t: 0, y0: Math.round(y), leaving: -1 });
    while (this.scoreLive.filter((p) => p.o.visible).length > 2) {
      const old = this.scoreLive.shift()!;
      old.o.setVisible(false); this.poolBig.push(old.o);
    }
  }

  popup(x: number, y: number, text: string, tint: number, big = false): void {
    const pool = big ? this.poolBig : this.poolSmall;
    const o = pool.pop() ?? txt(this.scene, 0, 0, '', big ? 'big' : 'small');
    if (this.stackT > 0) this.stackY += big ? 16 : 10; else this.stackY = 0;
    this.stackT = 0.35;
    o.setText(text.toLocaleUpperCase('ru-RU')).setTint(tint).setOrigin(0.5, 1).setPosition(Math.round(x), Math.round(y - this.stackY)).setDepth(DEPTH.fx).setAlpha(1).setVisible(true);
    this.live.push({ o, t: 0, vy: -18, big });
  }

  puff(x: number, y: number, n = 4, spread = 30): void {
    for (let i = 0; i < n; i++) {
      let o = this.dust.pop();
      if (!o) o = this.scene.add.image(0, 0, 'particles', 0).setDepth(DEPTH.fx);
      o.setFrame(0).setPosition(x, y - 2).setVisible(true).setAlpha(1);
      const vx = (i / Math.max(1, n - 1) - 0.5) * spread * 2;
      this.dustLive.push({ o, t: 0, vx, vy: -10 - Math.random() * 10 });
    }
  }

  sparkle(x: number, y: number): void {
    for (let i = 0; i < 5; i++) {
      let o = this.dust.pop();
      if (!o) o = this.scene.add.image(0, 0, 'particles', 4).setDepth(DEPTH.fx);
      o.setFrame(4).setPosition(x, y).setVisible(true).setAlpha(1);
      const a = (i / 5) * Math.PI * 2;
      this.dustLive.push({ o, t: 0, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40 - 20 });
    }
  }

  update(dt: number): void {
    this.stackT -= dt;
    for (let i = this.scoreLive.length - 1; i >= 0; i--) {
      const p = this.scoreLive[i]!;
      p.t += dt;
      if (p.leaving < 0) {
        const u = Math.min(1, p.t / 0.1);
        p.o.y = Math.round(p.y0 + 14 * (1 - u));
      } else {
        p.leaving += dt;
        p.o.y = Math.round(p.y0 - 16 * Math.min(1, p.leaving / 0.15));
        p.o.setAlpha(Math.max(0, 1 - p.leaving / 0.25));
        if (p.leaving > 0.25) { p.o.setVisible(false); this.poolBig.push(p.o); this.scoreLive.splice(i, 1); }
      }
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i]!;
      p.t += dt;
      p.o.y += p.vy * dt;
      p.vy *= 0.96;
      if (p.t > 0.8) p.o.setAlpha(Math.max(0, 1 - (p.t - 0.8) / 0.4));
      if (p.t > 1.2) { p.o.setVisible(false); (p.big ? this.poolBig : this.poolSmall).push(p.o); this.live.splice(i, 1); }
    }
    for (let i = this.dustLive.length - 1; i >= 0; i--) {
      const p = this.dustLive[i]!;
      p.t += dt;
      p.o.x += p.vx * dt;
      p.o.y += p.vy * dt;
      p.vx *= 0.9;
      const f = p.o.frame.name;
      if (Number(f) < 4) p.o.setFrame(Math.min(3, Math.floor(p.t / 0.08)));
      if (p.t > 0.35) { p.o.setVisible(false); this.dust.push(p.o); this.dustLive.splice(i, 1); }
    }
  }
}
