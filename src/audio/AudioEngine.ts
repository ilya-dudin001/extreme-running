/**
 * Procedural audio: every sound effect and music track is synthesised at
 * runtime with the Web Audio API (original compositions, tiny download).
 */
import { MUSIC_TRACKS, type TrackDef } from './tracks';

type Bus = 'music' | 'sfx' | 'ambient';

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses = {} as Record<Bus, GainNode>;
  private noiseBuf: AudioBuffer | null = null;
  private volumes: Record<Bus, number> = { music: 0.6, sfx: 0.8, ambient: 0.5 };
  private muted = false;
  private musicTimer: number | null = null;
  private track: TrackDef | null = null;
  private step = 0;
  private nextTime = 0;
  private ambientNode: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private pendingTrack: string | null = null;
  private pendingAmbient: string | null = null;
  private lastFoot = 0;

  /** Must be called from a user gesture (mobile autoplay policy). */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      for (const b of ['music', 'sfx', 'ambient'] as Bus[]) {
        const g = this.ctx.createGain();
        g.connect(this.master);
        this.buses[b] = g;
      }
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x7fffffff) * 2 - 1; }
      this.applyVolumes();
      if (this.pendingTrack) this.playMusic(this.pendingTrack);
      if (this.pendingAmbient) this.playAmbient(this.pendingAmbient);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  get unlocked(): boolean { return !!this.ctx && this.ctx.state === 'running'; }

  setVolumes(v: { music: number; sfx: number; ambient: number; muted: boolean }): void {
    this.volumes = { music: v.music, sfx: v.sfx, ambient: v.ambient };
    this.muted = v.muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.02);
    this.buses.music.gain.setTargetAtTime(this.volumes.music * 0.5, t, 0.02);
    this.buses.sfx.gain.setTargetAtTime(this.volumes.sfx * 0.7, t, 0.02);
    this.buses.ambient.gain.setTargetAtTime(this.volumes.ambient * 0.35, t, 0.02);
  }

  suspend(): void { if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend(); }
  resume(): void { if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume(); }

  // ------------------------------------------------------------ primitives
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, bus: Bus = 'sfx', when = 0, attack = 0.005): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.buses[bus]);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, filter: BiquadFilterType, f0: number, f1: number, bus: Bus = 'sfx', when = 0, q = 1): void {
    const c = this.ctx;
    if (!c || !this.noiseBuf) return;
    const t = c.currentTime + when;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 1;
    const fl = c.createBiquadFilter();
    fl.type = filter;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl).connect(g).connect(this.buses[bus]);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.02);
  }

  // ------------------------------------------------------------ sfx
  sfx(id: string): void {
    if (!this.ctx) return;
    const r = 0.94 + Math.random() * 0.12;
    switch (id) {
      case 'jump': this.tone('square', 220 * r, 440 * r, 0.09, 0.12); this.noise(0.06, 0.15, 'highpass', 2000, 4000); break;
      case 'land': this.noise(0.08, 0.35, 'lowpass', 900, 200); break;
      case 'land_hard': this.noise(0.18, 0.5, 'lowpass', 700, 80); this.tone('sine', 90, 50, 0.15, 0.3); break;
      case 'roll': this.noise(0.3, 0.25, 'bandpass', 400, 1600, 'sfx', 0, 2); break;
      case 'vault': this.noise(0.22, 0.3, 'bandpass', 600, 2500, 'sfx', 0, 3); this.tone('triangle', 500, 700, 0.05, 0.08, 'sfx', 0.05); break;
      case 'grab': this.noise(0.05, 0.4, 'bandpass', 2500, 1500, 'sfx', 0, 4); this.tone('triangle', 180, 120, 0.06, 0.15); break;
      case 'climb': this.noise(0.25, 0.2, 'bandpass', 800, 400, 'sfx', 0, 2); break;
      case 'wallrun': for (let i = 0; i < 4; i++) this.noise(0.04, 0.3, 'bandpass', 1200, 800, 'sfx', i * 0.07, 3); break;
      case 'walljump': this.noise(0.06, 0.35, 'bandpass', 1500, 900, 'sfx', 0, 3); this.tone('square', 300, 600, 0.08, 0.1); break;
      case 'flip': this.noise(0.35, 0.22, 'bandpass', 500, 3000, 'sfx', 0, 1.5); break;
      case 'pole': this.tone('sine', 1250, 1200, 0.4, 0.15); this.tone('sine', 1875, 1850, 0.3, 0.08); break;
      case 'stumble': this.noise(0.2, 0.45, 'lowpass', 600, 100); this.tone('sawtooth', 200, 80, 0.25, 0.1); break;
      case 'bump': this.tone('sine', 120, 70, 0.08, 0.25); break;
      case 'splash': this.noise(0.6, 0.4, 'lowpass', 3000, 300); break;
      case 'flag': [523, 659, 784, 1047].forEach((f, i) => this.tone('square', f, f, 0.09, 0.1, 'sfx', i * 0.06)); break;
      case 'checkpoint': [392, 523].forEach((f, i) => this.tone('square', f, f, 0.1, 0.09, 'sfx', i * 0.08)); break;
      case 'score': this.tone('square', 880, 1320, 0.06, 0.06); break;
      case 'flow_up': [440, 554, 659, 880].forEach((f, i) => this.tone('square', f, f, 0.07, 0.08, 'sfx', i * 0.045)); break;
      case 'combo_break': [440, 330, 220].forEach((f, i) => this.tone('square', f, f, 0.1, 0.08, 'sfx', i * 0.07)); break;
      case 'countdown': this.tone('square', 440, 440, 0.15, 0.12); break;
      case 'go': this.tone('square', 880, 880, 0.35, 0.14); break;
      case 'complete': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone('square', f, f, 0.14, 0.11, 'sfx', i * 0.11)); break;
      case 'fail': [392, 349, 311, 262].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.15, 'sfx', i * 0.16)); break;
      case 'menu_move': this.tone('square', 660, 660, 0.03, 0.06); break;
      case 'menu_select': this.tone('square', 660, 990, 0.08, 0.08); break;
      case 'menu_back': this.tone('square', 500, 330, 0.08, 0.07); break;
      case 'warning': this.tone('square', 1000, 1000, 0.1, 0.08); this.tone('square', 1000, 1000, 0.1, 0.08, 'sfx', 0.15); break;
      default: break;
    }
  }

  footstep(speed: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastFoot < 0.06) return;
    this.lastFoot = now;
    this.noise(0.035, 0.12 + Math.min(0.12, speed / 1500), 'bandpass', 1800 + Math.random() * 900, 900, 'sfx', 0, 2.5);
  }

  // ------------------------------------------------------------ music
  playMusic(id: string): void {
    this.pendingTrack = id;
    if (!this.ctx) return;
    const tr = MUSIC_TRACKS[id] ?? MUSIC_TRACKS.track_menu!;
    if (this.track === tr && this.musicTimer !== null) return;
    this.stopMusic();
    this.track = tr;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.musicTimer = window.setInterval(() => this.schedule(), 25);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.track = null;
  }

  private schedule(): void {
    const c = this.ctx;
    const tr = this.track;
    if (!c || !tr || c.state !== 'running') return;
    const stepDur = 60 / tr.bpm / 4;
    while (this.nextTime < c.currentTime + 0.12) {
      this.playStep(tr, this.step, this.nextTime);
      this.nextTime += stepDur * (this.step % 2 === 0 ? 1 + tr.swing : 1 - tr.swing);
      this.step++;
    }
  }

  private playStep(tr: TrackDef, step: number, t: number): void {
    const c = this.ctx!;
    const when = t - c.currentTime;
    const bar = Math.floor(step / 16) % tr.progression.length;
    const s = step % 16;
    const ch = (k: string) => tr.drums[k]?.[s] === 'x';
    if (ch('k')) { this.tone('sine', 140, 45, 0.18, 0.55, 'music', when, 0.002); }
    if (ch('s')) { this.noise(0.13, 0.32, 'highpass', 1500, 900, 'music', when); this.tone('triangle', 220, 160, 0.06, 0.12, 'music', when); }
    if (ch('h')) this.noise(0.03, 0.12, 'highpass', 7000, 6000, 'music', when);
    if (ch('o')) this.noise(0.12, 0.09, 'highpass', 6000, 5000, 'music', when);
    const root = tr.progression[bar]!;
    const bn = tr.bass[s];
    if (bn !== null && bn !== undefined) {
      const f = midi(root + bn - 12);
      this.tone(tr.bassWave, f, f, stepDur(tr) * 1.8, 0.2, 'music', when);
    }
    const ln = tr.lead[(Math.floor(step / 16) % 2) * 16 + s];
    if (ln !== null && ln !== undefined) {
      const f = midi(root + ln + 12);
      this.tone(tr.leadWave, f, f, stepDur(tr) * 1.6, 0.07, 'music', when);
    }
    if (s === 0 && tr.pad) {
      for (const iv of [0, tr.minor ? 3 : 4, 7]) {
        const f = midi(root + iv);
        this.tone('triangle', f, f, stepDur(tr) * 14, 0.035, 'music', when, 0.08);
      }
    }
  }

  // ------------------------------------------------------------ ambience
  playAmbient(kind: string): void {
    this.pendingAmbient = kind;
    const c = this.ctx;
    if (!c || !this.noiseBuf) return;
    this.stopAmbient();
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const fl = c.createBiquadFilter();
    fl.type = kind === 'water' ? 'lowpass' : 'bandpass';
    fl.frequency.value = kind === 'wind' ? 500 : kind === 'water' ? 700 : kind === 'city' ? 300 : 900;
    fl.Q.value = kind === 'wind' ? 0.7 : 0.5;
    const lfo = c.createOscillator();
    const lfoG = c.createGain();
    lfo.frequency.value = 0.13;
    lfoG.gain.value = fl.frequency.value * 0.4;
    lfo.connect(lfoG).connect(fl.frequency);
    const g = c.createGain();
    g.gain.value = kind === 'city' ? 0.5 : 0.35;
    src.connect(fl).connect(g).connect(this.buses.ambient);
    src.start();
    lfo.start();
    this.ambientNode = src;
    this.ambientGain = g;
  }

  stopAmbient(): void {
    try { this.ambientNode?.stop(); } catch { /* already stopped */ }
    this.ambientNode = null;
    this.ambientGain?.disconnect();
    this.ambientGain = null;
  }
}

function midi(n: number): number { return 440 * Math.pow(2, (n - 69) / 12); }
function stepDur(tr: TrackDef): number { return 60 / tr.bpm / 4; }
