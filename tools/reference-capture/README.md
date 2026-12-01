# reference-capture

Observation-only tools used to measure the original J2ME game's movement. They run the game
in an emulator, send key presses and read the rendered frames. They never open, unpack or
decompile the game JAR. Output frames go to `references/private/` (git-ignored). Never
commit them.

## Recommended: headless mode (the PC stays usable)

`lrdriver.py` starts **FreeJ2ME-Plus's libretro build** (`freej2me_plus-lr.jar`) as a
background Java process. It talks to it over stdin/stdout with the same pipe protocol the
libretro core uses (key down/up in, RGB frames out; see FreeJ2ME-Plus `Libretro.java`, GPL).
No window, no focus, no screen grabbing, sound off.

* Saves are kept in a separate copy, `tools-bin/freej2me-lr-work`.
* Settings are sent after the first screen is up: sending them during boot stalls the MIDlet.
  With sound off before the start, `prepareMediaEngine()` crashes.
* Java runs with `-Dfile.encoding=ISO_8859_1`, so the emulator doesn't ask for a restart.

```powershell
python session.py plans/session_a.json --headless --reps 3
```

`session.py --headless` does the rest:
1. Boots the game and walks the menus to **Mill Brook / Warm-up 2**, recognising every menu
   screen against reference frames in `references/private/templates/menus_headless/`.
2. Confirms the tutorial bubbles.
3. Learns the two corridor walls from the runner's automatic turns.
4. Fires one trial per crossing of the corridor when its condition holds:
   * `"when": "flat"`: full speed, ≥150 px from the next wall;
   * `"when": "wall", "d": N`: N px before the next wall.
   Keys use `fwd`/`back` relative to the facing.
5. Saves 0.6 s before to `dur` after the trigger, then tracks the clip.
6. Recovers safely. If the runner leaves the corridor, stays idle for 6 s (e.g. hanging on a
   ledge), or the walls jump around (camera drift / wrong corridor), it restarts the mission
   through a verified Pause → Try again → Yes. If the pause screen shows up unexpectedly, it
   stops. Clips that already exist are skipped.

## Windowed mode (older, needs the PC)

* `java -jar freej2me_plus.jar file:///C:/path/game.jar`, then `python fitwin.py 2` (display
  at exactly 2×).
* `capture.py`, `scen.py` and `batch.py` drive the window with SendInput and screen grabs.
  The window must stay topmost and focused, so don't use the PC meanwhile.

## Scripts
| file | what it does |
|---|---|
| `lrdriver.py` | headless FreeJ2ME-Plus driver (pipe protocol) |
| `session.py` | continuous, state-triggered trick capture in a level loop (headless or windowed) |
| `track.py` | runner tracking by exact pixel-art palette + camera motion by masked template matching (foreground band, velocity-constrained) → `track.csv` (screen and world coords) |
| `trick_report.py` | per-trial numbers: take-off, apex, landing, air distance, sprite height, progress after landing, HUD change |
| `analyze.py` | per-clip helpers; `sheet` = ×2 contact sheet with frame #, time and key-press markers (`--t t0 t1`) |
| `make_sheets.py` | builds the 25 reference contact sheets |
| `capture.py`, `scen.py`, `batch.py`, `winutil.py`, `shot.py`, `fitwin.py`, `explore.py`, `montage.py` | windowed capture, menus, screenshots |
| `plans/` | trial plans (`session_*.json` headless, `w1.json`/`w2.json` windowed) |

## Notes learned the hard way
* The **left soft key pauses** the game, and the pause/options menus contain "Reset high
  scores" and "Exit". Never press keys blind.
* Tutorial bubbles don't freeze the game. They are confirmed after 0.4 s (retried if the
  press is lost) and flagged in `frames.csv` (`hint=1`).
* The corridor fence is a repeating pattern, and distant layers scroll slower (parallax).
  Camera matching therefore uses only a band around the runner and searches near the last
  camera velocity. Without that, turns were mis-tracked.
* World x can still drift over long sessions, so distance-to-wall triggers (`d`) are good to
  ~±20 px. Use in-clip timing (key → wall contact) for windows.
* The game advances every 33 ms. Capture runs at ~48–60 Hz.

## Visual pass (graphics, HUD, menus, animations)

Results: `references/visual.json`, `references/VISUAL_FINDINGS.md`. Frames and sheets go only to
`references/private/visual/` and `references/private/visual-pack.zip`.

```powershell
python lrserver.py                       # headless emulator + command socket (127.0.0.1:47011)
python lrc.py "tap lsoft ; sleep 1 ; shot ../../references/private/visual/menus/x.png"
python lrc.py "nav mission_w1 ; autook 1 ; rec ../../references/private/visual/clips/w1 45"
python anims.py                          # per-animation numbers over 3 repeats + x3 contact sheets
python build_visual_json.py              # -> references/visual.json
node remake_shots.mjs "http://localhost:5173/?mission=rooftops_2&autostart&demo" ../../references/private/visual/remake/demo 30 250
python compare_sheets.py                 # original | remake at the same pixel scale
python pack_extras.py                    # HUD close-ups, background layer mark-up
```

| file | what it does |
|---|---|
| `lrserver.py` / `lrc.py` | interactive headless emulator: key taps, screenshots, timed recordings with key scripts, ring-buffer dump, menu navigation, auto-confirm of tutorial "Ok" bubbles |
| `segments.py` | splits a clip into identical-frame states (menu transitions, blink periods, HUD changes) |
| `poses.py` | per-tick runner numbers from material colours: bbox, bottom-centre, body angle (pants -> hair, unwrapped), image hash for hold detection |
| `anim_sheet.py` | x3 contact sheet, one tile per pose change, with tick, time, on-screen duration, bbox, body angle and key marks |
| `anims.py` | batch over all gameplay animations x 3 repeats -> `private/visual/anims.json` + sheets |
| `runperiod.py` | run-cycle period from runner-only crops |
| `period.py`, `spritecat.py` | loop period / unique images on a flat background (Moves pages) |
| `popups.py` | score pop-up position and life time |
| `parallax.py`, `parallax2.py` | per-band horizontal shift vs the foreground (`parallax2` uses sky-coloured pixels only) |
| `tiles.py` | labelled image grids (nearest-neighbour) |
| `remake_shots.mjs` | remake canvas screenshots 1:1 through Playwright + system Edge (no browser download) |
| `compare_sheets.py` | original vs remake (`dex.png`) side by side at the same scale |
| `build_visual_json.py`, `pack_extras.py` | writes `visual.json`; HUD close-ups and background mark-up |

Notes:
* The runner is a cut-out animation that changes on almost every tick. Compare runner images by
  their own pixels only (`poses.py` hashes the masked crop), because camera scrolling also
  changes frames.
* In menus the game renders at the emulator's 60 Hz and interpolates by wall clock, so Moves-page
  timings are loop lengths, not tick counts.
* `autook 1` also confirms the coach's finish bubble; switch it off before a finish you want to film.
