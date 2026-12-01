import { GROUND, LevelBuilder } from '../dsl';
import { challenge, flagHunt, scoreRun, sprint } from '../std';

/** 6 — Riverside Promenade: piers, bridges, railings. Sunset. */
export function build() {
  const b = new LevelBuilder({ id: 'riverside', theme: 'park', timeOfDay: 'sunset', width: 0, music: 'track_park', ambient: 'water', unlockStars: 0, facades: ['stone', 'oldtown', 'brick_red'], seed: 66 });
  b.start(GROUND, 240, 'grass', [{ t: 'bench', at: 120 }, { t: 'decor', at: 190, key: 'lamp', dy: 56 }]);
  b.ground(200, [{ t: 'railing', at: 60 }, { t: 'planter', at: 150 }], 'dock');
  b.building(160, -60, 'stone', [{ t: 'checkpoint', at: 20, id: 'cp1' }], { flag: { id: 'f1', at: 130 } });
  b.zone('tut_pole_r', b.x - 80, 360, 80, 80);
  b.water(260, [{ at: 24, w: 60, dy: 8 }, { at: 112, w: 64, dy: 24 }, { at: 200, w: 40, dy: 44 }], 'poles', { flag: { id: 'f2', pier: 0 } });
  b.building(240, -10, 'oldtown', [{ t: 'bench', at: 90 }, { t: 'railing', at: 170 }]);
  b.water(240, [{ at: 60, w: 36, dy: 4 }, { at: 140, w: 36, dy: 4 }], 'beam');
  b.ground(220, [{ t: 'bench', at: 50 }, { t: 'pole', at: 120, dy: 58 }, { t: 'checkpoint', at: 20, id: 'cp2' }], 'dock', { flag: { id: 'f3', at: 180 } });
  b.building(140, -64, 'brick_red', []);
  b.building(240, -60, 'stone', [{ t: 'ac_unit', at: 100 }], { flag: { id: 'f4', at: 210 } });
  b.water(250, [{ at: 0, w: 120, dy: 40 }, { at: 150, w: 50, dy: 30 }, { at: 220, w: 30, dy: 16 }], 'poles', { flag: { id: 'f5', pier: 1 } });
  b.ground(240, [{ t: 'railing', at: 60 }, { t: 'bench', at: 150 }], 'dock');
  b.finish('finish', b.x - 60, GROUND);
  const missions = [
    challenge(b, [{ kind: 'trick', trick: 'pole', count: 1 }, { kind: 'trick', trick: 'any_roll', count: 1 }], ['Over the Water', 'Use a mooring lamp post on the piers - slide, spin or jump off it - and land soft after a big drop. Keep your feet dry.'], ['Над водой', 'Используй фонарь на причале - съедь, крутанись или прыгни с него - и мягко приземлись после большого прыжка. Не замочи ноги.'], { tutorial: [{ zone: 'tut_pole_r', textKey: 'tut.pole', untilTrick: 'pole' }] }),
    sprint(b, 'normal', ['Bridge Run', 'The river crew races from bridge to bridge. Keep your feet dry.'], ['Забег по мостам', 'Речная команда бегает от моста к мосту. Не замочи ноги.']),
    flagHunt(b, ['Pier Pressure', 'Some flags are on the piers. Some are on the roofs. All of them are yours.'], ['Флаги на причалах', 'Часть флагов на причалах, часть на крышах. Все твои.']),
    scoreRun(b, ['River Flow', 'Flow like the river: no stops, no splashes.'], ['Речной поток', 'Двигайся как река: без остановок и без брызг.']),
  ];
  void GROUND;
  return { b, missions };
}
