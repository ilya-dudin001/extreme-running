# How the original looks and animates: visual findings

Playman Extreme Running (J2ME, 2007), Nokia 6233 build, 240×320, run in FreeJ2ME-Plus headless.
Everything here comes from rendered frames: no decompilation, no extracted resources.

* Numbers: `visual.json`. Movement and timing windows: `FINDINGS.md`, `measurements.json`.
* Tools: `tools/reference-capture/README.md` (section "Visual pass").
* Frames, contact sheets, comparison sheets and colour samples are private: `references/private/visual-pack.zip`.

Conventions:
* Screen pixels are 1:1, with y pointing down. One game tick is 33 ms.
* Angles follow `tools/asset-generation/characters.py`:
  * limb 0° points straight down, and a positive angle swings it forward;
  * for knees and elbows the number is flexion (0 = straight);
  * torso + means leaning forward;
  * body rotation + is forward.
* Angles were read from ×3 sheets and are good to about ±10°.
* Scale to the remake: its runner is 37 px against 55 px here, so multiply by **0.673**.

## 1. Style in one paragraph

The look is overcast, hazy and desaturated around a bright, saturated hero.
* The sky is one flat pale grey-blue (#d3dde1): no gradient, sun or clouds.
* Two background layers are almost the sky colour, low-contrast silhouettes.
* The foreground has strong values: dark charcoal roof copings, red-brown brick, taupe plaster and green fence walls.
* The runner is the most saturated thing on screen: orange hair, red top, red sneakers.
* Pixel art is crisp: no anti-aliasing on the scene or the runner, and no outline around the body.
* The UI is the opposite of the scene: hand-drawn comic lettering with thick black outlines, laid straight over the picture with no panels.
* Menus are flat loud orange (#ff410e) with white bold text.

## 2. The runner

### Rendering model: cut-out, not a flipbook
* The runner is a **part-based (cut-out) sprite**: head, torso and limb pieces are placed every frame and the poses are interpolated.
* In play the image changes on almost every game tick:
  * the run shows 21–24 different images per 0.71 s cycle;
  * no image repeats exactly over 1.6 s.
* On the Moves help pages (rendered at the emulator's 60 Hz) every rendered frame is new.
* So "frame count" in the classic sense does not exist. For the remake the right model is skeletal keyframes, sampled every tick (30 Hz) or faster, with a few deliberate **holds**:

| held pose | how long it stays as one identical image |
|---|---|
| jump / fall tuck | 0.5 s (jump), 0.9 s (long drop) |
| hands on the wall before an auto turn | 0.23–0.25 s |
| front-facing landing after a wall flip | 0.27–0.30 s |
| ledge climb start | 0.10–0.15 s (two holds) |
| soft landing crouch | ~0.1 s |
| landing crouch after a front flip | ~7 ticks |
| ledge hang | static until a key |
| idle before a race | static |

* The ladder climb is the one true loop: the same image comes back exactly every 1.4 s (42 ticks).
* **Front-view images exist** and are used where the runner reverses or rests:
  * idle;
  * run start;
  * wall auto turn (4–6 ticks facing the camera);
  * wall-flip landing;
  * pole spin.
* The remake currently turns only in profile.
* Facing left is a plain horizontal mirror.

### Proportions (standing ≈ 55 px)
* Height: 51–57 px running, 52 px standing front-on.
* Head: 17–18 px tall and 15–16 px wide, **about 1/3 of the height**. Big curly hair adds ~3 px.
* Torso: 11–15 px. Legs (waist to sole): 26–30 px, about half the height.
* Arms: upper arm ~8 px, forearm with fist ~9 px. The fists are oversized (~5×5 px).
* Sneakers are 9–10 px long and 4 px high.
* Overall a chunky cartoon teen; heavy head, big hands and feet.

### Colour and lighting (for "feel", not 1:1)
* **No outline around the body.** The only black is a 1 px outline on the sneakers and the black wrist bands (35–60 near-black px per sprite).
* Each material has 3–5 tones, lit from the upper front:
  * hair: #f79200 → #911f00;
  * skin: #fff3bd → #7b2c00;
  * tank top: #ef0000 → #631408;
  * grey-blue cargo pants: #848ea5 → #42494a;
  * red sneakers with white soles.
* Highlights sit on the hair top, face, shoulders and shin fronts.
* Near and far limbs share the same colours. The far arm and leg are simply drawn behind the torso.

### Animations: timings, holds, key poses
Every gameplay animation below was measured in 3 repeats; `visual.json → animations.*.measured` holds the per-repeat numbers. Moves-page demos loop 2–5 times in the capture.

| animation | duration / loop | structure, holds | bbox (w×h) |
|---|---|---|---|
| run | **0.71 s per cycle (2 steps)**, 21 poses | new pose every tick, no holds; body tilt only 0–5° | 22–37 × 51–57 |
| run start | ~0.4 s | front idle → profile in 2–3 ticks, short strides, no crouch | 52–57 h |
| jump | 1.23 s | push 5 t → rise 10 t → tuck 5 t → **tuck held 15 t** → straight into the run (no landing crouch) | 41–59 h |
| fall from an edge | whole fall | 3-tick hop (one knee up), then the same tuck held (0.9 s) | 23×45 |
| hard landing | 0.52 s + 0.3 s get-up | hands-down crouch, dust puffs | min 28 h |
| soft landing (DOWN) | 0.33 s | crouch 42–46 h, ~0.1 s hold | |
| roll | 0.9 s (rotation 0.67–0.8 s, 17–24 ticks) | uneven 8–44°/tick, tight tuck | min 25 h |
| tiger vault | 1.37 s | slow dive 3–7°/tick for ~0.55 s, then handstand + roll 15–37°/tick | 55×30 in the dive |
| front flip | **360° in 15 ticks (0.5 s)** | ease-in-out, steps 12,10,9,10,34,24,17,36,16,55,24,23,33,9,15 (same in 3 reps) | tuck 26–35 px |
| back flip | ~0.92 s for ~−300° (fails on flat) | open layout, ~−10°/tick, then hard landing | |
| wall flip | 1.1–1.3 s per turn | slow backward layout, −5…−35°/tick, front-facing landing hold | |
| wall auto turn | 1.5 s | brake 0.45 s → hands on the wall (hold 0.23 s) → front view → run | 19–41 × 50–56 |
| ground turn | 0.65 s | low skid leaning back (−35…−40°) | min 34 h |
| ledge hang | static | see pose below | 26×47 |
| ledge climb | 1.3 s | 2 short holds, then a continuous pull and knee-up | 31–57 h |
| ladder | **1.4 s loop (42 ticks), exact repeat** | hand over hand, body ~20° off the wall | 26–41 × 47–57 |
| idle (front) | static; a 3-tick micro-move every ~2.2 s at the finish | hands on hips | 24×52 |
| monkey vault (demo) | 0.93 s loop | support phase ~0.27 s with knees between the arms | |
| dash vault (demo) | 1.02 s loop | seated feet-first slide | |
| spider vault (demo) | 1.15 s loop | inverted handstand, legs split | |
| pole slide / jump / spin (demo) | 1.28 / 1.15 / 1.78 s loops | hug loop of 4 images; layout swing; spin through a front view | |

### Key poses as a skeleton
Thigh and knee are given for the front leg (F) and back leg (B). For arms, "shoulder" is the upper-arm angle.

* **Run, contact**:
  * torso +5, head 0;
  * F thigh +35 / knee 15; B thigh −35 / knee 45 (heel already lifting);
  * near arm back −40 / elbow 90, far arm forward +40 / elbow 90.
* **Run, passing**:
  * torso +3;
  * support leg vertical (thigh 0 / knee 15);
  * swing leg thigh +10 / knee **115**: the heel kicks up towards the seat;
  * arms close to the body, elbows ~100.
* **Run, drive**:
  * torso +5;
  * F thigh +60 / knee 85 (knee high); B thigh −30 / knee 30 (push-off);
  * arms ±40, elbows 90.
* **Jump, take-off**:
  * torso +5;
  * F +20/40, B −25/20;
  * arms swung back (shoulders −30, elbows 60).
* **Jump, rise**:
  * torso **−10** (leaning back);
  * F thigh +80 / knee 100, B −20 / 60;
  * both fists in front of the face (shoulders +120, elbows 120).
* **Jump and fall tuck (held)**:
  * torso +12, head −5;
  * both thighs +85, knees 110: a compact squat in the air;
  * arms reaching forward over the knees (shoulders +70, elbows 30);
  * bbox 31×43.
* **Hard landing**:
  * torso **+78**, head −40 (looking up);
  * F thigh +100 / knee 140, B +40 / 90;
  * arms straight down, palms on the ground in front of the feet;
  * bbox 42×29.
* **Roll, tuck**:
  * torso ~90 relative to the hips, thighs +120 / knees 140;
  * hands on the shins, head leading;
  * smallest bbox ~36×28 (25 px high).
* **Tiger dive**:
  * body horizontal (rotation ~90), head up −60;
  * arms straight ahead (shoulders 170, elbows 0);
  * legs straight together behind (thighs −10, knees 5);
  * bbox 55×30.
* **Front flip**:
  * set: fists to the face (shoulders 150, elbows 60);
  * tuck: thighs +110, knees 140, arms round the shins, bbox 41×26;
  * open: legs straight down, arms up, bbox 22×64 for 2 ticks;
  * then a landing crouch (h 45) held ~7 ticks.
* **Back flip and wall flip**:
  * open layout, not tucked;
  * arms straight overhead, back arched;
  * one leg extended, the other bent.
* **Wall auto turn, contact**:
  * standing tall;
  * both arms straight forward (shoulders +90, elbows 10), palms flat on the wall.
* **Ledge hang**:
  * body vertical, chest at the wall;
  * arms straight up, fists resting **on top of the ledge surface**, ~3 px above the top line, overlapping the corner by 0–4 px;
  * top of the head level with the ledge top;
  * knees bent ~90°, soles against the wall.
* **Ladder**:
  * body hanging ~20° away from the wall;
  * one arm reaching up while the other pulls;
  * knees bent and alternately raised (one hand moves per 0.7 s).
* **Idle**:
  * front / three-quarter view, hands on the hips;
  * feet apart, smiling.

### Rotation summary
* **Front flip**: one turn in 15 ticks (0.5 s), slow-fast-slow. The tuck shrinks the runner to 40% of his height.
* **Roll**: one turn in ~20 ticks, uneven steps with no easing curve.
* **Tiger vault**: slow lean-in (~5°/tick for ~0.55 s), then a fast roll-out (15–37°/tick).
* **Back flip and wall flip**: slow and nearly uniform (~10–12°/tick), open body.

### Effects
* **Dust**: only on hard or bad landings. 2–4 pale grey-green puffs of ~5×4 px at the feet and hands, drifting back for ~10 ticks.
* Not present:
  * drop shadow;
  * flashes;
  * trails;
  * camera shake.
* **Flag pickup**: the flag vanishes, a few dark dots appear, the HUD flag icon turns red and a +100 pop-up shows.
* **Ambient**: pigeons sit on the roof copings and fly off with a 2-frame flap when the runner passes.

## 3. Environment

* **Parallax**, measured on 7 clips:

| layer | content | factor |
|---|---|---|
| sky | flat #d3dde1 | 0 |
| far skyline | pale block silhouettes (#c6cfd6 / #bdc3c6) | **0.125** horizontally, 0.12 vertically |
| mid city | paler blue-grey office blocks with window grids | **0.25** |
| foreground | the playfield | 1 |

  The background has no animation (no clouds, lights or traffic), except the pigeons.
* **Buildings** are flat facades built from a few materials:
  * red-brown brick (bricks ~6×3 px);
  * beige plaster with brick patches;
  * green fence walls with light posts every ~16 px.
* **Windows** are big, ~34×28 px, with a 3 px light frame and blue-grey glass. Facades read as repeating window bays ~40–48 px wide. Whether the facades are tiled could not be determined from frames.
* **Props**:
  * black spear railings (~22 px tall, a post every 8 px);
  * billboards (~70×40);
  * chimneys and tall brick columns with side rungs (the ladders);
  * vents and graffiti tags.
* **The gameplay language** is quiet and consistent:
  * every grabbable or climbable top has a **dark charcoal coping band (~8 px) with a 1–2 px light-grey top line**;
  * nothing glows, and there are no "climbable" stripes or icons;
  * Warm-up 2 places white arrows with black outlines (~12×14 px) on the route to show which key to press;
  * an active flag is red and waving (~16×14 px); a later flag is grey; a small red triangle at the screen edge points to the next flag.
* **Palette**:
  * the play area uses ~100–360 colours per frame;
  * the HUD adds anti-aliased greys, for 400–670 colours in total;
  * each material has 3–5 tones;
  * depth comes from value: a dark, saturated foreground against a very pale background;
  * only overcast daylight was available (Mill Brook).
* **Camera**:
  * the runner sits at screen x 59 facing right (177.5 facing left), which is **25% of the width**;
  * his feet are at 62–70% of the height;
  * after a turn the camera pans to the mirrored position in 1.5–2 s;
  * vertical follow is eased with a ~30 px dead zone and lags in long falls;
  * there is no shake.

## 4. HUD

Original screen: 240×320. There are no panels or boxes anywhere: everything is outlined text over the scene.

* **Score**:
  * top right, right edge x 234, y 8–22;
  * digits ~10 px tall, white, hand-drawn "comic" style, proportional, with a 1–2 px black outline.
* **FLOW bar**:
  * the word itself is the bar, at x 178–234, y 27–46;
  * chunky condensed letters F L O W in light grey #bcbcbc with a black outline and a dark lower edge, followed by "x1";
  * **yellow (#ffff00) fills it from the left edge of the F, column by column, in proportion to points**: ~0.075 px per point, so 20 points give 1–2 columns, 100 points the whole F, 260 points F and L;
  * it is not filled letter by letter, and not from the bottom;
  * it empties on a stumble or a bad landing;
  * the multiplier step (x2) was not reached; by extrapolation it needs ~500+ points.
* **Warm-up**: a small flag icon at the top left (x 4–13, y 30–38), grey outline, red once taken.
* **Sprint and Flag Hunt**:
  * timer "m:ss.cc" at the top left (x 4–72, y 8–22), same comic digits;
  * under it a row of 5 flag icons (7 px each, 8 px pitch, y 34–40), grey until collected, then red;
  * a red triangle at the screen edge points to the next flag.
* **Pop-ups**:
  * **points only** (20, 88, 100, 112…), in the same white outlined digits;
  * no trick names, no "combo", no mistake texts;
  * a pop-up appears above the runner, 20 px low, and rises 20 px in 3–4 ticks;
  * then it **stays put until the next pop-up**;
  * when a new one arrives, the old one moves up 24 px and disappears within ~0.25 s;
  * at most 2 are visible; the last one stays (>4 s observed).
* **Tutorial and coach bubbles**:
  * a light warm-grey box with a 1 px dark border across the top (x 4–236, y 4–~62);
  * dark grey bold text, with key words (UP, DOWN, LANDING…) in red;
  * coach bubbles have a tail pointing to the speaker;
  * "Ok" appears on the left soft key; the game keeps running underneath.
* **Start**:
  * there is **no countdown**;
  * after the briefing bubble the camera flies over the route in a loop, showing the flags;
  * any key starts the race and the timer at once.
* **Finish (warm-up)**:
  * the runner stops next to the coach in the front idle pose and the HUD disappears;
  * the camera slides so both stand in the lower-left third;
  * a coach bubble appears; Ok goes back to mission select.
  * Warm-ups have no results screen.
* **Failure**: no text at all. A failure shows only as the stumble animation plus the empty FLOW bar.

## 5. Menus

* **General**:
  * 240×320, flat colours, white bold sans with a 1 px dark outline;
  * soft-key labels sit bottom-left and bottom-right;
  * **no transitions**: screens switch instantly.
  * The only motion:
    * the intro;
    * left/right arrows blinking with a ~0.32 s period;
    * the mission description ticker (63 px/s, right to left);
    * a newly completed mission icon hopping 1–2 px.
* **Main menu**:
  * background #ff410e;
  * the "EXTREME / RUNNING" logo runs vertically down the left edge (white on a torn black label), with "playman" in script at the top;
  * a darker orange-red city silhouette (#a52c10) sits at the bottom right;
  * 7 items, centred, 18 px pitch;
  * the selection is a **full-width dark bar (#2a1815), 20 px high, with orange-red text**.
* **Sub-screens**:
  * warm grey background (#b8aaa3);
  * a 20 px orange title bar with dark-red text, then a second 20 px bar (dark or brown-grey) with blinking arrows.
* **Screens seen**:
  * Loading, then "Enable sounds?", then the intro (~13.4 s, skippable), then the main menu.
  * The intro sequence:
    * "realArcade presents";
    * "Mr.Goodliving";
    * the words fly in;
    * a white flash fades back to orange with two character heads;
    * the logo holds ~5 s;
    * everything flies out in ~0.3 s.
  * Select Character: big head portraits, the second character locked.
  * Select Level: a polaroid photo carousel and a row of mission icons.
  * Select Mission:
    * icons: books = warm-ups, stopwatch = sprint, flag = flag hunt, star = Score FLOW;
    * hi-score and record with the rival's portrait;
    * a scrolling description ticker.
  * Pause: Resume game / Try again / Options / Give up; "Give up?" confirmation.
  * Options: a Sound bar, Reset high scores, Reset game.
  * Moves: 20 pages, each with a looping animated demo of the move on a flat background.
  * Prize (locked); Multiplayer (hot-seat list of players 2–8); Help (General / Game modes / Controls); About (scrolling credits).

## 6. Differences from the remake, most noticeable first

Remake numbers come from:
* `tools/asset-generation/characters.py`;
* `public/assets/characters/dex.json`;
* `src/scenes/HudScene.ts`, `src/gameplay/fx/Popups.ts`;
* `src/gameplay/camera/CameraRig.ts`, `src/rendering/LevelRenderer.ts`;
* screenshots of `?mission=rooftops_2&autostart&demo`.

Scale: remake px = original px × 0.673.

| # | element | original | remake now | what to change |
|---|---|---|---|---|
| 1 | Sky and overall palette | one flat #d3dde1, no sun or clouds; background layers almost sky-coloured | saturated blue gradient (#9bd2eb → #d5edf5) with a sun and clouds | flat pale grey-blue sky, drop sun and clouds, push both far layers to within ~10–20 levels of the sky value |
| 2 | Runner outline | **none on the body**; black only on the sneakers and wrist bands | full 1 px #202024 outline (`outline(img, OUTLINE)`) | remove the body outline; keep a dark 1 px edge only on the shoes |
| 3 | HUD framing | no panels; outlined comic text straight on the scene | dark rounded panels top-left and top-right, objectives line, "COMBO n" | remove the panels; white digits with a 2 px black outline; drop the combo and objective lines from the play HUD |
| 4 | FLOW meter | the word **FLOW** is the bar; yellow fills it left → right by pixel columns (~0.075 px per point at x1) | separate 80×6 bar plus an "X3" label | draw "FLOW xN" as outlined block letters (~57×20 px orig → ~38×13 at 0.673) and fill the letters with yellow from the left |
| 5 | Score pop-ups | points only, white outlined digits; rise 20 px in ~0.1 s, then stay until the next one; max 2 | trick name + points in yellow, world-space, drift −18 px/s, fade 0.8–1.2 s; big cyan "FLOW x3" | show only "+N" digits, quick rise then hold, replace on the next event; drop trick names and the "FLOW xN" banner |
| 6 | Head size | head 17–18 px of 55 (**32%**), big curly hair | HEAD_R 4.3 → ~9–10 px of 37 (26%) | HEAD_R ≈ 5.5–6 (head ≈ 12 px at 37 px), more hair volume |
| 7 | Start of a race | no countdown; a looping route flyover, the race starts on any key | big "ВПЕРЁД!" / countdown | replace the countdown with a flyover over the flags, start on a key press |
| 8 | Run cycle | **0.71 s per cycle**, a new pose every 33 ms (21 poses), torso 0–5°, swing knee up to ~115° (heel to the seat), elbows ~90° | 16 frames × 42 ms = 0.67 s, torso 13°, max knee 98° | keep ~0.7 s; generate 21 poses (or render at 30 Hz); torso 3–5°; swing knee 110–120°; tighter elbow bend |
| 9 | Jump fall pose | one compact tuck (thighs ~85°, knees ~110°, arms forward) **held as a single image for 0.5 s**; touchdown goes straight into the run | `fall` loops 6 frames at 5 fps; `land_soft` 8 frames after every jump | make `fall` a single held pose; skip the landing crouch after a normal jump (keep it for DOWN landings: 0.33 s, ~0.1 s hold) |
| 10 | Front flip | 360° in **15 ticks = 0.5 s**, slow-fast-slow, tuck 40% of height; then a 2-tick stretch and a 7-tick crouch | 18 frames @ 20 fps = 0.9 s | 15 frames at 30 fps (or 0.5 s); add the stretch and the landing crouch |
| 11 | Turns | auto turn at a wall: hands on the wall, held 0.23 s, then **4–6 ticks facing the camera**; total 1.5 s | profile-only `wall_contact` + `turn` (10 @ 16 fps) | add 2–3 front-view poses to the turn; hold the wall contact ~7 ticks |
| 12 | Idle and finish | front view, hands on hips, static, a micro-move every ~2.2 s | side view, 8 frames @ 6 fps breathing | front-facing idle, static, a tiny blink or breath every ~2 s |
| 13 | Ladder / wall climb | 1.4 s loop (42 ticks), hand over hand, body ~20° off the wall | `wall_climb` 10 frames @ 16 fps = 0.63 s | slow the loop to ~1.4 s, one hand per 0.7 s; lean the body back ~20° |
| 14 | Camera x | runner at 25% of the width (61 px behind the centre of 240) | look-ahead up to 72 px of 480 → runner at 35% | lookAhead ≈ 120 px at 480 wide |
| 15 | Mid parallax | 0.25 | 0.30 (`LevelRenderer.update`) | 0.25 |
| 16 | Far parallax, vertical | 0.12 (same as horizontal) | x 0.12 (matches), y 0.06 | y 0.12 |
| 17 | Hard landing | hands-down crouch (torso +78°) 0.52 s with 2–4 dust puffs ~10 ticks, then a 0.3 s push-up | `land_hard` 8 @ 12 fps + `get_up` 10 @ 12 fps (1.5 s total) | shorten to ~0.8 s total; dust on hard landings only |
| 18 | Roll | 0.9 s total, rotation 17–24 ticks with uneven 8–44°/tick steps; tuck down to 25 px (45%) | 17 frames @ 24 fps = 0.71 s, eased | fine; make the tuck tighter (h ≈ 17 px at the remake scale) |
| 19 | Tiger vault | slow superman dive (~0.55 s at 3–7°/tick), then a fast handstand roll (15–37°/tick); 1.37 s | `tiger_start` + `tiger_dive` + `dive_roll` ≈ 1.45 s | close; keep the dive flatter and slower, the roll faster |
| 20 | Ledge hang | static image; fists on top of the ledge, ~3 px above the top line; head at the ledge top; knees 90° against the wall | `ledge_hang` 6 frames @ 5 fps sway | make it static; pin the fists ~2 px (remake scale) above the corner |
| 21 | Menus | flat #ff410e, full-width dark selection bar 20 px (#2a1815) with orange text, 18 px pitch, vertical logo on the left, no transitions | dusk city backdrop with the "URBAN FLOW" title | if aiming for the feel: flat colour, a full-width selection bar, instant switches |
| 22 | Flags HUD | a row of 5 small flag icons under the timer (grey → red) and a red edge pointer | text "flags a/b" | icon row plus an edge pointer |
| 23 | Effects | no shadow, no shake, no flashes; dust only on hard landings | puffs and sparkles in several places | keep effects minimal |

Proportions at the remake's scale (×0.673):
* height 37;
* head ≈ 12;
* torso ≈ 8–10;
* legs ≈ 18–20;
* upper arm ≈ 5.5, forearm with fist ≈ 6;
* fists ≈ 3–4 px;
* sneakers ≈ 6–7 px long.

## 7. What could not be captured (honest list)

* **Rails, stairs, poles, monkey, dash and spider vaults in gameplay.** Without input the Sprint level loops in a corridor, and playing deep into it was out of scope. These moves are described **only from the Moves help-page demos**. Those demos are the game's own animations, but they show no obstacle or pole, and they play at the menu's 60 Hz render rate.
* **The results screen of Sprint and Flag Hunt.** Not reached, because those missions were not completed. Warm-ups have no results screen.
* **FLOW multiplier above x1** and its change animation. Not reached.
* **Stumbling on obstacles.** No obstacles were reached; the hard or bad landing is the only stumble seen.
* **Night or evening themes, other levels.** Only Mill Brook is unlocked.
* **Exact pivot of each body piece.** Cut-out pieces cannot be separated reliably from screen pixels, so the numbers are the bbox, the bottom-centre and an automatic body angle (pants → hair).
* **Key-pose angles** were read by eye from ×3 sheets (±10°). Timings, bboxes and rotation steps are automatic and repeat across 3 runs.
* **Run start** comes from one clean clip; the Warm-up starts are under a tutorial bubble. The speed curve is in `measurements.json` (3 runs).

## 8. Private pack contents (`references/private/visual-pack.zip`)

* `sheets/`:
  * one contact sheet per gameplay animation: ×3 nearest, one tile per pose change, with tick number, time, how long the image stayed and the bbox;
  * `moves_*`: the Moves-page demo loops.
* `compare/`:
  * `anim_*.png`: original runner tiles against the remake's `dex.png` rows at the same ×4 scale;
  * `screen_*.png`: full screens at the same ×2 scale.
* `menus/`: every menu screen, the pause and options screens, briefing, finish and progress icons.
* `hud/` and `background/`:
  * HUD close-ups (FLOW fill steps, pop-ups);
  * background frames with the parallax bands marked.
