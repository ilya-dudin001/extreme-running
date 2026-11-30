/**
 * Builds every location: geometry (DSL) → missions → automated AI play-
 * through for each mission (completability QA + par times/scores → medals)
 * → validation → Tiled-compatible JSON in public/assets/levels/.
 *
 * Usage: npm run levels            (all)
 *        npm run levels -- park    (one location, for iteration)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LevelData, MissionDef } from '../../src/levels/types';
import { toTiled } from '../../src/levels/tiled';
import { validateLevel } from '../../src/levels/validate';
import type { LocationSummary } from '../../src/gameplay/missions/Progression';
import { simulateMission } from './simulate';
import type { LocationModule, MissionSpec } from './mission';
import { LOCATIONS } from './locations/index';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'public', 'assets', 'levels');
const UNLOCKS = [0, 3, 6, 10, 14, 18, 23, 28, 33, 39, 45, 52];

const only = process.argv[2];
const strings: { en: Record<string, string>; ru: Record<string, string> } = { en: {}, ru: {} };
const summaries: LocationSummary[] = [];
let failures = 0;

mkdirSync(OUT, { recursive: true });

for (let li = 0; li < LOCATIONS.length; li++) {
  const [id, mod] = LOCATIONS[li]! as [string, LocationModule];
  const { b, missions } = mod.build();
  const level: LevelData = b.end(0);
  level.unlockStars = UNLOCKS[li] ?? 60;
  const defs: MissionDef[] = [];
  missions.forEach((spec: MissionSpec, i: number) => {
    const mid = `${id}_${i + 1}`;
    const nameKey = `m.${mid}.name`;
    const briefKey = `m.${mid}.brief`;
    strings.en[nameKey] = spec.texts.en.name; strings.en[briefKey] = spec.texts.en.brief;
    strings.ru[nameKey] = spec.texts.ru.name; strings.ru[briefKey] = spec.texts.ru.brief;
    const route = b.route(spec.route);
    if (spec.type === 'flags') route.strict = true;
    const def: MissionDef = {
      id: mid, type: spec.type, nameKey, briefKey, spawn: spec.spawn, finish: spec.finish, timeLimit: 600,
      flags: spec.flags, checkpoints: spec.checkpoints ?? level.checkpoints.map((c) => c.id),
      objectives: spec.objectives, tutorial: spec.tutorial, medals: { bronze: 0, silver: 0, gold: 0 },
      parRoute: route, timeOfDay: spec.timeOfDay,
    };
    if (spec.type === 'score') def.targetScore = 1;
    if (spec.rival) {
      const rs = spec.rival.spawn ?? spec.spawn;
      def.rival = { spawn: rs, route: spec.rival.route ? b.route(spec.rival.route) : route, difficulty: spec.rival.difficulty };
    }
    defs.push(def);
  });
  level.missions = defs;
  // validation before simulation (structure)
  const pre = validateLevel(level).filter((x) => x.severity === 'error');
  if (pre.length) { console.error(`✗ ${id}: validation`, pre); failures++; continue; }

  if (!only || only === id) {
    for (const def of defs) {
      const spec = missions[defs.indexOf(def)]!;
      const t0 = Date.now();
      // completability proof: any clean AI run (several seeds, main route then the safe line)
      const variants: { route: typeof def.parRoute; seed: number }[] = [];
      for (const seed of [7, 1, 2, 3]) variants.push({ route: def.parRoute!, seed });
      if (spec.type !== 'flags') for (const seed of [7, 1]) variants.push({ route: { waypoints: b.route(b.routes.safe).waypoints }, seed });
      let out = simulateMission(level, def, variants[0]!.route!, 'perfect', variants[0]!.seed);
      let vi = 0;
      while (!(out.success && out.respawns === 0) && vi < variants.length - 1) {
        vi++;
        if (variants[vi]!.route !== def.parRoute && spec.spawn !== 'start') break;
        out = simulateMission(level, def, variants[vi]!.route!, 'perfect', variants[vi]!.seed);
      }
      if (vi > 0 && out.success) def.parRoute = variants[vi]!.route;
      def.parSeed = variants[vi]!.seed;
      const ms = Date.now() - t0;
      const ok = out.success && out.respawns === 0;
      const par = Math.max(5, out.time);
      if (def.type === 'score') {
        const S = out.score;
        def.targetScore = Math.max(500, Math.round((S * 0.7) / 50) * 50);
        def.medals = { bronze: def.targetScore, silver: Math.round((S * 1.15) / 50) * 50, gold: Math.round((S * 1.7) / 50) * 50 };
        def.timeLimit = Math.ceil(par * (spec.timeFactor ?? 2.2) + 10);
      } else {
        const limit = Math.ceil(par * (spec.timeFactor ?? 1.9) + 6);
        def.timeLimit = limit;
        def.medals = { gold: Math.ceil(par * 1.06 * 10) / 10, silver: Math.ceil(par * 1.3 * 10) / 10, bronze: limit };
      }
      if (def.type === 'score' && !(out.score > 0)) failures++;
      if (!ok) failures++;
      const sym = ok ? '✓' : '✗';
      console.log(`${sym} ${def.id.padEnd(16)} ${def.type.padEnd(9)} par ${par.toFixed(1)}s score ${out.score} wp ${out.reachedWaypoints}/${out.totalWaypoints} flags ${out.flags} mistakes ${out.mistakes} respawns ${out.respawns} (${ms}ms)${ok ? '' : ` END ${out.x.toFixed(0)},${out.y.toFixed(0)} ${out.state} ${JSON.stringify(out.tricks)}`}`);
      // rival sanity: the rival must finish too (fairness: it uses the player's controller)
      if (def.rival) {
        // the rival must be able to finish with its own (fallible) skills; prefer the authored line
        const candidates = [def.rival.route, b.route(b.routes.main), b.route(b.routes.safe)];
        let r = simulateMission(level, { ...def, spawn: def.rival.spawn }, candidates[0]!, def.rival.difficulty, 3);
        for (let k = 1; k < candidates.length && !r.success; k++) {
          r = simulateMission(level, { ...def, spawn: def.rival.spawn }, candidates[k]!, def.rival.difficulty, 3);
          if (r.success) def.rival.route = candidates[k]!;
        }
        console.log(`   rival(${def.rival.difficulty}) ${r.success ? 'finishes' : 'DOES NOT FINISH'} in ${r.time.toFixed(1)}s`);
        if (!r.success) failures++;
        def.timeLimit = Math.max(def.timeLimit, Math.ceil(r.time + 10));
        def.medals.bronze = def.timeLimit;
        def.medals.silver = Math.min(def.medals.silver, Math.floor(r.time * 10) / 10);
        if (def.medals.gold > def.medals.silver) def.medals.gold = def.medals.silver;
      }
    }
  }
  const post = validateLevel(level);
  for (const i of post) console.log(`  ${i.severity} ${i.message}`);
  if (post.some((x) => x.severity === 'error')) failures++;
  writeFileSync(join(OUT, `${id}.json`), JSON.stringify(toTiled(level)));
  summaries.push({
    id, nameKey: level.nameKey, theme: level.theme, timeOfDay: level.timeOfDay, unlockStars: level.unlockStars,
    missions: defs.map((d) => ({ id: d.id, type: d.type, nameKey: d.nameKey, briefKey: d.briefKey, timeLimit: d.timeLimit, targetScore: d.targetScore, flags: d.flags?.length, medals: d.medals, rival: d.rival?.difficulty })),
  });
}

if (!only) {
  writeFileSync(join(OUT, 'index.json'), JSON.stringify({ version: 1, locations: summaries }, null, 1));
  const ts = `// GENERATED by tools/level-builder/build.ts — do not edit by hand.\nexport const MISSION_STRINGS: Record<'ru' | 'en', Record<string, string>> = ${JSON.stringify(strings, null, 1)};\n`;
  writeFileSync(join(ROOT, 'src', 'localization', 'missions.generated.ts'), ts);
  console.log(`\n${summaries.length} locations, ${summaries.reduce((a, s) => a + s.missions.length, 0)} missions`);
}
if (failures) { console.error(`\n${failures} problem(s)`); process.exitCode = 1; }
