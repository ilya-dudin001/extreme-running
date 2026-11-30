# Movement specification

Implementation: `src/gameplay/movement/PlayerController.ts` (pure TypeScript, deterministic, no
Phaser), contextual queries in `src/gameplay/interactions/ContextResolver.ts`, tuning in
`src/config/movement.ts`. Fixed timestep **1/120 s** (`SIM_DT`) independent of rendering.

## Body model

* Position = feet centre. Collision body 10×30 px (14 px high while rolling).
* Sprite: 64×64 frames, ~37 px tall runner; per-animation origin so ledge and pole animations are
  anchored on the ledge corner / pole (hands stay attached).
* Swept movement: velocity is integrated in sub-steps of ≤3 px (no tunnelling through 1-px
  one-way platforms at 900 px/s — covered by a unit test).
* Step-up of ≤4.5 px (stairs, curbs) while running/rolling.
* Invisible walls at both world edges.

## Tuning (v0.2 "flow" pass — smoother, slightly slower; all editable live in the debug overlay)

| Parameter | Value | Note |
|---|---|---|
| walk / run / sprint | 55 / 108 / 165 px/s | sprint = hold forward (Classic) or Shift (Modern) |
| ground accel / sprint accel / decel | 420 / 200 / 420 px/s² | softer starts and stops |
| gravity / fall multiplier / max fall | 780 px/s² / ×1.05 / 820 px/s | floatier arcs |
| jump velocity | −285 px/s | apex ≈ 52 px, airtime ≈ 0.73 s, ≈ 79 px gap at run, ≈ 120 px at sprint |
| air control | 0.30 | |
| coyote / jump buffer / action buffer / roll buffer | 120 / 160 / 180 / 280 ms | more forgiving timing |
| hard / brutal landing | 390 / 700 px/s impact | ≈ 93 px / ≈ 300 px drop |
| vault reach | 34 px + 0.06 s × speed | contextual actions never fire from further away |
| low / high vault max height | 14 / 28 px | monkey vault for wide (≥26 px) obstacles |
| wall run | ≥95 px/s entry, −300 px/s × speed factor, 0.45 g, ≤0.4 s, once per airtime | reaches ledges ≈110 px up |
| wall jump | 165, −290 px/s; max 3 in a row, only 2 score | anti-farming |
| ledge grab window | hands −6…+16 px around the corner, falling or wall-running | validated: open top, free hang space |
| pole | radius 20 px pendulum, pump 5 rad/s², forward release launch 150–235 px/s | |
| flips | 0.50 s front / 0.55 s back; need 26 px clearance below | landing mid-flip = major mistake |

## States

All 32 states of the brief are implemented as `MoveState` values:
`IDLE START_RUN RUN SPRINT DECELERATE TURN JUMP_START AIRBORNE FALL LAND_SOFT LAND_HARD ROLL
VAULT_LOW VAULT_HIGH MONKEY_VAULT FRONT_FLIP BACK_FLIP WALL_CONTACT WALL_SLIDE WALL_RUN WALL_JUMP
LEDGE_GRAB LEDGE_HANG LEDGE_CLIMB POLE_GRAB POLE_SWING POLE_RELEASE RAIL_BALANCE DROP_DOWN STUMBLE
RECOVERY RESPAWN`.

| State | Entry | Exit | Input | Collision / movement | Score / FLOW |
|---|---|---|---|---|---|
| IDLE / START_RUN / RUN / SPRINT / DECELERATE | grounded | speed thresholds, leaving ground → FALL (coyote) | dir, sprint, jump/context, down | ground physics, step-up | sprint ≥150 px/s slowly fills FLOW |
| TURN | opposite dir at >60 px/s (or Classic back tap) | 0.22 s → START_RUN, facing flipped | — | skid decel 900 | — |
| JUMP_START → AIRBORNE → FALL | jump on ground/coyote | landing | air control, flips, wall jump | gravity | `jump` (filler) |
| LAND_SOFT | impact <430 | 0.12 s | buffered actions | keeps momentum | `perfect_landing` after a completed flip |
| LAND_HARD | impact ≥430 without roll | 0.35 s; ↓ within 80 ms converts to ROLL | — | speed ×0.3 | minor mistake |
| ROLL | ↓ on ground, or ↓ buffered ≤200 ms before a hard landing | 0.45 s **and** room to stand (extends under low ceilings) | — | 14 px body, ≥90 px/s, step-up | `roll` (needs ≥24 px travel), `landing_roll` |
| VAULT_LOW / VAULT_HIGH / MONKEY_VAULT | jump/context with vaultable obstacle in reach, clearance above and landing space beyond | scripted arc ends | — | scripted displacement (collision-validated before start), 95% momentum kept | 100 / 140 / 180 × quality(speed) |
| FRONT_FLIP / BACK_FLIP | Classic ↑/forward/back in air, Modern W/E (+back) | completes after duration | none | gravity only | 180 / 200 on completion; landing mid-flip → STUMBLE (major) |
| WALL_CONTACT | ran into a tall wall | turn/jump; late wall run within 0.25 s | jump | stopped | `wall_slam` minor if >160 px/s |
| WALL_RUN | jump at a tall wall within 18 px at ≥95 px/s | 0.4 s or apex → WALL_SLIDE; ledge grab | jump = wall jump | reduced gravity | 120 |
| WALL_SLIDE | airborne pressing into a wall | ground, release, wall jump | jump, down, away | capped fall 75 px/s | — |
| WALL_JUMP | jump while touching a wall | 0.25 s → AIRBORNE | — | launched away, facing flipped | 150 (max 2 scoring per airtime) |
| LEDGE_GRAB → LEDGE_HANG | automatic when hands reach a valid corner (not while holding ↓) | climb / drop / jump away | ↑, hold forward, ↓, back | frozen on anchor | — |
| LEDGE_CLIMB | ↑ / hold forward with room on top | 0.6 s → on top | — | anchored animation then placed on top | 120 |
| DROP_DOWN | ↓ at a roof edge facing outwards with a real drop below | 0.2 s → LEDGE_HANG | — | snapped to hang | 40 |
| POLE_GRAB → POLE_SWING → POLE_RELEASE | hands pass within 9 px of a bar | ↑ release / ↓ drop | dir pumps | pendulum; bounced if the body would hit geometry | 220 × quality(swing speed) |
| RAIL_BALANCE | standing on a `rail` one-way | leaving rail | dir | speed capped 110 | 80 after 40 px |
| STUMBLE → RECOVERY | tripping on an obstacle / head bump at ≥100 px/s, failed flip, brutal landing | 0.55 s (+50 % brutal) → 0.3 s | none | pushed back | minor/major mistake |
| RESPAWN | falling into water / out of the world | 0.8 s → last checkpoint | none | — | major mistake |

Impossible transitions are prevented structurally: each state has a dedicated step function, so
e.g. a ground roll can only start from a ground state, and a ledge climb only exists with a
validated `ledge` anchor (unit tests cover invalid grabs).

## State diagram

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> START_RUN: dir
  START_RUN --> RUN
  RUN --> SPRINT: >150 px/s
  SPRINT --> RUN
  RUN --> DECELERATE: no input (Modern)
  DECELERATE --> IDLE
  RUN --> TURN: back
  TURN --> START_RUN
  RUN --> ROLL: down
  RUN --> JUMP_START: jump
  RUN --> VAULT_LOW: jump + low obstacle
  RUN --> VAULT_HIGH: jump + high obstacle
  RUN --> MONKEY_VAULT: jump + wide obstacle
  RUN --> WALL_RUN: jump + tall wall, fast
  RUN --> WALL_CONTACT: hit tall wall
  RUN --> STUMBLE: hit obstacle fast
  RUN --> DROP_DOWN: down at roof edge
  RUN --> FALL: ran off edge
  VAULT_LOW --> RUN
  VAULT_HIGH --> RUN
  MONKEY_VAULT --> RUN
  JUMP_START --> AIRBORNE
  AIRBORNE --> FALL
  AIRBORNE --> FRONT_FLIP
  AIRBORNE --> BACK_FLIP
  FRONT_FLIP --> FALL
  BACK_FLIP --> FALL
  FALL --> LAND_SOFT
  FALL --> LAND_HARD
  FALL --> ROLL: down buffered
  FALL --> LEDGE_GRAB
  FALL --> POLE_GRAB
  FALL --> WALL_SLIDE
  FRONT_FLIP --> STUMBLE: landed mid-flip
  WALL_RUN --> LEDGE_GRAB
  WALL_RUN --> WALL_SLIDE
  WALL_RUN --> WALL_JUMP
  WALL_SLIDE --> WALL_JUMP
  WALL_JUMP --> AIRBORNE
  WALL_CONTACT --> WALL_RUN: late (<0.25 s)
  DROP_DOWN --> LEDGE_HANG
  LEDGE_GRAB --> LEDGE_HANG
  LEDGE_HANG --> LEDGE_CLIMB
  LEDGE_HANG --> FALL: down
  LEDGE_HANG --> WALL_JUMP: away
  LEDGE_CLIMB --> IDLE
  POLE_GRAB --> POLE_SWING
  POLE_SWING --> POLE_RELEASE
  POLE_RELEASE --> AIRBORNE
  LAND_SOFT --> RUN
  LAND_HARD --> RUN
  ROLL --> RUN
  STUMBLE --> RECOVERY
  RECOVERY --> IDLE
  FALL --> RESPAWN: water / out of world
  RESPAWN --> IDLE
```

## Pacing & smoothness (v0.2)
* Scripted vaults last 0.40–0.78 s with eased horizontal travel (push-off, soft touchdown).
* Roll 0.6 s, ledge climb 0.8 s, turn 0.3 s, stumble 0.7 s, hard landing 0.45 s.
* Animations: 16-frame run/sprint cycles, flips 18 frames and roll 17 frames rotating with
  ease-in-out (tuck in → fast mid-rotation → open out, ≤ 30° per frame instead of 45° jumps),
  vaults 14–16 frames, ledge climb 18 frames, 24 pole orientations, 64×96 frames (no clipping).
* Camera follows with softer smoothing (horizontal 4.5/s, look-ahead 1.6/s, vertical 2.6–6/s).

## Contextual action language

One button family, consistent meaning:
* **↑ (Classic) / Space·W (Modern)** = the move for what is in front of you: near a low obstacle →
  speed vault; medium → dash vault; wide → monkey vault; at a tall wall while fast → wall run;
  otherwise jump. Hanging → climb. On a wall → wall jump. On a bar → release. **↑ never flips.**
* **◎ trick button (Space/E, touch ◎)**: in the air → front flip, holding back → back flip; on the
  ground → same contextual move as ↑. Directions never trigger flips.
* An on-screen prompt above the runner shows ↑ (move available), ↓ (roll now) or ◎ (flip possible);
  it can be switched off in Settings.
* **Down** → roll; on a one-way → drop through; at a roof edge → lower into a hang; just before a
  big landing → landing roll.

## Tests

`tests/unit/movement.test.ts` (23 scripted scenarios: acceleration, turning, determinism, gaps,
landings, tunnelling, one-way drop, ceilings, all vaults, tripping, reach limit, ledge grab and
climb, wall run + limit, wall jump, invalid grab, controlled drop, roll under/head bump, pole,
flips) and `tests/unit/buffer.test.ts` (buffer, coyote, focus loss).
