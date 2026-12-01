/* eslint-disable @typescript-eslint/no-explicit-any */
// Usage: vite-node probe/mission.ts <loc> <missionIdx1> [difficulty] [routeKind] [from] [to]
import { PlayerController } from '../../../src/gameplay/movement/PlayerController';
import { BotBrain } from '../../../src/gameplay/ai/BotBrain';
import { World } from '../../../src/gameplay/world/World';
import { SIM_DT } from '../../../src/config/movement';
import { LOCATIONS } from '../locations/index';
const [loc, mi, diff = 'perfect', rk = '', T0 = '0', T1 = '120'] = process.argv.slice(2);
const [, mod] = LOCATIONS.find(([i]) => i === loc)! as any;
const { b, missions } = mod.build();
const lvl = b.end(0);
const spec = missions[+mi! - 1];
const route = rk ? b.routes[rk] : spec.route;
const w = new World(lvl);
const sp = lvl.spawns.find((s: any) => s.id === spec.spawn);
const c = new PlayerController(w, sp.x, sp.y);
const bot = new BotBrain({ waypoints: route, strict: spec.type === 'flags' }, diff as any, diff === 'perfect' ? 7 : 3);
bot.preferObjectives(spec.objectives);
let last = '';
for (let i = 0; i < +T1 / SIM_DT; i++) {
  const it = bot.decide(c); c.step(SIM_DT, it);
  const ev = c.drainEvents().filter((e: any) => e.kind === 'trick' || e.kind === 'mistake').map((e: any) => e.trick ?? '!' + e.reason);
  const acts = Object.entries(it).filter((e) => e[1] === true).map((e) => e[0]).join('+');
  const s = `${c.state} ${acts} ${ev.join(',')}`;
  if (s !== last && i * SIM_DT >= +T0) { console.log((i * SIM_DT).toFixed(2), c.x.toFixed(1), c.y.toFixed(1), c.vx.toFixed(0), c.vy.toFixed(0), s, 'wp', bot.wp, JSON.stringify(route[bot.wp])); last = s; }
  if (bot.finished) { console.log('FINISHED', (i * SIM_DT).toFixed(1)); break; }
}
const near = (x: number) => lvl.solids.filter((s: any) => s.x < x + 80 && s.x + s.w > x - 80).map((s: any) => `${s.id}:${s.kind}/${s.style}@${s.x},${s.y} ${s.w}x${s.h}${s.vault ? ' V' : ''}`).join(' | ');
console.log('near end:', near(c.x));
console.log('oneways:', lvl.oneWays.filter((o: any) => Math.abs(o.x - c.x) < 120).map((o: any) => `${o.kind}@${o.x},${o.y} w${o.w}`).join(' | '));
