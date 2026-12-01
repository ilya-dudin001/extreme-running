"""Per-trial numbers for session clips (t=0 = trigger, first key press ~+25 ms).

usage: python trick_report.py [NAME_PREFIX ...] > report.csv
Columns:
  liftoff_s   first time the feet are >3 px above the pre-trigger floor
  apex_px     max rise of the feet above that floor
  apex_s      time of the apex
  land_s      first time back within 3 px of the floor after liftoff
  air_dx_px   horizontal distance between liftoff and landing (signed by facing)
  hmin_px     smallest sprite height in 0..2 s (31-34 = stumble, ~46 = crouch)
  stumble     1 if the sprite stays <= 36 px tall for >= 0.2 s
  rev_s       time the running direction reverses (turns), else empty
  dx1_px      progress (along the facing) from 0 to +1.0 s, and after landing +1.0 s
  hud_change  1 if the score/FLOW area changed after the trigger
"""
from __future__ import annotations

import glob
import json
import os
import sys

import cv2
import numpy as np

import analyze as A

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "references", "private", "clips")


def report(clip):
    rows, pr, ok, meta = A.load(clip)
    face = meta.get("facing", 1)
    u = A.updates(rows)
    t = np.array([r["t_ms"] - ok for r in u]) / 1000
    wx = np.array([r["wx"] for r in u]) * face
    wy = np.array([r["wy"] for r in u])
    h = np.array([r["h"] for r in u])
    pre = t < 0
    floor = np.median(wy[pre]) if pre.any() else wy[0]
    rise = floor - wy
    post = t >= 0
    out = {"clip": os.path.basename(clip), "trial": meta["trial"]["name"], "keys": meta["trial"]["keys"],
           "d_trigger": meta.get("d_at_trigger")}
    up = np.where(post & (rise > 8))[0]  # run-cycle bob is up to ~5 px
    if len(up):
        i0 = up[0]
        out["liftoff_s"] = round(t[i0], 3)
        seg = np.arange(i0, len(t))
        back = seg[rise[seg] <= 3]
        i1 = back[0] if len(back) else len(t) - 1
        ia = i0 + int(np.argmax(rise[i0:i1 + 1]))
        out.update(apex_px=round(float(rise[ia]), 1), apex_s=round(t[ia], 3), land_s=round(t[i1], 3) if len(back) else None,
                   air_dx_px=round(float(wx[i1] - wx[i0]), 1))
        tl = t[i1]
    else:
        tl = 0.0
    win = post & (t < 2.0)
    out["hmin_px"] = float(h[win].min()) if win.any() else None
    low = post & (h <= 36)
    out["stumble"] = int(low.any() and (t[low].max() - t[low].min()) >= 0.2)
    # landing outcome from speed: full run covers ~90 px/s
    out["_tl"] = tl
    # direction reversal
    v = np.gradient(wx, t) if len(t) > 3 else np.zeros_like(t)
    rv = np.where(post & (v < -40))[0]
    out["rev_s"] = round(t[rv[0]], 3) if len(rv) else None
    f = lambda T: float(np.interp(T, t, wx))
    out["dx1_px"] = round(f(1.0) - f(0.0), 1)
    out["dx_after_land_1s_px"] = round(f(tl + 1.0) - f(tl), 1) if tl + 1.0 <= t[-1] else None
    dx = out["dx_after_land_1s_px"]
    out["outcome"] = None if dx is None else ("clean" if abs(dx) >= 70 else "slowed")
    # HUD (score + FLOW) change after trigger
    i_pre = max(i for i, r in enumerate(rows) if r["t_ms"] - ok < 0)
    a = cv2.imread(os.path.join(clip, f"f_{i_pre:05d}.png"))[0:52, 160:240].astype(int)
    b = cv2.imread(os.path.join(clip, f"f_{len(rows) - 1:05d}.png"))[0:52, 160:240].astype(int)
    out["hud_change"] = int(np.abs(a - b).mean() > 2)
    return out


if __name__ == "__main__":
    pref = sys.argv[1:]
    clips = []
    for d in sorted(glob.glob(os.path.join(ROOT, "*"))):
        m = os.path.join(d, "meta.json")
        if os.path.exists(os.path.join(d, "track.csv")) and os.path.exists(m) and '"session"' in open(m).read():
            if not pref or any(os.path.basename(d).startswith(p) for p in pref):
                clips.append(d)
    cols = ["clip", "trial", "keys", "d_trigger", "liftoff_s", "apex_px", "apex_s", "land_s", "air_dx_px", "hmin_px",
            "stumble", "rev_s", "dx1_px", "dx_after_land_1s_px", "outcome", "hud_change"]
    print(",".join(cols))
    for c in clips:
        try:
            r = report(c)
        except Exception as e:
            r = {"clip": os.path.basename(c), "trial": f"ERROR {e}"}
        print(",".join("" if r.get(k) is None else str(r.get(k)).replace(",", ";") for k in cols))

