# Playman Extreme Running (J2ME, 2007): controls as the game itself describes them

Source: the in-game **Help → Controls**, **Help → General**, **Moves** (20 pages) screens and
the Warm-up tutorial bubbles. Observed in FreeJ2ME-Plus 1.53 (Nokia 6233 build, 240×320).
The text below is paraphrased; the original screenshots stay in `references/private/screens/`
and are not committed.

## Key layout (Help → Controls)

| Action      | Keys                         |
|-------------|------------------------------|
| Up          | ↑ or **2**                   |
| Down        | ↓ or **8**                   |
| Left        | ← or **4**                   |
| Right       | → or **6**                   |
| Pause game  | right soft key               |

* There are only **four action directions**; no fire/5/0/*/# key is used in gameplay.
  (In the emulator the **left** soft key also opens the pause menu during a run, and it
  confirms tutorial bubbles marked "Ok".)
* "Forward" and "backward" are **relative to the running direction**: when running right,
  forward = → / 6 and backward = ← / 4; after a turn they swap.
* Menus: soft keys = Select / Back, ↑↓ move, ←→ page.

## General rules (Help → General, tutorial bubbles)

* **Running is automatic and never stops.** The runner starts by himself when the level
  begins; there is no walk or brake key. You time the other moves to keep momentum.
* "Try not to stumble. Land properly after long jumps."
* Tricks done in a row without stumbling build **FLOW**; more FLOW gives more points
  (HUD: score top-right, `FLOW x<n>` multiplier under it, a small flag icon top-left).
* Warm-up 2 puts **arrows on the route** that show which key to press at that spot.
  If you miss one, keep running in the same direction and keep your speed.

## Every move by context (Moves menu, 20 pages)

| # | Move | When | Key |
|---|------|------|-----|
| 1 | Run | always, automatic | – |
| 2 | Jump | while running on the ground | **UP** |
| 3 | Landing (soft) | in mid-air, before touching the ground after a drop or long jump; avoids the stumble | **DOWN** |
| 4 | Ladder climb | hanging on a ladder: press once to start climbing up | **UP** |
| 5 | Slide down (ladder) | hanging on a ladder: press once to start sliding down | **DOWN** |
| 6 | Wall jump | jump towards a wall, press just before hitting it. Repeated between two close walls = "Tic-Tac" to go up or down a narrow alley | **BACKWARD** |
| 7 | Wall climb | jump towards a wall, press **1–3 times** just before hitting it: climbs over tall obstacles. Combine with wall jumps / Tic-Tac | **UP** |
| 8 | Climb to edge | hanging on an edge (ledge) | **UP** |
| 9 | Roll | while running; also gets you under low obstacles | **DOWN** |
| 10 | Front flip | jump, then press in the air. Fast, some points. Several flips in one jump give more | **FORWARD** |
| 11 | Back flip | jump, then press in the air. Slower, more points. "Don't try this on flat ground if you're not really fast" | **BACKWARD** |
| 12 | Tiger vault | while running: a dive forward. Some points, lets you jump **much further**; base for advanced tricks and for overtaking | **FORWARD** |
| 13 | Wall flip | in mid-air, just before hitting a wall. Lots of points, "really dangerous" | **FORWARD** |
| 14 | Monkey (vault) | jump, press when over a low obstacle. Lots of points, hard | **UP** |
| 15 | Dash vault | just before an edge: speeds up your progress, some points | **DOWN** |
| 16 | Monkey to flip | tiger vault a bit before a low obstacle, then press over the obstacle. Fast way past low obstacles, many points | **DOWN** |
| 17 | Spider vault | tiger vault a bit before a low obstacle, then press over it | **UP** |
| 18 | Pole slide | in mid-air just before hitting a pole: grab and slide down | **DOWN** |
| 19 | Pole jump | jump and press before hitting a pole, or during a pole slide | **FORWARD** |
| 20 | Pole spin | jump and press before hitting a pole, or during a pole slide: quickly reverse direction | **BACKWARD** |

## Contextual / automatic behaviour seen in play (not stated in Help)

* Running into a **wall with no key**: the runner stops and **turns around by himself**.
  It takes ~1.5 s until he runs back. The tutorial hint: "push **BACK** just before you hit
  the wall to **TURN** faster and earn points". BACK when the wall is ~0.3–0.7 s ahead =
  kick off the wall and run back (+50).
* **BACKWARD on open ground** = turn on the spot (~1 s, no points).
* **Roof edge**: he hops off by himself (small 13 px hop).
* **UP before a wall** (a jump that meets the wall):
  * meets it high: he runs up the wall and climbs over by himself;
  * meets it low: he **grabs the top edge and hangs**, waiting for a key. UP = climb up,
    DOWN = drop, BACKWARD = push off.
* In the air at a wall: **BACKWARD = wall jump** (+50), **FORWARD = wall flip** (+250). A
  badly timed one slams him head-first into the wall.
* **Ladders** (Warm-up 1 column) are grabbed and climbed automatically up to their top, where
  he hangs. UP there is only a short reach.
* **Flips** need FORWARD early in the jump (within ~0.1 s after take-off). Late flips don't
  finish and give a bad landing.
* After a long fall with no DOWN: hard landing / stumble, slow crawl back to speed, and the
  hint "to make a softer LANDING press DOWN before you hit the ground". DOWN works any time
  in the air up to touchdown.
* Scoring tricks fill the letters of **FLOW** with yellow. A stumble empties it.
* Tutorial bubbles do **not** pause the game; it keeps running under them.

Timing windows and numbers: see `measurements.json` and `FINDINGS.md`.
