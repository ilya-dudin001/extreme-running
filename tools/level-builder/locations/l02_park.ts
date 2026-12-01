import { GROUND, LevelBuilder } from '../dsl';
import { challenge, flagHunt, scoreRun, sprint } from '../std';

/** 2 — Central Park: ground-level flow, terraces, lamp posts, a pond. Day. */
export function build() {
  const b = new LevelBuilder({ id: 'park', theme: 'park', timeOfDay: 'day', width: 0, music: 'track_park', ambient: 'city', unlockStars: 0, facades: ['stone', 'oldtown'], seed: 22 });
  b.start(GROUND, 260, 'grass', [{ t: 'decor', at: 60, key: 'tree', dy: 64 }, { t: 'bench', at: 150 }]);
  b.zone('tut_monkey', 300, 440, 80, 60);
  b.ground(320, [{ t: 'fence', at: 70 }, { t: 'decor', at: 140, key: 'bush', dy: 14 }, { t: 'planter', at: 190 }, { t: 'decor', at: 240, key: 'tree', dy: 64 }], 'grass', { flag: { id: 'f1', at: 280 } });
  b.stairs(96, 32, 'stone');
  b.building(280, 0, 'stone', [{ t: 'dumpster', at: 60 }, { t: 'bench', at: 170 }, { t: 'checkpoint', at: 20, id: 'cp1' }], { flag: { id: 'f2', at: 250 } });
  b.ground(240, [{ t: 'vent', at: 40 }, { t: 'pole', at: 110, dy: 58 }, { t: 'dumpster', at: 180 }, { t: 'decor', at: 20, key: 'tree', dy: 64 }], 'grass');
  b.building(130, -64, 'oldtown', [{ t: 'decor', at: 50, key: 'dish', dy: 16 }]);
  b.water(210, [{ at: 24, w: 54, dy: 6 }, { at: 104, w: 46, dy: 6 }, { at: 170, w: 40, dy: 6 }], 'poles', { flag: { id: 'f3', pier: 1 } });
  b.ground(200, [{ t: 'bench', at: 70 }, { t: 'decor', at: 130, key: 'tree', dy: 64 }], 'grass');
  b.stairs(128, 48, 'stone');
  b.building(320, 0, 'stone', [{ t: 'fence', at: 70 }, { t: 'planter', at: 170 }, { t: 'checkpoint', at: 24, id: 'cp2' }, { t: 'vent', at: 250 }], { flag: { id: 'f4', at: 300 } });
  b.ground(280, [{ t: 'dumpster', at: 70 }, { t: 'pole', at: 150, dy: 58 }, { t: 'bench', at: 230 }], 'grass', { flag: { id: 'f5', at: 200 } });
  b.ground(160, [{ t: 'decor', at: 40, key: 'tree', dy: 64 }], 'grass');
  b.finish('finish', b.x - 90, GROUND);
  b.via(b.x - 70, GROUND);
  const missions = [
    challenge(b, [{ kind: 'trick', trick: 'monkey_vault', count: 3 }], ['Monkey Business', 'Fences, dumpsters, wide walls: clear three of them with a two-handed monkey vault.'], ['Манки-бизнес', 'Заборы, мусорные баки, широкие стены: перелети через три из них манки-волтом.'], { tutorial: [{ zone: 'tut_monkey', textKey: 'tut.monkey', untilTrick: 'monkey_vault' }] }),
    sprint(b, 'normal', ['Park Loop', 'The morning crew races the park every day. Today you are in.'], ['Круг по парку', 'Утренняя тусовка гоняет по парку каждый день. Сегодня ты с ними.']),
    flagHunt(b, ['Picnic Flags', 'Flags on terraces, a pavilion roof and a pier in the pond. Do not get wet.'], ['Флаги для пикника', 'Флаги на террасах, на крыше павильона и на мостках в пруду. Не намокни.']),
    scoreRun(b, ['Green Flow', 'Use the lamp posts, the benches and the terraces to build a long combo.'], ['Зелёный поток', 'Используй фонари, скамейки и террасы, чтобы собрать длинное комбо.']),
  ];
  return { b, missions };
}
