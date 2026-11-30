/**
 * Validates every built level JSON (structure, ids, markers, missions).
 * Runs as part of `npm run build`. Exit code 1 on errors.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromTiled } from '../../src/levels/tiled';
import { validateLevel } from '../../src/levels/validate';
import type { TiledMap } from '../../src/levels/types';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'assets', 'levels');
const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) as { locations: { id: string; missions: { id: string }[] }[] };
let errors = 0;
let missions = 0;
for (const loc of index.locations) {
  const map = JSON.parse(readFileSync(join(dir, `${loc.id}.json`), 'utf8')) as TiledMap;
  const level = fromTiled(map);
  missions += level.missions.length;
  const issues = validateLevel(level);
  for (const i of issues) console.log(`${i.severity === 'error' ? '✗' : '!'} ${loc.id}: ${i.message}`);
  errors += issues.filter((i) => i.severity === 'error').length;
  const idx = loc.missions.map((m) => m.id).join(',');
  const lvl = level.missions.map((m) => m.id).join(',');
  if (idx !== lvl) { console.log(`✗ ${loc.id}: index.json missions differ from level file`); errors++; }
}
const files = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json');
if (files.length !== index.locations.length) { console.log(`✗ ${files.length} level files but ${index.locations.length} locations in index`); errors++; }
console.log(`${index.locations.length} locations, ${missions} missions, ${errors} error(s)`);
if (errors) process.exit(1);
