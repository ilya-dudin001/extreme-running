import { GROUND, LevelBuilder } from '../dsl';
import { flagHunt, scoreRun, sprint } from '../std';

/** 8 — Old Town: stone stairs, plaster houses, chimneys, narrow lanes. Sunset. */
export function build() {
  const b = new LevelBuilder({ id: 'oldtown', theme: 'oldtown', timeOfDay: 'sunset', width: 0, music: 'track_menu', ambient: 'wind', unlockStars: 0, facades: ['oldtown', 'stone', 'brick_red'], seed: 88 });
  b.start(GROUND, 220, 'street', [{ t: 'bench', at: 120 }]);
  b.stairs(128, 48, 'stone');
  b.building(200, 0, 'stone', [{ t: 'planter', at: 80 }], { flag: { id: 'f1', at: 170 } });
  b.building(240, -64, 'oldtown', [{ t: 'low_wall', at: 120 }, { t: 'checkpoint', at: 20, id: 'cp1' }]);
  b.alley(48, -40, 220, 'oldtown', [{ t: 'overhang', at: 90 }], { flag: 'f2' });
  b.alley(56, 50, 240, 'brick_red', [{ t: 'planter', at: 100 }, { t: 'low_wall', at: 180 }]);
  b.street(260, 0, 'rail', [{ t: 'bench', at: 80 }, { t: 'planter', at: 170 }], { flag: 'f3', flagAt: 130 });
  b.building(240, -50, 'oldtown', [{ t: 'checkpoint', at: 20, id: 'cp2' }], { flag: { id: 'f4', at: 210 } });
  b.alley(64, 90, 220, 'stone', [{ t: 'low_wall', at: 100 }]);
  b.stairs(128, -64, 'stone');
  b.ground(220, [{ t: 'bench', at: 70 }, { t: 'planter', at: 150 }], 'street', { flag: { id: 'f5', at: 200 } });
  b.finish('finish', b.x - 40, GROUND);
  const missions = [
    sprint(b, 'normal', ['Cobblestone Chase', 'A tour guide who runs faster than his tours. Catch him if you can.'], ['Погоня по брусчатке', 'Гид, который бегает быстрее своих экскурсий. Догони, если сможешь.']),
    flagHunt(b, ['Lost Pennants', 'Festival pennants blew all over the rooftops and lanes.'], ['Потерянные вымпелы', 'Праздничные вымпелы разлетелись по крышам и переулкам.']),
    scoreRun(b, ['Old School', 'Classic lines on classic roofs. Style beats speed here.'], ['Старая школа', 'Классические линии на классических крышах. Здесь стиль важнее скорости.']),
  ];
  return { b, missions };
}
