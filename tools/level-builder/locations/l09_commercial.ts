import { LevelBuilder } from '../dsl';
import { challenge, flagHunt, scoreRun, sprint } from '../std';

/** 9 — Commercial Rooftops: malls and offices, AC farms, billboards, rails. Day. */
export function build() {
  const b = new LevelBuilder({ id: 'commercial', theme: 'downtown', timeOfDay: 'day', width: 0, music: 'track_downtown', ambient: 'wind', unlockStars: 0, facades: ['glass', 'concrete', 'shop'], seed: 99 });
  b.start(340, 360, 'glass', [{ t: 'ac_unit', at: 140 }, { t: 'vent', at: 240 }]);
  b.alley(56, 0, 300, 'concrete', [{ t: 'ac_unit', at: 70 }, { t: 'overhang', at: 150 }, { t: 'barrier', at: 240 }], { flag: 'f1' });
  b.building(280, -70, 'glass', [{ t: 'vent', at: 90 }, { t: 'checkpoint', at: 20, id: 'cp1' }, { t: 'bench', at: 200 }], { flag: { id: 'f2', at: 260 } });
  b.street(300, 40, 'rail', [{ t: 'barrier', at: 90 }, { t: 'bench', at: 180 }], { flag: 'f3', flagAt: 140 });
  b.building(320, 0, 'concrete', [{ t: 'ac_unit', at: 60 }, { t: 'ac_unit', at: 140 }, { t: 'vent', at: 230 }]);
  b.alley(72, 30, 280, 'shop', [{ t: 'overhang', at: 100 }, { t: 'checkpoint', at: 20, id: 'cp2' }]);
  b.building(260, -100, 'glass', [{ t: 'bench', at: 110 }], { flag: { id: 'f4', at: 230 } });
  b.alley(64, 120, 300, 'concrete', [{ t: 'vent', at: 120 }, { t: 'barrier', at: 220 }], { flag: 'f5' });
  b.finish('finish', b.x - 60, b.R);
  const missions = [
    challenge(b, [{ kind: 'multiplier', value: 4 }], ['Air Conditioned', 'Reach a FLOW multiplier of x4 among the AC units and billboards.'], ['Под кондиционером', 'Набери множитель FLOW x4 среди кондиционеров и билбордов.'], { tutorial: [{ zone: 'z_none', textKey: 'tut.flip' }].filter(() => false) }),
    sprint(b, 'normal', ['Sale Ends Soon', 'Race a shop assistant on her lunch break across the mall roofs.'], ['Распродажа заканчивается', 'Обгони продавщицу на обеденном перерыве по крышам торгового центра.']),
    flagHunt(b, ['Brand Flags', 'Five sponsor flags on rooftops and down the service alleys.'], ['Флаги спонсоров', 'Пять флагов спонсоров на крышах и в служебных переулках.']),
    scoreRun(b, ['Prime Time', 'Billboards light up when you pass. Give them something to show.'], ['Прайм-тайм', 'Билборды загораются, когда ты пробегаешь. Дай им что показать.']),
  ];
  return { b, missions };
}
