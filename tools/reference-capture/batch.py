"""Run a list of scenarios back to back (each restarts the mission via the
pause menu 'Try again'), then track every clip.

usage: python batch.py PLAN.json [--only PREFIX] [--skip-existing]

PLAN.json: {"mission": "w2", "fps": 60, "runs": [
   {"name": "w2_landing_none", "keys": "", "dur": 7, "reps": 3},
   {"name": "w2_landing_down", "sweep": {"key": "down", "from": 4.6, "to": 5.3, "step": 0.067, "hold": 0.08},
    "extra": "", "dur": 7}
]}
Sweep clips are named NAME_t<ms> (t = press time after run start).
Clips go to references/private/clips/<name>/ ; scenario JSON is stored in
each clip's meta.json.
"""
from __future__ import annotations

import argparse
import json
import os
import time
import traceback

import capture
import scen
import track

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "references", "private", "clips")


def expand(plan):
    for r in plan["runs"]:
        if "sweep" in r:
            s = r["sweep"]
            t = s["from"]
            while t <= s["to"] + 1e-9:
                k = f"{s['key']}@{t:.3f}:{s.get('hold', 0.08)}"
                keys = ",".join(x for x in [r.get("extra", "").replace("{t}", f"{t:.3f}"), k] if x)
                if r.get("extra_after"):
                    keys += "," + r["extra_after"].format(t=t, t1=t + r.get("dt1", 0))
                yield f"{r['name']}_t{int(round(t * 1000)):05d}", keys, r["dur"]
                t += s["step"]
        else:
            for i in range(1, r.get("reps", 1) + 1):
                yield f"{r['name']}_r{i}", r.get("keys", ""), r["dur"]


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("plan")
    ap.add_argument("--only", default="")
    ap.add_argument("--skip-existing", action="store_true")
    a = ap.parse_args()
    with open(a.plan) as f:
        plan = json.load(f)
    mission, fps = plan["mission"], plan.get("fps", 60)
    log = open(os.path.join(ROOT, f"batch_{os.path.basename(a.plan)}.log"), "a")
    for name, keys, dur in expand(plan):
        if a.only and not name.startswith(a.only):
            continue
        out = os.path.join(ROOT, name)
        if a.skip_existing and os.path.exists(os.path.join(out, "track.csv")):
            continue
        sc = scen.build(mission, "game", keys, dur)
        sc["name"] = name
        t = time.time()
        try:
            m = capture.run(sc, out, fps, None, 0.3)
            track.track(out, track.DEFAULT_PAL)
            msg = f"{name}\tok\t{m['fps_actual']}\t{m['n_changed']}\t{time.time() - t:.1f}s\t{keys}"
        except Exception as e:  # keep going; a failed restart is logged
            msg = f"{name}\tFAIL\t{e!r}"
            traceback.print_exc()
            # never keep pressing keys blind after a failed restart
            print(msg)
            log.write(msg + "\n")
            break
        print(msg, flush=True)
        log.write(msg + "\n")
        log.flush()

