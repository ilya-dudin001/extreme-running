# Implementation plan & architecture

## Architecture
```
src/
  config/        movement + scoring tuning
  core/          App services (save, input, audio, level cache, session), PWA registration
  gameplay/
    world/       static collision world (uniform grid broad phase)
    movement/    PlayerController (deterministic state machine), types
    interactions/ContextResolver (obstacle/wall detection, vault planning)
    flow/        FlowSystem (energy, multiplier, variety, spam guard, combos)
    missions/    MissionRuntime (rules, medals), Progression (unlocks)
    ai/          BotBrain (route following + rollout planner)
    camera/      CameraRig (look-ahead, dead zone, clamping)
    replay/      ghost recorder / codec / player
    fx/          pooled popups & particles
  entities/      RunnerSprite (VisualState → frame, mirroring, anchors)
  rendering/     LevelRenderer (facade render-textures, strips, parallax)
  input/         InputManager (keyboard, touch, gamepad), Classic/Modern intent mappers
  audio/         AudioEngine (Web Audio synthesis), tracks
  levels/        types, Tiled conversion, validator
  localization/  i18n, strings (ru/en), generated mission strings
  storage/       SaveManager (versioned, migrations, sanitising, export/import)
  scenes/        Boot/Preload, menus, Game, HUD, Pause, Results, Records, Settings, Tournament,
                 dev Lab/Validator, DebugOverlay
  ui/            Layout (scaling, portrait, touch DOM), widgets (bitmap text, panels, menus)
tools/
  asset-generation/  Python + Pillow: characters, environment, backgrounds, fonts, UI, icons
  level-builder/     TypeScript DSL, 12 locations, mission specs, AI simulation, build
  level-validation/  CLI validator (runs in `npm run build`)
tests/unit, tests/e2e
```

Key decisions
* **Simulation is pure TS** and independent of Phaser → deterministic, unit-testable, cloneable
  for AI rollouts, re-usable headless in the level build.
* **Fixed 120 Hz step** with edge-press latching across frames (no lost taps on 144/240 Hz
  monitors, no double taps on 30 Hz).
* **AI = same controller.** Rivals produce `Intent`s like a player; the planner simulates short
  rollouts of cloned controllers. The same AI proves every mission completable at build time and
  derives par times/medals.
* **Levels from a segment DSL → Tiled JSON.** Handcrafted compositions of architectural segments;
  the JSON stays editable in Tiled; the game validates on load.
* **Procedural audio** keeps the download small and fully original.

## Phases (status)
1. Research & foundation — ✅ (text sources only, see REFERENCE_ANALYSIS)
2. Movement laboratory — ✅ controller, 32 states, tests, debug overlay with live tuning
3. Visual vertical slice — ✅ Residential Rooftops: art, HUD, FLOW, music, SFX, tutorials
4. Complete loop — ✅ menus, 4 mission types, results, records, saves, progression
5. Content — ✅ 12 locations, 45 missions, 2 characters, AI rivals (easy/normal/hard), ghosts,
   local tournament
6. Browser/mobile — ✅ touch, portrait/landscape, PWA offline, fullscreen, safe areas, audio
   lifecycle, focus pause
7. QA & release — ✅ unit + e2e tests, screenshots reviewed, Docker/nginx (see PROGRESS for what
   could not be verified in this environment)
