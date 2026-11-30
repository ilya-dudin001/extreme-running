import Phaser from 'phaser';
import { App } from '../core/App';
import { BaseScene } from './BaseScene';
import { COLORS, MenuList, panel, para, txt, up } from '../ui/widgets';
import { t } from '../localization/i18n';
import type { RawInput } from '../input/InputManager';
import { completionPercent, isLocationUnlocked, isMissionUnlocked } from '../gameplay/missions/Progression';
import { loadLevelAssets } from './BootScene';
import { fromTiled } from '../levels/tiled';
import { validateLevel } from '../levels/validate';
import type { TiledMap } from '../levels/types';
import { formatTime } from '../utils/rng';
import type { CharMeta } from '../entities/RunnerSprite';
import { RunnerSprite } from '../entities/RunnerSprite';

const MEDAL_FRAME: Record<string, number> = { none: 7, bronze: 4, silver: 5, gold: 6 };

export class SplashScene extends BaseScene {
  private blink!: Phaser.GameObjects.BitmapText;
  private tt = 0;
  constructor() { super('Splash'); }
  create(): void {
    this.backdrop('sunset', 'city', 0.2);
    const W = this.scale.width;
    this.add.image(W / 2, 92, 'logo').setOrigin(0.5);
    txt(this, W / 2, 140, t('app.tagline'), 'small', COLORS.ink).setOrigin(0.5, 0);
    this.blink = txt(this, W / 2, 200, t('splash.press'), 'small', COLORS.gold).setOrigin(0.5, 0);
    this.input.once('pointerdown', () => this.next());
    App.audio.playMusic('track_menu');
  }
  private next(): void { App.audio.unlock(); App.audio.playMusic('track_menu'); this.go('MainMenu'); }
  protected override tick(inp: RawInput, dt: number): void {
    this.tt += dt;
    this.blink.setVisible(Math.floor(this.tt * 2) % 2 === 0);
    if (Object.values(inp.pressed).some(Boolean)) this.next();
  }
}

export class MainMenuScene extends BaseScene {
  private menu!: MenuList;
  constructor() { super('MainMenu'); }
  create(): void {
    this.backdrop('sunset');
    const W = this.scale.width;
    this.add.image(W / 2, 46, 'logo').setOrigin(0.5).setScale(0.75);
    const items = [
      { id: 'play', label: () => t('menu.play'), onSelect: () => this.go('Character', { next: 'Location' }) },
      { id: 'quick', label: () => t('menu.quick'), onSelect: () => this.quickRun() },
      { id: 'tournament', label: () => t('menu.tournament'), onSelect: () => this.go('Tournament', { step: 'setup' }) },
      { id: 'records', label: () => t('menu.records'), onSelect: () => this.go('Records') },
      { id: 'settings', label: () => t('menu.settings'), onSelect: () => this.go('Settings', { back: 'MainMenu' }) },
      { id: 'howto', label: () => t('menu.howto'), onSelect: () => this.go('HowTo') },
      { id: 'credits', label: () => t('menu.credits'), onSelect: () => this.go('Credits') },
    ];
    if (App.dev) {
      items.push({ id: 'lab', label: () => t('menu.lab'), onSelect: () => this.go('Lab') });
      items.push({ id: 'validator', label: () => t('menu.validator'), onSelect: () => this.go('Validator') });
    }
    panel(this, W / 2 - 96, 86, 192, items.length * 14 + 12);
    this.menu = new MenuList(this, items, W / 2, 93, { center: true, width: 180 });
    const pct = completionPercent(App.locations, (id) => App.save.data.missions[id]);
    this.footer(`${t('menu.completion', { p: pct })}   ${t('menu.stars', { n: App.save.totalStars() })}   V0.1`);
    App.audio.playMusic('track_menu');
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: 'MainMenu' };
  }
  private quickRun(): void {
    // random unlocked mission
    const stars = App.save.totalStars();
    const pool: { loc: string; mission: string }[] = [];
    for (const l of App.locations) {
      if (!isLocationUnlocked(l, stars)) continue;
      l.missions.forEach((m, i) => { if (isMissionUnlocked(l, i, (id) => App.save.data.missions[id])) pool.push({ loc: l.id, mission: m.id }); });
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    App.session.quickRun = true;
    App.session.tournament = null;
    this.go('Briefing', { locationId: pick.loc, missionId: pick.mission });
  }
  protected override tick(inp: RawInput): void { this.menu.handle(inp); }
}

export class CharacterScene extends BaseScene {
  private sel = 0;
  private sprites: RunnerSprite[] = [];
  private labels: Phaser.GameObjects.BitmapText[] = [];
  private bio!: Phaser.GameObjects.BitmapText;
  private next = 'Location';
  constructor() { super('Character'); }
  init(d: { next?: string }): void { this.next = d.next ?? 'Location'; }
  create(): void {
    this.backdrop('day');
    this.title('char.title');
    const W = this.scale.width;
    this.sel = App.save.data.character === 'nova' ? 1 : 0;
    this.sprites = [];
    this.labels = [];
    ['dex', 'nova'].forEach((c, i) => {
      const x = W / 2 + (i === 0 ? -80 : 80);
      panel(this, x - 50, 44, 100, 120);
      const rs = new RunnerSprite(this, c, this.cache.json.get(`${c}_meta`) as CharMeta);
      rs.sprite.setScale(2);
      rs.sprite.setPosition(x, 150);
      this.sprites.push(rs);
      this.labels.push(txt(this, x, 170, t(`char.${c}`), 'big').setOrigin(0.5, 0));
      const z = this.add.zone(x - 50, 44, 100, 150).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => { if (this.sel === i) this.confirm(); else { this.sel = i; App.audio.sfx('menu_move'); } });
    });
    this.bio = para(this, 40, 200, '', W - 80, COLORS.ink);
    txt(this, W / 2, 236, t('char.same'), 'small', COLORS.dim).setOrigin(0.5, 0);
    this.footer('← →  ENTER   ESC');
  }
  private confirm(): void {
    App.save.data.character = this.sel === 0 ? 'dex' : 'nova';
    App.save.save();
    App.audio.sfx('menu_select');
    this.go(this.next);
  }
  protected override tick(inp: RawInput, dt: number): void {
    const p = inp.pressed;
    if (p.left || p.right) { this.sel = 1 - this.sel; App.audio.sfx('menu_move'); }
    if (p.confirm || p.action) this.confirm();
    if (p.back) { App.audio.sfx('menu_back'); this.go('MainMenu'); }
    this.sprites.forEach((s, i) => {
      const anim = i === this.sel ? 'sprint' : 'idle';
      const v = { anim, progress: null, speedScale: 1, facing: 1 as const, anchorX: 0, anchorY: 0, anchored: false };
      s.update(v, this.scale.width / 2 + (i === 0 ? -80 : 80), 150, dt);
      s.sprite.setScale(2);
      this.labels[i]!.setTint(i === this.sel ? COLORS.gold : COLORS.dim);
    });
    const id = this.sel === 0 ? 'dex' : 'nova';
    this.bio.setText(up(t(`char.${id}.bio`)));
    this.bio.setX(Math.round(this.scale.width / 2 - this.bio.width / 2));
  }
}

export class LocationScene extends BaseScene {
  private menu!: MenuList;
  private info!: Phaser.GameObjects.BitmapText;
  constructor() { super('Location'); }
  create(): void {
    this.backdrop('day');
    this.title('loc.title');
    const stars = App.save.totalStars();
    const lookup = (id: string) => App.save.data.missions[id];
    panel(this, 20, 34, 270, 214);
    const items = App.locations.map((l) => ({
      id: l.id,
      label: () => (isLocationUnlocked(l, stars) ? t(l.nameKey) : `${t(l.nameKey)}`),
      value: () => {
        if (!isLocationUnlocked(l, stars)) return `*${l.unlockStars}`;
        const got = l.missions.reduce((a, m) => a + ({ none: 0, bronze: 1, silver: 2, gold: 3 }[lookup(m.id)?.medal ?? 'none']), 0);
        return `${got}/${l.missions.length * 3}`;
      },
      enabled: () => isLocationUnlocked(l, stars),
      onSelect: () => { App.session.locationId = l.id; this.go('Mission', { locationId: l.id }); },
    }));
    this.menu = new MenuList(this, items, 40, 42, { width: 236, spacing: 17 });
    const sel = App.locations.findIndex((l) => l.id === App.session.locationId);
    if (sel >= 0) { this.menu.index = sel; this.menu.refresh(); }
    panel(this, 298, 34, 164, 214);
    this.info = para(this, 306, 44, '', 150);
    this.footer(`${t('menu.stars', { n: stars })}   ESC ${t('menu.back')}`);
  }
  protected override tick(inp: RawInput): void {
    this.menu.handle(inp);
    if (inp.pressed.back) { App.audio.sfx('menu_back'); this.go('MainMenu'); }
    const l = App.locations[this.menu.index];
    if (l) {
      const stars = App.save.totalStars();
      const lines = [t(l.nameKey), '', ...l.missions.map((m) => `${App.save.data.missions[m.id]?.completed ? '*' : '-'} ${t(`type.${m.type}`)}`)];
      if (!isLocationUnlocked(l, stars)) lines.push('', t('loc.locked', { n: l.unlockStars }));
      this.info.setText(up(lines.join('\n')));
    }
  }
}

export class MissionScene extends BaseScene {
  private menu!: MenuList;
  private loc!: string;
  private desc!: Phaser.GameObjects.BitmapText;
  private medalIcon!: Phaser.GameObjects.Image;
  constructor() { super('Mission'); }
  init(d: { locationId: string }): void { this.loc = d.locationId; }
  create(): void {
    const l = App.location(this.loc)!;
    this.backdrop(l.timeOfDay, l.theme);
    txt(this, this.scale.width / 2, 10, t(l.nameKey), 'big', COLORS.gold).setOrigin(0.5, 0);
    const lookup = (id: string) => App.save.data.missions[id];
    panel(this, 20, 34, 250, 214);
    const items = l.missions.map((m, i) => ({
      id: m.id,
      label: () => `${i + 1}. ${t(m.nameKey)}`,
      value: () => (isMissionUnlocked(l, i, lookup) ? t(`medal.${lookup(m.id)?.medal ?? 'none'}`).slice(0, 3) : t('mission.locked')),
      enabled: () => isMissionUnlocked(l, i, lookup),
      onSelect: () => this.go('Briefing', { locationId: l.id, missionId: m.id }),
    }));
    this.menu = new MenuList(this, items, 40, 44, { width: 220, spacing: 18 });
    panel(this, 278, 34, 184, 214);
    this.desc = para(this, 286, 44, '', 170);
    this.medalIcon = this.add.image(440, 40, 'icons', 7).setOrigin(0, 0).setScale(1);
    App.session.tournament = null;
    App.session.quickRun = false;
    this.footer(`ENTER   ESC ${t('menu.back')}`);
  }
  protected override tick(inp: RawInput): void {
    this.menu.handle(inp);
    if (inp.pressed.back) { App.audio.sfx('menu_back'); this.go('Location'); }
    const l = App.location(this.loc)!;
    const m = l.missions[this.menu.index];
    if (!m) return;
    const r = App.save.data.missions[m.id];
    const lines = [t(`type.${m.type}`), '', t(m.briefKey), ''];
    if (r?.completed) lines.push(t('mission.best', { v: m.type === 'score' ? String(r.bestScore) : formatTime(r.bestTime ?? 0) }));
    this.desc.setText(up(lines.join('\n')));
    this.medalIcon.setFrame(MEDAL_FRAME[r?.medal ?? 'none']!);
  }
}

export class BriefingScene extends BaseScene {
  private d!: { locationId: string; missionId: string; autostart?: boolean };
  private ready = false;
  private menu: MenuList | null = null;
  constructor() { super('Briefing'); }
  init(d: { locationId: string; missionId: string; autostart?: boolean }): void { this.d = d; this.ready = false; this.menu = null; }
  create(): void {
    const l = App.location(this.d.locationId)!;
    this.backdrop(l.timeOfDay, 'city', 0.45);
    const loading = txt(this, this.scale.width / 2, 130, t('splash.loading'), 'small', COLORS.dim).setOrigin(0.5);
    loadLevelAssets(this, l.id, l.theme, l.timeOfDay, () => {
      loading.destroy();
      if (!App.levels.has(l.id)) {
        const map = this.cache.json.get(`level_${l.id}`) as TiledMap | undefined;
        if (!map) { txt(this, 20, 140, t('err.load'), 'small', COLORS.accent); return; }
        const level = fromTiled(map);
        const issues = validateLevel(level).filter((i) => i.severity === 'error');
        if (issues.length) {
          console.error('[level] validation errors', issues);
          if (App.dev) { para(this, 20, 60, `${t('err.level')}\n${issues.map((i) => i.message).join('\n')}`, 440, COLORS.accent); return; }
        }
        App.levels.set(l.id, level);
      }
      this.show();
    });
  }
  private show(): void {
    const level = App.levels.get(this.d.locationId)!;
    const m = level.missions.find((q) => q.id === this.d.missionId)!;
    const W = this.scale.width;
    panel(this, 30, 20, W - 60, 220);
    txt(this, W / 2, 28, t(`type.${m.type}`), 'small', COLORS.accent).setOrigin(0.5, 0);
    txt(this, W / 2, 40, t(m.nameKey), 'big', COLORS.gold).setOrigin(0.5, 0);
    para(this, 46, 64, t(m.briefKey), W - 92);
    const lines: string[] = [];
    lines.push(t('brief.time', { t: formatTime(m.timeLimit) }));
    if (m.type === 'flags') lines.push(t('brief.flags', { n: m.flags?.length ?? 0 }));
    if (m.type === 'score') lines.push(t('brief.target', { n: m.targetScore ?? 0 }));
    if (m.type === 'sprint' && m.rival) lines.push(t('brief.rival'));
    for (const o of m.objectives ?? []) {
      if (o.kind === 'trick') lines.push(t('obj.trick', { trick: o.trick === 'vault' ? t('obj.vault') : o.trick === 'any_roll' ? t('obj.any_roll') : t(`trick.${o.trick}`), n: o.count }));
      if (o.kind === 'multiplier') lines.push(t('obj.multiplier', { n: o.value }));
      if (o.kind === 'noStumble') lines.push(t('obj.noStumble'));
      if (o.kind === 'reachFinish') lines.push(t('obj.reachFinish'));
    }
    const md = m.medals;
    const fmt = (v: number) => (m.type === 'score' ? String(v) : formatTime(v));
    lines.push('', `${t('brief.medals')}: ${t('medal.gold')} ${fmt(md.gold)}  ${t('medal.silver')} ${fmt(md.silver)}  ${t('medal.bronze')} ${fmt(md.bronze)}`);
    lines.push(t('brief.controls', { scheme: t(App.save.data.settings.controls === 'modern' ? 'set.modern' : 'set.classic') }));
    para(this, 46, 112, lines.join('\n'), W - 92, COLORS.ink);
    const back = App.session.tournament ? 'Tournament' : App.session.quickRun ? 'MainMenu' : 'Mission';
    this.menu = new MenuList(this, [
      { id: 'start', label: () => t('brief.start'), onSelect: () => this.start() },
      { id: 'back', label: () => t('menu.back'), onSelect: () => this.go(back, { locationId: this.d.locationId, step: 'standings' }) },
    ], W / 2, 210, { center: true, width: 120, spacing: 13 });
    this.ready = true;
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: 'Briefing' };
    if (this.d.autostart) this.start();
  }
  private start(): void { this.go('Game', { locationId: this.d.locationId, missionId: this.d.missionId }); }
  protected override tick(inp: RawInput): void {
    if (!this.ready || !this.menu) return;
    this.menu.handle(inp);
    if (inp.pressed.back && !App.session.tournament) { App.audio.sfx('menu_back'); this.go(App.session.quickRun ? 'MainMenu' : 'Mission', { locationId: this.d.locationId }); }
  }
}
