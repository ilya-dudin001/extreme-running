import type { MissionType, TimeOfDay, Theme } from '../../levels/types';
import type { MissionRecord } from '../../storage/SaveManager';
import { MEDAL_STARS } from './MissionRuntime';

export interface LocationSummary {
  id: string;
  nameKey: string;
  theme: Theme;
  timeOfDay: TimeOfDay;
  unlockStars: number;
  missions: { id: string; type: MissionType; nameKey: string; briefKey: string; timeLimit: number; targetScore?: number; flags?: number; medals: { bronze: number; silver: number; gold: number }; rival?: string }[];
}

export type RecordLookup = (missionId: string) => MissionRecord | undefined;

export function starsOf(lookup: RecordLookup, ids: string[]): number {
  let n = 0;
  for (const id of ids) n += MEDAL_STARS[lookup(id)?.medal ?? 'none'];
  return n;
}

export function isLocationUnlocked(loc: LocationSummary, totalStars: number): boolean {
  return totalStars >= loc.unlockStars;
}

/**
 * Missions inside a location: the first two are open immediately; each
 * completed mission opens the next two. Players never need to finish every
 * mission of a location to progress.
 */
export function isMissionUnlocked(loc: LocationSummary, index: number, lookup: RecordLookup): boolean {
  const done = loc.missions.filter((m) => lookup(m.id)?.completed).length;
  return index < done + 2;
}

export function completionPercent(locations: LocationSummary[], lookup: RecordLookup): number {
  let total = 0, got = 0;
  for (const l of locations) for (const m of l.missions) { total += 3; got += MEDAL_STARS[lookup(m.id)?.medal ?? 'none']; }
  return total ? Math.floor((got / total) * 100) : 0;
}

export function nextMission(locations: LocationSummary[], missionId: string): { loc: LocationSummary; index: number } | null {
  for (let li = 0; li < locations.length; li++) {
    const l = locations[li]!;
    const i = l.missions.findIndex((m) => m.id === missionId);
    if (i < 0) continue;
    if (i + 1 < l.missions.length) return { loc: l, index: i + 1 };
    const nl = locations[li + 1];
    return nl ? { loc: nl, index: 0 } : null;
  }
  return null;
}
