import type { LevelData, Rect } from './types';

export interface ValidationIssue { level: string; severity: 'error' | 'warning'; message: string }

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * Structural validation of level data. Produces clear errors for designers;
 * the game refuses to load a level with errors in development builds.
 */
export function validateLevel(l: LevelData): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const err = (message: string) => out.push({ level: l.id, severity: 'error', message });
  const warn = (message: string) => out.push({ level: l.id, severity: 'warning', message });
  if (!l.id) err('missing id');
  if (!(l.width > 0 && l.height > 0)) err('invalid world size');
  const ids = new Set<string>();
  const checkId = (id: string, what: string) => {
    if (!id) err(`${what} without id`);
    else if (ids.has(id)) err(`duplicate id "${id}" (${what})`);
    ids.add(id);
  };
  for (const s of l.solids) {
    checkId(s.id, 'solid');
    if (!(s.w > 0 && s.h > 0)) err(`solid ${s.id} has non-positive size`);
    if (s.x < -64 || s.x + s.w > l.width + 64) warn(`solid ${s.id} outside world bounds`);
  }
  for (const o of l.oneWays) { checkId(o.id, 'oneway'); if (!(o.w > 0)) err(`oneway ${o.id} width`); }
  for (const p of l.poles) {
    checkId(p.id, 'pole');
    // a pole is a vertical post: it must stand on something and not be buried in a wall
    if (!(p.h > 20)) err(`pole ${p.id} is too short`);
    if (l.solids.some((s) => overlap(s, { x: p.x - 1, y: p.y + 2, w: 2, h: p.h - 6 }))) err(`pole ${p.id} is inside a solid`);
  }
  for (const k of l.kills) checkId(k.id, 'kill');
  const markerIds = (arr: { id: string }[], what: string) => arr.forEach((m) => checkId(m.id, what));
  markerIds(l.spawns, 'spawn');
  markerIds(l.flags, 'flag');
  markerIds(l.checkpoints, 'checkpoint');
  markerIds(l.zones, 'zone');
  // markers must not be embedded in solids
  const bodyAt = (x: number, y: number): Rect => ({ x: x - 5, y: y - 30, w: 10, h: 29.5 });
  for (const s of l.spawns) {
    if (l.solids.some((o) => overlap(o, bodyAt(s.x, s.y)))) err(`spawn ${s.id} is inside a solid`);
    const supported = l.solids.some((o) => Math.abs(o.y - s.y) < 1 && s.x > o.x && s.x < o.x + o.w) || l.oneWays.some((o) => Math.abs(o.y - s.y) < 1 && s.x > o.x && s.x < o.x + o.w);
    if (!supported) err(`spawn ${s.id} is not standing on ground`);
  }
  for (const f of l.flags) {
    if (l.solids.some((o) => overlap(o, { x: f.x - 3, y: f.y - 16, w: 6, h: 15 }))) err(`flag ${f.id} is inside a solid`);
  }
  for (const c of l.checkpoints) {
    if (l.solids.some((o) => overlap(o, bodyAt(c.x, c.y)))) err(`checkpoint ${c.id} is inside a solid`);
  }
  // missions
  const mids = new Set<string>();
  for (const m of l.missions) {
    if (mids.has(m.id)) err(`duplicate mission id ${m.id}`);
    mids.add(m.id);
    if (!l.spawns.some((s) => s.id === m.spawn)) err(`mission ${m.id}: unknown spawn ${m.spawn}`);
    if (m.finish && !l.zones.some((z) => z.id === m.finish)) err(`mission ${m.id}: unknown finish zone ${m.finish}`);
    for (const f of m.flags ?? []) if (!l.flags.some((q) => q.id === f)) err(`mission ${m.id}: unknown flag ${f}`);
    for (const c of m.checkpoints ?? []) if (!l.checkpoints.some((q) => q.id === c)) err(`mission ${m.id}: unknown checkpoint ${c}`);
    if ((m.type === 'sprint' || m.type === 'score') && !m.finish) err(`mission ${m.id}: ${m.type} needs a finish zone`);
    if (m.type === 'flags' && !(m.flags && m.flags.length)) err(`mission ${m.id}: flag hunt without flags`);
    if (m.type === 'score' && !(m.targetScore && m.targetScore > 0)) err(`mission ${m.id}: score mission without target`);
    if (m.type === 'sprint' && m.rival && !l.spawns.some((s) => s.id === m.rival!.spawn)) err(`mission ${m.id}: unknown rival spawn`);
    if (!(m.timeLimit > 0)) err(`mission ${m.id}: invalid time limit`);
    const md = m.medals;
    if (m.type === 'score') { if (!(md.bronze <= md.silver && md.silver <= md.gold)) err(`mission ${m.id}: medal thresholds out of order`); }
    else if (!(md.gold <= md.silver && md.silver <= md.bronze)) err(`mission ${m.id}: medal thresholds out of order`);
    for (const h of m.tutorial ?? []) if (!l.zones.some((z) => z.id === h.zone)) err(`mission ${m.id}: tutorial zone ${h.zone} missing`);
  }
  return out;
}
