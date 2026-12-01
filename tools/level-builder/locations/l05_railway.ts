import { GROUND, LevelBuilder } from '../dsl';
import { flagHunt, scoreRun, sprint } from '../std';

/** 5 — Railway Yard: wagons, signal gantries, a footbridge. Sunset. */
export function build() {
  const b = new LevelBuilder({ id: 'railway', theme: 'industrial', timeOfDay: 'sunset', width: 0, music: 'track_rock', ambient: 'wind', unlockStars: 0, facades: ['brick_brown', 'warehouse', 'stone'], seed: 55 });
  b.start(GROUND, 220, 'gravel', [{ t: 'barrier', at: 140 }]);
  b.containers(460, [{ at: 30, h: 1, color: 'red' }, { at: 100, h: 1, color: 'red' }, { at: 200, h: 2, color: 'blue' }, { at: 300, h: 1, color: 'yellow' }, { at: 370, h: 1, color: 'yellow' }], [], { flag: { id: 'f1', stack: 2 } });
  b.building(200, -100, 'brick_brown', [{ t: 'checkpoint', at: 20, id: 'cp1' }]);
  b.street(320, 0, 'poles', [{ t: 'barrier', at: 100 }, { t: 'crate', at: 200 }], { flag: 'f2', flagAt: 150, style: 'gravel' });
  b.building(300, 0, 'stone', [{ t: 'vent', at: 80 }, { t: 'ac_unit', at: 200 }], { flag: { id: 'f3', at: 270 } });
  b.alley(60, 60, 240, 'warehouse', [{ t: 'crate', at: 100 }, { t: 'checkpoint', at: 30, id: 'cp2' }]);
  b.street(300, -40, 'beam', [{ t: 'dumpster', at: 120 }], { flag: 'f4', flagAt: 200, style: 'gravel' });
  b.building(260, 0, 'brick_brown', [{ t: 'barrier', at: 100 }, { t: 'vent', at: 180 }]);
  b.alley(80, 40, 120, 'warehouse', []);
  b.containers(300, [{ at: 40, h: 1, color: 'blue' }, { at: 120, h: 2, color: 'red' }, { at: 210, h: 1, color: 'blue' }], [], { flag: { id: 'f5', stack: 1 } });
  b.ground(140, [], 'gravel');
  b.finish('finish', b.x - 60, GROUND);
  const missions = [
    sprint(b, 'normal', ['Last Train', 'Race the yard worker along the wagons before the shift whistle.'], ['Последний поезд', 'Обгони рабочего по вагонам до гудка смены.']),
    flagHunt(b, ['Signal Flags', 'Five signal flags scattered on wagons, roofs and tracks.'], ['Сигнальные флажки', 'Пять сигнальных флажков на вагонах, крышах и путях.']),
    scoreRun(b, ['Rolling Stock', 'Wagons, lamp posts and gantries - keep it moving.'], ['Подвижной состав', 'Вагоны, фонари и фермы - не останавливайся.']),
  ];
  void GROUND;
  return { b, missions };
}
