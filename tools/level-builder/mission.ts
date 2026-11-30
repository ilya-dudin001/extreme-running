import type { MissionType, Objective, TutorialHint, TimeOfDay } from '../../src/levels/types';
import type { LevelBuilder, Waypoint } from './dsl';

export interface MissionTexts { en: { name: string; brief: string }; ru: { name: string; brief: string } }

export interface MissionSpec {
  type: MissionType;
  texts: MissionTexts;
  spawn: string;
  finish?: string;
  flags?: string[];
  checkpoints?: string[];
  objectives?: Objective[];
  tutorial?: TutorialHint[];
  /** QA / par route: the perfect AI must complete the mission along it */
  route: Waypoint[];
  rival?: { difficulty: 'easy' | 'normal' | 'hard'; spawn?: string; route?: Waypoint[] };
  /** time limit = par × factor (+5 s) */
  timeFactor?: number;
  timeOfDay?: TimeOfDay;
}

export interface LocationModule {
  build(): { b: LevelBuilder; missions: MissionSpec[] };
}
