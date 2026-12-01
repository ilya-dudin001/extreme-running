import Phaser from 'phaser';
import { App } from '../core/App';
import type { LocationSummary } from '../gameplay/missions/Progression';
import { FACADES } from '../rendering/LevelRenderer';

const TIMES = ['day', 'sunset', 'night'] as const;
const STRIPS = ['roof', 'roof_metal', 'street', 'grass', 'gravel', 'dock', 'beam', 'plank', 'slab', 'rail'];
const PROPS = ['bench', 'barrier', 'low_wall', 'ac_unit', 'vent', 'crate', 'dumpster', 'planter', 'railing', 'fence', 'container_red', 'container_blue', 'container_yellow', 'water_tank', 'chimney', 'stairs'];
const DECOR = ['antenna', 'dish', 'lamp', 'tree', 'bush', 'tag0', 'tag1', 'tag2', 'tag3', 'tag4', 'sign', 'pipe', 'fire_escape', 'clothesline', 'crane'];
void FACADES;

/** Loads the font + loader art, then everything shared by all scenes. */
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload(): void {
    this.load.setPath('assets/');
    this.load.bitmapFont('small', 'fonts/font_small.png', 'fonts/font_small.xml');
    this.load.bitmapFont('big', 'fonts/font_big.png', 'fonts/font_big.xml');
    this.load.image('logo', 'ui/logo.png');
    this.load.image('panel', 'ui/panel.png');
  }

  create(): void { this.scene.start('Preload'); }
}

export class PreloadScene extends Phaser.Scene {
  constructor() { super('Preload'); }

  preload(): void {
    const W = this.scale.width, Hh = this.scale.height;
    this.add.rectangle(0, 0, W, Hh, 0x202024).setOrigin(0, 0);
    this.add.image(W / 2, Hh / 2 - 30, 'logo').setOrigin(0.5);
    const barBg = this.add.rectangle(W / 2 - 80, Hh / 2 + 40, 160, 6, 0x343b43).setOrigin(0, 0);
    const bar = this.add.rectangle(W / 2 - 80, Hh / 2 + 40, 0, 6, 0xe74c2c).setOrigin(0, 0);
    void barBg;
    this.load.on('progress', (p: number) => { bar.width = 160 * p; });
    this.load.on('loaderror', (f: Phaser.Loader.File) => console.error('[load] failed', f.key, f.src));

    this.load.setPath('assets/');
    for (const c of ['dex', 'nova']) {
      this.load.spritesheet(c, `characters/${c}.png`, { frameWidth: 64, frameHeight: 96 });
      this.load.json(`${c}_meta`, `characters/${c}.json`);
    }
    for (const t of TIMES) {
      this.load.spritesheet(`facades_${t}`, `environments/facades_${t}.png`, { frameWidth: 64, frameHeight: 32 });
      for (const s of STRIPS) this.load.image(`strip_${s}_${t}`, `environments/strip_${s}_${t}.png`);
      this.load.image(`water_${t}`, `environments/water_${t}.png`);
      this.load.image(`sky_${t}`, `backgrounds/sky_${t}.png`);
      this.load.image(`far_city_${t}`, `backgrounds/far_city_${t}.png`);
      this.load.image(`mid_city_${t}`, `backgrounds/mid_city_${t}.png`);
    }
    for (const p of PROPS) this.load.image(`prop_${p}`, `environments/prop_${p}.png`);
    for (const d of DECOR) this.load.image(`decor_${d}`, `environments/decor_${d}.png`);
    this.load.image('pole', 'environments/pole.png');
    this.load.image('finish', 'environments/finish.png');
    this.load.spritesheet('flag', 'environments/flag.png', { frameWidth: 16, frameHeight: 24 });
    this.load.spritesheet('checkpoint', 'environments/checkpoint.png', { frameWidth: 12, frameHeight: 32 });
    this.load.spritesheet('particles', 'environments/particles.png', { frameWidth: 8, frameHeight: 8 });
    this.load.spritesheet('flow_word', 'ui/flow_word.png', { frameWidth: 48, frameHeight: 16 });
    this.load.spritesheet('icons', 'ui/icons.png', { frameWidth: 12, frameHeight: 12 });
    this.load.spritesheet('button', 'ui/button.png', { frameWidth: 24, frameHeight: 16 });
    this.load.json('levels_index', 'levels/index.json');
  }

  create(): void {
    this.anims.create({ key: 'flag_wave', frames: this.anims.generateFrameNumbers('flag', { start: 0, end: 3 }), frameRate: 8, repeat: -1 });
    App.locations = (this.cache.json.get('levels_index') as { locations: LocationSummary[] }).locations;
    (window as unknown as { __URBAN_FLOW_READY__?: boolean }).__URBAN_FLOW_READY__ = true;
    const params = new URLSearchParams(location.search);
    const direct = params.get('mission');
    if (direct && App.missionSummary(direct)) {
      const ms = App.missionSummary(direct)!;
      this.scene.start('Briefing', { locationId: ms.loc.id, missionId: direct, autostart: params.has('autostart') });
      return;
    }
    if (params.has('lab') && App.dev) { this.scene.start('Lab'); return; }
    this.scene.start('Splash');
  }
}

/** Lazily loads one location's JSON and its backgrounds. */
export function loadLevelAssets(scene: Phaser.Scene, locationId: string, theme: string, time: string, done: () => void): void {
  const needs: [string, string][] = [];
  const levelKey = `level_${locationId}`;
  if (!App.levels.has(locationId) && !scene.cache.json.exists(levelKey)) needs.push(['json', levelKey]);
  for (const k of [`far_${theme}_${time}`, `mid_${theme}_${time}`]) if (!scene.textures.exists(k)) needs.push(['image', k]);
  if (!needs.length) { done(); return; }
  scene.load.setPath('assets/');
  for (const [type, key] of needs) {
    if (type === 'json') scene.load.json(key, `levels/${locationId}.json`);
    else scene.load.image(key, `backgrounds/${key}.png`);
  }
  scene.load.once(Phaser.Loader.Events.COMPLETE, done);
  scene.load.start();
}
