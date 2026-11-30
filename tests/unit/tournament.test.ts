import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../../src/core/App', () => ({ App: {} }));
import { roundPoints } from '../../src/scenes/TournamentScene';
import type { MissionResult } from '../../src/gameplay/missions/MissionRuntime';

const res = (p: Partial<MissionResult>): MissionResult => ({ missionId: 'm', type: 'sprint', success: true, time: 20, score: 0, flags: 0, totalFlags: 0, medal: 'bronze', stars: 1, rivalTime: null, maxMultiplier: 1, bestCombo: 0, stumbles: 0, ...p });

describe('local tournament scoring', () => {
  it('ranks by time for races, adds medal bonus, failures score 0 placement points', () => {
    const pts = roundPoints([res({ time: 25 }), res({ time: 18, medal: 'gold' }), res({ success: false, medal: 'none' }), null]);
    expect(pts).toEqual([6 + 1, 10 + 3, 0, 0]);
  });
  it('ranks by score for score missions', () => {
    const pts = roundPoints([res({ type: 'score', score: 900 }), res({ type: 'score', score: 1200, medal: 'silver' })]);
    expect(pts).toEqual([6 + 1, 10 + 2]);
  });
});
