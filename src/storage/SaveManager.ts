import type { Lang } from '../localization/strings';
import type { ControlScheme } from '../input/InputManager';
import type { Medal, MissionResult } from '../gameplay/missions/MissionRuntime';
import { MEDAL_STARS } from '../gameplay/missions/MissionRuntime';

export const SAVE_VERSION = 3;
export const SAVE_KEY = 'urbanflow.save';

export interface MissionRecord {
  completed: boolean;
  medal: Medal;
  bestTime: number | null;
  bestScore: number;
  attempts: number;
}

export interface Settings {
  lang: Lang;
  controls: ControlScheme;
  music: number;
  sfx: number;
  ambient: number;
  muted: boolean;
  touch: 'auto' | 'on' | 'off';
  touchSize: number;
  touchOpacity: number;
  leftHanded: boolean;
  ghost: boolean;
  shake: boolean;
  /** show trick names next to the points (the original shows only the points) */
  trickNames?: boolean;
  /** show the contextual button prompt above the runner */
  hints: boolean;
}

export interface Stats {
  runs: number;
  playTime: number;
  tricks: number;
  distance: number;
  trickCounts: Record<string, number>;
}

export interface GhostFrame { t: number; x: number; y: number; a: string; p: number; f: 1 | -1 }

export interface SaveData {
  version: number;
  character: 'dex' | 'nova';
  settings: Settings;
  missions: Record<string, MissionRecord>;
  stats: Stats;
  /** ghosts are stored compressed per mission id */
  ghosts: Record<string, string>;
}

export function defaultSettings(): Settings {
  return { lang: 'ru', controls: 'classic', music: 0.6, sfx: 0.8, ambient: 0.5, muted: false, touch: 'auto', touchSize: 1, touchOpacity: 0.55, leftHanded: false, ghost: true, shake: false, hints: true, trickNames: false };
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    character: 'dex',
    settings: defaultSettings(),
    missions: {},
    stats: { runs: 0, playTime: 0, tricks: 0, distance: 0, trickCounts: {} },
    ghosts: {},
  };
}

type AnySave = Record<string, unknown> & { version?: number };

/** Versioned migrations. Each takes the previous shape and returns the next. */
const MIGRATIONS: Record<number, (s: AnySave) => AnySave> = {
  // v1 (prototype): { version:1, lang, scheme, records: { [id]: { time, score, medal } } }
  1: (s) => {
    const records = (s.records ?? {}) as Record<string, { time?: number; score?: number; medal?: Medal }>;
    const missions: Record<string, MissionRecord> = {};
    for (const [id, r] of Object.entries(records)) {
      missions[id] = { completed: true, medal: r.medal ?? 'bronze', bestTime: r.time ?? null, bestScore: r.score ?? 0, attempts: 1 };
    }
    const settings = { ...defaultSettings(), lang: (s.lang as Lang) ?? 'ru', controls: (s.scheme as ControlScheme) ?? 'classic' };
    return { version: 2, character: 'dex', settings, missions, stats: { runs: 0, playTime: 0, tricks: 0, distance: 0, trickCounts: {} } };
  },
  // v2 → v3: ghosts added
  2: (s) => ({ ...s, version: 3, ghosts: {} }),
};

export function migrate(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return defaultSave();
  let s = raw as AnySave;
  let v = typeof s.version === 'number' ? s.version : 1;
  if (v > SAVE_VERSION) throw new Error(`save version ${v} is newer than supported ${SAVE_VERSION}`);
  while (v < SAVE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`no migration from v${v}`);
    s = m(s);
    v = s.version as number;
  }
  return sanitize(s);
}

/** Fill missing/invalid fields with defaults so a partially corrupted save still loads. */
export function sanitize(s: AnySave): SaveData {
  const d = defaultSave();
  const settings = { ...d.settings, ...((s.settings as object) ?? {}) } as Settings;
  if (settings.lang !== 'ru' && settings.lang !== 'en') settings.lang = 'ru';
  if (settings.controls !== 'classic' && settings.controls !== 'modern') settings.controls = 'classic';
  for (const k of ['music', 'sfx', 'ambient', 'touchOpacity'] as const) {
    if (typeof settings[k] !== 'number' || !(settings[k] >= 0 && settings[k] <= 1)) settings[k] = d.settings[k];
  }
  if (typeof settings.touchSize !== 'number' || !(settings.touchSize >= 0.6 && settings.touchSize <= 1.6)) settings.touchSize = 1;
  const missions: Record<string, MissionRecord> = {};
  const rawM = (s.missions ?? {}) as Record<string, Partial<MissionRecord>>;
  for (const [id, r] of Object.entries(rawM)) {
    if (!r || typeof r !== 'object') continue;
    const medal: Medal = r.medal && r.medal in MEDAL_STARS ? r.medal : 'none';
    missions[id] = {
      completed: !!r.completed, medal,
      bestTime: typeof r.bestTime === 'number' && isFinite(r.bestTime) ? r.bestTime : null,
      bestScore: typeof r.bestScore === 'number' && isFinite(r.bestScore) ? r.bestScore : 0,
      attempts: typeof r.attempts === 'number' ? r.attempts : 0,
    };
  }
  const st = (s.stats ?? {}) as Partial<Stats>;
  const stats: Stats = {
    runs: Number(st.runs) || 0, playTime: Number(st.playTime) || 0, tricks: Number(st.tricks) || 0,
    distance: Number(st.distance) || 0, trickCounts: typeof st.trickCounts === 'object' && st.trickCounts ? st.trickCounts : {},
  };
  return {
    version: SAVE_VERSION,
    character: s.character === 'nova' ? 'nova' : 'dex',
    settings, missions, stats,
    ghosts: typeof s.ghosts === 'object' && s.ghosts ? (s.ghosts as Record<string, string>) : {},
  };
}

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

function memoryStorage(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

export class SaveManager {
  data: SaveData;
  corrupted = false;
  private storage: StorageLike;

  constructor(storage?: StorageLike) {
    let st: StorageLike;
    try { st = storage ?? window.localStorage; st.getItem('__probe'); } catch { st = memoryStorage(); }
    this.storage = st;
    this.data = this.load();
  }

  load(): SaveData {
    let raw: string | null = null;
    try { raw = this.storage.getItem(SAVE_KEY); } catch { raw = null; }
    if (!raw) return defaultSave();
    try {
      return migrate(JSON.parse(raw));
    } catch (e) {
      console.warn('[save] corrupted save, backing up and starting fresh', e);
      this.corrupted = true;
      try { this.storage.setItem(SAVE_KEY + '.corrupt', raw); } catch { /* ignore */ }
      return defaultSave();
    }
  }

  save(): void {
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch (e) {
      // quota exceeded: drop ghosts first, then retry
      this.data.ghosts = {};
      try { this.storage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { console.warn('[save] failed', e); }
    }
  }

  record(id: string): MissionRecord {
    return this.data.missions[id] ?? { completed: false, medal: 'none', bestTime: null, bestScore: 0, attempts: 0 };
  }

  /** Apply a mission result; returns whether a record was broken. */
  applyResult(r: MissionResult): { newRecord: boolean } {
    const prev = this.record(r.missionId);
    const rec: MissionRecord = { ...prev, attempts: prev.attempts + 1 };
    let newRecord = false;
    if (r.success) {
      rec.completed = true;
      if (MEDAL_STARS[r.medal] > MEDAL_STARS[rec.medal]) rec.medal = r.medal;
      if (r.type !== 'score' && (rec.bestTime === null || r.time < rec.bestTime)) { rec.bestTime = r.time; newRecord = prev.completed; }
      if (r.score > rec.bestScore) { if (r.type === 'score') newRecord = prev.completed; rec.bestScore = r.score; }
    }
    this.data.missions[r.missionId] = rec;
    this.save();
    return { newRecord };
  }

  totalStars(): number {
    let n = 0;
    for (const r of Object.values(this.data.missions)) n += MEDAL_STARS[r.medal];
    return n;
  }

  completedCount(): number {
    return Object.values(this.data.missions).filter((m) => m.completed).length;
  }

  export(): string {
    return JSON.stringify({ app: 'urban-flow', ...this.data });
  }

  import(json: string): boolean {
    try {
      const parsed = JSON.parse(json) as AnySave;
      if (parsed.app !== 'urban-flow') return false;
      delete parsed.app;
      this.data = migrate(parsed);
      this.save();
      return true;
    } catch {
      return false;
    }
  }

  reset(): void {
    const settings = this.data.settings;
    this.data = defaultSave();
    this.data.settings = settings;
    this.save();
  }
}
