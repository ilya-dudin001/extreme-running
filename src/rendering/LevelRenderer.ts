import Phaser from 'phaser';
import type { LevelData, SolidDef, TimeOfDay } from '../levels/types';
import { mulberry32 } from '../utils/rng';

export const FACADES = ['brick_red', 'brick_brown', 'concrete', 'panel', 'warehouse', 'glass', 'oldtown', 'shop', 'stone'];
export const DEPTH = { sky: 0, far: 1, mid: 2, backDecor: 5, solids: 10, oneWays: 12, props: 14, markers: 15, ghost: 19, rival: 20, player: 21, frontDecor: 25, fx: 30 };
const PROP_TINT: Record<TimeOfDay, number> = { day: 0xffffff, sunset: 0xffd9c4, night: 0x8a93c8 };
export const CHAR_TINT: Record<TimeOfDay, number> = { day: 0xffffff, sunset: 0xffe4d4, night: 0xb4bce4 };

const DECOR_PROPS = new Set(['water_tank', 'chimney']);

/** Builds all static display objects for a level (once, at load). */
export class LevelRenderer {
  private far!: Phaser.GameObjects.TileSprite;
  private mid!: Phaser.GameObjects.TileSprite;
  readonly flags = new Map<string, Phaser.GameObjects.Sprite>();
  readonly checkpoints = new Map<string, Phaser.GameObjects.Sprite>();
  private water: Phaser.GameObjects.TileSprite[] = [];
  private textures: string[] = [];

  constructor(private scene: Phaser.Scene, private level: LevelData) {}

  build(activeFlags: string[] | null, activeCheckpoints: string[] | null, finishZone?: string): void {
    const s = this.scene;
    const L = this.level;
    const t = L.timeOfDay;
    const W = s.scale.width, Hs = s.scale.height;
    s.add.image(0, 0, `sky_${t}`).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.sky).setDisplaySize(W, Hs);
    this.far = s.add.tileSprite(0, 0, W, 150, `far_${L.theme}_${t}`).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.far);
    this.mid = s.add.tileSprite(0, 0, W, 190, `mid_${L.theme}_${t}`).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.mid);

    const rng = mulberry32(L.id.length * 977 + L.width);
    for (const d of L.decor) {
      const key = d.key === 'finish' ? 'finish' : `decor_${d.key}`;
      const tex = s.textures.exists(key) ? key : DECOR_PROPS.has(d.key) ? `prop_${d.key}` : null;
      if (!tex) continue;
      const img = s.add.image(d.x, d.y, tex).setOrigin(0, 0).setDepth(d.layer === 'front' ? DEPTH.frontDecor : DEPTH.backDecor);
      if (d.flip) img.setFlipX(true);
      if (d.key.startsWith('tag')) img.setDepth(DEPTH.solids + 1);
      img.setTint(PROP_TINT[t]);
      if (d.key === 'lamp' && t === 'night') {
        const glow = s.add.ellipse(d.x + 14, d.y + 30, 34, 60, 0xf6d26e, 0.12).setDepth(DEPTH.backDecor);
        void glow;
      }
    }

    for (const so of L.solids) this.drawSolid(so, rng);
    for (const o of L.oneWays) {
      const kind = o.kind === 'roof' ? 'slab' : o.kind;
      const tex = `strip_${kind}_${t}`;
      const h = s.textures.get(tex).getSourceImage().height;
      s.add.tileSprite(o.x, o.y, o.w, h, tex).setOrigin(0, 0).setDepth(DEPTH.oneWays);
      if (o.kind === 'rail') {
        for (let x = o.x + 2; x < o.x + o.w; x += 24) s.add.rectangle(x, o.y + 3, 2, 14, 0x606a73).setOrigin(0, 0).setDepth(DEPTH.oneWays - 1);
      }
      if (o.kind === 'slab' || o.kind === 'plank') {
        // brackets under the slab so it reads as attached structure
        s.add.rectangle(o.x + 2, o.y + 4, 2, 10, 0x343b43).setOrigin(0, 0).setDepth(DEPTH.oneWays - 1);
        s.add.rectangle(o.x + o.w - 4, o.y + 4, 2, 10, 0x343b43).setOrigin(0, 0).setDepth(DEPTH.oneWays - 1);
      }
    }
    for (const p of L.poles) {
      // lamp post: dark shaft with a light edge, a lamp head on top and a foot plate
      s.add.rectangle(p.x - 1, p.y, 3, p.h, 0x343b43).setOrigin(0, 0).setDepth(DEPTH.oneWays);
      s.add.rectangle(p.x - 1, p.y, 1, p.h, 0x90979a).setOrigin(0, 0).setDepth(DEPTH.oneWays);
      s.add.rectangle(p.x - 5, p.y - 3, 11, 3, 0x343b43).setOrigin(0, 0).setDepth(DEPTH.oneWays);
      s.add.rectangle(p.x - 4, p.y, 9, 1, t === 'night' ? 0xf6d26e : 0xdddcc8).setOrigin(0, 0).setDepth(DEPTH.oneWays);
      s.add.rectangle(p.x - 3, p.y + p.h - 2, 7, 2, 0x343b43).setOrigin(0, 0).setDepth(DEPTH.oneWays);
    }
    for (const k of L.kills) {
      if (k.kind !== 'water') continue;
      const ws = s.add.tileSprite(k.x, k.y - 4, k.w, k.h + 4, `water_${t}`).setOrigin(0, 0).setDepth(DEPTH.props + 1).setAlpha(0.92);
      this.water.push(ws);
    }
    const fz = finishZone ? L.zones.find((z) => z.id === finishZone) : undefined;
    if (fz) s.add.image(fz.x - 8, fz.y + fz.h - 56, 'finish').setOrigin(0, 0).setDepth(DEPTH.backDecor + 1).setTint(PROP_TINT[t]);
    const flagIds = activeFlags ?? [];
    for (const f of L.flags) {
      if (!flagIds.includes(f.id)) continue;
      const sp = s.add.sprite(f.x, f.y, 'flag').setOrigin(0.25, 1).setDepth(DEPTH.markers);
      sp.play('flag_wave');
      this.flags.set(f.id, sp);
    }
    for (const c of L.checkpoints) {
      if (activeCheckpoints && !activeCheckpoints.includes(c.id)) continue;
      const sp = s.add.sprite(c.x, c.y, 'checkpoint', 0).setOrigin(0.5, 1).setDepth(DEPTH.markers);
      this.checkpoints.set(c.id, sp);
    }
  }

  private drawSolid(so: SolidDef, rng: () => number): void {
    const s = this.scene;
    const t = this.level.timeOfDay;
    if (so.kind === 'prop') {
      const key = `prop_${so.style}`;
      if (!s.textures.exists(key)) { s.add.rectangle(so.x, so.y, so.w, so.h, 0x90979a).setOrigin(0, 0).setDepth(DEPTH.props); return; }
      const img = s.add.image(0, 0, key).setOrigin(0, 0).setDepth(DEPTH.props).setTint(PROP_TINT[t]);
      // align image so its collision box matches (see tools/level-builder/dsl.ts PROPS)
      const off: Record<string, [number, number]> = { bench: [2, 1], vent: [0, 4], planter: [0, 6] };
      const [dx, dy] = off[so.style] ?? [0, 0];
      img.setPosition(so.x - dx, so.y - dy);
      return;
    }
    if (so.kind === 'ground') {
      const strip = so.style === 'street' || so.style === 'grass' || so.style === 'gravel' || so.style === 'dock' ? so.style : 'street';
      s.add.tileSprite(so.x, so.y, so.w, 32, `strip_${strip}_${t}`).setOrigin(0, 0).setDepth(DEPTH.solids);
      s.add.rectangle(so.x, so.y + 32, so.w, Math.max(0, so.h - 32), t === 'night' ? 0x1a1d2a : 0x2a2e36).setOrigin(0, 0).setDepth(DEPTH.solids);
      return;
    }
    if (so.kind === 'container' || so.style === 'crate') {
      const key = so.kind === 'container' ? `prop_${so.style}` : 'prop_crate';
      const th = so.kind === 'container' ? 28 : 16;
      const tw = so.kind === 'container' ? 64 : 16;
      for (let y = so.y; y < so.y + so.h - 0.5; y += th) {
        for (let x = so.x; x < so.x + so.w - 0.5; x += tw) {
          s.add.image(x, y, key).setOrigin(0, 0).setDepth(DEPTH.solids + 1).setTint(PROP_TINT[t]).setCrop(0, 0, Math.min(tw, so.x + so.w - x), Math.min(th, so.y + so.h - y));
        }
      }
      return;
    }
    if (so.style === 'duct') {
      s.add.tileSprite(so.x, so.y, so.w, so.h, 'strip_beam_' + t).setOrigin(0, 0).setDepth(DEPTH.solids + 1).setTint(0xb0b8c0);
      s.add.rectangle(so.x, so.y + so.h - 2, so.w, 2, 0x343b43).setOrigin(0, 0).setDepth(DEPTH.solids + 1);
      return;
    }
    if (so.style === 'dock') {
      s.add.tileSprite(so.x, so.y, so.w, 32, `strip_dock_${t}`).setOrigin(0, 0).setDepth(DEPTH.solids);
      for (let x = so.x + 4; x < so.x + so.w - 4; x += 20) s.add.rectangle(x, so.y + 32, 4, so.h, 0x4a3a2a).setOrigin(0, 0).setDepth(DEPTH.solids - 1);
      return;
    }
    // building / wall / block: facade render texture
    const style = FACADES.includes(so.style) ? so.style : 'concrete';
    const row = FACADES.indexOf(style);
    const visH = Math.min(so.h, this.level.height - so.y + 4);
    const w = Math.ceil(so.w), h = Math.ceil(visH);
    const key = `rt_${this.level.id}_${so.id}`;
    const rt = s.make.renderTexture({ x: 0, y: 0, width: w, height: h }, false);
    rt.beginDraw();
    const offX = Math.floor(rng() * 4) * 16;
    for (let y = 0; y < h; y += 32) {
      for (let x = -offX; x < w; x += 64) {
        const variant = Math.floor(rng() * 4);
        rt.batchDrawFrame(`facades_${t}`, row * 4 + variant, x, y);
      }
    }
    rt.endDraw();
    // edge shading + outline
    const g = s.make.graphics({}, false);
    g.fillStyle(0x000000, 0.22).fillRect(w - 3, 0, 3, h);
    g.fillStyle(0xffffff, 0.08).fillRect(0, 0, 2, h);
    g.fillStyle(0x202024, 1).fillRect(0, 0, 1, h).fillRect(w - 1, 0, 1, h);
    rt.draw(g, 0, 0);
    g.destroy();
    if (so.roof) {
      const roofKey = `strip_${so.roof}_${t}`;
      if (s.textures.exists(roofKey)) {
        const ts = s.make.tileSprite({ x: 0, y: 0, width: w, height: 6, key: roofKey }, false).setOrigin(0, 0);
        rt.draw(ts, 0, 0);
        ts.destroy();
      }
    }
    rt.saveTexture(key);
    this.textures.push(key);
    rt.destroy();
    s.add.image(so.x, so.y, key).setOrigin(0, 0).setDepth(DEPTH.solids);
  }

  /** Update parallax layers for the camera position. */
  update(cam: Phaser.Cameras.Scene2D.Camera, time: number): void {
    const Hs = this.scene.scale.height;
    const maxScrollY = Math.max(1, this.level.height - Hs);
    const yNorm = cam.scrollY - maxScrollY; // 0 at bottom, negative when looking up
    this.far.tilePositionX = cam.scrollX * 0.12;
    this.far.y = Math.round(Hs - 150 - 40 - yNorm * 0.12);
    this.mid.tilePositionX = cam.scrollX * 0.25;
    this.mid.y = Math.round(Hs - 190 + 10 - yNorm * 0.25);
    for (const w of this.water) w.tilePositionX = Math.floor(time / 120) % 32;
  }

  destroy(): void {
    for (const k of this.textures) if (this.scene.textures.exists(k)) this.scene.textures.remove(k);
    this.textures = [];
  }
}
