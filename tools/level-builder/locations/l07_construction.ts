import { GROUND, LevelBuilder } from '../dsl';
import { challenge, flagHunt, scoreRun, sprint } from '../std';

/** 7 — Construction Site: scaffolds, planks, steel beams, cranes. Day. */
export function build() {
  const b = new LevelBuilder({ id: 'construction', theme: 'city', timeOfDay: 'day', width: 0, music: 'track_rock', ambient: 'wind', unlockStars: 0, facades: ['concrete', 'panel'], seed: 77 });
  b.start(GROUND, 200, 'gravel', [{ t: 'barrier', at: 100 }]);
  b.scaffold(180, 3, [], { flag: 'f1' });
  b.building(260, 0, 'concrete', [{ t: 'crate', at: 80 }, { t: 'checkpoint', at: 20, id: 'cp1' }]);
  b.street(260, -30, 'beam', [{ t: 'barrier', at: 70 }, { t: 'crates2', at: 160 }], { flag: 'f2', flagAt: 120, style: 'gravel' });
  b.building(220, 0, 'panel', [{ t: 'vent', at: 100 }], { flag: { id: 'f3', at: 200 } });
  b.alley(70, 120, 120, 'concrete', []);
  b.ground(120, [{ t: 'crate', at: 50 }], 'gravel');
  b.scaffold(200, 4, [], { flag: 'f4' });
  b.building(240, 0, 'concrete', [{ t: 'ac_unit', at: 100 }, { t: 'checkpoint', at: 20, id: 'cp2' }]);
  b.street(300, 20, 'poles', [{ t: 'dumpster', at: 120 }], { flag: 'f5', flagAt: 200, style: 'gravel' });
  b.building(300, 0, 'panel', [{ t: 'crate', at: 120 }, { t: 'barrier', at: 220 }]);
  b.finish('finish', b.x - 60, b.R);
  const missions = [
    challenge(b, [{ kind: 'trick', trick: 'landing_roll', count: 1 }, { kind: 'trick', trick: 'ledge_climb', count: 1 }, { kind: 'trick', trick: 'vault', count: 2 }], ['Hard Hat Required', 'Climb the scaffolds, drop off the beams and roll out of every big landing.'], ['Каска обязательна', 'Заберись по лесам, спрыгни с балок и уйди в кувырок после каждого большого приземления.'], { tutorial: [] }),
    sprint(b, 'hard', ['Topping Out', 'The site foreman was a traceur once. Prove you are faster.'], ['Под крышу', 'Прораб когда-то занимался паркуром. Докажи, что ты быстрее.']),
    flagHunt(b, ['Survey Markers', 'The surveyors left five flags on the scaffolds, beams and in the dirt.'], ['Геодезические метки', 'Геодезисты оставили пять флагов на лесах, балках и в грязи.']),
    scoreRun(b, ['Steel and Concrete', 'Every beam is a stage. Put on a show.'], ['Сталь и бетон', 'Каждая балка - сцена. Устрой шоу.']),
  ];
  void GROUND;
  return { b, missions };
}
