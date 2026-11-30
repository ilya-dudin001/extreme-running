import { PlayerController } from '../../src/gameplay/movement/PlayerController';
import { BotBrain, type BotDifficulty } from '../../src/gameplay/ai/BotBrain';
import { World } from '../../src/gameplay/world/World';
import { FlowSystem } from '../../src/gameplay/flow/FlowSystem';
import { MissionRuntime } from '../../src/gameplay/missions/MissionRuntime';
import { SIM_DT } from '../../src/config/movement';
import type { BotRoute, LevelData, MissionDef } from '../../src/levels/types';

export interface SimOutcome {
  success: boolean;
  time: number;
  score: number;
  flags: number;
  reachedWaypoints: number;
  totalWaypoints: number;
  x: number;
  y: number;
  state: string;
  mistakes: number;
  respawns: number;
  tricks: Record<string, number>;
}

/**
 * Plays a whole mission with an AI-controlled runner using the same
 * controller, FLOW and mission rules as the game (headless, deterministic).
 */
export function simulateMission(level: LevelData, def: MissionDef, route: BotRoute, difficulty: BotDifficulty = 'perfect', seed = 7, ignoreTimeLimit = true): SimOutcome {
  const world = new World(level);
  const sp = level.spawns.find((s) => s.id === def.spawn)!;
  const c = new PlayerController(world, sp.x, sp.y);
  const bot = new BotBrain(route, difficulty, seed);
  for (const o of def.objectives ?? []) {
    if (o.kind !== 'trick') continue;
    const names = o.trick === 'vault' ? ['vault_low', 'vault_high', 'monkey_vault'] : o.trick === 'any_roll' ? ['roll', 'landing_roll'] : [o.trick];
    for (const n of names) bot.preferTricks[n] = 60;
  }
  const flow = new FlowSystem();
  const m = new MissionRuntime(ignoreTimeLimit ? { ...def, timeLimit: 600 } : def, level);
  let mistakes = 0, respawns = 0;
  const tricks: Record<string, number> = {};
  let stuck = 0, lastX = c.x, lastY = c.y;
  while (!m.over && m.time < 600) {
    const it = bot.decide(c);
    c.step(SIM_DT, it);
    for (const e of c.drainEvents()) {
      if (e.kind === 'trick') { flow.registerTrick(e.trick, e.quality, e.obstacleId); m.onTrick(e.trick); tricks[e.trick] = (tricks[e.trick] ?? 0) + 1; }
      if (e.kind === 'mistake') { flow.registerMistake(e.severity, e.reason); m.onMistake(); mistakes++; }
      if (e.kind === 'respawn') { respawns++; const cp = m.lastCheckpoint(); if (cp) { c.x = cp.x; c.y = cp.y; } }
    }
    flow.update(SIM_DT, c.speed, true);
    for (const e of m.update(SIM_DT, c.body(), flow.score, flow.multiplier)) {
      if (e.kind === 'checkpoint') c.setRespawn(e.x, e.y);
    }
    if (Math.abs(c.x - lastX) + Math.abs(c.y - lastY) < 0.01) stuck += SIM_DT; else stuck = 0;
    lastX = c.x; lastY = c.y;
    if (stuck > 5) break;
    if (bot.finished && !m.over && def.type !== 'challenge') {
      // route exhausted but mission not complete
      if (m.time > 0 && stuck > 1) break;
    }
    if (bot.finished && stuck > 2) break;
  }
  return {
    success: m.finished, time: m.time, score: flow.score, flags: m.collected.size,
    reachedWaypoints: bot.wp, totalWaypoints: route.waypoints.length, x: c.x, y: c.y, state: c.state,
    mistakes, respawns, tricks,
  };
}
