# Movement specification (v0.3 — original-fidelity rework)

Implementation: `src/gameplay/movement/PlayerController.ts` (pure TypeScript, deterministic, no
Phaser), contextual queries in `src/gameplay/interactions/ContextResolver.ts`, tuning in
`src/config/movement.ts`. Fixed timestep **1/120 s** (`SIM_DT`) independent of rendering.

v0.3 replaces the v0.2 "modern platformer" model with the measured behaviour of the reference
game (clean-room: measured from our own gameplay captures, see `references/FINDINGS.md` and
`references/measurements.json`; no code or assets were taken). The reference runner is 55 px
tall, ours is 37 px, so every distance is scaled by **K = 37 / 55 = 0.673**; times are unchanged.
The conformance suite `tests/unit/movement.test.ts` (35 scenarios) checks each measured number.

## Body model

* Position = feet centre. Collision body 10×30 px (14 px while rolling).
* Sprite: 64×96 frames; per-animation origin (feet `32,90`; ledge animations pinned to the
  ledge corner `40,58`; pole animations pinned to the hands on the pole `32,48`).
* Swept movement in ≤3 px sub-steps (no tunnelling), step-up ≤4.5 px (stairs, curbs).

## Measured tuning

| Parameter | Value | Reference (×K where it is a distance) |
|---|---|---|
| run speed / accel / stop | 61 px/s / 95 / 160 px/s² | runner covers ≈ 1.1 body heights per second |
| jump | take-off 0.18 s after ↑, v₀ 125, gravity 355 up / 128 down | rise ≈ 22 px fast (≈0.35 s), slow float down, airtime ≈ 1.0 s, ≈ 55 px |
| edge hop | leaving a roof edge = small automatic hop (v₀ 80) | the runner never just walks off |
| hard landing | impact ≥ 118 px/s without ↓ (≈ 55 px fall) → hands-down landing 0.5 s + get up 0.55 s | "land properly after long jumps" |
| soft landing | ↓ **any time** in the air → landing roll (also after a normal jump) | |
| roll | 0.12 s delay, 0.47 s, 72 % speed | |
| tiger vault (FORWARD) | 0.3 s wind-up, dive 74 / −169 px/s (gravity 650), dive roll 0.35 s | clears low obstacles and short gaps |
| front / back flip | FORWARD / BACK within 0.1 s of take-off; front 0.5 s (late 0.9 s), back 1.15 s | a late flip or a back flip on flat ground lands mid-rotation = bad landing |
| turn / auto-turn | BACK = turn 0.35 s; running into a wall = bump 0.55 s then automatic turn | |
| fast turn | BACK just before a wall (≤46 px) = kick off the wall and go back | |
| wall jump / wall flip | BACK / FORWARD at wall contact in the air | |
| wall climb | ↑ 1–3 times at a wall: each press +15 px; tops ≤28 px above the feet are climbed over, ≤42 px grabbed | "press 1–3 times just before hitting it" |
| ledge hang | hang 33 px below the corner; ↑/FORWARD climb (1.0 s), ↓ drop, BACK push off | |
| dash vault | ↓ at a roof edge: dive 86 / −70 px/s over the gap | |
| monkey / spider / monkey-to-flip | ↑ above a low obstacle after a jump / after a tiger vault; ↓ above it after a tiger vault | |
| lamp poles | jump at a vertical pole: ↓ slide down (70 px/s), FORWARD pole jump, BACK pole spin (0.35 s, launch 72 / −150) | |
| stumble / crash | 0.55 s (+60 % brutal), crash 0.9 s, recovery 0.45 s | ≈ 1 s of progress lost |

Low obstacles (≤20 px, `vault: true`): running into them fast trips you; walking into them
slowly clambers over (no points).

## States

`IDLE START_RUN RUN DECELERATE TURN JUMP_START AIRBORNE FALL LAND_SOFT LAND_HARD GET_UP ROLL
TIGER_START TIGER_DIVE DIVE_ROLL DASH_VAULT MONKEY_VAULT SPIDER_VAULT MONKEY_TO_FLIP FRONT_FLIP
BACK_FLIP WALL_CONTACT WALL_SLIDE WALL_CLIMB CLIMB_OVER WALL_JUMP WALL_FLIP WALL_KICK LEDGE_GRAB
LEDGE_HANG LEDGE_CLIMB LEDGE_DROP POLE_SLIDE POLE_SPIN RAIL_BALANCE STUMBLE CRASH RECOVERY RESPAWN`

| From | Input | To | Trick |
|---|---|---|---|
| running | ↑ | JUMP_START → AIRBORNE → FALL | `jump` (filler, 0 pts) |
| running | ↓ | ROLL (or drop through a one-way, or DASH_VAULT at an edge) | `roll` / `dash_vault` |
| running | FORWARD | TIGER_START → TIGER_DIVE → DIVE_ROLL | `tiger_vault` |
| running | BACK | TURN (or WALL_KICK if a wall is close ahead) | — / `fast_turn` |
| running into a wall | — | WALL_CONTACT → TURN (↑ jumps up the wall instead) | — |
| JUMP_START / just after take-off | FORWARD / BACK | FRONT_FLIP / BACK_FLIP (second press = double) | `front_flip`, `back_flip`, `double_flip` |
| air, any time | ↓ | soft landing armed → LAND_SOFT + roll | `landing_roll` |
| air, at a wall | BACK / FORWARD / ↑ | WALL_JUMP / WALL_FLIP / WALL_CLIMB → CLIMB_OVER or LEDGE_GRAB | `wall_jump`, `wall_flip`, `wall_climb` |
| air, mid-flip at a wall | — | CRASH (minor mistake `wall_slam`) | — |
| air, above a low obstacle | ↑ / ↓ (after tiger) | MONKEY_VAULT, SPIDER_VAULT, MONKEY_TO_FLIP | vault tricks |
| air, at a pole | ↓ / FORWARD / BACK | POLE_SLIDE / POLE_SPIN | `pole_slide`, `pole_jump`, `pole_spin` |
| LEDGE_HANG | ↑ or FORWARD / ↓ / BACK | LEDGE_CLIMB / LEDGE_DROP → TURN / WALL_JUMP | `ledge_climb` |
| landing hard | — | LAND_HARD → GET_UP (minor mistake) | — |
| landing mid-flip | — | STUMBLE (`bad_flip`) | — |
| water / out of world | — | RESPAWN at the last checkpoint (major) | — |

## Prompt arrows

An arrow above the runner shows the useful key right now: ↑ (climb / jump at a wall / monkey),
↓ (land soft / slide / drop), → / ← (FORWARD / BACK relative to the facing, e.g. tiger vault,
wall jump). It can be switched off in Settings.

## Controls

* **Classic (default, as the original):** the runner runs by himself. ↑ ↓, FORWARD = the arrow you
  run towards, BACK = the opposite arrow. Space / ◎ = FORWARD. Keypad 2/4/6/8 work too.
* **Modern:** A/D or ←/→ run and stop by hand; Space/W/↑ = ↑, S/↓ = ↓, E/◎ = FORWARD, Q = BACK.

## AI and levels

The same controller drives rivals, the `?demo` autopilot and the build-time QA bot
(`src/gameplay/ai/BotBrain.ts`: rollout planner over the four inputs). `tools/level-builder/
probe/probe.ts` measures what the bot can clear (gaps, step-ups, drops, poles, balcony spacing);
the DSL geometry follows it (scaffold planks every 20 px, annex steps 48 px, lamp posts at
street edges). `npm run levels` replays all 45 missions headlessly and fails on any mission the
AI cannot finish cleanly or any rival that cannot finish.
