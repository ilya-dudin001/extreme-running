import { GROUND, LevelBuilder } from '../dsl';
import { challenge, flagHunt, scoreRun, sprint } from '../std';

/** 4 — Warehouse District: metal roofs, container yards, crates, beams. Day. */
export function build() {
  const b = new LevelBuilder({ id: 'warehouse', theme: 'industrial', timeOfDay: 'day', width: 0, music: 'track_industrial', ambient: 'city', unlockStars: 0, facades: ['warehouse', 'concrete', 'brick_brown'], seed: 44 });
  b.start(GROUND, 200, 'gravel', [{ t: 'crate', at: 120 }]);
  b.containers(420, [{ at: 40, h: 1 }, { at: 150, h: 2 }, { at: 260, h: 1 }, { at: 330, h: 2 }], [], { flag: { id: 'f1', stack: 1 } });
  b.building(300, -110, 'warehouse', [{ t: 'vent', at: 120 }, { t: 'checkpoint', at: 30, id: 'cp1' }]);
  b.alley(64, -40, 260, 'warehouse', [{ t: 'crate', at: 90 }, { t: 'ac_unit', at: 190 }], { flag: 'f2' });
  b.street(300, 30, 'beam', [{ t: 'dumpster', at: 60 }, { t: 'crates2', at: 160 }], { flag: 'f3', flagAt: 120, style: 'gravel' });
  b.building(280, 0, 'warehouse', [{ t: 'vent', at: 60 }, { t: 'crate', at: 170 }, { t: 'checkpoint', at: 20, id: 'cp2' }]);
  b.building(220, -70, 'concrete', [{ t: 'ac_unit', at: 100 }], { flag: { id: 'f4', at: 190 } });
  b.alley(72, 100, 140, 'warehouse', []);
  b.containers(360, [{ at: 60, h: 2 }, { at: 170, h: 3 }, { at: 280, h: 1 }], [], { flag: { id: 'f5', stack: 1 } });
  b.ground(160, [{ t: 'crate', at: 60 }], 'gravel');
  b.finish('finish', b.x - 60, GROUND);
  const missions = [
    challenge(b, [{ kind: 'trick', trick: 'ledge_climb', count: 2 }, { kind: 'trick', trick: 'wall_climb', count: 2 }], ['Stack Climber', 'Containers and warehouse walls: climb out of two ledge hangs and climb two walls with UP presses.'], ['Покоритель штабелей', 'Контейнеры и стены складов: выберись из виса на карниз дважды и дважды залезь по стене нажатиями вверх.'], { tutorial: [] }),
    sprint(b, 'normal', ['Loading Bay Dash', 'The forklift driver bets you cannot beat his nephew to the gate.'], ['Рывок через погрузку', 'Водитель погрузчика спорит, что ты не обгонишь его племянника до ворот.']),
    flagHunt(b, ['Inventory Check', 'Five flags among containers, rooftops and the yard.'], ['Инвентаризация', 'Пять флагов среди контейнеров, крыш и двора.']),
    scoreRun(b, ['Heavy Metal', 'Metal roofs ring under your feet. Turn the noise into points.'], ['Тяжёлый металл', 'Железные крыши звенят под ногами. Преврати шум в очки.']),
  ];
  void GROUND;
  return { b, missions };
}
