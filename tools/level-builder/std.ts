import type { LevelBuilder, Waypoint } from './dsl';
import type { MissionSpec } from './mission';
import type { Objective, TutorialHint } from '../../src/levels/types';

type T = [string, string];
const texts = (en: T, ru: T) => ({ en: { name: en[0], brief: en[1] }, ru: { name: ru[0], brief: ru[1] } });

export function sprint(b: LevelBuilder, difficulty: 'easy' | 'normal' | 'hard', en: T, ru: T, opts: { rivalRoute?: Waypoint[]; spawn?: string; finish?: string; route?: Waypoint[] } = {}): MissionSpec {
  return {
    type: 'sprint', spawn: opts.spawn ?? 'start', finish: opts.finish ?? 'finish', texts: texts(en, ru),
    rival: { difficulty, route: opts.rivalRoute ?? (difficulty === 'easy' ? b.routes.safe : b.routes.main) },
    route: opts.route ?? b.routes.main,
  };
}

export function flagHunt(b: LevelBuilder, en: T, ru: T, ids = ['f1', 'f2', 'f3', 'f4', 'f5']): MissionSpec {
  return { type: 'flags', spawn: 'start', flags: ids, texts: texts(en, ru), route: b.routes.flags, timeFactor: 2.2 };
}

export function scoreRun(b: LevelBuilder, en: T, ru: T, opts: { route?: Waypoint[]; spawn?: string; finish?: string } = {}): MissionSpec {
  return { type: 'score', spawn: opts.spawn ?? 'start', finish: opts.finish ?? 'finish', texts: texts(en, ru), route: opts.route ?? b.routes.main };
}

export function challenge(b: LevelBuilder, objectives: Objective[], en: T, ru: T, opts: { route?: Waypoint[]; spawn?: string; finish?: string; tutorial?: TutorialHint[] } = {}): MissionSpec {
  return {
    type: 'challenge', spawn: opts.spawn ?? 'start', finish: opts.finish ?? 'finish', texts: texts(en, ru),
    objectives: [...objectives, { kind: 'reachFinish' }], tutorial: opts.tutorial, route: opts.route ?? b.routes.main, timeFactor: 2.6,
  };
}
