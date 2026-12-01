"""Build the final contact sheets (8-24 frames, x2 nearest, frame #, time, key marks).

usage: python make_sheets.py   -> references/private/sheets/NN_name.png
Each entry: (sheet name, clip, t_from, t_to [s relative to t=0], target tile count).
"""
import os

import analyze as A

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "references", "private")
C = os.path.join(ROOT, "clips")
S = os.path.join(ROOT, "sheets")

SHEETS = [
    ("01_run_start", "w2_baseline_r1", 0.0, 0.75, 20),
    ("02_run_cycle", "w2_baseline_r1", 2.5, 3.2, 22),
    ("03_edge_hop_drop_hard_landing", "w2_baseline_r1", 3.85, 5.6, 18),
    ("04_drop_soft_landing_DOWN", "w2_land_down_t04668", 4.6, 5.6, 16),
    ("05_wall_auto_turn_no_key", "w2_baseline_r1", 8.05, 9.1, 16),
    ("06_ladder_auto_climb", "explore_w1_ladder", 8.8, 11.0, 20),
    ("07_ladder_hang_UP_reach", "explore_w1_ladder3", 13.8, 15.2, 12),
    ("08_hang_BACK_wall_jump", "explore_w1_ladder4", 13.95, 16.3, 22),
    ("09_jump_running_UP", "jump_running_r1", -0.1, 1.4, 22),
    ("10_roll_DOWN", "roll_r1", -0.1, 1.3, 20),
    ("11_tiger_vault_FWD", "tiger_vault_r1", -0.1, 1.2, 20),
    ("12_front_flip_good_FWD_at_0.20s", "front_flip_dt201_r1", -0.1, 1.6, 24),
    ("13_front_flip_late_FWD_at_0.47s_bad_landing", "front_flip_dt469_r1", -0.1, 1.8, 24),
    ("14_back_flip_flat_fails", "back_flip_r1", -0.1, 1.8, 24),
    ("15_double_front_flip", "double_front_flip_r1", -0.1, 1.8, 24),
    ("16_turn_on_ground_BACK", "turn_ground_r1", -0.1, 1.6, 20),
    ("17_fast_turn_BACK_near_wall", "fast_turn_d30_r2", -0.1, 1.6, 22),
    ("18_wall_jump_UP_then_BACK", "wall_jump_d70_dt045_r1", 0.0, 2.3, 24),
    ("19_wall_jump_BACK_at_0.55s_crash", "wall_jump_d70_r2", 0.0, 2.0, 22),
    ("20_wall_flip_UP_then_FWD", "wall_flip_d70_r2", 0.0, 2.2, 24),
    ("21_wall_climb_over_UP_far60", "wall_up_d060_r1", 0.0, 3.4, 24),
    ("22_ledge_grab_hang_UP_far80", "wall_up_d080_r1", 0.0, 2.4, 20),
    ("23_ledge_climb_up", "ledge72_climb_up_r1", 0.0, 4.5, 24),
    ("24_ledge_drop_down", "ledge72_drop_down_r1", 0.0, 4.0, 22),
    ("25_ledge_back_jump", "ledge70_back_jump_r1", 0.0, 4.0, 22),
]


def count_changed(clip, t0, t1):
    rows, _, ok, _ = A.load(clip)
    return sum(1 for r in rows if r["changed"] and t0 * 1000 <= r["t_ms"] - ok <= t1 * 1000)


if __name__ == "__main__":
    os.makedirs(S, exist_ok=True)
    for name, clip, t0, t1, n in SHEETS:
        c = os.path.join(C, clip)
        if not os.path.exists(os.path.join(c, "track.csv")):
            print("missing", clip)
            continue
        # step over raw capture frames so that about n tiles remain
        rows, _, ok, _ = A.load(c)
        raw = sum(1 for r in rows if t0 * 1000 <= r["t_ms"] - ok <= t1 * 1000)
        step = max(1, raw // n)
        k = A.sheet(c, os.path.join(S, name + ".png"), step=1, cols=8, crop=(120, 140), t_range=(t0, t1), n_tiles=n)
        print(f"{name}: {k} tiles")



