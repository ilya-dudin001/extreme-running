import { GROUND, LevelBuilder } from '../dsl';
import { flagHunt, scoreRun, sprint } from '../std';

/** 10 — Harbor Terminal: container mountains, quays, water. Day. */
export function build() {
  const b = new LevelBuilder({ id: 'harbor', theme: 'harbor', timeOfDay: 'day', width: 0, music: 'track_industrial', ambient: 'water', unlockStars: 0, facades: ['warehouse', 'concrete'], seed: 110 });
  b.start(GROUND, 200, 'dock', [{ t: 'crate', at: 120 }]);
  b.containers(460, [{ at: 30, h: 1 }, { at: 110, h: 2 }, { at: 200, h: 3 }, { at: 290, h: 2 }, { at: 380, h: 1 }], [], { flag: { id: 'f1', stack: 2 } });
  b.water(220, [{ at: 22, w: 58, dy: 6 }, { at: 108, w: 60, dy: 6 }, { at: 192, w: 28, dy: 6 }], 'none', { flag: { id: 'f2', pier: 1 } });
  b.ground(160, [{ t: 'crate', at: 60 }, { t: 'checkpoint', at: 20, id: 'cp1' }], 'dock');
  b.building(260, -100, 'warehouse', [{ t: 'vent', at: 120 }], { flag: { id: 'f3', at: 230 } });
  b.street(300, 0, 'poles', [{ t: 'crates2', at: 120 }], { style: 'dock' });
  b.building(220, 0, 'concrete', [{ t: 'ac_unit', at: 100 }, { t: 'checkpoint', at: 20, id: 'cp2' }]);
  b.alley(80, 60, 120, 'warehouse', [], { flag: 'f4' });
  b.containers(400, [{ at: 50, h: 2 }, { at: 140, h: 3 }, { at: 230, h: 2 }, { at: 320, h: 1 }], [], { flag: { id: 'f5', stack: 1 } });
  b.ground(160, [{ t: 'crate', at: 80 }], 'dock');
  b.finish('finish', b.x - 60, GROUND);
  const missions = [
    sprint(b, 'hard', ['Dock Workers Derby', 'The fastest stevedore on the quay. He has never lost.'], ['Дерби докеров', 'Самый быстрый докер на причале. Он ни разу не проигрывал.']),
    flagHunt(b, ['Cargo Manifest', 'Five flags among containers, quays and the water.'], ['Грузовой манифест', 'Пять флагов среди контейнеров, причалов и воды.']),
    scoreRun(b, ['Container Ship', 'Stack your tricks as high as the containers.'], ['Контейнеровоз', 'Складывай трюки так же высоко, как контейнеры.']),
  ];
  void GROUND;
  return { b, missions };
}
