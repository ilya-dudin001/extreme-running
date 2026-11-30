import Phaser from 'phaser';
import { App, type Tournament } from '../core/App';
import { BaseScene } from './BaseScene';
import { COLORS, MenuList, panel, txt, up } from '../ui/widgets';
import { t } from '../localization/i18n';
import type { RawInput } from '../input/InputManager';
import type { MissionResult } from '../gameplay/missions/MissionRuntime';
import { MEDAL_STARS } from '../gameplay/missions/MissionRuntime';
import { isLocationUnlocked } from '../gameplay/missions/Progression';

const NAMES = ['ALEX', 'MIRA', 'IVAN', 'ZOE'];

/** Points for one round: placement among players + medal bonus. Deterministic and testable. */
export function roundPoints(results: (MissionResult | null)[]): number[] {
  const scored = results.map((r, i) => ({ i, r }));
  const key = (r: MissionResult | null): number => {
    if (!r || !r.success) return -1e9 + (r ? r.score : 0) + (r ? r.flags * 1000 : 0);
    if (r.type === 'score') return r.score;
    return 1e6 - r.time * 100 + r.score * 0.001;
  };
  scored.sort((a, b) => key(b.r) - key(a.r));
  const pts = results.map(() => 0);
  const table = [10, 6, 3, 1];
  scored.forEach((s, place) => {
    const r = s.r;
    pts[s.i] = (r && r.success ? table[place] ?? 0 : 0) + (r ? MEDAL_STARS[r.medal] : 0);
  });
  return pts;
}

/** Pass-and-play tournament for 2–4 players on one device. */
export class TournamentScene extends BaseScene {
  private step: 'setup' | 'handoff' | 'standings' | 'final' | 'advance' = 'setup';
  private menu: MenuList | null = null;
  private nPlayers = 2;
  private nRounds = 3;
  private chars: ('dex' | 'nova')[] = ['dex', 'nova', 'dex', 'nova'];
  private names = [...NAMES];
  private missionChoice = -1; // -1 random
  constructor() { super('Tournament'); }
  init(d: { step?: TournamentScene['step'] }): void { this.step = d.step ?? 'setup'; this.menu = null; }

  create(): void {
    this.backdrop('night', 'city', 0.45);
    this.title('tour.title');
    if (this.step === 'advance') this.advance();
    else if (this.step === 'setup') this.setup();
    else this.render();
  }

  private pool(): { loc: string; mission: string; name: string }[] {
    const stars = App.save.totalStars();
    const out: { loc: string; mission: string; name: string }[] = [];
    for (const l of App.locations) {
      if (!isLocationUnlocked(l, stars) && l.unlockStars > 0) continue;
      for (const m of l.missions) if (m.type !== 'challenge') out.push({ loc: l.id, mission: m.id, name: t(m.nameKey) });
    }
    return out;
  }

  private setup(): void {
    const W = this.scale.width;
    panel(this, 60, 32, W - 120, 210);
    const pool = this.pool();
    const items = [
      { id: 'players', label: () => t('tour.players', { n: this.nPlayers }), onLeft: () => { this.nPlayers = Math.max(2, this.nPlayers - 1); }, onRight: () => { this.nPlayers = Math.min(4, this.nPlayers + 1); } },
      { id: 'rounds', label: () => t('tour.rounds', { n: this.nRounds }), onLeft: () => { this.nRounds = Math.max(1, this.nRounds - 1); }, onRight: () => { this.nRounds = Math.min(5, this.nRounds + 1); } },
      { id: 'mission', label: () => t('tour.mission'), value: () => (this.missionChoice < 0 ? t('tour.random') : pool[this.missionChoice]!.name), onLeft: () => { this.missionChoice = Math.max(-1, this.missionChoice - 1); }, onRight: () => { this.missionChoice = Math.min(pool.length - 1, this.missionChoice + 1); } },
      ...[0, 1, 2, 3].map((i) => ({
        id: `p${i}`,
        label: () => `${t('tour.player', { n: i + 1 })}: ${this.names[i]}`,
        value: () => t(`char.${this.chars[i]}`),
        enabled: () => i < this.nPlayers,
        onLeft: () => { this.chars[i] = this.chars[i] === 'dex' ? 'nova' : 'dex'; },
        onRight: () => { this.chars[i] = this.chars[i] === 'dex' ? 'nova' : 'dex'; },
        onSelect: () => this.rename(i),
      })),
      { id: 'start', label: () => t('tour.start'), onSelect: () => this.start() },
      { id: 'back', label: () => t('menu.back'), onSelect: () => this.go('MainMenu') },
    ];
    this.menu = new MenuList(this, items, 80, 42, { width: W - 160, spacing: 17 });
  }

  private rename(i: number): void {
    const n = window.prompt(t('tour.name'), this.names[i]);
    if (n) this.names[i] = n.toUpperCase().replace(/[^A-ZА-ЯЁ0-9 ]/g, '').slice(0, 10) || this.names[i]!;
    this.menu?.refresh();
  }

  private start(): void {
    const pool = this.pool();
    if (!pool.length) return;
    const rounds: Tournament['rounds'] = [];
    for (let r = 0; r < this.nRounds; r++) {
      const p = this.missionChoice >= 0 ? pool[this.missionChoice]! : pool[Math.floor(Math.random() * pool.length)]!;
      rounds.push({ locationId: p.loc, missionId: p.mission });
    }
    App.session.tournament = {
      players: Array.from({ length: this.nPlayers }, (_, i) => ({ name: this.names[i]!, character: this.chars[i]!, points: 0, results: [] })),
      rounds, round: 0, turn: 0,
    };
    App.session.quickRun = false;
    this.go('Tournament', { step: 'handoff' });
  }

  private advance(): void {
    const tr = App.session.tournament;
    if (!tr) { this.go('MainMenu'); return; }
    tr.turn++;
    if (tr.turn >= tr.players.length) {
      const pts = roundPoints(tr.players.map((p) => p.results[tr.round] ?? null));
      tr.players.forEach((p, i) => { p.points += pts[i]!; });
      tr.turn = 0;
      tr.round++;
      this.step = tr.round >= tr.rounds.length ? 'final' : 'standings';
    } else this.step = 'handoff';
    this.render();
  }

  private render(): void {
    const tr = App.session.tournament;
    if (!tr) { this.go('MainMenu'); return; }
    const W = this.scale.width;
    panel(this, 60, 32, W - 120, 210);
    if (this.step === 'handoff') {
      const p = tr.players[tr.turn]!;
      const rd = tr.rounds[tr.round]!;
      const ms = App.missionSummary(rd.missionId);
      txt(this, W / 2, 46, t('tour.round', { a: tr.round + 1, b: tr.rounds.length }), 'small', COLORS.dim).setOrigin(0.5, 0);
      txt(this, W / 2, 70, t('tour.pass'), 'small').setOrigin(0.5, 0);
      txt(this, W / 2, 86, p.name, 'big', COLORS.gold).setOrigin(0.5, 0).setScale(2);
      if (ms) txt(this, W / 2, 130, `${t(`type.${ms.mission.type}`)}: ${t(ms.mission.nameKey)}`, 'small').setOrigin(0.5, 0);
      if (ms) txt(this, W / 2, 142, t(ms.loc.nameKey), 'small', COLORS.dim).setOrigin(0.5, 0);
      this.menu = new MenuList(this, [{ id: 'ready', label: () => t('tour.ready'), onSelect: () => this.go('Briefing', { locationId: rd.locationId, missionId: rd.missionId }) }], W / 2, 190, { center: true, width: 220 });
      (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: 'Tournament', step: 'handoff', player: p.name };
      return;
    }
    const final = this.step === 'final';
    txt(this, W / 2, 40, t(final ? 'tour.final' : 'tour.standings'), 'big', COLORS.gold).setOrigin(0.5, 0);
    const sorted = [...tr.players].sort((a, b) => b.points - a.points);
    sorted.forEach((p, i) => {
      txt(this, 90, 70 + i * 16, `${i + 1}. ${p.name}`, 'small', i === 0 ? COLORS.gold : COLORS.ink);
      const last = p.results[Math.max(0, tr.round - 1)];
      txt(this, 250, 70 + i * 16, last ? (last.type === 'score' ? String(last.score) : last.success ? `${last.time.toFixed(2)}S` : '-') : '-', 'small', COLORS.dim);
      txt(this, W - 90, 70 + i * 16, `${p.points} ${t('tour.points')}`, 'small').setOrigin(1, 0);
    });
    if (final) txt(this, W / 2, 150, t('tour.winner', { name: sorted[0]!.name }), 'big', COLORS.green).setOrigin(0.5, 0);
    this.menu = new MenuList(this, [{ id: 'continue', label: () => t('tour.continue'), onSelect: () => {
      if (final) { App.session.tournament = null; this.go('MainMenu'); } else this.go('Tournament', { step: 'handoff' });
    } }], W / 2, 200, { center: true, width: 160 });
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = { scene: 'Tournament', step: this.step };
  }

  protected override tick(inp: RawInput): void {
    this.menu?.handle(inp);
    if (inp.pressed.back && this.step === 'setup') this.go('MainMenu');
    void up;
    void Phaser;
  }
}
