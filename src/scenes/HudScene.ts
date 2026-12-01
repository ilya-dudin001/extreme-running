import Phaser from 'phaser';
import type { GameScene } from './GameScene';
import { t } from '../localization/i18n';
import { formatTime } from '../utils/rng';
import { COLORS, txt, up } from '../ui/widgets';
import { App } from '../core/App';

/**
 * Screen-space HUD in the reference style: no panels, just outlined text over
 * the scene. Top left: timer, then flags as a row of icons (or the challenge
 * objectives). Top right: score, under it the word FLOW, which fills with
 * yellow from the left as FLOW builds, followed by the multiplier.
 */
export class HudScene extends Phaser.Scene {
  private g!: GameScene;
  private timer!: Phaser.GameObjects.BitmapText;
  private obj!: Phaser.GameObjects.BitmapText;
  private score!: Phaser.GameObjects.BitmapText;
  private mult!: Phaser.GameObjects.BitmapText;
  private flowFull!: Phaser.GameObjects.Image;
  private flagIcons: Phaser.GameObjects.Image[] = [];
  private pointer!: Phaser.GameObjects.Triangle;
  private tip!: Phaser.GameObjects.BitmapText;
  private tipBox!: Phaser.GameObjects.Rectangle;
  private center!: Phaser.GameObjects.BitmapText;
  private rivalTxt!: Phaser.GameObjects.BitmapText;
  private shownScore = 0;
  private shownFill = 0;
  private lastMult = 1;
  private pulse = 0;

  constructor() { super('Hud'); }

  init(data: { game: GameScene }): void { this.g = data.game; this.shownScore = 0; this.shownFill = 0; this.lastMult = 1; this.flagIcons = []; }

  create(): void {
    const W = this.scale.width;
    this.timer = txt(this, 6, 5, '0:00.00', 'big');
    this.obj = txt(this, 6, 24, '', 'small', COLORS.ink);
    this.score = txt(this, W - 6, 5, '0', 'big', COLORS.ink).setOrigin(1, 0);
    this.add.image(W - 30, 23, 'flow_word', 0).setOrigin(1, 0);
    this.flowFull = this.add.image(W - 30, 23, 'flow_word', 1).setOrigin(1, 0);
    this.mult = txt(this, W - 6, 26, 'x1', 'small', COLORS.ink).setOrigin(1, 0);
    const flags = this.g.mission.flagMarkers.length;
    for (let i = 0; i < flags; i++) this.flagIcons.push(this.add.image(6 + i * 13, 25, 'icons', 0).setOrigin(0, 0));
    this.pointer = this.add.triangle(0, 0, 0, -5, 9, 0, 0, 5, COLORS.accent).setVisible(false);
    this.rivalTxt = txt(this, W / 2, 6, '', 'small', COLORS.accent).setOrigin(0.5, 0);
    // coach / tutorial note: a light box with a thin dark border, dark text
    this.tipBox = this.add.rectangle(W / 2, 0, W - 80, 20, 0xe9e4da).setStrokeStyle(1, 0x3a3632).setOrigin(0.5, 0).setVisible(false);
    this.tip = this.add.bitmapText(W / 2, 0, 'small', '').setOrigin(0.5, 0).setMaxWidth(W - 96).setTint(0x2e2a28).setVisible(false);
    this.center = txt(this, W / 2, 100, '', 'big', COLORS.ink).setOrigin(0.5, 0.5);
  }

  override update(_t: number, delta: number): void {
    const g = this.g;
    if (!g || !g.mission) return;
    const dt = delta / 1000;
    const m = g.mission;
    const W = this.scale.width, Hh = this.scale.height;
    const left = m.def.type === 'score' || m.def.timeLimit < 900 ? m.timeLeft : m.time;
    this.timer.setText(formatTime(left)).setTint(m.timeLeft < 10 && Math.floor(m.time * 4) % 2 === 0 ? COLORS.accent : COLORS.ink);
    // flags: grey icons that turn red when collected; challenges list their objectives instead
    m.flagMarkers.forEach((f, i) => { const ic = this.flagIcons[i]; if (!ic) return; if (m.collected.has(f.id)) ic.clearTint(); else ic.setTintFill(0x9a9a9a); });
    let line = '';
    if (m.def.type === 'score') line = t('brief.target', { n: m.def.targetScore ?? 0 });
    else if (m.def.type === 'challenge') {
      const parts: string[] = [];
      m.objectives.forEach((o, i) => {
        if (o.kind === 'trick') parts.push(`${m.objectiveDone[i] ? '*' : ''}${trickShort(o.trick)} ${Math.min(o.count, m.objectiveProgress[i] ?? 0)}/${o.count}`);
        if (o.kind === 'multiplier') parts.push(`${m.objectiveDone[i] ? '*' : ''}FLOW x${o.value}`);
      });
      line = parts.join('  ');
    }
    this.obj.setText(up(line)).setVisible(!this.flagIcons.length);
    // edge pointer to the next flag when it is off screen
    this.updatePointer(W, Hh);
    // score count-up
    const target = g.flow.score;
    this.shownScore += (target - this.shownScore) * Math.min(1, dt * 10);
    if (Math.abs(target - this.shownScore) < 1) this.shownScore = target;
    this.score.setText(String(Math.round(this.shownScore)));
    // FLOW: the word fills with yellow from the left, column by column
    const mult = g.flow.multiplier;
    if (mult !== this.lastMult) { this.pulse = mult > this.lastMult ? 0.5 : 0; this.lastMult = mult; }
    this.pulse = Math.max(0, this.pulse - dt);
    const e = mult >= 8 ? 1 : Math.max(0, Math.min(1, g.flow.energy));
    this.shownFill += (e - this.shownFill) * Math.min(1, dt * 12);
    if (e === 0) this.shownFill = 0;
    const fw = this.flowFull.width;
    this.flowFull.setCrop(0, 0, Math.round(fw * this.shownFill), this.flowFull.height);
    this.mult.setText(`X${mult}`).setTint(this.pulse > 0 && Math.floor(this.pulse * 16) % 2 ? COLORS.gold : COLORS.ink);
    // rival
    if (g.rival && g.running) {
      const ahead = g.rival.ctrl.x * g.ctrl.facing > g.ctrl.x * g.ctrl.facing;
      this.rivalTxt.setText(up(t(ahead ? 'hud.rival_ahead' : 'hud.rival_behind'))).setTint(ahead ? COLORS.accent : COLORS.green);
    } else this.rivalTxt.setText('');
    // tutorial note
    const tut = g.tutorial;
    const tipY = App.input.lastDevice === 'touch' || document.body.classList.contains('touch-on') ? 44 : Hh - 30;
    if (tut) {
      this.tip.setText(up(t(tut.textKey))).setVisible(true).setY(tipY + 5);
      this.tipBox.setVisible(true).setY(tipY).setSize(W - 80, Math.max(18, this.tip.height + 9));
    } else { this.tip.setVisible(false); this.tipBox.setVisible(false); }
    // centre: "press a key" after the route flyover, result at the end
    if (g.introPhase === 'ready') {
      this.center.setText(up(t('hud.press_start'))).setVisible(Math.floor(g.introTime * 2.5) % 2 === 0);
    } else if (g.ended) {
      this.center.setText(up(t(g.mission.finished ? 'res.complete' : 'res.failed'))).setVisible(true).setTint(g.mission.finished ? COLORS.gold : COLORS.accent);
    } else this.center.setVisible(false);
  }

  private updatePointer(W: number, Hh: number): void {
    const g = this.g, m = g.mission;
    if (m.def.type !== 'flags') { this.pointer.setVisible(false); return; }
    const next = m.flagMarkers.filter((f) => !m.collected.has(f.id)).sort((a, b) => Math.abs(a.x - g.ctrl.x) - Math.abs(b.x - g.ctrl.x))[0];
    const cam = g.cameras.main;
    if (!next) { this.pointer.setVisible(false); return; }
    const sx = next.x - cam.scrollX, sy = next.y - 10 - cam.scrollY;
    if (sx >= 0 && sx <= W && sy >= 0 && sy <= Hh) { this.pointer.setVisible(false); return; }
    const px = Math.max(8, Math.min(W - 8, sx)), py = Math.max(44, Math.min(Hh - 8, sy));
    this.pointer.setVisible(true).setPosition(px, py).setRotation(Math.atan2(sy - py, sx - px) || (sx < 0 ? Math.PI : 0));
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
