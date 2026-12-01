"""Builds references/visual.json from the per-repeat numbers in
references/private/visual/anims.json (anims.py) plus the hand-read values below.

usage: python build_visual_json.py
Only numbers and descriptions go into visual.json; no pixels.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
anims_meas = json.load(open(os.path.join(ROOT, "references", "private", "visual", "anims.json")))


def reps(name):
    v = anims_meas[name]
    out = {}
    for c, r in v["reps"].items():
        if r:
            out[c] = {k: r[k] for k in ("pose_changes", "span_ms", "mean_ms_per_pose", "holds_ge_60ms",
                                         "bbox_w", "bbox_h", "body_deg", "rotation_total_deg")}
    return {"window_s": v["window_s"], "reps": out}


A = {}


def add(name, **kw):
    A[name] = kw


add("run", source="w2_baseline_r1..r3 (gameplay) + Moves page 1", loop=True,
    cycle_ms=710, cycle_ticks=21.3, steps_per_cycle=2,
    pose_update="every game tick (33 ms); cut-out animation interpolated per tick; poses never repeat exactly because the cycle is not a whole number of ticks",
    unique_poses_per_cycle=21, holds=None, bbox_w=[22, 37], bbox_h=[51, 57], body_tilt_deg=[0, 5],
    stride_px_per_cycle=64, vertical_bob_px=2,
    key_poses=[
        dict(name="contact (wide stride)", torso=5, head=0, near_thigh=35, near_knee=15, far_thigh=-35, far_knee=45,
             near_shoulder=-40, near_elbow=90, far_shoulder=40, far_elbow=90, bbox=[36, 53]),
        dict(name="passing", torso=3, head=0, support_thigh=0, support_knee=15, swing_thigh=10, swing_knee=115,
             arms="both close to the body, elbows ~100, fists at hip and chest height", bbox=[22, 57]),
        dict(name="drive (knee high)", torso=5, front_thigh=60, front_knee=85, back_thigh=-30, back_knee=30,
             front_arm_shoulder=-35, back_arm_shoulder=45, elbows=90, bbox=[30, 55])],
    measured=reps("run_cycle"))
add("run_start", source="sprint_go3 (key at t=0); speed curve from FINDINGS run_start_r1 + w2_baseline_r1..r3", loop=False,
    duration_ms=400,
    description="from the front-facing idle stance: 2-3 ticks turning to profile (no crouch, no lean), then 4-6 ticks of short strides; regular run cycle from ~0.4 s; full speed after 0.6 s (measurements.json run.accel)",
    bbox_h=[52, 57], measured=None,
    why_partial="one clean start clip (Sprint); the Warm-up starts are under a tutorial bubble")
add("idle_front", source="finish_idle, sprint_idle (Mill Brook start and finish)", loop=True,
    description="front/3-4 view, hands on hips, feet apart, smiling; fully static before a race (5 s, 1 image); at the finish a 3-tick micro-move (breath/blink) every ~2.2 s",
    period_ms=2200, bbox=[24, 52],
    measured=dict(sprint_idle_image_changes_in_5s=0, finish_idle_changes_ms=[14, 347, 2614, 2898, 2981, 4814]))
add("jump", source="jump_running_r1..r3", loop=False, total_ms=1230, takeoff_after_key_ms=180,
    phases=[dict(name="take-off push", ms=[30, 200], ticks=5),
            dict(name="rise: knee up, fists to the face", ms=[200, 550], ticks=10),
            dict(name="tuck in", ms=[550, 716], ticks=5),
            dict(name="float/fall tuck HELD as one identical image", ms=[716, 1230], ticks=15),
            dict(name="touchdown straight into the run", ms=[1233, 1300], ticks=2, note="no landing crouch after a normal jump")],
    key_poses=[
        dict(name="take-off", torso=5, front_thigh=20, front_knee=40, back_thigh=-25, back_knee=20, shoulders=-30, elbows=60, bbox=[37, 52]),
        dict(name="rise", torso=-10, head=0, front_thigh=80, front_knee=100, back_thigh=-20, back_knee=60, shoulders=120, elbows=120,
             note="both fists in front of the face", bbox=[30, 59]),
        dict(name="fall tuck (held 0.5 s)", torso=12, head=-5, thighs=85, knees=110, shoulders=70, elbows=30,
             note="compact squat in the air, arms reaching forward over the knees", bbox=[31, 43])],
    measured=reps("jump"))
add("edge_hop_and_fall", source="w2_baseline_r1..r3 3.85-5.3 s", loop=False,
    description="automatic hop at a roof edge: 3 ticks with one knee raised (thigh ~70, knee ~100) and the other leg trailing, then the jump's fall-tuck pose held for the whole fall (0.9 s, 27 ticks, bbox 23x45); in the last ~0.25 s the arms reach further forward (bbox width 23 -> 31)",
    fall_pose_held_ms=900, measured=reps("edge_hop_drop_hard_landing"))
add("hard_landing", source="w2_baseline_r1..r3 5.25-5.9 s; also every failed flip", loop=False,
    duration_ms=520, getup_ms=300,
    key_poses=[dict(name="hands down", torso=78, head=-40, front_thigh=100, front_knee=140, back_thigh=40, back_knee=90, shoulders=10, elbows=0,
                    note="deep crouch, both palms on the ground in front of the feet", bbox=[42, 29]),
               dict(name="push up", torso=60, head=-25, front_thigh=60, front_knee=70, back_thigh=-30, back_knee=40,
                    note="near arm swinging forward", bbox=[50, 35])],
    effects="dust: 2-4 pale grey-green puffs (~5x4 px) at the feet and hands, drifting backwards, visible ~0.35 s (10 ticks)",
    measured=reps("edge_hop_drop_hard_landing"))
add("soft_landing", source="w2_land_down_t04601 / t04668 / t04735 (DOWN before touchdown)", loop=False, duration_ms=330,
    description="touchdown into a crouch (bbox h 42-46, torso +20, knees 90-110, arms forward), 3-tick hold (~100 ms), rises into the run in ~6 ticks",
    measured=reps("drop_soft_landing"))
add("landing_roll", source="jump_land_down_r1..r3", loop=False, duration_ms=500,
    description="after a jump with DOWN: crouch at touchdown with a 2-3 tick hold (~80 ms), then rise", measured=reps("jump_landing_roll"))
add("roll", source="roll_r1..r3", loop=False, start_after_key_ms=55, rotation_ms=[670, 800], rotation_ticks=[17, 24], total_ms=900,
    rotation_deg_per_tick_r1=[14, 9, 28, 14, 8, 27, 19, 10, 25, 17, 15, 10, 25, 44, 21, 9, 10, 14, 7],
    rotation_note="uneven (8-44 deg per tick), not eased; same step pattern in all 3 repeats",
    min_bbox_h=25, tuck="full: knees to chest, hands on the shins, head leads; bbox ~36x28 at its smallest",
    key_poses=[dict(name="dive in", torso=35, head=-20, thighs=40, knees=60, shoulders=60, elbows=20, bbox=[38, 48]),
               dict(name="tuck (rotating)", torso=90, thighs=120, knees=140, shoulders=60, elbows=90, bbox=[30, 28]),
               dict(name="come-out crouch", torso=25, thighs=80, knees=110, shoulders=30, elbows=60, bbox=[28, 42])],
    measured=reps("roll"))
add("tiger_vault", source="tiger_vault_r1..r3", loop=False, total_ms=1370,
    phases=[dict(name="reach: arms forward, body leans", ms=[166, 340], deg_per_tick=[5, 10]),
            dict(name="superman dive: body horizontal, arms straight ahead, legs straight together behind", ms=[340, 880], deg_per_tick=[3, 7]),
            dict(name="hands touch down -> inverted handstand", ms=[880, 1030], deg_per_tick=[15, 23]),
            dict(name="forward roll out", ms=[1030, 1370], deg_per_tick=[9, 37])],
    key_poses=[dict(name="dive", torso=90, head=-60, thighs=-10, knees=5, shoulders=170, elbows=0, bbox=[55, 30]),
               dict(name="hands down, inverted", torso=170, thighs=20, knees=60, shoulders=180, elbows=10, bbox=[33, 55])],
    measured=reps("tiger_vault"))
add("front_flip", source="front_flip_dt201_r1, dt134_r1, dt268_r1 (identical step sequence)", loop=False,
    rotation_ms=500, rotation_ticks=15, deg_per_tick_sequence=[12, 10, 9, 10, 34, 24, 17, 36, 16, 55, 24, 23, 33, 9, 15],
    profile="slow start (~10 deg/tick for 4 ticks), fast middle (17-55, mean ~29), slow end (9-15)",
    tuck="tight: bbox 26-35 px (min h 22 px = 40% of the standing height); thighs ~110, knees ~140, arms wrapped round the shins",
    after="opens to a stretched pose (bbox h 64: legs straight down, arms up) for 2 ticks, then a landing crouch held ~7 ticks (h 45), then run",
    key_poses=[dict(name="set (fists to the face)", torso=0, thighs=10, knees=30, shoulders=150, elbows=60, bbox=[24, 56]),
               dict(name="tuck", torso=45, thighs=110, knees=140, shoulders=60, elbows=100, bbox=[41, 26]),
               dict(name="open / land", torso=5, thighs=10, knees=10, shoulders=170, elbows=20, bbox=[22, 64])],
    measured=reps("front_flip"))
add("back_flip", source="back_flip_r1..r3 (fails on flat ground, as the game warns)", loop=False,
    rotation_ms=920, rotation_ticks=27, deg_per_tick="about -10 (range -6..-27), roughly uniform", reached_deg=-300,
    layout="open, not tucked: arms straight overhead, back arched, one leg extended, the other bent", bbox_min_h=26,
    result="lands on hands/head -> hard landing with dust", measured=reps("back_flip"))
add("double_front_flip", source="double_front_flip_r1..r3", loop=False,
    description="first rotation identical to front_flip; the second does not complete on flat ground (total ~420 deg) -> hard landing",
    measured=reps("double_front_flip"))
add("late_front_flip", source="front_flip_dt402 / dt469 / dt536", loop=False,
    description="rotation ~420 deg, then hard landing", measured=reps("front_flip_late_bad_landing"))
add("wall_auto_turn", source="w2_baseline_r1..r3 8.0-9.7 s", loop=False, total_ms=1500,
    phases=[dict(name="brake: arms stretched forward, palms out", ms=[0, 450]),
            dict(name="hands on the wall, held (one identical image)", ms=[450, 690], hold_ms=[233, 251]),
            dict(name="turn through a FRONT-FACING pose", ms=[690, 900], ticks=[4, 6]),
            dict(name="run away", ms=[900, 1500])],
    measured=reps("wall_auto_turn"))
add("turn_on_ground", source="turn_ground_r1..r3", loop=False, total_ms=650,
    description="skid: legs wide, body low and leaning back against the old direction (torso about -35..-40), one hand near the ground; facing flips after ~0.12 s; up and running by ~0.6 s",
    bbox_min_h=34, measured=reps("turn_on_ground"))
add("fast_turn_wall_kick", source="fast_turn_d30_r1..r3", loop=False,
    description="as turn_on_ground plus a small kick-off hop from the wall (16 px)", measured=reps("fast_turn_wall_kick"))
add("wall_jump", source="wall_jump_d70_dt045 / dt035 / dt065", loop=False,
    description="feet against the wall, crouched, then push back: jump-rise pose, then the fall tuck", measured=reps("wall_jump"))
add("wall_crash", source="wall_jump_d70_r1..r3", loop=False,
    description="mistimed: head first into the wall or a failed rotation, then the hard landing with dust", measured=reps("wall_crash"))
add("wall_flip", source="wall_flip_d70_r1..r3", loop=False, rotation_ms=[1070, 1350], deg_per_tick_range=[-5, -35], deg_per_tick_typical=-12,
    description="backward rotation away from the wall in an open, arched layout; slow (1.1-1.3 s per turn); ends in a FRONT-FACING landing squat held ~0.27 s, then runs",
    landing_hold_ms=[266, 296], measured=reps("wall_flip"))
add("climb_over_low_wall", source="wall_up_d060 / d055 / d065", loop=False, duration_ms=700,
    description="jump, hands planted on the wall top, knees tucked and swung through, torso +45..+50, lands running",
    measured=reps("wall_run_climb_over"))
add("ledge_grab", source="wall_up_d080_r1, wall_up_d075_r1, wall_up3_d80_r1", loop=False,
    description="jump rise -> arms up -> hands catch the corner", measured=reps("ledge_grab_hang"))
add("ledge_hang", source="ledge72_* before the key", loop=True, animated=False,
    description="one static image: body vertical, chest against the wall, arms straight up, fists resting ON the top surface of the ledge, top of the head level with the ledge top, knees bent ~90 with the soles against the wall",
    hands_vs_corner_px=dict(fists_top_above_ledge_top=3, fists_overlap_corner_x=[0, 4]), bbox=[26, 47])
add("ledge_climb_up", source="ledge72_climb_up_r1..r3", loop=False, total_ms=1300, first_move_ms=100,
    key_poses=[dict(name="pull", torso=0, elbows=120, note="chin to the ledge"),
               dict(name="chest over", torso=40, note="arms pushing down on the top"),
               dict(name="knee on top", torso=60, front_thigh=100, front_knee=130, back_thigh=-20),
               dict(name="rise into the run", torso=35)],
    holds_ms=[[0, 135], [150, 105]], measured=reps("ledge_climb_up"))
add("ledge_drop", source="ledge72_drop_down_r1..r3", loop=False,
    description="lets go, falls in a straight hang pose, lands in a crouch, turns away from the wall and runs", measured=reps("ledge_drop"))
add("ledge_push_off", source="ledge70_back_jump_r1, ledge72_back_jump_r1, ledge_back_jump_r1", loop=False,
    description="feet push off the wall, body turns away, jump-rise pose, fall tuck", measured=reps("ledge_push_off"))
add("ladder_climb", source="explore_w1_ladder 1..3 (Warm-up 1 column)", loop=True, cycle_ms=1400, cycle_ticks=42, exact_repeat=True,
    description="hand over hand; the body hangs ~20 deg off the wall (body angle -16..-22), knees bent and alternately raised; one hand reaches up per half cycle (0.7 s)",
    bbox_w=[26, 41], bbox_h=[47, 57], measured=reps("ladder_auto_climb"))
add("flag_pickup", source="w1_up", description="no special runner animation; the flag disappears, +100 pop-up, the HUD flag icon turns red")
add("finish", source="w1_finish3, finish_idle",
    description="runs up to the coach, stops into the front-facing idle; HUD disappears; camera slides so both stand in the lower-left third; coach speech bubble; Ok -> mission select")
MP = "Moves page demo loop (menu; rendered at the emulator's 60 Hz, interpolated; repeats = loops within a 5 s capture)"
add("monkey_vault", source=MP + " #14", loop_ms=930, loops_seen=5,
    description="take-off upright with knees tucked; dive with the arms down; hands planted, body near horizontal (+70..+80) with knees tucked between the arms (~0.27 s); legs swing through to the front, body uprights; lands upright with knees bent",
    key_poses=[dict(name="support", torso=75, thighs=110, knees=130, shoulders=0, elbows=0)])
add("dash_vault", source=MP + " #15", loop_ms=1020, loops_seen=4,
    description="seated, feet-first slide over the edge: one leg straight forward, the other bent, torso leaning back (-20..-30), one hand behind on the obstacle; then drops out of the pose")
add("monkey_to_flip", source=MP + " #16", loop_ms=1017, loops_seen=4,
    description="tiger-style dive, hands down on the obstacle, legs swing over into a front flip")
add("spider_vault", source=MP + " #17", loop_ms=1150, loops_seen=4,
    description="from the tiger dive into an inverted handstand on the obstacle (legs straight up, split), then a forward roll")
add("pole_slide", source=MP + " #18", loop_ms=1283, unique_images_in_loop=4,
    description="hug: body vertical, knees bent round the pole, hands up gripping; 4-image loop (the help page does not draw the pole)")
add("pole_jump", source=MP + " #19", loop_ms=1150,
    description="body swung out horizontally from the pole (layout), then rotates upright for the landing")
add("pole_spin", source=MP + " #20", loop_ms=1783,
    description="swing round the pole: turns through FRONT-FACING images, body flung out, leaves in the opposite direction")
add("ladder_slide_down", source=MP + " #5", loop_ms=517, unique_images=15,
    description="hanging hands-up, slides down; near-static image with a tiny loop")

V = {
    "source": "Playman Extreme Running (J2ME 2007, Nokia 6233 build, 240x320) in FreeJ2ME-Plus headless (libretro pipe). Only rendered frames were analysed: no decompilation, no extracted resources. Captured 2026-12-01. Frames, sheets and colour samples stay private (references/private/visual-pack.zip).",
    "conventions": {
        "screen": "240x320, y down, 1:1", "tick_ms": 33.3,
        "angles": "same convention as tools/asset-generation/characters.py: limb 0 = pointing straight down, + = swung forward; knee/elbow = flexion (0 = straight); torso 0 = upright, + = leaning forward; body rotation + = forward (clockwise when facing right)",
        "precision": "angles read from x3 sheets, +-10 deg; sizes +-1 px; times +-1 tick",
        "body_deg_measure": "automatic: direction pants-centroid -> hair-centroid (poses.py); meaningless in front-facing frames",
        "remake_scale": "remake runner 37 px vs original 55 px -> multiply px by 0.673"},
    "rendering_model": {
        "type": "cut-out / part-based sprite: head, torso and limb pieces are placed per frame and poses are interpolated, so the image changes on almost every game tick (no classic N-frame flipbook)",
        "evidence": "run: 21-24 different images per 0.71 s cycle and no exact repeat across 1.6 s; the Moves page (60 Hz) shows a new image every rendered frame; ladder is the exception (exact 1.4 s repeat)",
        "holds": "some key poses are held as one identical image: jump/fall tuck 0.5-0.9 s, wall contact 0.23 s, wall-flip landing 0.27 s, ledge-climb start 0.10-0.15 s, soft landing ~0.1 s",
        "limb_rotation": "pieces rotate in coarse steps; edges stay crisp (nearest neighbour), no anti-aliasing on the runner",
        "mirroring": "facing left = horizontal mirror of the same images",
        "front_view": "separate front / 3-4 view images exist and are used in: idle, run start, wall auto turn, wall-flip landing, pole spin"},
    "character": {
        "height_px": {"run": [51, 57], "stand_front": 52, "typical": 55},
        "head_px": {"h": [17, 18], "w": [15, 16], "share_of_height": 0.32, "note": "big curly hair adds ~3 px above the skull"},
        "torso_px": [11, 15], "legs_px_waist_to_sole": [26, 30], "arm_px": {"upper": 8, "forearm_with_fist": 9},
        "shoulder_width_front_px": 10, "hands": "oversized fists ~5x5 px", "feet": "sneakers 9-10 px long, 4 px high",
        "outline": "no outline around the body; black 1 px outline only on the sneakers (and black wrist bands); ~35-60 near-black px per sprite",
        "antialiasing": False,
        "shading": "3-5 tones per material, light from the upper front: highlights on the hair top, face, shoulders and shin fronts; darkest tone on the back edge",
        "near_far_limbs": "no tint difference measured; the far arm/leg is drawn behind the torso and mostly hidden",
        "colors": {"hair": ["#f79200", "#e77500", "#de5500", "#bd4d00", "#a54100", "#911f00"],
                   "skin": ["#fff3bd", "#ffe3ad", "#ffd794", "#f7ba7b", "#e7aa6b", "#de9e5a", "#bd7942", "#a55129", "#7b2c00"],
                   "tank_top": ["#ef0000", "#e70000", "#ad0808", "#a50800", "#730c08", "#631408"],
                   "cargo_pants": ["#848ea5", "#6b7994", "#525d6b", "#42494a", "#423c5a"],
                   "sneakers": ["#e70000 red upper", "#fff7de white sole", "black outline"], "wristbands": "#000400",
                   "eyes": ["#2175bd", "#52a6ef"], "highlights": "#fffbe7"},
        "look": "cheerful cartoon teen: orange curly hair, red tank top, grey-blue 3/4 cargo pants rolled at the knee, red sneakers with white soles, black wrist bands"},
    "animations": A,
    "effects": {
        "dust": "hard/bad landings only: 2-4 pale grey-green puffs ~5x4 px at the feet and hands, drifting back, ~10 ticks",
        "shadow": None, "shadow_why": "no drop shadow under the runner in any clip",
        "flash": None, "trails": None,
        "camera_shake": None, "camera_shake_why": "none on hard landings or crashes",
        "flag_collect": "flag vanishes, a few small dark dots, HUD flag icon turns red, +100 pop-up",
        "birds": "pigeons (dark grey, ~10x7 px) sit on roof copings and fly off with a 2-frame flap when the runner passes"},
    "environment": {
        "parallax": [
            {"layer": "sky", "factor": 0, "content": "flat pale grey-blue #d3dde1, no gradient, no sun, no clouds"},
            {"layer": "far skyline", "factor_x": 0.125, "factor_y": 0.12, "measured_x": [0.118, 0.118, 0.125, 0.127, 0.133, 0.143, 0.15],
             "content": "very pale, low-contrast block silhouettes (#c6cfd6 / #bdc3c6); y 130-180 when the runner's feet are at y~197"},
            {"layer": "mid city", "factor_x": 0.25, "measured_x": [0.225, 0.24, 0.247, 0.275], "factor_y": None,
             "factor_y_why": "not separable from the far layer in the drop clips",
             "content": "paler blue-grey office blocks with window grids (#9caab5)"},
            {"layer": "foreground (playfield)", "factor": 1}],
        "animated_background": "none except pigeons; no clouds, lights or traffic",
        "buildings": {
            "materials": ["red-brown brick, bricks ~6x3 px", "beige/taupe plaster with darker brick patches",
                          "green fence walls with light vertical posts every ~16 px", "dark brown lower walls"],
            "roof_edge": "dark charcoal coping band ~8 px tall with a 1-2 px lighter grey top line; this light line over a dark band is the cue for every grabbable edge",
            "windows": "large, ~34x28 px, 3 px white/light-grey frame, blue-grey glass with a lighter vertical split",
            "props": ["black iron spear railings ~22 px tall, posts every 8 px", "billboards ~70x40",
                      "chimneys and tall brick columns with side rungs (ladder)", "vents, graffiti tags"],
            "tile_or_freeform": None,
            "tile_why": "not determinable from frames; facades read as repeating window bays ~40-48 px wide"},
        "gameplay_markers": {
            "route_arrows": "Warm-up 2: white arrows with a black outline ~12x14 px on the route, pointing the key to press",
            "flags": "red waving flag ~16x14 (animated) = active; grey flag = later; checkered flags at the coach",
            "next_flag_pointer": "small red triangle (~8 px) at the screen edge pointing to the next flag",
            "ladder": "grey rungs along the side of a dark column"},
        "palette": {
            "colors_per_frame_play_area": [96, 163, 317, 357], "colors_per_frame_total": [414, 606, 597, 674],
            "note": "HUD text is anti-aliased (many greys); the scene is not",
            "tones_per_material": "3-5",
            "foreground_vs_background": "foreground saturated and dark (brick, green, charcoal), background very pale and desaturated: depth comes from value contrast",
            "day_night": None, "day_night_why": "only Mill Brook (overcast daylight) was reachable"},
        "camera": {"runner_screen_x": {"facing_right": 59, "facing_left": 177.5, "share_of_width": 0.25},
                   "runner_feet_y": [197, 226], "feet_share_of_height": [0.62, 0.7], "turn_pan_s": [1.5, 2.0],
                   "vertical": "eased with a ~30 px dead zone; lags in long falls (feet reached y 245)", "lookahead_px": 61,
                   "shake": None}},
    "hud": {
        "warmup": {
            "score": {"anchor": "right edge x 234", "box": [197, 8, 234, 22], "digit_h": 10,
                      "font": "white hand-drawn comic digits with a 1-2 px black outline, proportional"},
            "flow_word": {"box": [178, 27, 234, 46],
                          "letters": "chunky condensed F L O W in light grey #bcbcbc with a black outline and a dark lower edge, then 'x1' in the same style",
                          "fill": "yellow #ffff00 grows from the left edge of the F (x 180) column by column, proportional to points: ~0.075 px per point (20 pts -> 1-2 columns, 100 pts -> whole F, 260 pts -> F and L); empties on a stumble or bad landing",
                          "fill_measured_cols_vs_time": [[0, 0], [180, 1], [240, 2], [300, 4], [360, 5], [450, 7], [570, 10], [690, 13], [840, 16], [960, 19]],
                          "multiplier": "stayed x1; the step to x2 was not reached (~500+ points by extrapolation)"},
            "flag_icon": {"box": [4, 30, 13, 38], "note": "grey outline flag, red once the flag is taken"}},
        "sprint_flaghunt": {
            "timer": {"box": [4, 8, 72, 22], "format": "m:ss.cc", "font": "same white comic digits"},
            "flags_row": {"y": [34, 40], "count": 5, "icon_px": 7, "pitch_px": 8, "x0": 4},
            "score": "top right as in warm-up", "flow": "as in warm-up", "next_flag_pointer": "red triangle at the screen edge"},
        "popups": {
            "content": "points only (20, 100, 88, 112 ...); no trick names, no combo or mistake texts",
            "font": "same as the score, ~10 px digits",
            "spawn": "above the runner (seen centred at x~120 and near the runner on the ladder); appears ~20 px lower and rises 20 px in 3-4 ticks",
            "life": "stays fixed on screen until the next pop-up; then the old one moves up 24 px and disappears within ~0.25 s; the last one stays (>4 s)",
            "stack": "max 2 visible", "colors": "white only"},
        "tutorial_bubbles": {"box": [4, 4, 236, 62], "fill": "light warm grey", "border": "1 px dark",
                             "text": "dark grey bold, key words (UP, DOWN, BACKWARD, LANDING) in red",
                             "tail": "coach bubbles have a tail toward the speaker",
                             "confirm": "left soft key 'Ok' (white bold label bottom-left); the game keeps running underneath"},
        "countdown": None,
        "countdown_why": "there is none: after the briefing an automatic flyover of the route loops until a key is pressed; the timer starts at once",
        "finish": "no text: HUD hides, coach bubble",
        "fail": "no text; failure is shown only by the stumble animation and the FLOW bar emptying"},
    "menus": {
        "resolution": "240x320", "font": "bold sans, white with a 1 px dark outline; selected item orange-red on a dark bar",
        "main": {"bg": "#ff410e flat",
                 "logo": "EXTREME / RUNNING rotated 90 deg down the left edge (white on a black torn label) + 'playman' script at the top",
                 "skyline": "darker orange-red city silhouette #a52c10 bottom-right",
                 "items": ["Single player", "Multiplayer", "Moves", "Prize", "Options", "Help", "About"],
                 "item_pitch_px": 18, "highlight_bar": {"y": [108, 128], "h": 20, "color": "#2a1815", "full_width": True},
                 "softkeys": ["Select", "Exit"]},
        "sub_screen": {"bg": "#b8aaa3", "title_bar": {"h": 20, "color": "#ff410e", "text": "#911f00"},
                       "second_bar": {"h": 20, "color": "#71615c or #2a1815", "arrows": "white outline arrows left/right that blink (~0.32 s period)"},
                       "body_text": "white bold with a dark outline, key words red"},
        "screens": ["loading (orange, 'Loading' + a 1 px square)", "Enable sounds? (Yes/No)", "intro animation ~13.4 s (skippable)",
                    "main menu", "Select Character (Playman; Blaise locked; big head portraits)",
                    "Select level (carousel of polaroid photos, mission icons row)",
                    "Select mission (books = warm-ups, stopwatch = sprint, flag = flag hunt, star = score FLOW; hi-score + record with the rival's portrait; scrolling description ticker 63 px/s)",
                    "in-game briefing bubble + route flyover", "pause (Resume game / Try again / Options / Give up)", "Give up? (Yes/No)",
                    "Options (Sound bar, Reset high scores, Reset game)", "Moves (20 pages with an animated demo)", "Prize (locked text)",
                    "Multiplayer (players 2-8, hot-seat list)", "Help (General / Game modes / Controls)", "About (scrolling credits)"],
        "transitions": "none: screens switch instantly; only the intro, the blinking arrows and the progress icons move",
        "intro": {"total_s": 13.4, "parts": ["realArcade presents", "Mr.Goodliving", "words EXTREME / RUNNING / playman fly in from the sides",
                                             "white flash fading back to orange with the two character heads", "logo holds ~5 s",
                                             "elements fly out ~0.3 s", "Loading ~0.6 s"]},
        "progress_icons": "completed mission icon filled red; the newly completed one jumps by 1-2 px every ~0.1 s for a few seconds"},
    "not_measured": {
        "rails, stairs, poles, monkey/dash/spider in gameplay": "not reached in live play (Sprint without input loops in a corridor); only the Moves-page demos were measured",
        "results screen of Sprint / Flag Hunt": "not reached (missions not completed); warm-ups have no results screen",
        "FLOW multiplier >1 and its HUD animation": "not reached (~500 points per level by extrapolation)",
        "stumble on obstacles": "no obstacles reached; the hard landing is the only stumble seen",
        "night / evening themes": "only Mill Brook reachable",
        "anchor of each body piece": "cut-out pieces cannot be separated from screen pixels reliably; bbox and body angle are given instead"},
}

json.dump(V, open(os.path.join(ROOT, "references", "visual.json"), "w"), indent=1, ensure_ascii=False)
print("animations:", len(A))
