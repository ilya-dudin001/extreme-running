"""Batch: per-animation numbers over repeats + one contact sheet per animation.

usage: python anims.py [--only NAME] [--no-sheets]
ANIMS lists (name, [clips = repeats], t0, t1 [s from trigger], note). For each repeat:
poses.py -> ticks with a pose change, identical-image holds (>= 2 ticks), bbox ranges,
body-angle range and accumulated rotation. Writes references/private/visual/anims.json
(numbers only; copied into references/visual.json by hand) and sheets for the first
repeat into references/private/visual/sheets/.
"""
import argparse, csv, json, os, subprocess, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
C = os.path.join(HERE, "..", "..", "references", "private", "clips")
V = os.path.join(HERE, "..", "..", "references", "private", "visual")

ANIMS = [
    ("run_start", ["w2_baseline_r1", "w2_baseline_r2", "w2_baseline_r3"], 0.0, 0.9),
    ("run_cycle", ["w2_baseline_r1", "w2_baseline_r2", "w2_baseline_r3"], 2.5, 3.3),
    ("edge_hop_drop_hard_landing", ["w2_baseline_r1", "w2_baseline_r2", "w2_baseline_r3"], 3.85, 5.8),
    ("drop_soft_landing", ["w2_land_down_t04601", "w2_land_down_t04668", "w2_land_down_t04735"], 4.5, 5.6),
    ("wall_auto_turn", ["w2_baseline_r1", "w2_baseline_r2", "w2_baseline_r3"], 8.0, 9.7),
    ("jump", ["jump_running_r1", "jump_running_r2", "jump_running_r3"], -0.05, 1.35),
    ("jump_landing_roll", ["jump_land_down_r1", "jump_land_down_r2", "jump_land_down_r3"], 0.9, 1.9),
    ("roll", ["roll_r1", "roll_r2", "roll_r3"], -0.05, 0.9),
    ("tiger_vault", ["tiger_vault_r1", "tiger_vault_r2", "tiger_vault_r3"], -0.05, 1.75),
    ("front_flip", ["front_flip_dt201_r1", "front_flip_dt134_r1", "front_flip_dt268_r1"], 0.1, 1.45),
    ("front_flip_late_bad_landing", ["front_flip_dt469_r1", "front_flip_dt402_r1", "front_flip_dt536_r1"], 0.3, 2.0),
    ("back_flip", ["back_flip_r1", "back_flip_r2", "back_flip_r3"], 0.3, 2.0),
    ("double_front_flip", ["double_front_flip_r1", "double_front_flip_r2", "double_front_flip_r3"], 0.3, 2.0),
    ("turn_on_ground", ["turn_ground_r1", "turn_ground_r2", "turn_ground_r3"], -0.05, 1.3),
    ("fast_turn_wall_kick", ["fast_turn_d30_r1", "fast_turn_d30_r2", "fast_turn_d30_r3"], -0.05, 1.1),
    ("wall_jump", ["wall_jump_d70_dt045_r1", "wall_jump_d70_dt035_r1", "wall_jump_d70_dt065_r1"], 0.0, 2.2),
    ("wall_crash", ["wall_jump_d70_r1", "wall_jump_d70_r2", "wall_jump_d70_r3"], 0.0, 2.3),
    ("wall_flip", ["wall_flip_d70_r1", "wall_flip_d70_r2", "wall_flip_d70_r3"], 0.0, 2.1),
    ("wall_run_climb_over", ["wall_up_d060_r1", "wall_up_d055_r1", "wall_up_d065_r1"], 0.0, 3.2),
    ("ledge_grab_hang", ["wall_up_d080_r1", "wall_up_d075_r1", "wall_up3_d80_r1"], 0.0, 2.4),
    ("ledge_climb_up", ["ledge72_climb_up_r1", "ledge72_climb_up_r2", "ledge72_climb_up_r3"], 2.1, 3.5),
    ("ledge_drop", ["ledge72_drop_down_r1", "ledge72_drop_down_r2", "ledge72_drop_down_r3"], 2.1, 3.3),
    ("ledge_push_off", ["ledge70_back_jump_r1", "ledge72_back_jump_r1", "ledge_back_jump_r1"], 2.1, 4.0),
    ("ladder_auto_climb", ["explore_w1_ladder", "explore_w1_ladder2", "explore_w1_ladder3"], 8.8, 11.2),
]


def stats(clip, t0, t1):
    subprocess.run([sys.executable, os.path.join(HERE, "poses.py"), clip, "--t0", str(t0), "--t1", str(t1), "--quiet"],
                   check=True, stdout=subprocess.DEVNULL)
    rows = list(csv.DictReader(open(os.path.join(clip, "poses.csv"))))
    if not rows:
        return None
    t = np.array([float(r["t_ms"]) for r in rows])
    seq = []  # runs of identical runner images
    for r in rows:
        if seq and seq[-1][0] == r["img"]:
            seq[-1][2] = float(r["t_ms"])
        else:
            seq.append([r["img"], float(r["t_ms"]), float(r["t_ms"])])
    holds = [(round(a[1]), round(b[1] - a[1])) for a, b in zip(seq, seq[1:]) if b[1] - a[1] >= 60]
    w = [int(r["w"]) for r in rows]; h = [int(r["h"]) for r in rows]
    ang = [float(r["body_deg"]) for r in rows]
    return {"pose_changes": len(seq), "distinct_images": len({s[0] for s in seq}), "span_ms": round(t[-1] - t[0]),
            "mean_ms_per_pose": round((t[-1] - t[0]) / max(1, len(seq) - 1), 1),
            "holds_ge_60ms": holds[:12], "bbox_w": [min(w), max(w)], "bbox_h": [min(h), max(h)],
            "body_deg": [round(min(ang)), round(max(ang))], "rotation_total_deg": round(ang[-1] - ang[0])}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    ap.add_argument("--no-sheets", action="store_true")
    a = ap.parse_args()
    out_p = os.path.join(V, "anims.json")
    out = json.load(open(out_p)) if os.path.exists(out_p) else {}
    for name, clips, t0, t1 in ANIMS:
        if a.only and a.only != name:
            continue
        res = {}
        for c in clips:
            p = os.path.join(C, c)
            if not os.path.isdir(p):
                res[c] = None
                continue
            res[c] = stats(p, t0, t1)
        out[name] = {"window_s": [t0, t1], "reps": res}
        print(name, json.dumps({k: (v and {kk: v[kk] for kk in ("pose_changes", "mean_ms_per_pose", "bbox_h", "rotation_total_deg")}) for k, v in res.items()}))
        if not a.no_sheets and os.path.isdir(os.path.join(C, clips[0])):
            subprocess.run([sys.executable, os.path.join(HERE, "anim_sheet.py"), os.path.join(C, clips[0]),
                            os.path.join(V, "sheets", f"{name}.png"), "--t0", str(t0), "--t1", str(t1),
                            "--title", f"{name} ({clips[0]}) - tiles = game ticks, x3"], check=True, stdout=subprocess.DEVNULL)
        json.dump(out, open(out_p, "w"), indent=1)
