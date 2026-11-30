import { PlayerController } from '../../src/gameplay/movement/PlayerController';
import { emptyIntent } from '../../src/gameplay/movement/types';
import { SIM_DT } from '../../src/config/movement';
import { makeWorld, solid } from './sim';
const FLOOR = 400;
const floor = (x = -100, w = 3000) => solid(x, FLOOR, w, 100, { kind: 'ground' });
function trace(name: string, c: PlayerController, secs: number, f: (t: number, c: PlayerController) => any) {
  console.log('==', name);
  let last = '';
  for (let i = 0; i < secs / SIM_DT; i++) {
    const t = i * SIM_DT;
    c.step(SIM_DT, { ...emptyIntent(), ...f(t, c) });
    const ev = c.drainEvents().filter(e => e.kind !== 'sfx');
    if (c.state !== last || ev.length) { console.log(t.toFixed(3), c.state, c.x.toFixed(1), c.y.toFixed(1), c.vx.toFixed(0), c.vy.toFixed(0), JSON.stringify(ev)); last = c.state; }
  }
}
const which = process.argv[2];
if (which === 'monkey') trace('monkey', new PlayerController(makeWorld({ solids: [floor(), solid(400, FLOOR - 20, 40, 20, { kind: 'prop', vault: true })] }), 100, FLOOR), 3, (_t, cc) => ({ dir: 1, jump: cc.x > 370 && cc.x < 378 }));
if (which === 'wallrun') trace('wallrun', new PlayerController(makeWorld({ solids: [floor(), solid(400, FLOOR - 104, 200, 104)] }), 100, FLOOR), 3, (_t, cc) => ({ dir: 1, jump: cc.x > 384 && cc.x < 390 && cc.grounded }));
if (which === 'walljump') trace('walljump', new PlayerController(makeWorld({ solids: [floor(), solid(400, 0, 40, FLOOR)] }), 100, FLOOR), 2, (_t, cc) => ({ dir: 1, jump: (cc.x > 384 && cc.x < 390 && cc.grounded) || (cc.state === 'WALL_SLIDE') }));
if (which === 'pole') trace('pole', new PlayerController(makeWorld({ solids: [solid(0, FLOOR, 300, 200), solid(520, FLOOR, 300, 200)], poles: [{ id: 'p1', x: 360, y: FLOOR - 40, w: 24 }] }, 2000, 800), 100, FLOOR), 3, (_t, cc: any) => ({ dir: 1, jump: (cc.x > 290 && cc.x < 300 && cc.grounded) || (cc.state === 'POLE_SWING' && Math.abs(cc.pole?.phi ?? 9) < 0.5 && (cc.pole?.omega ?? 0) > 0) }));
if (which === 'walljump2') { const c = new PlayerController(makeWorld({ solids: [floor(), solid(400, 0, 40, FLOOR)] }), 100, FLOOR); for (let i=0;i<300;i++){ c.step(SIM_DT,{...emptyIntent(),dir:1}); } console.log(c.x,c.y,c.state,c.grounded); }
if (which === 'pole2') { const c: any = new PlayerController(makeWorld({ solids: [solid(0, FLOOR, 300, 200), solid(520, FLOOR, 300, 200)], poles: [{ id: 'p1', x: 360, y: FLOOR - 40, w: 24 }] }, 2000, 800), 100, FLOOR);
 for (let i=0;i<400;i++){ c.step(SIM_DT,{...emptyIntent(),dir:1, jump: c.x>290&&c.x<300&&c.grounded}); if (c.pole && i%6==0) console.log(i, c.pole.phi.toFixed(2), c.pole.omega.toFixed(2), c.x.toFixed(1), c.y.toFixed(1)); } }
