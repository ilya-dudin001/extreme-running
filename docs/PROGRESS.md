# Progress

_Last updated: 2026-12-01 (v0.4 visual pass)_

## v0.4 — look, HUD and animations after the visual reference pass
* Scene: nearly flat hazy sky without sun or clouds, background layers close to the sky value,
  dark copings with a light lip on every grabbable top, parallax 0.12 / 0.25 (vertical too),
  runner at ~25 % of the screen width, dust only on hard landings, no screen shake by default.
* Runner: no body outline (shoes only), upper-front lighting, head a third of the height with a
  full mop of hair, big fists and sneakers, front-view poses (idle, wall turn, victory).
* Animations retimed to the measurements: run 21 poses / 0.7 s, held jump tuck, no crouch after a
  normal landing, front flip 0.5 s with the measured step profile, open-layout back flip, wall
  bump hold + front-view turn, static ledge hang, 1.4 s climb loop, shorter hard landing.
* HUD: panel-free outlined text, the word FLOW as the meter, flag icons + edge pointer,
  points-only pop-ups (trick names optional in Settings), flag pickup +100.
* Races: route flyover, then any key starts (no countdown). Menus: flat, full-width selection
  bar, instant switches. Outdated mission texts (bars, wall run) rewritten.
* 45/45 missions re-verified; 97 unit + 18 e2e tests pass.


## v0.3 — controls, tricks and physics as in the original
* Input: the measured four-direction contextual scheme (↑ ↓ FORWARD BACK, auto-run) is the
  default; the trick button is now only an alias of FORWARD (Modern keeps Q for BACK).
* Physics fitted to our reference captures (scaled ×0.673 to our runner): slow 61 px/s run,
  0.18 s take-off, low fast rise and slow float, hard landings after ≈55 px without ↓, ↓ any time
  in the air = soft landing, automatic edge hop and auto-turn at walls.
* New moves: tiger vault, dash / spider / monkey-to-flip vaults, double flip, wall flip, fast
  turn, 1–3-press wall climb with climb-over, ledge drop / push-off, vertical lamp posts
  (slide / pole jump / pole spin), crash when flipping into a wall; removed wall run, bar swing
  and sprint.
* Animations: 34 skeletal animations with reference-inspired key poses (crouched jump, float,
  hands-down hard landing, tiger dive, hang with knees up, pole hug).
* Levels: DSL rebuilt around lamp posts, 20 px scaffold planks, run-ups before annexes, fixed
  descending stairs; all 45 missions re-verified by the AI (rivals finish); objectives updated.
* AI: rollouts stop at the route end, trick bonus only in score runs, objectives already met are
  no longer farmed, standing at a wall ↑ jumps up it.
* Tests: 97 unit (35 reference-conformance movement scenarios) + 18 e2e pass.


## v0.2 — smoother pacing and clearer trick controls
* Research: only text sources were readable (Pocket Gamer review/preview: auto-run, moves from
  directional buttons near scenery, "fluid", "top-notch" animation). No speed/timing data or key
  mapping of the original exists in accessible sources; the videos could not be watched here.
* Pace: run 125→108, sprint 190→165 px/s, softer accel/decel, lower gravity (floatier arcs),
  longer vaults/rolls/climbs/flips/turns, larger input buffers and vault reach, softer camera.
* Animation: denser frames (run 16, flips 18, roll 17, vaults 14–16, climb 18, pole 24), eased
  rotations instead of 45° steps, taller 64×96 frames (fixed head clipping during ledge climbs).
* Controls: flips only on the ◎ trick button (no more accidental somersaults from ↑ or direction
  taps in the air); ↑ is always "the move in front of you"; on-screen ↑/↓/◎ prompts (toggle in
  Settings). Touch ◎ is the trick button in both schemes.
* All 45 missions re-verified by the AI on the new physics (medals/time limits regenerated);
  87 unit + 18 e2e tests pass.

## Status by phase

| Phase | Status |
|---|---|
| 1 Research & foundation | ✅ Text references analysed (videos/screenshots were not accessible — see REFERENCE_ANALYSIS). Vite + strict TS + Phaser 3.90.0, responsive pixel-perfect scaling, input abstraction. |
| 2 Movement laboratory | ✅ Deterministic 120 Hz controller with all 32 brief states, contextual resolver, buffers, coyote time, swept collision, debug overlay (hitboxes, probes, slow-mo, frame step, free cam, teleport, live tuning). |
| 3 Visual vertical slice | ✅ Residential Rooftops: original art, parallax, HUD, FLOW, tutorials, music + SFX. |
| 4 Gameplay loop | ✅ Splash, main menu, character/location/mission select, briefing, pause, results, records & statistics, settings, how-to, credits; 4 mission types; saves; unlocks. |
| 5 Content | ✅ 12 locations, 45 missions, 2 characters, AI rivals (easy/normal/hard), ghosts, quick run, local tournament (2–4 players). |
| 6 Browser/mobile | ✅ Multitouch DOM pads (size/opacity/left-handed), portrait & landscape, safe areas, fullscreen, focus/visibility pause, audio unlock & suspend, PWA offline, WebGL context-loss audio handling. |
| 7 QA & release | ✅ Unit + e2e suites green, production build, screenshots reviewed, perf & leak checks, Docker files; see limitations. |

## Implemented features (highlights)
* Movement: run/sprint/turn/skid, jump, coyote, buffered inputs, soft/hard/brutal landings,
  landing roll, roll (under ducts, extends under low ceilings), speed/dash/monkey vaults with
  landing & clearance validation, wall run (incl. forgiving late wall run), wall slide, wall jump
  (anti-farm cap), ledge grab/hang/climb with anchored animation, controlled roof-edge drop into a
  hang, pole grab/pendulum swing/pump/launch, front & back flips, rail balance, one-way drop,
  stumble/recovery, respawn at checkpoints.
* FLOW: energy bar, ×1–×8 multiplier, combos, variety and same-obstacle penalties, spam guard,
  idle drain, minor/major mistakes, deterministic scoring with on-screen reasons
  (trick name + points, REPEAT tint, FLOW ×N, COMBO BROKEN, mistake labels).
* AI: rollout planner on cloned controllers following authored routes (main/safe/flag lines),
  difficulty = reaction interval, slip chance, sprint usage; reflexes (landing roll, climb, pole
  release, wall jump, drop-through). Same AI drives the `?demo` attract mode.
* Level pipeline: segment DSL → Tiled-compatible JSON, validator (build + runtime), automated AI
  play-through of all 45 missions with par-derived medals/time limits/score targets.
* Audio: synthesised SFX (footsteps with variation, jump, land, roll, vault, grab, climb, wall run,
  wall jump, flip, pole ping, stumble, splash, flag, checkpoint, score, FLOW up, combo break,
  countdown, go, complete, fail, menu) and 8 original step-sequenced loops (breakbeat, hip-hop,
  DnB, industrial, rock, night) + filtered-noise ambience; separate music/SFX/ambient volumes, mute.
* Saves: versioned (v3) with v1→v2→v3 migrations, sanitising of corrupted fields, corrupted-JSON
  backup, quota fallback (drops ghosts), export/import, reset with confirmation.
* Localisation: Russian (default) and English for every string incl. 45 mission names/briefs;
  original Latin+Cyrillic bitmap font; a test checks every character has a glyph.

## Test results (this environment)
* `npm run test`: **87/87 passed** (10 files): 23 movement scenarios, buffering/coyote/focus loss,
  FLOW/scoring/anti-farming, missions & medals, progression/unlocks, save migrations/corruption/
  export, input mappers & multitouch sources, AI path following, level validation & Tiled round
  trip for all 12 locations, headless AI completion of one mission per location + rival, i18n
  key parity & glyph coverage, tournament scoring.
* `npm run levels`: **45/45 missions completed by the AI** with zero respawns; every rival finishes.
* `npm run test:e2e`: **18/18 passed** in headless Chromium (Playwright 1.63): startup, full menu
  flow, Classic and Modern keyboard control, pause/resume, restart, mission completion saves
  record + medal + ghost, language setting persists across reload, focus loss pauses, viewports
  1366×768, 1920×1080, 390×844, 844×390, 360×800, 800×360, 768×1024 (canvas fits, 16:9, no
  scroll, portrait class), orientation change, multitouch + pointer cancel, touch pause, PWA
  precache + offline boot + offline level load.
* `npm run typecheck` ✅ · `npm run lint` ✅ (0 errors, 9 `any` warnings in tests) ·
  `npm run build` ✅ (game JS 55 KB gz + Phaser 338 KB gz; assets ≈1.1 MB; dist 2.7 MB).
* Performance (headless Chromium, hardest level, AI driving player and rival): 60.1 FPS average,
  p95 frame 16.7 ms, JS heap 18 MB. 40 consecutive restarts: heap, texture count and display
  object count unchanged (no leaks).
* Docker: the nginx runtime stage was verified with the real `nginx.conf` and `dist/` (correct
  MIME types incl. web manifest, gzip, cache headers, SPA fallback). The full
  `docker compose up --build` could **not** be completed here: Docker Hub rate-limited this
  sandbox, and `npm ci` inside the build container cannot use this sandbox's HTTPS proxy. On a
  normal machine with registry access the Dockerfile is a standard two-stage build.

### Not tested
* **No real iOS/Android hardware**, no Safari/Firefox/Edge runs — only Chromium emulation
  (touch events, mobile viewports, offline). iOS home-screen PWA, safe-area insets on notched
  devices, audio unlock on iOS Safari and gamepads were not exercised on hardware.
* Visual fidelity against the original could not be compared (no accessible screenshots/videos).

## Known issues / limitations
* Portrait mode keeps the 480×270 view (scaled to the width) with controls below; on narrow
  phones the HUD text is very small. A dedicated 240×320 retro portrait layout is not implemented.
* "Expanded desktop mode" (wider virtual viewport) is not implemented — every device sees the same
  480×270 area by design (fairness).
* Not yet measured from the reference: obstacles, poles and multipliers above x1 (the captured
  missions had none); those moves follow the help screens and our best estimate.
* Slopes are not implemented (stairs are 4 px steps you run up/down); the level format has no
  slope objects.
* AI navigation uses authored waypoint routes + simulation, not an explicit graph of labelled
  parkour edges; edges' "required movement" is discovered by the planner.
* Art is procedurally generated: functional and coherent, but faces/expressions are minimal and
  a few in-between poses (wall climb, ledge climb) would benefit from a hand-drawn pass. The sprite
  sheet contract for replacements is in the README.
* Inputs are latched once per rendered frame: more than one tap of the same key within ~16 ms
  counts once.
* WebGL context loss: audio is suspended/resumed and Phaser restores its own textures; facade
  render-textures are regenerated on the next mission start, not mid-mission.
* Flag-hunt routes are free-roaming for players, but the QA route proves only one order.

## Remaining tasks / ideas
* Real-device pass (iOS Safari, Android Chrome) and tuning of touch layout on small phones.
* Hand-drawn polish pass for character key poses; more facade/prop variants.
* Optional slopes, more mission objectives (flip-specific challenges), cosmetic unlocks.

## Technical decisions log
* Pure-TS deterministic simulation shared by game, AI, tests and the level build.
* AI-verified levels: medal thresholds are derived from a perfect-AI run, so every medal is
  achievable by construction; QA tries several seeds and the safe line before failing.
* Runtime audio synthesis instead of audio files (originality + download size).
* DOM touch controls (reliable multitouch and pointer capture) over canvas buttons.
* Generated Tiled-compatible JSON keeps levels editable in standard tools.
