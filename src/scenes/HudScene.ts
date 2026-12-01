import Phaser from 'phaser';
import type { GameScene } from './GameScene';
import { t } from '../localization/i18n';
import { formatTime } from '../utils/rng';
import { COLORS, panel, txt, up } from '../ui/widgets';
import { App } from '../core/App';

/** Screen-space HUD: timer, objectives, flags, score, FLOW bar, rival, tutorial hints, countdown. */
export class HudScene extends Phaser.Scene {
  private g!: GameScene;
  private timer!: Phaser.GameObjects.BitmapText;
  private obj!: Phaser.GameObjects.BitmapText;
  private score!: Phaser.GameObjects.BitmapText;
  private mult!: Phaser.GameObjects.BitmapText;
  private combo!: Phaser.GameObjects.BitmapText;
  private bar!: Phaser.GameObjects.Rectangle;
  private barBg!: Phaser.GameObjects.Rectangle;
  private tip!: Phaser.GameObjects.BitmapText;
  private tipPanel!: Phaser.GameObjects.NineSlice;
  private center!: Phaser.GameObjects.BitmapText;
  private rivalTxt!: Phaser.GameObjects.BitmapText;
  private shownScore = 0;
  private lastMult = 1;
  private pulse = 0;

  constructor() { super('Hud'); }

  init(data: { game: GameScene }): void { this.g = data.game; this.shownScore = 0; this.lastMult = 1; }

  create(): void {
    const W = this.scale.width;
    panel(this, 2, 2, 132, 34).setAlpha(0.9);
    this.add.image(8, 9, 'icons', 1).setOrigin(0, 0);
    this.timer = txt(this, 22, 6, '0:00.00', 'big');
    this.obj = txt(this, 8, 24, '', 'small', COLORS.ink);
    panel(this, W - 112, 2, 110, 34).setAlpha(0.9);
    this.score = txt(this, W - 8, 6, '0', 'big', COLORS.gold).setOrigin(1, 0);
    this.mult = txt(this, W - 106, 24, 'x1', 'small', COLORS.blue);
    this.barBg = this.add.rectangle(W - 88, 25, 80, 6, 0x343b43).setOrigin(0, 0);
    this.bar = this.add.rectangle(W - 88, 25, 0, 6, COLORS.blue).setOrigin(0, 0);
    this.add.rectangle(W - 88, 25, 80, 1, 0xffffff, 0.25).setOrigin(0, 0);
    this.combo = txt(this, W / 2, 6, '', 'small', COLORS.gold).setOrigin(0.5, 0);
    this.rivalTxt = txt(this, W / 2, 16, '', 'small', COLORS.accent).setOrigin(0.5, 0);
    this.tipPanel = panel(this, 40, 0, W - 80, 22).setAlpha(0.92).setVisible(false);
    this.tip = txt(this, W / 2, 0, '', 'small').setOrigin(0.5, 0).setMaxWidth(W - 96).setVisible(false);
    this.center = txt(this, W / 2, 100, '', 'big', COLORS.gold).setOrigin(0.5, 0.5).setScale(2);
  }

  override update(_t: number, delta: number): void {
    const g = this.g;
    if (!g || !g.mission) return;
    const dt = delta / 1000;
    const m = g.mission;
    const W = this.scale.width, Hh = this.scale.height;
    const left = m.def.type === 'score' || m.def.timeLimit < 900 ? m.timeLeft : m.time;
    this.timer.setText(formatTime(left)).setTint(m.timeLeft < 10 && Math.floor(m.time * 4) % 2 === 0 ? COLORS.accent : COLORS.ink);
    // objectives line
    let line = '';
    switch (m.def.type) {
      case 'flags': line = t('hud.flags', { a: m.collected.size, b: m.flagMarkers.length }); break;
      case 'score': line = `${t('brief.target', { n: m.def.targetScore ?? 0 })}`; break;
      case 'sprint': line = t('brief.rival'); break;
      case 'challenge': {
        const parts: string[] = [];
        m.objectives.forEach((o, i) => {
          if (o.kind === 'trick') parts.push(`${m.objectiveDone[i] ? '*' : ''}${trickShort(o.trick)} ${Math.min(o.count, m.objectiveProgress[i] ?? 0)}/${o.count}`);
          if (o.kind === 'multiplier') parts.push(`${m.objectiveDone[i] ? '*' : ''}FLOW x${o.value}`);
        });
        line = parts.join('  ') || t('obj.reachFinish');
      }
    }
    this.obj.setText(up(line));
    // score count-up
    const target = g.flow.score;
    this.shownScore += (target - this.shownScore) * Math.min(1, dt * 10);
    if (Math.abs(target - this.shownScore) < 1) this.shownScore = target;
    this.score.setText(String(Math.round(this.shownScore)));
    const mult = g.flow.multiplier;
    if (mult !== this.lastMult) { this.pulse = mult > this.lastMult ? 0.4 : 0; this.lastMult = mult; }
    this.pulse = Math.max(0, this.pulse - dt);
    this.mult.setText(`X${mult}`).setTint(this.pulse > 0 && Math.floor(this.pulse * 20) % 2 ? COLORS.ink : COLORS.blue);
    const e = Math.max(0, Math.min(1, g.flow.energy));
    this.bar.width = Math.round(80 * (mult >= 8 ? 1 : e));
    this.bar.fillColor = mult >= 6 ? COLORS.accent : mult >= 3 ? COLORS.gold : COLORS.blue;
    void this.barBg;
    this.combo.setText(g.flow.comboCount >= 2 ? up(`COMBO ${g.flow.comboCount}`) : '');
    // rival
    if (g.rival && g.running) {
      const ahead = g.rival.ctrl.x * g.ctrl.facing > g.ctrl.x * g.ctrl.facing;
      this.rivalTxt.setText(up(t(ahead ? 'hud.rival_ahead' : 'hud.rival_behind'))).setTint(ahead ? COLORS.accent : COLORS.green);
    } else this.rivalTxt.setText('');
    // tutorial hint
    const tut = g.tutorial;
    const tipY = App.input.lastDevice === 'touch' || document.body.classList.contains('touch-on') ? 44 : Hh - 30;
    if (tut) {
      this.tip.setText(up(t(tut.textKey))).setVisible(true).setY(tipY + 4);
      const h = Math.max(18, this.tip.height + 8);
      this.tipPanel.setVisible(true).setY(tipY).setSize(W - 80, h);
    } else { this.tip.setVisible(false); this.tipPanel.setVisible(false); }
    // centre messages
    if (g.countdown > 0) {
      const n = Math.ceil(g.countdown);
      this.center.setText(g.def.type === 'sprint' ? (n > 0 ? String(n) : '') : up(t('hud.go'))).setVisible(true);
    } else if (g.countdown > -0.6 && g.running && g.def.type === 'sprint') {
      this.center.setText(up(t('hud.go'))).setVisible(true);
      g.countdown -= dt;
    } else if (g.ended) {
      this.center.setText(up(t(g.mission.finished ? 'res.complete' : 'res.failed'))).setScale(1).setVisible(true).setTint(g.mission.finished ? COLORS.gold : COLORS.accent);
    } else this.center.setVisible(false);
  }
}

function trickShort(trick: string): string {
  return trickLabel(trick);
}

/** Objective label for a trick id or a trick group (vault / flip / wall / pole / any_roll / move). */
export function trickLabel(trick: string): string {
  if (['vault', 'flip', 'wall', 'pole', 'any_roll', 'move'].includes(trick)) return t(`obj.${trick}`);
  return t(`trick.${trick}`);
}
