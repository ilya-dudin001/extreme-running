import { GROUND, LevelBuilder } from '../dsl';
import { challenge, flagHunt, scoreRun, sprint } from '../std';

/** 3 — Downtown Streets: shopfronts, rails over the avenue, barriers. Sunset. */
export function build() {
  const b = new LevelBuilder({ id: 'downtown', theme: 'downtown', timeOfDay: 'sunset', width: 0, music: 'track_downtown', ambient: 'city', unlockStars: 0, facades: ['shop', 'glass', 'concrete', 'brick_brown'], seed: 33 });
  b.start(GROUND, 240, 'street', [{ t: 'barrier', at: 120 }, { t: 'decor', at: 180, key: 'lamp', dy: 56 }]);
  b.ground(200, [{ t: 'bench', at: 60 }, { t: 'barrier', at: 150 }], 'street', { flag: { id: 'f1', at: 110 } });
  b.building(240, -56, 'shop', [{ t: 'ac_unit', at: 120 }]);
  b.building(260, -60, 'concrete', [{ t: 'vent', at: 100 }, { t: 'checkpoint', at: 20, id: 'cp1' }]);
  b.zone('tut_rail', b.x - 40, 300, 60, 120);
  b.street(300, 0, 'rail', [{ t: 'barrier', at: 80 }, { t: 'bench', at: 170 }], { flag: 'f2', flagAt: 130 });
  b.building(300, 0, 'glass', [{ t: 'bench', at: 90 }, { t: 'railing', at: 200 }], { flag: { id: 'f3', at: 270 } });
  b.alley(56, 40, 260, 'brick_brown', [{ t: 'overhang', at: 100 }, { t: 'checkpoint', at: 30, id: 'cp2' }]);
  b.street(280, -20, 'beam', [{ t: 'dumpster', at: 90 }, { t: 'barrier', at: 190 }]);
  b.building(320, 0, 'shop', [{ t: 'ac_unit', at: 80 }, { t: 'bench', at: 200 }], { flag: { id: 'f4', at: 300 } });
  b.alley(64, 70, 300, 'concrete', [{ t: 'vent', at: 110 }, { t: 'barrier', at: 220 }], { flag: 'f5' });
  b.finish('finish', b.x - 60, b.R);
  const missions = [
    challenge(b, [{ kind: 'trick', trick: 'rail', count: 1 }, { kind: 'trick', trick: 'vault', count: 3 }], ['Rail Rider', 'Balance across the steel rail over the avenue and vault everything in your way.'], ['Перила над проспектом', 'Пройди по перилам над проспектом и перемахни через всё, что встретится.'], { tutorial: [{ zone: 'tut_rail', textKey: 'tut.rail', untilTrick: 'rail' }] }),
    sprint(b, 'normal', ['Rush Hour', 'Beat the courier to the office block before the lights go out.'], ['Час пик', 'Обгони курьера до офисного здания, пока не погас свет.']),
    flagHunt(b, ['Window Shopping', 'Shopfronts, rooftops, an alley floor: five flags across downtown.'], ['Витрины', 'Витрины, крыши, дно переулка: пять флагов по всему центру.']),
    scoreRun(b, ['Sunset Show', 'Golden hour, big audience. Make every move count.'], ['Шоу на закате', 'Золотой час, много зрителей. Пусть каждое движение считается.']),
  ];
  void GROUND;
  return { b, missions };
}
