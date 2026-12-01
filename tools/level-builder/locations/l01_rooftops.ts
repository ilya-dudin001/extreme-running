import { LevelBuilder } from '../dsl';
import type { MissionSpec } from '../mission';

/** 1 — Residential Rooftops (vertical slice and tutorial location). Day. */
export function build() {
  const b = new LevelBuilder({ id: 'rooftops', theme: 'city', timeOfDay: 'day', width: 0, music: 'track_rooftops', ambient: 'wind', unlockStars: 0, facades: ['brick_red', 'panel', 'brick_brown', 'concrete'], seed: 11 });
  b.start(380, 420, 'brick_red', [{ t: 'ac_unit', at: 262 }, { t: 'decor', at: 140, key: 'clothesline', dy: 22 }]);
  b.zone('tut_run', 0, 300, 200, 80);
  b.zone('tut_vault', 200, 300, 62, 80);
  b.flag('f1', 400, 380); b.via(400, 380, ['flags']);
  b.zone('tut_alley', 420, 380, 48, 140);
  b.alley(48, 0, 300, 'panel', [{ t: 'bench', at: 110 }, { t: 'planter', at: 210 }], { flag: 'f2' });
  b.zone('tut_ledge', 690, 300, 78, 80);
  b.building(300, -60, 'concrete', [{ t: 'vent', at: 90 }, { t: 'barrier', at: 200 }, { t: 'checkpoint', at: 30, id: 'cp1' }]);
  b.spawn('mid', 800, 320);
  b.zone('finish_short', 1030, 260, 24, 60);
  b.zone('tut_gap', 990, 240, 78, 80);
  b.alley(80, 30, 300, 'brick_brown', [{ t: 'overhang', at: 110 }, { t: 'ac_unit', at: 230 }], {});
  b.zone('tut_roll', 1200, 280, 58, 70);
  b.flag('f3', 1300, 350); b.via(1300, 350, ['flags']);
  b.zone('tut_pole', b.x - 70, 270, 70, 80);
  b.street(280, 0, 'pole', [{ t: 'bench', at: 70 }, { t: 'barrier', at: 150 }], { flag: 'f4', flagAt: 120 });
  b.building(360, 0, 'glass', [{ t: 'bench', at: 110 }, { t: 'checkpoint', at: 24, id: 'cp2' }, { t: 'vent', at: 230 }]);
  b.zone('tut_wallrun', b.x - 100, 270, 100, 80);
  b.building(300, -100, 'concrete', [{ t: 'ac_unit', at: 140 }], { flag: { id: 'f5', at: 250 } });
  b.zone('tut_landroll', b.x - 30, 150, 110, 120);
  b.alley(56, 90, 380, 'brick_red', [{ t: 'bench', at: 150 }, { t: 'planter', at: 260 }]);
  b.finish('finish', b.x - 60, b.R);

  const main = b.routes.main;
  const short = main.filter((p) => p.x <= 1044).concat([{ x: 1042, y: 320 }]);
  const missions: MissionSpec[] = [
    {
      type: 'challenge', spawn: 'start', finish: 'finish_short',
      texts: {
        en: { name: 'First Steps', brief: 'Learn the basics on the home rooftops: run, vault the air conditioner and climb onto the higher roof.' },
        ru: { name: 'Первые шаги', brief: 'Освой основы на родных крышах: беги, перемахни через кондиционер и заберись на крышу повыше.' },
      },
      objectives: [{ kind: 'trick', trick: 'vault', count: 2 }, { kind: 'trick', trick: 'ledge_climb', count: 1 }, { kind: 'reachFinish' }],
      tutorial: [
        { zone: 'tut_run', textKey: 'tut.run', untilTrick: 'move' },
        { zone: 'tut_vault', textKey: 'tut.vault', untilTrick: 'vault' },
        { zone: 'tut_alley', textKey: 'tut.alley' },
        { zone: 'tut_ledge', textKey: 'tut.ledge', untilTrick: 'ledge_climb' },
      ],
      route: short, timeFactor: 3,
    },
    {
      type: 'challenge', spawn: 'mid', finish: 'finish',
      texts: {
        en: { name: 'Over the Edge', brief: 'Gaps, ducts, a lamp post by the street and a tall wall. Roll twice, climb the wall with UP presses - and land soft after the final drop.' },
        ru: { name: 'Через край', brief: 'Пропасти, вентиляция, фонарь у дороги и высокая стена. Два кувырка, подъём по стене нажатиями вверх - и мягкое приземление после прыжка вниз.' },
      },
      objectives: [{ kind: 'trick', trick: 'any_roll', count: 2 }, { kind: 'trick', trick: 'wall_climb', count: 1 }, { kind: 'reachFinish' }],
      tutorial: [
        { zone: 'tut_gap', textKey: 'tut.gap' },
        { zone: 'tut_roll', textKey: 'tut.roll', untilTrick: 'any_roll' },
        { zone: 'tut_pole', textKey: 'tut.pole', untilTrick: 'pole' },
        { zone: 'tut_wallrun', textKey: 'tut.wallrun', untilTrick: 'wall_climb' },
        { zone: 'tut_landroll', textKey: 'tut.landroll', untilTrick: 'landing_roll' },
      ],
      route: main.filter((p) => p.x > 800), timeFactor: 3,
    },
    {
      type: 'sprint', spawn: 'start', finish: 'finish', rival: { difficulty: 'easy', route: b.routes.safe },
      texts: {
        en: { name: 'Rooftop Race', brief: 'A local runner thinks these roofs are his. Get to the far rooftop first.' },
        ru: { name: 'Гонка по крышам', brief: 'Местный бегун считает эти крыши своими. Доберись до дальней крыши первым.' },
      },
      route: main,
    },
    {
      type: 'flags', spawn: 'start', flags: ['f1', 'f2', 'f3', 'f4', 'f5'],
      texts: {
        en: { name: 'Laundry Day Flags', brief: 'Five flags are hidden around the block: on the roofs, down an alley and in the street.' },
        ru: { name: 'Флаги над бельём', brief: 'Пять флагов спрятаны по кварталу: на крышах, в переулке и на улице.' },
      },
      route: b.routes.flags, timeFactor: 2.2,
    },
    {
      type: 'score', spawn: 'start', finish: 'finish',
      texts: {
        en: { name: 'Show Off', brief: 'The neighbours are watching. Chain tricks, keep your FLOW high and reach the far rooftop with the target score.' },
        ru: { name: 'Покажи класс', brief: 'Соседи смотрят. Связывай трюки, держи FLOW и доберись до дальней крыши с нужным счётом.' },
      },
      route: main,
    },
  ];
  return { b, missions };
}
