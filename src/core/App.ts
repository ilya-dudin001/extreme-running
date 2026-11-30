import { AudioEngine } from '../audio/AudioEngine';
import { InputManager } from '../input/InputManager';
import type { LocationSummary } from '../gameplay/missions/Progression';
import type { LevelData } from '../levels/types';
import { setLang } from '../localization/i18n';
import { SaveManager } from '../storage/SaveManager';
import type { MissionResult } from '../gameplay/missions/MissionRuntime';

export interface TournamentPlayer { name: string; character: 'dex' | 'nova'; points: number; results: (MissionResult | null)[] }
export interface Tournament {
  players: TournamentPlayer[];
  rounds: { locationId: string; missionId: string }[];
  round: number;
  turn: number;
}

export interface Session {
  locationId: string | null;
  missionId: string | null;
  quickRun: boolean;
  tournament: Tournament | null;
}

/** Global services shared by all scenes. */
class AppContext {
  save!: SaveManager;
  input = new InputManager();
  audio = new AudioEngine();
  locations: LocationSummary[] = [];
  levels = new Map<string, LevelData>();
  session: Session = { locationId: null, missionId: null, quickRun: false, tournament: null };
  readonly dev = import.meta.env.DEV || new URLSearchParams(location.search).has('dev');
  readonly testMode = new URLSearchParams(location.search).has('test');

  init(): void {
    this.save = new SaveManager();
    this.applySettings();
    this.input.attach(window);
  }

  applySettings(): void {
    const s = this.save.data.settings;
    setLang(s.lang);
    this.audio.setVolumes({ music: s.music, sfx: s.sfx, ambient: s.ambient, muted: s.muted });
    document.documentElement.lang = s.lang;
    window.dispatchEvent(new CustomEvent('urbanflow:settings'));
  }

  location(id: string): LocationSummary | undefined {
    return this.locations.find((l) => l.id === id);
  }

  missionSummary(id: string) {
    for (const l of this.locations) {
      const m = l.missions.find((q) => q.id === id);
      if (m) return { loc: l, mission: m, index: l.missions.indexOf(m) };
    }
    return null;
  }
}

export const App = new AppContext();
