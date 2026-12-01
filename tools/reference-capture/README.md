# reference-capture

Screen-observation tools used to measure the original J2ME game's movement. They only
watch the emulator window and send key presses. They never open the game JAR.
Output frames go to `references/private/` (git-ignored). Never commit them.

## Setup (Windows)
* Java 17 (Temurin), FreeJ2ME-Plus 1.53 (`freej2me_plus.jar`), Python 3 with
  `mss numpy opencv-python pillow`.
* Start: `java -jar freej2me_plus.jar file:///C:/path/game.jar`, then `python fitwin.py 2`
  resizes the window so the 240×320 display is shown at exactly 2×. The scripts read it
  back at 1:1.
* FreeJ2ME-Plus default keys: arrows, NumPad 0–9, Enter = fire, Q/W = left/right soft,
  E = *, R = #.
* The scripts make the emulator window topmost and refuse to send keys if it loses focus.
  Don't use the PC while a batch runs.

## Scripts
| file | what it does |
|---|---|
| `winutil.py` | find the window, grab the client area, locate the phone display, SendInput keys |
| `shot.py` | one screenshot (optionally after key taps), used for menus |
| `capture.py` | fixed-rate capture (default 60 Hz) + key script on one clock → `f_*.png`, `frames.csv` (changed / hint flags), `keys.csv`, `meta.json`; auto-confirms tutorial hints |
| `scen.py` | builds a scenario: pause → Try again → confirm → wait for the tutorial bubbles → Ok at t=0, keys as `key@t[:hold]` |
| `batch.py` | runs a plan (`plans/*.json`) with repeats and press-time sweeps, tracks every clip, stops at the first failure |
| `track.py` | runner tracking by exact pixel-art palette + camera motion by masked template matching → `track.csv` (screen and world coords); `--overlay N` draws check boxes |
| `analyze.py` | per-clip summaries; `sheet` makes ×2 contact sheets with frame #, run time and key-press markers |
| `explore.py` | low-rate exploration recording that auto-confirms bubbles |
| `montage.py` | grid of screenshots |

The palette for `track.py` is learned from a few frames with
`python track.py build-palette OUT.npy frame.png x0 y0 x1 y1 ...`. It holds colours inside
the runner box that never appear outside it.

## Notes learned the hard way
* In the game the **left soft key pauses**, and the pause/options menus contain "Reset high
  scores" and "Exit". Never press keys blind: `scen.py` checks that the pause screen is
  really shown before navigating.
* Tutorial bubbles don't freeze the game. The capture presses Ok after 0.4 s and flags
  those frames (`hint=1`). The tracker masks the bubble area for camera estimation.
* The game advances every 33 ms in the emulator. 60 Hz capture gives ~2 samples per game frame.
