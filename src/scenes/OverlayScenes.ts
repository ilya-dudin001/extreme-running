import Phaser from 'phaser';
import { App } from '../core/App';
import { BaseScene } from './BaseScene';
import { COLORS, MenuList, panel, para, txt, up } from '../ui/widgets';
import { t } from '../localization/i18n';
import type { RawInput } from '../input/InputManager';
import type { MissionResult } from '../gameplay/missions/MissionRuntime';
import { formatTime } from '../utils/rng';
import { isLocationUnlocked, nextMission, isMissionUnlocked } from '../gameplay/missions/Progression';
import type { GameScene } from './GameScene';

export class PauseScene extends Phaser.Scene {
  private menu!: MenuList;
  private d!: { locationId: string; missionId: string };
  constructor() { super('Pause'); }
  init(d: { locationId: string; missionId: string }): void { this.d = d; }
  create(): void {
    const W = this.scale.width, Hh = this.scale.height;
    this.add.rectangle(0, 0, W, Hh, 0x202024, 0.7).setOrigin(0, 0);
    panel(this, W / 2 - 90, 60, 180, 120);
    txt(this, W / 2, 70, t('pause.title'), 'big', COLORS.gold).setOrigin(0.5, 0);
    App.audio.suspend();
    const items = [
      { id: 'resume', label: () => t('pause.resume'), onSelect: () => this.resume() },
      { id: 'restart', label: () => t('pause.restart'), onSelect: () => this.restart(), enabled: () => !App.session.tournament },
      { id: 'settings', label: () => t('pause.settings'), onSelect: () => { this.scene.launch('Settings', { overlay: true }); this.scene.pause(); } },
      { id: 'quit', label: () => t('pause.quit'), onSelect: () => this.quit() },
    ];
    this.menu = new MenuList(this, items, W / 2, 100, { center: true, width: 150, spacing: 16 });
    this.events.on(Phaser.Scenes.Events.RESUME, () => App.audio.suspend());
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: 'Pause' };
  }
  private resume(): void {
    App.audio.resume();
    App.input.flush();
    this.scene.stop();
    this.scene.resume('Game');
    const g = this.scene.get('Game') as GameScene;
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: 'Game', state: () => ({ x: g.ctrl.x, y: g.ctrl.y, state: g.ctrl.state, score: g.flow.score, running: g.running, ended: g.ended, time: g.mission.time, events: g.lastEvents.slice(-20) }) };
  }
  private restart(): void {
    App.audio.resume();
    this.scene.stop();
    const g = this.scene.get('Game') as GameScene;
    this.scene.stop('Hud');
    g.scene.restart({ locationId: this.d.locationId, missionId: this.d.missionId });
  }
  private quit(): void {
    App.audio.resume();
    this.scene.stop('Hud');
    this.scene.stop('Game');
    this.scene.stop();
    if (App.session.tournament) {
      const tr = App.session.tournament;
      tr.players[tr.turn]!.results[tr.round] = null;
      this.scene.start('Tournament', { step: 'advance' });
    } else this.scene.start(App.session.quickRun ? 'MainMenu' : 'Mission', { locationId: this.d.locationId });
  }
  override update(): void {
    const inp = App.input.poll();
    this.menu.handle(inp);
    if (inp.pressed.pause || inp.pressed.back) this.resume();
  }
}

export class ResultsScene extends BaseScene {
  private menu!: MenuList;
  private d!: { result: MissionResult; newRecord: boolean; locationId: string };
  constructor() { super('Results'); }
  init(d: { result: MissionResult; newRecord: boolean; locationId: string }): void { this.d = d; }
  create(): void {
    const r = this.d.result;
    const l = App.location(this.d.locationId)!;
    this.backdrop(l.timeOfDay, 'city', 0.5);
    const W = this.scale.width;
    const starsBefore = App.save.totalStars() - (r.success ? 0 : 0);
    panel(this, 60, 14, W - 120, 236);
    txt(this, W / 2, 24, t(r.success ? 'res.complete' : 'res.failed'), 'big', r.success ? COLORS.gold : COLORS.accent).setOrigin(0.5, 0);
    const ms = App.missionSummary(r.missionId);
    if (ms) txt(this, W / 2, 42, t(ms.mission.nameKey), 'small', COLORS.ink).setOrigin(0.5, 0);
    if (!r.success && r.failReason) txt(this, W / 2, 54, t(`res.fail.${r.failReason}`), 'small', COLORS.accent).setOrigin(0.5, 0);
    const rows: [string, string][] = [
      [t('res.time'), formatTime(r.time)],
      [t('res.score'), String(r.score)],
    ];
    if (r.totalFlags) rows.push([t('res.flags'), `${r.flags}/${r.totalFlags}`]);
    if (r.rivalTime !== null) rows.push([t('res.rival'), formatTime(r.rivalTime)]);
    rows.push([t('res.best_combo'), String(r.bestCombo)], [t('res.max_flow'), `x${r.maxMultiplier}`], [t('res.stumbles'), String(r.stumbles)]);
    rows.push([t('res.medal'), t(`medal.${r.medal}`)]);
    rows.forEach(([k, v], i) => {
      txt(this, 90, 70 + i * 13, k, 'small', COLORS.dim);
      txt(this, W - 90, 70 + i * 13, v, 'small', COLORS.ink).setOrigin(1, 0);
    });
    if (r.success) this.add.image(W / 2, 72 + rows.length * 13 + 4, 'icons', { none: 7, bronze: 4, silver: 5, gold: 6 }[r.medal]).setOrigin(0.5, 0).setScale(2);
    if (this.d.newRecord) txt(this, W / 2, 56, t('res.new_record'), 'small', COLORS.green).setOrigin(0.5, 0);
    void starsBefore;
    const items = [];
    if (App.session.tournament) {
      items.push({ id: 'continue', label: () => t('tour.continue'), onSelect: () => this.go('Tournament', { step: 'advance' }) });
    } else {
      items.push({ id: 'retry', label: () => t('res.retry'), onSelect: () => this.go('Game', { locationId: this.d.locationId, missionId: r.missionId }) });
      const nm = nextMission(App.locations, r.missionId);
      const stars = App.save.totalStars();
      if (nm && isLocationUnlocked(nm.loc, stars) && isMissionUnlocked(nm.loc, nm.index, (id) => App.save.data.missions[id])) {
        items.push({ id: 'next', label: () => t('res.next'), onSelect: () => this.go('Briefing', { locationId: nm.loc.id, missionId: nm.loc.missions[nm.index]!.id }) });
      }
      items.push({ id: 'missions', label: () => t('res.missions'), onSelect: () => this.go(App.session.quickRun ? 'MainMenu' : 'Mission', { locationId: this.d.locationId }) });
      // unlocked a new location?
      const newly = App.locations.find((loc) => isLocationUnlocked(loc, stars) && loc.unlockStars > stars - r.stars && loc.unlockStars > 0 && r.stars > 0);
      if (newly) txt(this, W / 2, 196, t('res.unlocked'), 'small', COLORS.green).setOrigin(0.5, 0);
    }
    this.menu = new MenuList(this, items, W / 2, 210, { center: true, width: 160, spacing: 12 });
    App.audio.playMusic('track_menu');
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: 'Results', result: r };
  }
  protected override tick(inp: RawInput): void { this.menu.handle(inp); }
}

export class RecordsScene extends BaseScene {
  private page = 0;
  private body!: Phaser.GameObjects.BitmapText;
  private rows: Phaser.GameObjects.BitmapText[] = [];
  private stats!: Phaser.GameObjects.BitmapText;
  constructor() { super('Records'); }
  create(): void {
    this.backdrop('night');
    this.title('rec.title');
    const W = this.scale.width;
    panel(this, 14, 34, 300, 214);
    panel(this, 320, 34, 146, 214);
    this.body = txt(this, 22, 42, '', 'small');
    this.stats = para(this, 328, 42, '', 132);
    this.footer(`← → ${App.locations.length}   ESC ${t('menu.back')}`);
    const s = App.save;
    const all = App.locations.flatMap((l) => l.missions);
    const medals = { gold: 0, silver: 0, bronze: 0 };
    let total = 0;
    for (const m of all) { const r = s.data.missions[m.id]; if (r?.medal && r.medal !== 'none') medals[r.medal]++; total += r?.bestScore ?? 0; }
    const fav = Object.entries(s.data.stats.trickCounts).filter(([k]) => k !== 'jump').sort((a, b) => b[1] - a[1])[0];
    const pt = s.data.stats.playTime;
    this.stats.setText(up([
      t('rec.stats'), '',
      t('rec.missions_done', { a: s.completedCount(), b: all.length }),
      t('rec.medals', { g: medals.gold, s: medals.silver, b: medals.bronze }),
      t('rec.total_score', { n: total }),
      t('rec.playtime', { t: `${Math.floor(pt / 3600)}:${String(Math.floor((pt % 3600) / 60)).padStart(2, '0')}` }),
      t('rec.runs', { n: s.data.stats.runs }),
      t('rec.tricks', { n: s.data.stats.tricks }),
      t('rec.distance', { n: Math.round(s.data.stats.distance) }),
      t('rec.favorite', { t: fav ? t(`trick.${fav[0]}`) : t('rec.none') }),
    ].join('\n')));
    this.render();
    void W;
  }
  private render(): void {
    const l = App.locations[this.page]!;
    this.body.setText(up(`${this.page + 1}/${App.locations.length}  ${t(l.nameKey)}`)).setTint(COLORS.gold);
    this.rows.forEach((r) => r.destroy());
    this.rows = [];
    l.missions.forEach((m, i) => {
      const r = App.save.data.missions[m.id];
      const v = !r?.completed ? '-' : m.type === 'score' ? String(r.bestScore) : formatTime(r.bestTime ?? 0);
      const y = 62 + i * 30;
      this.rows.push(txt(this, 22, y, `${i + 1}. ${t(m.nameKey)}`, 'small'));
      this.rows.push(txt(this, 32, y + 10, t(`type.${m.type}`), 'small', COLORS.dim));
      this.rows.push(txt(this, 248, y + 4, v, 'small', COLORS.ink).setOrigin(1, 0));
      this.rows.push(this.add.image(296, y + 3, 'icons', { none: 7, bronze: 4, silver: 5, gold: 6 }[r?.medal ?? 'none']).setOrigin(1, 0) as unknown as Phaser.GameObjects.BitmapText);
    });
  }
  protected override tick(inp: RawInput): void {
    const p = inp.pressed;
    if (p.left || p.right) { this.page = (this.page + (p.left ? -1 : 1) + App.locations.length) % App.locations.length; App.audio.sfx('menu_move'); this.render(); }
    if (p.back || p.confirm) { App.audio.sfx('menu_back'); this.go('MainMenu'); }
  }
}

export class InfoScene extends BaseScene {
  private kind: 'HowTo' | 'Credits';
  constructor(kind: 'HowTo' | 'Credits') { super(kind); this.kind = kind; }
  create(): void {
    this.backdrop(this.kind === 'HowTo' ? 'day' : 'night');
    const W = this.scale.width;
    panel(this, 16, 30, W - 32, 222);
    if (this.kind === 'HowTo') {
      this.title('how.title');
      para(this, 26, 38, [t('how.p1'), '', t('how.classic'), '', t('how.modern'), '', t('how.flow'), '', t('how.landing'), '', t('how.modes'), '', t('how.other')].join('\n'), W - 52);
    } else {
      this.title('cred.title');
      this.add.image(W / 2, 70, 'logo').setOrigin(0.5).setScale(0.6);
      para(this, 30, 110, [t('cred.l1'), '', t('cred.l2'), '', t('cred.l3'), '', t('cred.l4'), '', t('cred.l5')].join('\n'), W - 60);
    }
    this.footer(`ESC ${t('menu.back')}`);
    this.input.once('pointerdown', () => this.go('MainMenu'));
  }
  protected override tick(inp: RawInput): void {
    if (inp.pressed.back || inp.pressed.confirm || inp.pressed.action) { App.audio.sfx('menu_back'); this.go('MainMenu'); }
  }
}
export class HowToScene extends InfoScene { constructor() { super('HowTo'); } }
export class CreditsScene extends InfoScene { constructor() { super('Credits'); } }
