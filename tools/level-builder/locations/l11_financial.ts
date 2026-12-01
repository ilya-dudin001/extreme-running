import { LevelBuilder } from '../dsl';
import { challenge, flagHunt, scoreRun, sprint } from '../std';

/** 11 — Financial District: glass towers at night, long gaps, tall walls. Night. */
export function build() {
  const b = new LevelBuilder({ id: 'financial', theme: 'downtown', timeOfDay: 'night', width: 0, music: 'track_night', ambient: 'wind', unlockStars: 0, facades: ['glass', 'concrete'], seed: 121 });
  b.start(300, 320, 'glass', [{ t: 'vent', at: 160 }]);
  b.alley(72, 20, 280, 'concrete', [{ t: 'ac_unit', at: 70 }, { t: 'barrier', at: 140 }], { flag: 'f1' });
  b.building(260, -100, 'glass', [{ t: 'bench', at: 100 }, { t: 'checkpoint', at: 20, id: 'cp1' }]);
  b.street(300, 40, 'poles', [{ t: 'barrier', at: 100 }], { flag: 'f2', flagAt: 60 });
  b.building(300, 0, 'concrete', [{ t: 'ac_unit', at: 70 }, { t: 'overhang', at: 160 }], { flag: { id: 'f3', at: 280 } });
  b.alley(80, -60, 260, 'glass', [{ t: 'vent', at: 120 }, { t: 'checkpoint', at: 20, id: 'cp2' }]);
  b.street(320, 60, 'beam', [{ t: 'bench', at: 120 }, { t: 'barrier', at: 220 }], { flag: 'f4', flagAt: 60 });
  b.building(260, -100, 'glass', [{ t: 'ac_unit', at: 120 }], { flag: { id: 'f5', at: 230 } });
  b.alley(64, 110, 280, 'concrete', [{ t: 'bench', at: 120 }]);
  b.finish('finish', b.x - 60, b.R);
  const missions = [
    challenge(b, [{ kind: 'multiplier', value: 4 }, { kind: 'trick', trick: 'flip', count: 3 }], ['Bull Market', 'Reach FLOW x4 and land three flips. The city never sleeps, neither should your combo.'], ['Бычий рынок', 'Набери FLOW x4 и чисто приземли три сальто. Город не спит - и комбо тоже.'], { tutorial: [] }),
    sprint(b, 'hard', ['After Hours', 'A night-shift trader runs the towers for fun. Beat her.'], ['После закрытия', 'Трейдер ночной смены бегает по башням ради удовольствия. Обгони её.']),
    flagHunt(b, ['Insider Info', 'Five flags hidden between the towers. Use the lights to find them.'], ['Инсайд', 'Пять флагов спрятаны между башнями. Ищи по огням.']),
    scoreRun(b, ['High Frequency', 'Fast trades, fast tricks. Maximise your returns.'], ['Высокочастотная торговля', 'Быстрые сделки, быстрые трюки. Максимизируй прибыль.']),
  ];
  return { b, missions };
}
