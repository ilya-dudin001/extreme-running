# URBAN FLOW — retro parkour

A browser-based 2D arcade parkour game in the style of a sophisticated 2007 Java mobile game:
contextual freerunning moves, a FLOW multiplier, 12 handcrafted locations and 45 missions
(Challenge, Sprint, Flag Hunt, Score FLOW), AI rivals, ghosts, pass-and-play tournaments,
Russian/English, keyboard/touch/gamepad, installable offline PWA.

It is an independent, clean-room spiritual homage to *Playman Extreme Running* (Mr.Goodliving,
2007). Every asset, level, sound and line of code is original — see
[`assets/LICENSES.md`](assets/LICENSES.md) and [`docs/REFERENCE_ANALYSIS.md`](docs/REFERENCE_ANALYSIS.md).

## Quick start

Requirements: Node.js 20+ (22 recommended). Python 3 + Pillow only if you regenerate art.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. Dev builds enable the debug overlay (F3 or `` ` `` in a mission),
the animation lab and the level validator in the main menu.

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | validate levels → type-check → production build in `dist/` (+ offline service worker) |
| `npm run preview` | serve `dist/` on http://localhost:4173 |
| `npm run test` | Vitest unit tests (movement, FLOW, missions, saves, input, AI, levels, i18n) |
| `npm run test:e2e` | Playwright browser tests (builds `dist/` and serves it on :4173 automatically) |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run lint` | ESLint |
| `npm run levels` | rebuild all levels from the DSL + AI play-through QA (≈1 min) |
| `npm run validate:levels` | validate the shipped level JSON |
| `npm run assets` | regenerate all art with Python/Pillow |

URL parameters (handy for testing): `?mission=rooftops_3&autostart` jumps straight into a
mission, `&demo` lets the AI play it, `?dev` enables developer tools in a production build,
`?test` disables the service worker.

## Deployment

### Docker Compose

```bash
docker compose up --build -d
```

The game is served by nginx on http://localhost:8080 (multi-stage build: Node builds `dist/`,
`nginx:1.27-alpine` serves it with gzip, long-lived caching for hashed bundles and no-cache for
`index.html`, `sw.js` and the manifest). Any static host works as well: upload `dist/` — all paths
are relative, no backend is needed.

### PWA / offline
The production build writes `dist/sw.js` with a precache list of every file (code, art, levels).
After the first visit the game — including all 12 locations — works offline and can be installed
to the home screen (Android Chrome, iOS Safari "Add to Home Screen"). Saves live in
`localStorage` on the device; Settings → Export/Import moves them between devices.

## Controls

The original game's four-direction contextual scheme (see `docs/MOVEMENT_SPECIFICATION.md`).

**Classic (default):** the runner runs by himself. FORWARD = the arrow you run towards, BACK = the
opposite one.
* **↑** jump · climb a wall (press 1–3 times) · climb from a hang · monkey / spider vault
* **↓** roll · soft landing (any time in the air) · dash vault at an edge · drop from a hang · slide down a lamp post
* **FORWARD** (also Space / ◎) tiger vault · front flip right after take-off · wall flip · pole jump
* **BACK** turn · fast turn just before a wall · back flip · wall jump · push off a ledge · pole spin
* Esc pause · R restart. An arrow above the runner shows the useful key right now.

**Modern:** A/D or ←/→ run and stop by hand · Space/W/↑ = ↑ · S/↓ = ↓ · E/◎ = FORWARD · Q = BACK.

**Touch:** two pads (◀ ▶ and ▼ ◎ ▲) + pause; size, opacity and left-handed layout in Settings.
**Gamepad:** d-pad/stick (all four directions), A / X = FORWARD, Y = ↑, B = ↓, LB = BACK, Start pause.

## Project layout
See [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md). Highlights:
`src/gameplay/movement/PlayerController.ts` (deterministic state machine),
`src/gameplay/flow/FlowSystem.ts`, `src/gameplay/ai/BotBrain.ts`,
`src/scenes/GameScene.ts`, `tools/level-builder/`, `tools/asset-generation/`.

## Creating and editing levels

Levels are authored as TypeScript with a small architectural DSL and compiled to
**Tiled-compatible JSON** (`public/assets/levels/<id>.json`, object layers `solids`, `oneways`,
`poles`, `kills`, `markers`, `zones`, `decor`; missions are a map property).

```ts
// tools/level-builder/locations/l13_example.ts
const b = new LevelBuilder({ id: 'example', theme: 'city', timeOfDay: 'sunset', width: 0,
  music: 'track_rooftops', ambient: 'wind', unlockStars: 0, facades: ['brick_red', 'panel'], seed: 1 });
b.start(380, 400, 'brick_red', [{ t: 'ac_unit', at: 200 }]);          // first roof + 'start' spawn
b.alley(56, 0, 300, 'panel', [{ t: 'bench', at: 120 }], { flag: 'f1' }); // gap with fire escape
b.building(260, -60, 'concrete');                                      // 60 px wall: jump + ↑ presses
b.street(280, 0, 'pole', [{ t: 'barrier', at: 90 }], { flag: 'f2' });  // lamp post down, annex steps up
b.building(300, -100, 'glass');                                        // 100 px wall: 3 ↑ presses
b.finish('finish', b.x - 60, b.R);
```

Segments: `start`, `building`, `alley`, `street` (lamp post / posts / beam / rail crossing),
`ground`, `stairs`, `containers`, `scaffold`, `water` (piers + kill zone). Items: props
(`bench`, `barrier`, `low_wall`, `ac_unit`, `vent`, `crate`, `dumpster`, `planter`, `railing`,
`fence`), `overhang`, `crates2`, `container`, `pole`, `checkpoint`, `flag`, `decor`.
Each segment records a main (upper), safe (lower) and flag route automatically.

Missions use helpers from `tools/level-builder/std.ts` (`sprint`, `flagHunt`, `scoreRun`,
`challenge`) and carry their RU/EN texts. Register the module in `locations/index.ts`, then run
`npm run levels`: every mission is played headlessly by the AI with the real controller; the
build fails if a mission cannot be completed or a rival cannot finish, and medal thresholds /
time limits / score targets are derived from the AI run. You can then open the JSON in Tiled to
nudge objects (keep ids unique) — the game validates level data on load (errors are shown in dev
builds) and `npm run validate:levels` runs in CI/`npm run build`.

Design rules: follow the measured physics — run `npx vite-node tools/level-builder/probe/probe.ts`
to see what the runner can clear (jump ≈22 px high / ≈55 px long, walls up to ≈110 px with 1–3 ↑
presses, drops beyond ≈55 px need ↓ in the air); every pit needs an exit.

## Creating / replacing assets

`npm run assets` regenerates everything from `tools/asset-generation/` (Python 3 + Pillow):
characters are rendered from skeletal poses (`characters.py` → edit `anim_defs()` poses,
`STYLES` for outfits), environment/backgrounds/fonts/UI from their modules. Always inspect the
result (dev menu → Animation Lab, press G for the asset gallery).

To use hand-drawn sprites instead, keep the contract:
* `public/assets/characters/<id>.png` — 64×96 frames, one row per animation, `columns` frames wide;
* `public/assets/characters/<id>.json` — `{ frameWidth, frameHeight, columns, animations: { name:
  { row, frames, fps, loop, originX, originY } } }` with the 34 animation names used today
  (frames 64×96); ledge animations are anchored on the ledge corner, pole animations on the hands. Add every imported asset with its licence to `assets/LICENSES.md`.

## Testing

* `npm run test` — 87 unit tests, including 23 scripted movement scenarios and a headless AI
  play-through of every location.
* `npm run test:e2e` — 18 Playwright tests: startup, menu flow, keyboard (Classic & Modern),
  pause/resume/restart, saving, settings/localisation, focus loss, 7 viewport sizes, orientation
  change, multitouch & pointer cancel, PWA offline boot.

Browser emulation is not real hardware — see `docs/PROGRESS.md` for what was and was not tested.

## Credits & licence
Design, code, pixel art and music: generated for this project. Engine: Phaser 3 (MIT).
