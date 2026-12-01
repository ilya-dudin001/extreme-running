import { PlayerController } from '../../src/gameplay/movement/PlayerController';
import { emptyIntent, type Intent, type SimEvent } from '../../src/gameplay/movement/types';
import { World } from '../../src/gameplay/world/World';
import { SIM_DT } from '../../src/config/movement';
import type { LevelData, SolidDef } from '../../src/levels/types';

let n = 0;
export function solid(x: number, y: number, w: number, h: number, extra: Partial<SolidDef> = {}): SolidDef {
  return { id: `s${n++}`, x, y, w, h, kind: 'building', style: 'concrete', ...extra };
}

export function makeWorld(parts: Partial<Pick<LevelData, 'solids' | 'oneWays' | 'poles' | 'kills'>>, width = 4000, height = 600): World {
  return new World({ solids: parts.solids ?? [], oneWays: parts.oneWays ?? [], poles: parts.poles ?? [], kills: parts.kills ?? [], width, height });
}

export type Script = (t: number, c: PlayerController) => Partial<Intent>;

export function run(c: PlayerController, seconds: number, script: Script = (_t, cc) => ({ dir: cc.facing }), onStep?: (t: number, c: PlayerController) => void): { events: SimEvent[]; states: string[] } {
  const events: SimEvent[] = [];
  const states: string[] = [];
  const steps = Math.round(seconds / SIM_DT);
  for (let i = 0; i < steps; i++) {
    const t = i * SIM_DT;
    const it: Intent = { ...emptyIntent(), ...script(t, c) };
    c.step(SIM_DT, it);
    events.push(...c.drainEvents());
    if (states[states.length - 1] !== c.state) states.push(c.state);
    onStep?.(t, c);
  }
  return { events, states };
}

export function tricks(events: SimEvent[]): string[] {
  return events.filter((e) => e.kind === 'trick').map((e) => (e as { trick: string }).trick);
}
