/**
 * Level data contract. Levels are stored as JSON in public/assets/levels/ and
 * use Tiled-compatible object layers (type "objectgroup") so they can be opened
 * and edited in Tiled. Geometry is rectangle-based; visual tiling is derived
 * from each object's `style` at load time.
 */
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type Theme = 'city' | 'industrial' | 'harbor' | 'park' | 'oldtown' | 'downtown';

export type SolidKind = 'building' | 'ground' | 'wall' | 'prop' | 'block' | 'container';

export interface Rect { x: number; y: number; w: number; h: number }

export interface SolidDef extends Rect {
  id: string;
  kind: SolidKind;
  /** facade / strip / prop texture key */
  style: string;
  /** roof cap strip for buildings */
  roof?: string;
  /** vaultable obstacle (only meaningful for short solids) */
  vault?: boolean;
  /** ledges (top corners) can be grabbed; default true for buildings/walls/blocks */
  ledges?: boolean;
}

export type OneWayKind = 'slab' | 'beam' | 'plank' | 'rail' | 'roof';
export interface OneWayDef { id: string; x: number; y: number; w: number; kind: OneWayKind }
/** Vertical pole / lamp post: x = centre, y = top, h = height. */
export interface PoleDef { id: string; x: number; y: number; h: number; style?: 'lamp' | 'pipe' }
export interface KillDef extends Rect { id: string; kind: 'water' | 'void' }

export interface MarkerDef { id: string; x: number; y: number }
export interface ZoneDef extends Rect { id: string }
export interface DecorDef { key: string; x: number; y: number; layer?: 'back' | 'front'; flip?: boolean }

export type MissionType = 'challenge' | 'sprint' | 'flags' | 'score';

export type Objective =
  | { kind: 'trick'; trick: string; count: number }
  | { kind: 'multiplier'; value: number }
  | { kind: 'noStumble' }
  | { kind: 'reachFinish' };

export interface TutorialHint { zone: string; textKey: string; untilTrick?: string }
export interface MedalThresholds { bronze: number; silver: number; gold: number }

export interface BotRoute { waypoints: { x: number; y: number }[]; /** every waypoint must be reached (flag hunts) */ strict?: boolean }

export interface MissionDef {
  id: string;
  type: MissionType;
  nameKey: string;
  briefKey: string;
  spawn: string;
  /** finish zone id (sprint, score, challenge) */
  finish?: string;
  timeLimit: number;
  flags?: string[];
  checkpoints?: string[];
  targetScore?: number;
  objectives?: Objective[];
  tutorial?: TutorialHint[];
  /** time (lower is better) for sprint/flags/challenge; score (higher better) for score */
  medals: MedalThresholds;
  rival?: { spawn: string; route: BotRoute; difficulty: 'easy' | 'normal' | 'hard' };
  /** QA route proving the mission is completable (used by automated tests) */
  parRoute?: BotRoute;
  /** AI seed that produced the QA run (deterministic replay) */
  parSeed?: number;
  timeOfDay?: TimeOfDay;
  /** stars required to unlock */
  unlockStars?: number;
}

export interface LevelData {
  id: string;
  nameKey: string;
  theme: Theme;
  timeOfDay: TimeOfDay;
  width: number;
  height: number;
  music: string;
  ambient: string;
  unlockStars: number;
  solids: SolidDef[];
  oneWays: OneWayDef[];
  poles: PoleDef[];
  kills: KillDef[];
  spawns: MarkerDef[];
  flags: MarkerDef[];
  checkpoints: MarkerDef[];
  zones: ZoneDef[];
  decor: DecorDef[];
  missions: MissionDef[];
}

/** Tiled-compatible on-disk representation */
export interface TiledObject {
  id: number;
  name: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: 0;
  visible: true;
  properties?: { name: string; type: 'string' | 'bool' | 'int' | 'float'; value: string | number | boolean }[];
}
export interface TiledLayer { type: 'objectgroup'; name: string; id: number; objects: TiledObject[]; opacity: 1; visible: true; x: 0; y: 0 }
export interface TiledMap {
  type: 'map';
  version: '1.10';
  orientation: 'orthogonal';
  renderorder: 'right-down';
  width: number;
  height: number;
  tilewidth: 16;
  tileheight: 16;
  infinite: false;
  layers: TiledLayer[];
  properties: { name: string; type: 'string'; value: string }[];
  nextobjectid: number;
  nextlayerid: number;
  tilesets: [];
}
