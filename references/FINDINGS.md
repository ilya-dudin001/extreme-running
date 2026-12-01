# How the original's movement works: findings from screen capture

Playman Extreme Running (J2ME, 2007), Nokia 6233 build, 240×320, run in FreeJ2ME-Plus 1.53.
Everything here comes from watching the screen: no decompilation and no extracted assets.
The numbers are in `measurements.json`, the controls in `CONTROLS.md`, and the capture
tools in `tools/reference-capture/` (see its README). Frames and contact sheets are only in
the private pack (`references/private/`, not committed).

## Coverage: what was measured and what was not

The session ended early: the emulator was closed during the second batch. What exists:

| Topic | Status | Repeats |
|---|---|---|
| Run start, top speed, camera | measured | 3 (+1 at 30 Hz) |
| Gravity / fall | measured | 3 falls + 1 arc |
| Hard landing vs DOWN (soft landing), press window | measured | 18 clips (3 plain + 15-step sweep) |
| Auto-turn at a wall (no key) | measured | 3 |
| Auto ladder grab and climb, hang at the top, UP while hanging | measured | 4 (30 Hz) |
| Wall jump (BACKWARD from a hang) | measured, **1 rep only** | 1 |
| Auto hop at roof edge | observed | 3 |
| Help/Moves text, key layout | complete | – |
| Running jump (UP), roll, tiger vault, front/back flips, multi-flip, turn on open ground, fast BACK turn at a wall, UP wall climb, wall flip | **not recorded** (scenarios ready in `plans/w1.json`, and `w2_wall_back` / `w2_wall_up` in `plans/w2.json`) | 0 |
| Low/high obstacles, monkey/spider/dash vault, ledges, poles, rails | **not reachable**: the two warm-up missions have none. Next candidates: Mill Brook "Sprint" and "Flag Hunt" | 0 |
| FLOW growth/decay | not observed (HUD stayed at `FLOW x1`) | 0 |
| Reproducibility (same scenario twice) | holds: speed ±0.3 px/s, touchdown ±1 tick, wall contact ±2 ticks over 3 reps | – |

## Key conclusions for the remake

1. **Four direction keys, all contextual. No separate trick or jump button.** UP = jump,
   ladder climb, ledge climb, monkey/spider. DOWN = roll on the ground, soft landing in the
   air, pole slide, dash vault at an edge. FORWARD = tiger vault on the ground, front flip
   in the air, wall flip before a wall, pole jump. BACKWARD = back flip in the air, wall
   jump, pole spin, fast turn at a wall. Forward/backward are relative to the facing.
2. **Running is fully automatic at one speed.** ~90 px/s, which is 1.64 body heights per
   second. Top speed in ~0.6 s from standstill. No sprint, no brake, no walk. Speed
   changes only through moves: tiger vault and dash vault "speed up your progress",
   stumbles slow you down.
3. **Very floaty gravity.** ~200 px/s² ≈ 3.6 body heights/s². A 107 px fall takes ~0.95 s,
   and touchdown speed is only ~205 px/s. Jumps in this game are slow and readable.
4. **The environment does a lot by itself.**
   * At a roof edge the runner hops off on his own (+13 px).
   * At a wall he stops (~0.4 s) and turns around on his own. BACKWARD just before the wall
     is the fast, scoring version.
   * A ladder is grabbed and climbed automatically (~61 px/s), ending in a hang at the top.
   * The player's job is to add *better* versions of moves (soft landing, fast turn,
     vaults, flips) on top of a runner that never gets stuck.
5. **Soft landing window is generous on the early side, strict on the late side.** DOWN
   anywhere from ≥0.5 s before touchdown (the whole fall, probably) until ~45 ms (≈1.5
   ticks) before touchdown gives the soft landing. Within the last tick, or after
   touchdown, it is a stumble. Missing it costs ~0.5 s of progress (46–50 px instead of
   ~90–100 px in the 1.5 s after touchdown). Earlier presses even ended up slightly
   further ahead.
6. **Hard landing** = hands on the ground, sprite height 55 → 31 px for ~0.5 s, then a slow
   crawl back to speed. It happened from a 95 px drop (≈1.7 body heights). The safe-drop
   threshold was not measured.
7. **Wall jump from a hang**: leaves 0.13 s after BACKWARD with vx ≈ 82 px/s (≈ run speed)
   and vy ≈ −100 px/s. Rises only 38 px (apex after ~0.57 s). It is a push-off, not a big leap.
8. **Camera**: horizontal look-ahead with the runner 61 px behind screen centre (x=59 of 240
   facing right, mirrored facing left). It slides across in ~1.5–2 s after a turn.
   Vertical follow is eased with an apparent dead zone of ~30 px. Feet sit at ~62% of
   screen height on flat ground.
9. **Tutorial hints don't pause the game**, and missing an arrow is fine ("keep your speed").

## Original vs remake (`src/config/movement.ts`, `src/input/IntentMapper.ts`)

Scale: original runner 55 px tall, remake runner 37 px, so factor **0.673** (original × 0.673 =
remake px). "BH" = body heights per second (original /55, remake /37).

| Parameter | Original (orig px) | Original → remake px | Remake now | Comment |
|---|---|---|---|---|
| Run speed | 90 px/s (1.64 BH/s) | **61** | runSpeed 108 (2.9 BH/s) | remake is ~1.8× faster relative to the body |
| Sprint | none | – | sprintSpeed 165 (hold forward) | original has no sprint; forward is a tiger vault |
| Accel 0→max | ~0.6 s (~150 px/s²) | ~100 px/s² | groundAccel 420 | similar time to top speed (remake 108/420 ≈ 0.26 s), so the original eases in slower |
| Stop/brake | impossible | – | groundDecel/skidDecel | original never stops |
| Gravity | 200 px/s² (3.6 BH/s²) | **135** | 780 (21 BH/s²) | biggest difference: original is ~6× floatier per body height |
| Fall speed at 107 px drop | 205 px/s | 138 | maxFallSpeed 820 | original never got close to a cap |
| Hard-landing trigger | stumbles from a 95 px drop at ~205 px/s | 64 px drop / 138 px/s | hardLandingSpeed 390 | the remake would treat that drop as safe |
| Soft-landing (DOWN) window | ≥0.51 s … 0.045 s before touchdown | – | rollBuffer 0.28 | original accepts much earlier presses; late cutoff ~1–2 ticks |
| Stumble | ~0.5 s down, ~1 s lost in total | – | stumbleDuration 0.7 + recovery 0.35 | close |
| Wall with no key | stop 0.4 s → auto-turn | – | (remake behaviour not checked here) | add auto-turn; BACKWARD before the wall = fast turn + points |
| Turn | ~1.0 s from contact to full reverse speed | – | turnDuration 0.3 | original is slower unless the fast-turn key is used |
| Roof edge | automatic small hop (13 px) | 9 px | – | not in remake |
| Ladder | auto-grab + auto-climb 61 px/s | 41 px/s | (no ladder state) | |
| Wall jump | vx 82, vy −100 | vx 55, vy −67 | wallJumpVx 150, wallJumpVy −280 | original push-off is far weaker |
| Camera look-ahead | runner 61 px behind centre | 41 px | – | compare with the remake camera |
| Flip key | FORWARD/BACKWARD in the air (after UP) | – | separate TRICK button; ←/→ never flip | design choice: the original has no extra button, and the same keys mean vault/flip/wall-flip by context |
| Roll | DOWN while running | – | DOWN | same |
| Jump | UP | – | UP | same; height and airtime not measured |

### Mapper notes (`ClassicMapper`)
* The original's FORWARD on the ground is a **tiger vault** (a dive that "jumps much further"),
  not a sprint or a context action. In the remake, holding forward = sprint and a forward tap
  = context. If faithfulness matters: forward tap = tiger vault, and no sprint.
* The original's BACKWARD on the ground near a wall = fast turn. In the air = back flip,
  near a wall = wall jump, on a pole = pole spin. The remake already does turn/back-flip on
  back; the wall jump on BACKWARD fits the original.
* Flips in the original come from the direction keys in the air. The remake's separate trick
  button avoids accidental flips, which is a deliberate deviation worth keeping in mind.

## Contact sheets in the private pack (`references/private/sheets/`)

01 run start · 02 run cycle · 03 edge hop → fall → hard landing + stumble · 04 same fall with DOWN
(soft landing) · 05 auto-turn at a wall · 06 auto ladder climb to the hang · 07 UP while hanging
(reach) · 08 BACKWARD from the hang (wall jump) → hard landing.
Each tile is ×2 nearest-neighbour, cropped around the runner, with frame #, run time and the
pressed key (red frame) stamped on it.

## Reproducing / continuing

See `tools/reference-capture/README.md`. To finish the missing moves: open Mill Brook →
Warm-up 1, pause (right soft key) and run `python batch.py plans/w1.json`. Then do the same
for Warm-up 2 with `plans/w2.json --only w2_wall`.
