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

* Running into a **wall with no key**: the runner **turns around by himself** after a
  short stop (Warm-up 2 corridor). The tutorial hint: "push **BACK** just before you hit the
  wall to **TURN** faster and earn points."
* Running into the tall brick column in Warm-up 1 with no key: the runner **jumps onto the
  wall and climbs a little by himself**, earning points (+50, then +58, then +4), and ends
  **hanging** on the wall. **UP** while hanging gives only a short reach and he drops back
  to the same hang (no ladder there). **BACKWARD** while hanging = wall jump away from the wall.
* After a long fall with no DOWN: hard landing / stumble, slow crawl back to speed, and the
  hint "to make a softer LANDING press DOWN before you hit the ground."
* Tutorial bubbles do **not** pause the game; it keeps running under them.

Timing windows and numbers: see `measurements.json` and `FINDINGS.md`.
