import Phaser from 'phaser';
import { App } from '../core/App';
import { COLORS, MenuList, panel, txt } from '../ui/widgets';
import { t } from '../localization/i18n';
import { layout } from '../ui/Layout';
import type { RawInput } from '../input/InputManager';

/** Settings; works as a full scene from the menu or as an overlay over Pause. */
export class SettingsScene extends Phaser.Scene {
  private menu!: MenuList;
  private overlay = false;
  private back = 'MainMenu';
  private msg!: Phaser.GameObjects.BitmapText;
  private resetArmed = false;
  constructor() { super('Settings'); }
  init(d: { overlay?: boolean; back?: string }): void { this.overlay = !!d.overlay; this.back = d.back ?? 'MainMenu'; this.resetArmed = false; }

  create(): void {
    const W = this.scale.width, Hh = this.scale.height;
    if (this.overlay) this.add.rectangle(0, 0, W, Hh, 0x202024, 0.9).setOrigin(0, 0);
    else {
      this.add.image(0, 0, 'sky_night').setOrigin(0, 0).setDisplaySize(W, Hh);
      this.add.rectangle(0, 0, W, Hh, 0x202024, 0.5).setOrigin(0, 0);
    }
    txt(this, W / 2, 8, t('set.title'), 'big', COLORS.gold).setOrigin(0.5, 0);
    panel(this, 60, 28, W - 120, 230);
    const s = () => App.save.data.settings;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const onoff = (v: boolean) => t(v ? 'set.on' : 'set.off');
    const adj = (k: 'music' | 'sfx' | 'ambient' | 'touchOpacity', d: number) => { s()[k] = Math.round(Math.max(0, Math.min(1, s()[k] + d)) * 10) / 10; this.apply(); };
    const items = [
      { id: 'lang', label: () => t('set.language'), value: () => (s().lang === 'ru' ? 'РУССКИЙ' : 'ENGLISH'), onLeft: () => this.toggleLang(), onRight: () => this.toggleLang() },
      { id: 'controls', label: () => t('set.controls'), value: () => t(s().controls === 'classic' ? 'set.classic' : 'set.modern'), onLeft: () => this.toggleControls(), onRight: () => this.toggleControls() },
      { id: 'music', label: () => t('set.music'), value: () => pct(s().music), onLeft: () => adj('music', -0.1), onRight: () => adj('music', 0.1) },
      { id: 'sfx', label: () => t('set.sfx'), value: () => pct(s().sfx), onLeft: () => adj('sfx', -0.1), onRight: () => adj('sfx', 0.1) },
      { id: 'ambient', label: () => t('set.ambient'), value: () => pct(s().ambient), onLeft: () => adj('ambient', -0.1), onRight: () => adj('ambient', 0.1) },
      { id: 'mute', label: () => t('set.mute'), value: () => onoff(s().muted), onLeft: () => { s().muted = !s().muted; this.apply(); }, onRight: () => { s().muted = !s().muted; this.apply(); } },
      { id: 'touch', label: () => t('set.touch'), value: () => t(s().touch === 'auto' ? 'set.auto' : s().touch === 'on' ? 'set.on' : 'set.off'), onLeft: () => this.cycleTouch(-1), onRight: () => this.cycleTouch(1) },
      { id: 'touchSize', label: () => t('set.touch_size'), value: () => pct(s().touchSize), onLeft: () => { s().touchSize = Math.max(0.6, Math.round((s().touchSize - 0.1) * 10) / 10); this.apply(); }, onRight: () => { s().touchSize = Math.min(1.6, Math.round((s().touchSize + 0.1) * 10) / 10); this.apply(); } },
      { id: 'touchOpacity', label: () => t('set.touch_opacity'), value: () => pct(s().touchOpacity), onLeft: () => adj('touchOpacity', -0.1), onRight: () => adj('touchOpacity', 0.1) },
      { id: 'left', label: () => t('set.left_handed'), value: () => onoff(s().leftHanded), onLeft: () => { s().leftHanded = !s().leftHanded; this.apply(); }, onRight: () => { s().leftHanded = !s().leftHanded; this.apply(); } },
      { id: 'ghost', label: () => t('set.ghost'), value: () => onoff(s().ghost), onLeft: () => { s().ghost = !s().ghost; this.apply(); }, onRight: () => { s().ghost = !s().ghost; this.apply(); } },
      { id: 'hints', label: () => t('set.hints'), value: () => onoff(s().hints), onLeft: () => { s().hints = !s().hints; this.apply(); }, onRight: () => { s().hints = !s().hints; this.apply(); } },
      { id: 'tricknames', label: () => t('set.tricknames'), value: () => onoff(!!s().trickNames), onLeft: () => { s().trickNames = !s().trickNames; this.apply(); }, onRight: () => { s().trickNames = !s().trickNames; this.apply(); } },
      { id: 'shake', label: () => t('set.shake'), value: () => onoff(s().shake), onLeft: () => { s().shake = !s().shake; this.apply(); }, onRight: () => { s().shake = !s().shake; this.apply(); } },
      { id: 'fullscreen', label: () => t('set.fullscreen'), value: () => onoff(this.scale.isFullscreen), onSelect: () => this.toggleFullscreen(), enabled: () => this.sys.game.device.fullscreen.available },
      { id: 'export', label: () => t('set.export'), onSelect: () => this.exportSave(), enabled: () => !this.overlay },
      { id: 'import', label: () => t('set.import'), onSelect: () => this.importSave(), enabled: () => !this.overlay },
      { id: 'reset', label: () => t('set.reset'), onSelect: () => this.reset(), enabled: () => !this.overlay },
      { id: 'back', label: () => t('menu.back'), onSelect: () => this.close() },
    ];
    this.menu = new MenuList(this, items, 80, 36, { width: W - 160, spacing: 12, visible: 17 });
    this.msg = txt(this, W / 2, Hh - 12, '', 'small', COLORS.green).setOrigin(0.5, 0);
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: 'Settings' };
  }

  private apply(): void {
    App.save.save();
    App.applySettings();
    layout.relayout();
    this.menu.refresh();
  }
  private toggleLang(): void { App.save.data.settings.lang = App.save.data.settings.lang === 'ru' ? 'en' : 'ru'; this.apply(); this.scene.restart({ overlay: this.overlay, back: this.back }); }
  private toggleControls(): void { App.save.data.settings.controls = App.save.data.settings.controls === 'classic' ? 'modern' : 'classic'; this.apply(); }
  private cycleTouch(d: number): void {
    const order: ('auto' | 'on' | 'off')[] = ['auto', 'on', 'off'];
    const i = order.indexOf(App.save.data.settings.touch);
    App.save.data.settings.touch = order[(i + d + 3) % 3]!;
    this.apply();
  }
  private toggleFullscreen(): void {
    if (this.scale.isFullscreen) this.scale.stopFullscreen();
    else this.scale.startFullscreen();
    this.time.delayedCall(300, () => { layout.relayout(); this.menu.refresh(); });
  }
  private exportSave(): void {
    const blob = new Blob([App.save.export()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'urban-flow-save.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    this.flash(t('set.export_ok'), COLORS.green);
  }
  private importSave(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      void f.text().then((text) => {
        const ok = App.save.import(text);
        App.applySettings();
        this.flash(t(ok ? 'set.import_ok' : 'set.import_fail'), ok ? COLORS.green : COLORS.accent);
      });
    };
    input.click();
  }
  private reset(): void {
    if (!this.resetArmed) { this.resetArmed = true; this.flash(t('set.reset_confirm'), COLORS.accent); return; }
    App.save.reset();
    this.resetArmed = false;
    this.flash(t('set.reset_done'), COLORS.green);
  }
  private flash(s: string, c: number): void { this.msg.setText(s.toLocaleUpperCase('ru-RU')).setTint(c); }
  private close(): void {
    App.save.save();
    if (this.overlay) { this.scene.stop(); this.scene.resume('Pause'); return; }
    this.scene.start(this.back);
  }
  override update(): void {
    const inp: RawInput = App.input.poll();
    if (Object.values(inp.pressed).some(Boolean)) App.audio.unlock();
    this.menu.handle(inp);
    if (inp.pressed.back) this.close();
  }
}
