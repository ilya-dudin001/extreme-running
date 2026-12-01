import { describe, expect, it } from 'vitest';
import { BotBrain } from '../../src/gameplay/ai/BotBrain';
import { PlayerController } from '../../src/gameplay/movement/PlayerController';
import { SIM_DT } from '../../src/config/movement';
import { makeWorld, solid } from '../helpers/sim';

const FLOOR = 400;
describe('AI path following', () => {
  it('chooses to vault/jump the obstacle instead of tripping, and reaches the goal', () => {
    const w = makeWorld({ solids: [solid(-100, FLOOR, 3000, 100), solid(300, FLOOR - 12, 24, 12, { kind: 'prop', vault: true }), solid(500, FLOOR, 1, 1, { kind: 'ground' })] });
    const c = new PlayerController(w, 100, FLOOR);
    const bot = new BotBrain({ waypoints: [{ x: 600, y: FLOOR }] }, 'perfect', 1);
    let mistakes = 0;
    for (let i = 0; i < 1500 && !bot.finished; i++) { c.step(SIM_DT, bot.decide(c)); mistakes += c.drainEvents().filter((e) => e.kind === 'mistake').length; }
    expect(bot.finished).toBe(true);
    expect(mistakes).toBe(0);
  });

  it('picks the higher route via a ledge when the waypoint is up', () => {
    const w = makeWorld({ solids: [solid(-100, FLOOR, 3000, 100), solid(400, FLOOR - 60, 300, 60)] });
    const c = new PlayerController(w, 100, FLOOR);
    const bot = new BotBrain({ waypoints: [{ x: 500, y: FLOOR - 60 }] }, 'perfect', 1);
    for (let i = 0; i < 900 && !bot.finished; i++) c.step(SIM_DT, bot.decide(c));
    expect(bot.finished).toBe(true);
    expect(c.y).toBe(FLOOR - 60);
  });

  it('difficulty changes behaviour, not physics: easy is not faster than hard', () => {
    const mk = (d: 'easy' | 'hard') => {
      const w = makeWorld({ solids: [solid(-100, FLOOR, 4000, 100)] });
      const c = new PlayerController(w, 100, FLOOR);
      const bot = new BotBrain({ waypoints: [{ x: 1500, y: FLOOR }] }, d, 2);
      let t = 0;
      while (!bot.finished && t < 30) { c.step(SIM_DT, bot.decide(c)); t += SIM_DT; }
      return t;
    };
    expect(mk('easy')).toBeGreaterThanOrEqual(mk('hard'));
  });
});
