import Phaser from 'phaser';
import { App } from '../core/App';
import { SIM_DT } from '../config/movement';
import { PlayerController } from '../gameplay/movement/PlayerController';
import { emptyIntent, type SimEvent, type TrickId } from '../gameplay/movement/types';
import { World } from '../gameplay/world/World';
import { FlowSystem } from '../gameplay/flow/FlowSystem';
import { MissionRuntime, trickMatches, type MissionEvent, type MissionResult } from '../gameplay/missions/MissionRuntime';
import { BotBrain } from '../gameplay/ai/BotBrain';
import { CameraRig } from '../gameplay/camera/CameraRig';
import { GhostPlayer, GhostRecorder, decodeGhost, encodeGhost } from '../gameplay/replay/Ghost';
import { Fx } from '../gameplay/fx/Popups';
import { ClassicMapper, ModernMapper, type IntentMapper } from '../input/IntentMapper';
import type { RawInput } from '../input/InputManager';
import { CHAR_TINT, DEPTH, LevelRenderer } from '../rendering/LevelRenderer';
import { RunnerSprite, type CharMeta } from '../entities/RunnerSprite';
import type { LevelData, MissionDef, TutorialHint } from '../levels/types';
import { t } from '../localization/i18n';
import { COLORS } from '../ui/widgets';
import { layout } from '../ui/Layout';
import { DebugOverlay } from './DebugOverlay';

export interface GameData { locationId: string; missionId: string }

const BONUS_FLAG = 100;

export class GameScene extends Phaser.Scene {
  level!: LevelData;
  def!: MissionDef;
  world!: World;
  ctrl!: PlayerController;
  flow!: FlowSystem;
  mission!: MissionRuntime;
  rival: { ctrl: PlayerController; bot: BotBrain; sprite: RunnerSprite; finished: boolean } | null = null;
  ghost: { player: GhostPlayer; sprite: RunnerSprite } | null = null;
  private recorder = new GhostRecorder();
  private mapper!: IntentMapper;
  private levelRenderer!: LevelRenderer;
  private runner!: RunnerSprite;
  private camRig!: CameraRig;
  fx!: Fx;
  private acc = 0;
  private pending: RawInput | null = null;
  countdown = 0;
  /** race start like the reference: the camera flies over the route, then any key starts */
  introPhase: 'flyover' | 'ready' | null = null;
  introTime = 0;
  private flyPath: number[] = [];
  running = false;
  ended = false;
  private distAcc = 0;
  private lastX = 0;
  tutorial: TutorialHint | null = null;
  private dismissed = new Set<string>();
  timeScale = 1;
  stepOnce = false;
  debug: DebugOverlay | null = null;
  private data0!: GameData;
  /** attract/demo mode: the AI drives the player along the mission's par route */
  private autopilot: BotBrain | null = null;
  lastEvents: string[] = [];
  private promptText!: Phaser.GameObjects.BitmapText;
  private promptT = 0;

  constructor() { super('Game'); }

  init(data: GameData): void {
    this.data0 = data;
    this.acc = 0;
    this.pending = null;
    this.ended = false;
    this.running = false;
    this.rival = null;
    this.ghost = null;
    this.recorder = new GhostRecorder();
    this.dismissed = new Set();
    this.tutorial = null;
    this.timeScale = 1;
  }

  create(): void {
    const level = App.levels.get(this.data0.locationId);
    if (!level) throw new Error(`level ${this.data0.locationId} not loaded`);
    this.level = level;
    const def = level.missions.find((m) => m.id === this.data0.missionId);
    if (!def) throw new Error(`mission ${this.data0.missionId} not found`);
    this.def = def;
    this.world = new World(level);
    this.levelRenderer = new LevelRenderer(this, level);
    this.levelRenderer.build(def.flags ?? [], def.checkpoints ?? [], def.finish);
    this.fx = new Fx(this);
    this.promptText = this.add.bitmapText(0, 0, 'big', '').setOrigin(0.5, 1).setDepth(DEPTH.fx).setTint(COLORS.gold);

    const sp = level.spawns.find((s) => s.id === def.spawn)!;
    this.ctrl = new PlayerController(this.world, sp.x, sp.y);
    const finish = def.finish ? level.zones.find((z) => z.id === def.finish) : null;
    if (finish && finish.x < sp.x) this.ctrl.facing = -1;
    this.flow = new FlowSystem();
    this.mission = new MissionRuntime(def, level);
    this.mapper = App.save.data.settings.controls === 'modern' ? new ModernMapper() : new ClassicMapper();

    const charKey = App.session.tournament ? App.session.tournament.players[App.session.tournament.turn]!.character : App.save.data.character;
    const meta = this.cache.json.get(`${charKey}_meta`) as CharMeta;
    this.runner = new RunnerSprite(this, charKey, meta);
    this.runner.sprite.setDepth(DEPTH.player).setTint(CHAR_TINT[level.timeOfDay]);

    if (def.rival) {
      const rsp = level.spawns.find((s) => s.id === def.rival!.spawn)!;
      const rkey = charKey === 'dex' ? 'nova' : 'dex';
      const rc = new PlayerController(this.world, rsp.x, rsp.y);
      rc.facing = this.ctrl.facing;
      const rs = new RunnerSprite(this, rkey, this.cache.json.get(`${rkey}_meta`) as CharMeta);
      rs.sprite.setDepth(DEPTH.rival).setTint(0xc8c0d8);
      this.rival = { ctrl: rc, bot: new BotBrain(def.rival.route, def.rival.difficulty, 3), sprite: rs, finished: false };
    }
    const g = App.save.data.ghosts[def.id];
    if (g && App.save.data.settings.ghost && !App.session.tournament) {
      const frames = decodeGhost(g);
      if (frames.length) {
        const gs = new RunnerSprite(this, charKey, meta);
        gs.sprite.setDepth(DEPTH.ghost).setAlpha(0.35).setTintFill(0xbfe8ff);
        this.ghost = { player: new GhostPlayer(frames), sprite: gs };
      }
    }

    const cam = this.cameras.main;
    cam.setBounds(0, 0, level.width, level.height);
    cam.setRoundPixels(true);
    this.camRig = new CameraRig(cam, level.width, level.height);
    this.camRig.snap(this.camTarget());
    this.lastX = this.ctrl.x;

    this.autopilot = new URLSearchParams(location.search).has('demo') && def.parRoute ? new BotBrain(def.parRoute, 'perfect', def.parSeed ?? 7).preferObjectives(def.objectives) : null;
    if (this.autopilot && def.type === 'score') this.autopilot.style = 4;
    const qs = new URLSearchParams(location.search);
    this.countdown = 0.9;
    this.introPhase = null;
    this.introTime = 0;
    if ((def.type === 'sprint' || def.type === 'flags') && !qs.has('autostart') && !qs.has('demo')) {
      // flyover: start -> flags / finish -> back to the start
      const sx = this.ctrl.x;
      const pts = def.type === 'flags' ? this.mission.flagMarkers.map((f) => f.x) : [];
      const fin = this.mission.finishZone;
      const far = Math.max(sx, ...pts, fin ? fin.x : sx);
      this.flyPath = [sx, far, sx];
      this.introPhase = 'flyover';
      this.countdown = 0;
    }
    this.scene.launch('Hud', { game: this });
    layout.setInGame(true);
    App.audio.playMusic(level.music);
    App.audio.playAmbient(level.ambient);
    App.save.data.stats.runs++;
    if (App.dev || App.testMode) this.debug = new DebugOverlay(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.game.events.on(Phaser.Core.Events.BLUR, this.onBlur, this);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.onBlur, this);
    (window as unknown as { __URBAN_FLOW__?: unknown }).__URBAN_FLOW__ = this.testHook();
    this.renderFrame(0);
  }

  private testHook() {
    return {
      scene: 'Game',
      state: () => ({ x: this.ctrl.x, y: this.ctrl.y, state: this.ctrl.state, score: this.flow.score, multiplier: this.flow.multiplier, time: this.mission.time, running: this.running, ended: this.ended, events: this.lastEvents.slice(-20) }),
    };
  }

  private onBlur(): void {
    if (!this.ended && this.scene.isActive()) this.pause();
  }

  pause(): void {
    if (this.ended || !this.scene.isActive('Game')) return;
    App.input.releaseAll();
    this.scene.pause();
    this.scene.launch('Pause', { locationId: this.data0.locationId, missionId: this.data0.missionId });
  }

  restart(): void {
    this.scene.stop('Hud');
    this.scene.restart(this.data0);
  }

  private cleanup(): void {
    this.game.events.off(Phaser.Core.Events.BLUR, this.onBlur, this);
    this.game.events.off(Phaser.Core.Events.HIDDEN, this.onBlur, this);
    this.levelRenderer.destroy();
    this.debug?.destroy();
    layout.setInGame(false);
    App.audio.stopAmbient();
  }

  private camTarget() {
    const v = this.ctrl.visual();
    return { x: this.ctrl.x, y: this.ctrl.y, facing: v.facing, vx: this.ctrl.vx, grounded: this.ctrl.grounded, state: this.ctrl.state };
  }

  private mergeInput(inp: RawInput): RawInput {
    if (!this.pending) return { held: { ...inp.held }, pressed: { ...inp.pressed } };
    for (const k of Object.keys(inp.pressed) as (keyof RawInput['pressed'])[]) this.pending.pressed[k] = this.pending.pressed[k] || inp.pressed[k];
    this.pending.held = inp.held;
    return this.pending;
  }

  override update(time: number, delta: number): void {
    const dtReal = Math.min(0.1, delta / 1000);
    const inp = App.input.poll();
    if (inp.pressed.pause && !this.ended) { this.pause(); return; }
    if (inp.pressed.restart && !App.session.tournament) { this.restart(); return; }
    if (inp.pressed.debug && this.debug) this.debug.toggle();
    this.debug?.handle(inp);
    if (Object.values(inp.pressed).some(Boolean)) App.audio.unlock();

    if (this.introPhase) {
      this.introTime += dtReal;
      const any = Object.entries(inp.pressed).some(([k, v]) => v && k !== 'pause' && k !== 'debug');
      if (this.introPhase === 'flyover') {
        const [a, b] = [this.flyPath[0]!, this.flyPath[1]!];
        const dur = Math.max(2, Math.min(10, Math.abs(b - a) / 260));
        const u = Math.min(1, this.introTime / (dur * 2));
        const k = u < 0.5 ? 0.5 - 0.5 * Math.cos(Math.PI * u * 2) : 0.5 - 0.5 * Math.cos(Math.PI * (1 - u) * 2);
        const cam = this.cameras.main;
        cam.scrollX = Math.round(Math.max(0, Math.min(this.level.width - cam.width, a + (b - a) * k - cam.width * 0.25)));
        this.levelRenderer.update(cam, this.time.now);
        if (u >= 1 || any) { this.introPhase = 'ready'; this.introTime = 0; this.camRig.snap(this.camTarget()); this.renderFrame(dtReal); }
        return;
      }
      if (any && this.introTime > 0.15) { this.introPhase = null; this.running = true; App.audio.sfx('go'); this.pending = this.mergeInput(inp); }
      this.renderFrame(dtReal);
      return;
    }
    if (this.countdown > 0) {
      this.countdown -= dtReal;
      if (this.countdown <= 0) { this.running = true; App.audio.sfx('go'); }
      // allow pre-pressing a direction in Classic so the run starts on GO
      this.pending = this.mergeInput(inp);
      this.renderFrame(dtReal);
      return;
    }

    let held = this.mergeInput(inp);
    this.pending = held;
    if (!this.ended) {
      let scale = this.timeScale;
      if (this.debug?.paused) scale = this.stepOnce ? 0 : 0;
      this.acc += dtReal * scale;
      if (this.debug?.paused && this.stepOnce) { this.acc = SIM_DT; this.stepOnce = false; }
      let first = true;
      while (this.acc >= SIM_DT && !this.ended) {
        this.simStep(first ? held : { held: held.held, pressed: noPress(held) });
        if (first) { this.pending = null; first = false; held = { held: held.held, pressed: noPress(held) }; }
        this.acc -= SIM_DT;
      }
    }
    this.renderFrame(dtReal);
    void time;
  }

  private simStep(inp: RawInput): void {
    const c = this.ctrl;
    const intent = !this.running ? emptyIntent() : this.autopilot ? this.autopilot.decide(c) : this.mapper.map(inp, c);
    c.step(SIM_DT, intent);
    this.handleSimEvents(c.drainEvents());
    if (this.rival && this.running) {
      const r = this.rival;
      const it = r.finished ? { ...emptyIntent(), dir: 0 as const } : r.bot.decide(r.ctrl);
      r.ctrl.step(SIM_DT, it);
      r.ctrl.drainEvents();
      if (!r.finished) {
        const fz = this.mission.finishZone;
        const rb = r.ctrl.body();
        if (fz && rb.x < fz.x + fz.w && rb.x + rb.w > fz.x && rb.y < fz.y + fz.h && rb.y + rb.h > fz.y) {
          r.finished = true;
          this.mission.onRivalFinished(this.mission.time);
        }
      }
    }
    this.flow.update(SIM_DT, c.speed, intent.dir !== 0 || !c.grounded);
    const mev = this.mission.update(SIM_DT, c.body(), this.flow.score, this.flow.multiplier);
    this.handleMissionEvents(mev);
    const v = c.visual();
    this.recorder.record(SIM_DT, this.mission.time, { x: v.anchored ? v.anchorX : c.x, y: v.anchored ? v.anchorY : c.y, a: v.anim, p: v.progress ?? 0, f: v.facing });
    // stats & footsteps
    const dx = Math.abs(c.x - this.lastX);
    this.lastX = c.x;
    if (dx < 20) App.save.data.stats.distance += dx / 20;
    if ((c.state === 'RUN' || c.state === 'START_RUN' || c.state === 'RAIL_BALANCE') && c.grounded) {
      this.distAcc += dx;
      if (this.distAcc > 17) { this.distAcc = 0; App.audio.footstep(c.speed); }
    }
    this.updateTutorial();
  }

  private handleSimEvents(events: SimEvent[]): void {
    const c = this.ctrl;
    for (const e of events) {
      switch (e.kind) {
        case 'sfx': App.audio.sfx(e.id); break;
        case 'land':
          // dust only on hard landings (reference: 2-4 small puffs, nothing else)
          if (e.impact >= c.cfg.hardLandingSpeed && (c.state === 'LAND_HARD' || c.state === 'STUMBLE')) this.fx.puff(c.x, c.y, 3, 14);
          if (e.impact > 600 && App.save.data.settings.shake) this.cameras.main.shake(90, 0.004);
          break;
        case 'trick': this.onTrick(e.trick, e.quality, e.obstacleId); break;
        case 'mistake': {
          const r = this.flow.registerMistake(e.severity, e.reason);
          this.mission.onMistake();
          // the original shows no mistake text: the stumble and the emptied FLOW say it
          if (App.save.data.settings.trickNames) this.fx.popup(c.x, c.y - 40, t(`mistake.${e.reason}`), COLORS.accent, false);
          if (r.comboBroken) App.audio.sfx('combo_break');
          if (e.severity === 'major' && App.save.data.settings.shake) this.cameras.main.shake(120, 0.006);
          this.log(`mistake:${e.reason}`);
          break;
        }
        case 'respawn': {
          const cp = this.mission.lastCheckpoint();
          if (cp) { c.x = cp.x; c.y = cp.y; }
          this.camRig.snap(this.camTarget());
          this.fx.popup(c.x, c.y - 40, t('hud.respawn'), COLORS.ink);
          break;
        }
      }
    }
  }

  private onTrick(trick: TrickId, quality: number, obstacleId?: string): void {
    const c = this.ctrl;
    const r = this.flow.registerTrick(trick, quality, obstacleId);
    App.save.data.stats.tricks++;
    App.save.data.stats.trickCounts[trick] = (App.save.data.stats.trickCounts[trick] ?? 0) + 1;
    this.handleMissionEvents(this.mission.onTrick(trick));
    this.autopilot?.preferObjectives(this.mission.def.objectives, this.mission.objectiveDone);
    this.log(`trick:${trick}`);
    if (this.tutorial?.untilTrick && matchesTrick(this.tutorial.untilTrick, trick)) this.dismissed.add(this.tutorial.zone);
    if (trick === 'jump') return;
    // like the original: just the points, white, rising into place above the runner
    if (r.points > 0) this.fx.score(c.x, c.y - 44, String(r.points), r.repeated ? COLORS.dim : COLORS.ink);
    if (App.save.data.settings.trickNames) this.fx.popup(c.x, c.y - 60, t(`trick.${trick}`), r.repeated ? COLORS.dim : COLORS.gold, false);
    if (r.levelUp) {
      App.audio.sfx('flow_up');
    } else if (r.points > 0) App.audio.sfx('score');
  }

  private handleMissionEvents(ev: MissionEvent[]): void {
    for (const e of ev) {
      switch (e.kind) {
        case 'flag': {
          const f = this.levelRenderer.flags.get(e.id);
          if (f) { this.fx.sparkle(f.x, f.y - 12); f.setVisible(false); }
          this.flow.addBonus(BONUS_FLAG);
          App.audio.sfx('flag');
          this.fx.score(this.ctrl.x, this.ctrl.y - 44, String(BONUS_FLAG), COLORS.ink);
          this.log(`flag:${e.id}`);
          break;
        }
        case 'checkpoint': {
          this.ctrl.setRespawn(e.x, e.y);
          this.levelRenderer.checkpoints.get(e.id)?.setFrame(1);
          App.audio.sfx('checkpoint');
          this.fx.popup(e.x, e.y - 40, t('hud.checkpoint'), COLORS.ink);
          break;
        }
        case 'objective':
          if (e.done) { App.audio.sfx('checkpoint'); this.fx.popup(this.ctrl.x, this.ctrl.y - 56, t('hud.objective_done'), COLORS.green); }
          break;
        case 'timeWarning': App.audio.sfx('warning'); break;
        case 'complete': this.finish(true); break;
        case 'failed': this.finish(false); break;
      }
    }
  }

  private updateTutorial(): void {
    const tut = this.def.tutorial;
    if (!tut) { this.tutorial = null; return; }
    const b = this.ctrl.body();
    let found: TutorialHint | null = null;
    for (const h of tut) {
      if (this.dismissed.has(h.zone)) continue;
      const z = this.level.zones.find((q) => q.id === h.zone);
      if (z && b.x < z.x + z.w && b.x + b.w > z.x && b.y < z.y + z.h && b.y + b.h > z.y) { found = h; break; }
    }
    if (!found && this.tutorial && this.mission.time < 3 && this.tutorial.zone === tut[0]?.zone) found = this.tutorial;
    this.tutorial = found;
  }

  private finish(success: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.running = false;
    const res: MissionResult = this.mission.result(this.flow.score, { maxMultiplier: this.flow.maxMultiplierReached, bestCombo: this.flow.bestCombo, stumbles: this.flow.stumbles });
    App.save.data.stats.playTime += this.mission.time;
    let newRecord = false;
    if (App.session.tournament) {
      const tr = App.session.tournament;
      tr.players[tr.turn]!.results[tr.round] = res;
      App.save.save();
    } else {
      const prevBest = App.save.record(res.missionId);
      newRecord = App.save.applyResult(res).newRecord;
      const better = res.success && (res.type === 'score' ? res.score >= prevBest.bestScore : prevBest.bestTime === null || res.time <= prevBest.bestTime);
      if (better) {
        const enc = encodeGhost(this.recorder.frames);
        if (enc.length < 60000) { App.save.data.ghosts[res.missionId] = enc; App.save.save(); }
      }
    }
    App.audio.sfx(success ? 'complete' : 'fail');
    this.log(success ? 'complete' : 'failed');
    this.time.delayedCall(1300, () => {
      this.scene.stop('Hud');
      this.scene.start('Results', { result: res, newRecord, locationId: this.data0.locationId });
    });
  }

  private log(e: string): void {
    this.lastEvents.push(e);
    if (this.lastEvents.length > 50) this.lastEvents.shift();
  }

  private renderFrame(dt: number): void {
    const c = this.ctrl;
    const v = c.visual();
    this.runner.update(v, c.x, c.y, dt);
    this.runner.sprite.setVisible(c.state !== 'RESPAWN' || c.stateTime < 0.15);
    if (this.rival) {
      const rv = this.rival.ctrl.visual();
      this.rival.sprite.update(rv, this.rival.ctrl.x, this.rival.ctrl.y, dt);
    }
    if (this.ghost) {
      const f = this.ghost.player.sample(this.mission.time);
      this.ghost.sprite.sprite.setVisible(!!f && this.running);
      if (f) this.ghost.sprite.place(f.a, f.p, f.f, f.x, f.y, dt);
    }
    // contextual button prompt above the runner
    const pr = this.running && App.save.data.settings.hints ? c.prompt() : null;
    this.promptT += dt;
    if (pr) {
      // FORWARD / BACKWARD are relative to the facing, like the original's route arrows
      const ch = pr === 'up' ? '↑' : pr === 'down' ? '↓' : (pr === 'fwd') === (c.facing === 1) ? '→' : '←';
      const px = v.anchored ? v.anchorX : c.x;
      const py = (v.anchored ? v.anchorY - 4 : c.y - 42) + Math.round(Math.sin(this.promptT * 8) * 1.5);
      this.promptText.setText(ch).setPosition(Math.round(px), Math.round(py)).setVisible(true)
        .setAlpha(1).setTint(pr === 'down' ? COLORS.blue : pr === 'back' ? COLORS.accent : COLORS.gold);
    } else this.promptText.setVisible(false);
    this.camRig.update(dt, this.camTarget());
    this.levelRenderer.update(this.cameras.main, this.time.now);
    this.fx.update(dt);
    this.debug?.render();
  }
}

function noPress(r: RawInput): RawInput['pressed'] {
  const p = { ...r.pressed };
  for (const k of Object.keys(p) as (keyof RawInput['pressed'])[]) p[k] = false;
  return p;
}

const matchesTrick = trickMatches;
