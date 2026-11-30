import { GROUND, LevelBuilder } from '../dsl';
import { flagHunt, scoreRun, sprint } from '../std';

/** 12 — Extreme Circuit: the final gauntlet mixing every skill. Night. */
export function build() {
  const b = new LevelBuilder({ id: 'circuit', theme: 'city', timeOfDay: 'night', width: 0, music: 'track_dnb', ambient: 'wind', unlockStars: 0, facades: ['brick_red', 'panel', 'concrete', 'glass'], seed: 132 });
  b.start(360, 260, 'panel', [{ t: 'ac_unit', at: 150 }]);
  b.alley(80, -40, 240, 'brick_red', [{ t: 'vent', at: 90 }, { t: 'overhang', at: 170 }], { flag: 'f1' });
  b.building(220, -100, 'concrete', [{ t: 'checkpoint', at: 20, id: 'cp1' }, { t: 'barrier', at: 130 }]);
  b.alley(72, 130, 100, 'glass', []);
  b.street(300, -20, 'poles', [{ t: 'dumpster', at: 80 }, { t: 'barrier', at: 170 }], { flag: 'f2', flagAt: 140 });
  b.building(260, 0, 'brick_brown', [{ t: 'ac_unit', at: 80 }, { t: 'vent', at: 170 }], { flag: { id: 'f3', at: 240 } });
  b.water(220, [{ at: 50, w: 36, dy: 6 }, { at: 130, w: 36, dy: 6 }], 'beam');
  b.building(200, 0, 'panel', [{ t: 'checkpoint', at: 20, id: 'cp2' }]);
  b.building(240, -96, 'concrete', [{ t: 'overhang', at: 100 }], { flag: { id: 'f4', at: 220 } });
  b.alley(64, 60, 240, 'glass', [{ t: 'vent', at: 100 }, { t: 'barrier', at: 180 }], { flag: 'f5' });
  b.street(280, 0, 'rail', [{ t: 'bench', at: 120 }]);
  b.building(260, 0, 'brick_red', [{ t: 'ac_unit', at: 120 }]);
  b.finish('finish', b.x - 60, b.R);
  const missions = [
    sprint(b, 'hard', ['Grand Final', 'The champion of the city waits at the start. One run. Everything you learned.'], ['Гранд-финал', 'Чемпион города ждёт на старте. Один забег. Всё, чему ты научился.']),
    flagHunt(b, ['Victory Laps', 'The last five flags of the season, hidden on the hardest course.'], ['Круг почёта', 'Последние пять флагов сезона на самой сложной трассе.']),
    scoreRun(b, ['Legend', 'Break the city record. FLOW x8 is not a dream.'], ['Легенда', 'Побей городской рекорд. FLOW x8 - не мечта.']),
  ];
  void GROUND;
  return { b, missions };
}
