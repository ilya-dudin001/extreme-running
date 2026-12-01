// Movement-capability probe: what the AI can clear with the current physics (npx vite-node tools/level-builder/probe/probe.ts).
import { PlayerController } from '../../../src/gameplay/movement/PlayerController';
import { BotBrain } from '../../../src/gameplay/ai/BotBrain';
import { World } from '../../../src/gameplay/world/World';
import { SIM_DT } from '../../../src/config/movement';
import type { SolidDef, PoleDef, OneWayDef } from '../../../src/levels/types';

let n = 0;
const S = (x: number, y: number, w: number, h = 600 - y): SolidDef => ({ id: `s${n++}`, x, y, w, h, kind: 'building', style: 'c' });
function trial(solids: SolidDef[], wps: { x: number; y: number }[], start: { x: number; y: number }, poles: PoleDef[] = [], oneWays: OneWayDef[] = []) {
  const w = new World({ solids, oneWays, poles, kills: [], width: 3000, height: 600 });
  const c = new PlayerController(w, start.x, start.y);
  const bot = new BotBrain({ waypoints: wps }, 'perfect', 7);
  const tricks: string[] = []; let mistakes = 0;
  for (let i = 0; i < 12 / SIM_DT; i++) {
    c.step(SIM_DT, bot.decide(c));
    for (const e of c.drainEvents()) { if (e.kind === 'trick') tricks.push(e.trick); if (e.kind === 'mistake') mistakes++; }
    if (bot.finished) return { ok: true, t: i * SIM_DT, tricks, mistakes };
  }
  return { ok: false, t: 12, tricks, mistakes, at: `${c.x.toFixed(0)},${c.y.toFixed(0)} ${c.state}` };
}
const R = 400;
const fmt = (r: ReturnType<typeof trial>) => `${r.ok ? 'OK ' : 'NO '} t=${r.t.toFixed(1)} m=${r.mistakes} ${[...new Set(r.tricks)].join(',')} ${r.ok ? '' : r.at}`;
console.log('--- gap (same height, ground 100 below)');
for (const g of [20, 30, 40, 48, 56, 64, 72, 80]) console.log(g, fmt(trial([S(0, R, 300), S(300 + g, R, 300), S(300, 500, g)], [{ x: 280, y: R }, { x: 300 + g + 40, y: R }, { x: 300 + g + 200, y: R }], { x: 40, y: R })));
console.log('--- step up (adjacent, higher by d)');
for (const d of [16, 24, 32, 40, 48, 56, 64, 72, 80, 96, 110]) console.log(d, fmt(trial([S(0, R, 300), S(300, R - d, 300)], [{ x: 314, y: R - d }, { x: 500, y: R - d }], { x: 40, y: R })));
console.log('--- step up across gap 40');
for (const d of [16, 24, 32, 40, 48, 64]) console.log(d, fmt(trial([S(0, R, 300), S(340, R - d, 300), S(300, 500, 40)], [{ x: 354, y: R - d }, { x: 540, y: R - d }], { x: 40, y: R })));
console.log('--- drop down d');
for (const d of [20, 40, 60, 80, 100, 130, 160]) console.log(d, fmt(trial([S(0, R, 300), S(300, R + d, 300)], [{ x: 290, y: R }, { x: 320, y: R + d }, { x: 500, y: R + d }], { x: 40, y: R })));
console.log('--- vertical pole across gap g (pole top at R-40, h 140)');
for (const g of [80, 100, 120, 140]) console.log(g, fmt(trial([S(0, R, 300), S(300 + g, R, 300), S(300, 540, g)], [{ x: 300 + g / 2, y: R - 10 }, { x: 300 + g + 30, y: R }, { x: 300 + g + 200, y: R }], { x: 40, y: R }, [{ id: 'p', x: 300 + g / 2, y: R - 40, h: 180 }])));
console.log('--- one-way balconies spacing s from ground 500 up to 420');
for (const s of [20, 28, 36, 44]) { const ows: OneWayDef[] = []; const wps = [{ x: 320, y: 500 }]; for (let y = 500 - s; y >= 420; y -= s) { ows.push({ id: `o${y}`, x: 302, y, w: 44, kind: 'slab' }); wps.push({ x: 324, y }); } console.log(s, fmt(trial([S(0, 500, 300), S(300, 500, 48), S(348, 420, 300)], [...wps, { x: 360, y: 420 }, { x: 500, y: 420 }], { x: 200, y: 500 }, [], ows))); }
console.log('--- poles over water (kill), roof both sides at R, poles spaced s, first pole 30 from edge, top R-30');
for (const s of [50, 60, 70, 80, 90, 100]) {
  for (const k of [1, 2]) {
    const poles: PoleDef[] = []; const wps: { x: number; y: number }[] = [];
    for (let i = 0; i < k; i++) { const px = 330 + i * s; poles.push({ id: `p${i}`, x: px, y: R - 30, h: 200 }); wps.push({ x: px, y: R - 10 }); }
    const end = 330 + (k - 1) * s + s - 30 + 30;
    const w = new World({ solids: [S(0, R, 300), S(end, R, 300)], oneWays: [], poles, kills: [{ id: 'k', kind: 'water', x: 300, y: 560, w: end - 300, h: 40 }], width: 3000, height: 600 });
    const c = new PlayerController(w, 40, R); const bot = new BotBrain({ waypoints: [{ x: 290, y: R }, ...wps, { x: end + 30, y: R }, { x: end + 150, y: R }] }, 'perfect', 7);
    let ok = false; const tr: string[] = [];
    for (let i = 0; i < 14 / SIM_DT && !ok; i++) { c.step(SIM_DT, bot.decide(c)); for (const e of c.drainEvents()) if (e.kind === 'trick') tr.push(e.trick); if (c.y > 555) break; ok = bot.finished; }
    console.log(s, k, ok ? 'OK' : `NO ${c.x.toFixed(0)},${c.y.toFixed(0)} ${c.state}`, [...new Set(tr)].join(','));
  }
}
console.log('--- water gaps (kill), same height / dy up / dy down');
for (const dy of [0, -12, -24, 12, 24]) for (const g of [30, 40, 50, 60, 70, 80, 90]) {
  const w = new World({ solids: [S(0, R, 300), S(300 + g, R + dy, 200)], oneWays: [], poles: [], kills: [{ id: 'k', kind: 'water', x: 300, y: 560, w: g, h: 40 }], width: 3000, height: 600 });
  let okc = 0; const tr = new Set<string>();
  for (const seed of [7, 1, 2]) {
    const c = new PlayerController(w, 40, R); const bot = new BotBrain({ waypoints: [{ x: 290, y: R }, { x: 300 + g + 20, y: R + dy }, { x: 300 + g + 150, y: R + dy }] }, 'perfect', seed);
    for (let i = 0; i < 10 / SIM_DT; i++) { c.step(SIM_DT, bot.decide(c)); for (const e of c.drainEvents()) if (e.kind === 'trick') tr.add(e.trick); if (c.y > 555) break; if (bot.finished) { okc++; break; } }
  }
  console.log(`dy=${dy} g=${g} ${okc}/3 ${[...tr].join(',')}`);
}
