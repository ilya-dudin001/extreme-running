# Reference analysis — Playman Extreme Running (2007, J2ME)

URBAN FLOW is a clean-room spiritual remake. This document separates what was **verified** from
accessible sources, what is an **assumption**, and what is an **original design decision**.

## 1. What was actually inspected

| Source | Status | Notes |
|---|---|---|
| Pocket Gamer review (Jul 20 2007) | ✅ read (text) | 4.5/5, Gold award |
| Pocket Gamer hands-on preview (Jul 4 2007) | ✅ read (text) | early build |
| RealNetworks press release (Aug 2007) | ✅ read (text) | feature list |
| MobyGames game page + screenshot archive | ❌ HTTP 403 | no screenshots could be inspected |
| speedrun.com game page + emulator guide | ❌ HTTP 403 / not fetched | no category data |
| YouTube gameplay recordings (4 links) | ❌ not inspected | video playback is not available in this environment |
| darkspirits.estranky.cz image | ❌ not inspected | external image not fetched |
| oldphonegames.com emulator | ❌ not run | no J2ME emulator / ROM used (and none should be redistributed) |
| `references/` (user supplied) | empty | no local reference material was provided |

**Consequence:** no visual measurement of the original (character pixel height, palette, HUD
layout, animation frame counts, jump arcs) was possible. Everything visual and every number in
this project is an original design decision informed only by the text descriptions below and
general knowledge of the 2006–2009 J2ME era. Nothing was traced, extracted or copied.

## 2. Verified observations (from text sources)

* **Auto-run + contextual directions.** "The character automatically runs straight ahead, so you
  just use the directional buttons to trigger the various moves as the characters interact with
  the scenery." (Pocket Gamer review)
* **Move set grows progressively:** "starting with scrabbling up walls and diving off ledges, but
  progressing to swinging on lamp-posts, somersaulting off walls, and 'monkey vaults'." (review)
  Also "somersault, roll, vault and bounce off walls" (preview) and "run, jump and somersault off
  walls, rails, stairwells, rooftops, lamp posts and other objects" (press release).
* **Scope:** "12 locations, each containing three to five different missions" (review);
  "12 levels, four different game modes and 45 missions" (press release).
* **Mission types named:** sprints (race another character), flag hunts (explore to find **five**
  flags), "Score FLOWs" (points from stunts while running to a finish marker). Score missions are
  free-roaming ("you can go anywhere on the level you like").
* **FLOW:** score is "boosted by your 'flow' – a bar that goes up if you manage not to stumble."
* **Progression:** completing missions unlocks new locations; not every mission must be completed
  to unlock the next location.
* **Races can be unforgiving:** "one slip is enough to leave you floundering in second place."
* **Two playable characters** (the first in the series to have two).
* **Pass-the-handset multiplayer** to beat each other's scores and times.
* **Presentation:** "smooth and fluid animation", "plenty of ledges, roofs and walls", achieved
  "even without whizzy 3D graphics".

## 3. Assumptions (not verifiable here)

* The fourth mode is a tutorial/skill mode → implemented as **Challenge**.
* Classic control mapping (forward = contextual move, back = turn, up = jump/climb, down =
  roll/drop) is our interpretation of "use the directional buttons to trigger moves".
* Screen ratio: J2ME phones were typically 176×208 or 240×320 portrait; we target 480×270
  landscape for modern screens and keep portrait playable.

## 4. Original design decisions

* All characters (Dex, Nova), names, art, levels, music, sound and UI are original.
* Movement numbers (speeds, gravity, jump), FLOW formula and ×1–×8 multiplier range, trick base
  scores, medal thresholds and unlock thresholds are original and tuned by play and AI simulation.
* Levels are composed from original architectural segments; no layout of the original is known
  to us or reproduced.

## 5. How to add reference material

Place screenshots / notes the user has the right to use in `references/` (ignored by the build).
`references/private/` is git-ignored for material that must not be committed.
