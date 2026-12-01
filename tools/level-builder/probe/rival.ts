/* eslint-disable @typescript-eslint/no-explicit-any */
import { simulateMission } from '../simulate';
import { LOCATIONS } from '../locations/index';
const [loc, mi, diff = 'normal', rk = 'main'] = process.argv.slice(2);
const [, mod] = LOCATIONS.find(([i]) => i === loc)! as any;
const { b, missions } = mod.build();
const lvl = b.end(0);
const spec = missions[+mi! - 1];
const def: any = { id: 'x', type: spec.type, spawn: spec.spawn, finish: spec.finish, timeLimit: 600, flags: spec.flags, checkpoints: lvl.checkpoints.map((c: any) => c.id), objectives: spec.objectives, medals: { bronze: 0, silver: 0, gold: 0 } };
for (const seed of [3, 1, 2]) {
  const r = simulateMission(lvl, def, b.route(b.routes[rk]), diff as any, seed);
  console.log(seed, r.success, r.time.toFixed(1), r.x.toFixed(0), r.y.toFixed(0), r.state, `wp ${r.reachedWaypoints}/${r.totalWaypoints}`, 'mist', r.mistakes, 'resp', r.respawns);
}
