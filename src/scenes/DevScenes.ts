import Phaser from 'phaser';
import { App } from '../core/App';
import { BaseScene } from './BaseScene';
import { COLORS, panel, para, txt } from '../ui/widgets';
import { t } from '../localization/i18n';
import type { RawInput } from '../input/InputManager';
import type { CharMeta } from '../entities/RunnerSprite';
import { fromTiled } from '../levels/tiled';
import { validateLevel } from '../levels/validate';
import type { TiledMap } from '../levels/types';

/**
 * Animation laboratory + asset gallery (dev only): every animation of both
 * runners, frame-by-frame stepping, zoom, origin/anchor markers, and a
 * gallery of all environment props and decor.
 */
export class LabScene extends BaseScene {
  private char = 'dex';
  private anim = 0;
  private frame = 0;
  private playing = true;
  private zoom = 3;
  private acc = 0;
  private sprite!: Phaser.GameObjects.Sprite;
  private info!: Phaser.GameObjects.BitmapText;
  private marker!: Phaser.GameObjects.Graphics;
  private names: string[] = [];
  private gallery = false;
  private galleryObjs: Phaser.GameObjects.GameObject[] = [];

  constructor() { super('Lab'); }
  create(): void {
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x5a6a78).setOrigin(0, 0);
    for (let x = 0; x < this.scale.width; x += 16) this.add.rectangle(x, 0, 1, this.scale.height, 0x66788a).setOrigin(0, 0);
    txt(this, 6, 4, t('lab.title'), 'big', COLORS.gold);
    txt(this, 6, this.scale.height - 12, `${t('lab.help')} · G GALLERY`, 'small', COLORS.ink);
    this.sprite = this.add.sprite(170, 190, this.char, 0);
    this.marker = this.add.graphics();
    this.info = txt(this, 300, 30, '', 'small');
    this.loadChar();
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: 'Lab' };
  }
  private meta(): CharMeta { return this.cache.json.get(`${this.char}_meta`) as CharMeta; }
  private loadChar(): void {
    this.names = Object.keys(this.meta().animations);
    this.sprite.setTexture(this.char, 0);
  }
  private toggleGallery(): void {
    this.gallery = !this.gallery;
    this.galleryObjs.forEach((o) => o.destroy());
    this.galleryObjs = [];
    this.sprite.setVisible(!this.gallery);
    this.info.setVisible(!this.gallery);
    this.marker.setVisible(!this.gallery);
    if (!this.gallery) return;
    const keys = this.textures.getTextureKeys().filter((k) => k.startsWith('prop_') || k.startsWith('decor_') || k === 'finish' || k === 'pole');
    let x = 8, y = 24, rowH = 0;
    for (const k of keys.sort()) {
      const img = this.add.image(x, y, k).setOrigin(0, 0);
      const w = img.width, h = img.height;
      if (x + w > this.scale.width - 8) { x = 8; y += rowH + 10; rowH = 0; img.setPosition(x, y); }
      this.galleryObjs.push(img, txt(this, x, y + h + 1, k.replace(/^(prop|decor)_/, ''), 'small', COLORS.ink).setScale(0.5));
      x += Math.max(w, 30) + 6;
      rowH = Math.max(rowH, h);
    }
    const p = panel(this, 6, y + rowH + 12, 120, 50);
    this.galleryObjs.push(p);
    ['day', 'sunset', 'night'].forEach((tt, i) => this.galleryObjs.push(this.add.image(10 + i * 40, y + rowH + 16, `facades_${tt}`, 0).setOrigin(0, 0).setScale(0.5)));
  }
  protected override tick(inp: RawInput, dt: number): void {
    const p = inp.pressed;
    const kb = this.input.keyboard;
    if (p.back) { this.go('MainMenu'); return; }
    if (kb?.checkDown(kb.addKey('G'), 300)) this.toggleGallery();
    if (this.gallery) return;
    if (p.up) { this.anim = (this.anim + this.names.length - 1) % this.names.length; this.frame = 0; }
    if (p.down) { this.anim = (this.anim + 1) % this.names.length; this.frame = 0; }
    const a = this.meta().animations[this.names[this.anim]!]!;
    if (p.left) { this.playing = false; this.frame = (this.frame + a.frames - 1) % a.frames; }
    if (p.right) { this.playing = false; this.frame = (this.frame + 1) % a.frames; }
    if (p.action) this.playing = !this.playing;
    if (kb?.checkDown(kb.addKey('C'), 300)) { this.char = this.char === 'dex' ? 'nova' : 'dex'; this.loadChar(); }
    if (kb?.checkDown(kb.addKey('Z'), 300)) this.zoom = this.zoom === 3 ? 2 : this.zoom === 2 ? 4 : 3;
    if (this.playing) {
      this.acc += dt * (a.fps || 8);
      while (this.acc >= 1) { this.acc -= 1; this.frame = (this.frame + 1) % a.frames; }
    }
    const meta = this.meta();
    this.sprite.setFrame(a.row * meta.columns + this.frame).setScale(this.zoom).setOrigin(a.originX / meta.frameWidth, a.originY / meta.frameHeight);
    const g = this.marker;
    g.clear();
    g.lineStyle(1, 0xe74c2c).lineBetween(150, 190, 190, 190).lineBetween(170, 170, 170, 210);
    g.lineStyle(1, 0xf6c843, 0.5).strokeRect(170 - a.originX * this.zoom, 190 - a.originY * this.zoom, meta.frameWidth * this.zoom, meta.frameHeight * this.zoom);
    this.info.setText([
      `CHAR ${this.char.toUpperCase()}`,
      `ANIM ${this.anim + 1}/${this.names.length}`,
      this.names[this.anim]!.toUpperCase(),
      `FRAME ${this.frame + 1}/${a.frames}`,
      `FPS ${a.fps} ${a.loop ? 'LOOP' : 'ONCE'}`,
      `ORIGIN ${a.originX},${a.originY}`,
      `ZOOM x${this.zoom}`,
      this.playing ? 'PLAYING' : 'PAUSED',
    ].join('\n').toUpperCase());
  }
}

/** Runs the level validator against every location (dev only). */
export class ValidatorScene extends BaseScene {
  private out!: Phaser.GameObjects.BitmapText;
  constructor() { super('Validator'); }
  create(): void {
    this.backdrop('night', 'city', 0.6);
    this.title('val.title');
    panel(this, 10, 30, this.scale.width - 20, 224);
    this.out = para(this, 18, 38, t('splash.loading'), this.scale.width - 36);
    this.load.setPath('assets/');
    for (const l of App.locations) if (!this.cache.json.exists(`level_${l.id}`)) this.load.json(`level_${l.id}`, `levels/${l.id}.json`);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.run());
    this.load.start();
  }
  private run(): void {
    const lines: string[] = [];
    for (const l of App.locations) {
      const map = this.cache.json.get(`level_${l.id}`) as TiledMap | undefined;
      if (!map) { lines.push(`${l.id}: ${t('err.load')}`); continue; }
      const issues = validateLevel(fromTiled(map));
      lines.push(`${l.id.toUpperCase()}: ${issues.length ? issues.map((i) => `${i.severity.toUpperCase()} ${i.message}`).join('; ') : t('val.ok')}  (${map.layers[0]!.objects.length} SOLIDS)`);
    }
    this.out.setText(lines.join('\n').toUpperCase());
  }
  protected override tick(inp: RawInput): void { if (inp.pressed.back || inp.pressed.confirm) this.go('MainMenu'); }
}
