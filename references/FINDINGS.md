# How the original's movement works: findings from screen capture

Playman Extreme Running (J2ME, 2007), Nokia 6233 build, 240×320, run in FreeJ2ME-Plus 1.53.
Everything here comes from the rendered frames: no decompilation and no extracted assets.
* Numbers: `measurements.json`.
* Controls: `CONTROLS.md`.
* Tools and how to rerun: `tools/reference-capture/README.md`.
* Frames and contact sheets: only in the private pack (`references/private/`, not committed).

## Coverage

| Topic | Status | Repeats |
|---|---|---|
| Run start, top speed, camera | measured | 3 (+1) |
| Gravity / drop / soft-landing window | measured | 3 + 15-step sweep |
| Running jump (UP), UP held | measured | 3 + 3 |
| Roll (DOWN), landing roll after a jump | measured | 3 + 3 |
| Tiger vault (FORWARD), tiger + FORWARD/UP on flat | measured | 3 each |
| Front flip timing window | measured | 15-step sweep ×1 + 3 |
| Back flip, double front flip on flat ground | measured (both fail) | 3 each |
| Turn on open ground (BACK) | measured | 3 |
| Auto-turn at a wall, fast turn (BACK before the wall) | measured | 3 + 11-distance sweep |
| Wall jump (UP, then BACK at the wall) | measured, **window from 1 rep per timing** | 3 + 4 |
| Wall flip (UP, then FORWARD at the wall) | measured | 3 |
| Wall climb / climb-over / ledge grab vs distance | measured | 8 distances ×1 + 3 |
| Ledge hang → UP climb, DOWN drop | measured | 3 each |
| Ledge hang → BACK push-off | measured, **1 rep** (2 jumps fell short of the wall) | 1 |
| Ladder auto-climb (Warm-up 1) | measured | 4 |
| Low obstacles: monkey, dash, monkey-to-flip, spider; poles; rails/stairs | **not available** in Warm-up 1/2 (Sprint / Flag Hunt are next) | 0 |
| FLOW multiplier above x1 | **not reached** (one trick per clip) | 0 |
| Run-cycle frame count | not isolated automatically (see sheet 02) | – |

How it was captured: the last pass ran FreeJ2ME-Plus **headless** (its libretro pipe), so the PC
stayed free. The runner bounced forever between the two walls of the Warm-up 2 rooftop
corridor. Each crossing fired one trick when its condition was met ("full speed on flat
floor" or "N px before the wall"), with no level restarts. Clips are deterministic: the same
trick repeated gives the same numbers within ±1 tick / ±2 px.

## Key conclusions for the remake

1. **Four direction keys, all contextual, no trick button.**
   * UP = jump; at a wall = climb; hanging = climb up.
   * DOWN = roll; in the air = soft landing; hanging = drop.
   * FORWARD = tiger vault on the ground; in the air = front flip; at a wall in the air = wall flip.
   * BACKWARD = turn on the ground; just before a wall = fast turn; in the air = back flip;
     at a wall in the air or hanging = wall jump.
   * Forward/backward are relative to the facing.
2. **Automatic, constant running**: 90 px/s (1.64 body heights/s), full speed in ~0.6 s. No
   sprint, no brake. Only the tiger vault speeds you up (+22% over its first second). Roll
   and stumbles slow you down.
3. **A low, floaty jump.** The feet rise only 33 px (0.6 body height). Take-off is 0.18 s after
   the key, the apex comes ~0.3 s after take-off, and the landing ~0.6 s after the apex.
   Airtime ≈ 1.0 s, distance ≈ 80 px. Holding UP changes nothing. Gravity ≈ 200 px/s² (3.6 BH/s²).
   There is no air steering.
4. **The world does a lot by itself.**
   * Hop off roof edges.
   * Stop and turn at walls (1.5 s until running back).
   * Climb a wall and get over it when you meet it high.
   * Grab a ledge when you meet it low, then hang and wait for a key.
   * Climb ladders.
   * The player adds *better* versions of these: fast turn, soft landing, flips, vaults.
5. **Flips must be started early.** FORWARD within ~0.13–0.27 s after UP (the first ~0.1 s
   of the rise) gives a clean flip and +100 points. From ~0.33 s on, the flip doesn't finish:
   bad landing, half speed for a second, 0 points, FLOW bar reset. A back flip at 0.45 s and
   a double front flip on flat ground fail every time, as the Moves page warns.
6. **Soft landing**: DOWN any time in the air up to touchdown itself (last success 15 ms
   before, fail 20 ms after). It keeps full speed. A miss means hands on the ground for
   ~0.5 s and ~1 s of progress lost. A normal jump also accepts DOWN before landing
   (landing roll, gives points).
7. **Walls**:
   * **Fast turn**: BACKWARD when the wall is ~0.3–0.7 s ahead. He kicks off the wall
     (16 px hop, 26 px back) and runs back at full speed 0.57 s after the key, +50 points.
     The automatic turn takes ~1.5 s.
   * **Wall jump**: UP ~70 px before the wall, BACKWARD as he reaches it. He rises ~62 px,
     flies back ~72 px, lands ~2.05 s after the UP, +50 points. A badly timed BACKWARD
     (0.55 s) slams him head-first into the wall.
   * **Wall flip**: same but FORWARD. Rises ~71 px, lands ~1.8 s after the UP, +250 points.
   * **Ledge**: meeting a ~70 px wall low makes him hang with his feet 21 px above the floor,
     indefinitely. UP climbs up in ~1.0 s, DOWN drops in 0.4 s, BACKWARD pushes off.
8. **FLOW** is the word "FLOW" drawn as a bar: its letters fill with yellow as scoring tricks
   chain, and it empties on a stumble or bad landing. The multiplier (x1) did not change in
   single-trick clips.
9. **Camera**: the runner sits 61 px behind the screen centre (x=59 of 240, mirrored when
   facing left). The camera slides across in ~1.5–2 s after a turn. Vertical follow is eased,
   with a ~30 px dead zone.

## Original vs remake (`src/config/movement.ts`, `src/input/IntentMapper.ts`)

Scale: original runner 55 px, remake runner 37 px, so factor **0.673**.
BH = body heights (original /55, remake /37).

| Parameter | Original | Original → remake px | Remake now | Comment |
|---|---|---|---|---|
| Run speed | 90 px/s (1.64 BH/s) | **61** | runSpeed 108 (2.9 BH/s) | remake ~1.8× faster relative to body |
| Sprint | none | – | sprintSpeed 165 (hold fwd) | original: forward = tiger vault |
| 0→max | ~0.6 s | – | 108/420 ≈ 0.26 s | original eases in slower |
| Gravity | 200 px/s² (3.6 BH/s²) | **135** | 780 (21 BH/s²) | ~6× floatier per body height |
| Jump height (feet) | 33 px (0.6 BH) | **22** | v²/2g = 285²/1560 ≈ 52 px (1.4 BH) | original jump is low and long |
| Jump airtime | ~1.0 s | – | 2·285/780 ≈ 0.73 s | |
| Jump distance | ~80 px (1.45 BH) | **54** | ≈ 79 px at runSpeed (2.1 BH) | |
| Rise vs fall | fast rise (~0.3 s), slow fall (~0.6 s) | – | fallGravityScale 1.05 (symmetric) | original feels like a quick hop then a float |
| Air control | none | – | airControl 0.3 | |
| Soft-landing window | whole fall … touchdown | – | rollBuffer 0.28 | original has no early limit |
| Hard landing from | 95 px drop / ~205 px/s | 64 px / 138 px/s | hardLandingSpeed 390 | remake would treat it as safe |
| Stumble cost | ~0.5 s on hands, ~1 s progress lost | – | stumble 0.7 + recovery 0.35 | close |
| Roll | 0.47 s, sprite 28 px, ~72% speed | – | rollDuration 0.6 | |
| Tiger vault | dive 0.52 s air, 32 px high, +22% progress | ~35 px air | (forward = context / sprint) | missing as a free move |
| Front flip window | FWD 0.13–0.27 s after UP | – | trick button in air, any time | original punishes late flips |
| Flip duration | ~0.5 s | – | flipDuration 0.5 | same |
| Turn on ground | ~1.0 s to full reverse | – | turnDuration 0.3 | original slower |
| Auto-turn at wall | ~1.5 s | – | – | add it, and BACK-before-wall = fast turn (0.57 s, +50) |
| Wall jump | up ~62 px, back ~72 px, ~2 s | 42 / 48 px | wallJumpVx 150, Vy −280 | original is a slow, floaty push-off |
| Wall flip | up ~71 px, +250 pts | 48 px | – | |
| Ledge hang | auto-grab, waits; UP climb 1.0 s, DOWN drop 0.4 s | – | ledgeClimbDuration 0.8 | similar |
| Roof edge | automatic 13 px hop | 9 px | – | |
| Ladder | auto-grab + auto-climb 61 px/s | 41 px/s | – | |
| Camera look-ahead | 61 px behind centre | 41 px | – | |

### Mapper notes (`ClassicMapper`)
* FORWARD on the ground is the **tiger vault**, not sprint/context. A faithful mapping is:
  forward tap = tiger vault, no sprint.
* Flips come from the direction keys in the air, with a strict early window. The remake's
  separate trick button is a deliberate deviation. If kept, consider the early window and a
  bad-landing penalty for late flips.
* BACKWARD is overloaded in the original: turn on the ground, fast turn near a wall, back flip
  in the air, wall jump at a wall or when hanging. The remake already maps turn/back flip to
  back.
* The remake lets ↑ do "jump/vault/wall run/climb". In the original ↑ is jump or climb; vaults
  are FORWARD.

## Contact sheets (private pack, `references/private/sheets/`)

Each sheet has 12–24 consecutive game frames, ×2 nearest-neighbour, cropped on the runner,
with frame #, time from the trigger, and a red frame + "PRESS …" on the frame where a key
went in.

01 run start · 02 run cycle · 03 edge hop → drop → hard landing · 04 same drop with DOWN ·
05 auto-turn at wall · 06 ladder auto-climb · 07 ladder hang UP · 08 hang BACK wall jump ·
09 running jump · 10 roll · 11 tiger vault · 12 front flip (good) · 13 front flip (late, bad
landing) · 14 back flip (fails) · 15 double front flip · 16 turn on ground · 17 fast turn at
wall · 18 wall jump · 19 wall jump crash (0.55 s) · 20 wall flip · 21 wall climb-over ·
22 ledge grab · 23 ledge climb up · 24 ledge drop · 25 ledge push-off.

`references/private/trick_report.csv` has the per-clip numbers behind the tables.

## Continuing

* Tricks in Warm-up 2:
  `python session.py plans/session_a.json --headless` (also `_b`…`_e`). Already-captured
  clips are skipped.
* Obstacles, poles and higher FLOW need another mission. Add its menu screen to the headless
  navigation and write a plan with triggers for that level.
