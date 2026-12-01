"""Build and run scenarios with compact syntax.

usage:
  python scen.py NAME OUT_DIR --mission w1 --dur 6 --keys "up@8.0:0.1, right@9.2"
      key@t[:hold]  (t, hold in seconds after the run starts, hold default 0.08)
  --from paused|game|ok   where the emulator is now:
      game   = running in a mission (default) -> pause, Try again, Yes, dialogs
      paused = pause menu open with cursor on 'Resume game'
      ok     = the last tutorial bubble of the mission is open
  Recording starts when the last tutorial bubble is on screen; its Ok is
  pressed at t=0 (the runner starts by itself), unless the mission has none.

Missions are described in MISSIONS: how many tutorial bubbles precede the run.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

import capture

MISSIONS = {
    # number of 'Ok' bubbles before the run starts (the last one is pressed at t=0)
    "w1": 3,
    "w2": 3,
}


def parse_keys(s: str):
    ev = []
    for part in [p.strip() for p in s.split(",") if p.strip()]:
        key, rest = part.split("@")
        if ":" in rest:
            t, hold = rest.split(":")
        else:
            t, hold = rest, "0.08"
        t_ms, h_ms = float(t) * 1000, float(hold) * 1000
        ev += [{"t": t_ms, "key": key, "action": "down"}, {"t": t_ms + h_ms, "key": key, "action": "up"}]
    return ev


def build(mission: str, start: str, keys: str, dur: float):
    n_ok = MISSIONS[mission]
    setup = []
    if start == "game":
        setup += [["rsoft", 0.08, 0.6]]
    if start in ("game", "paused"):
        setup += [["expect_paused", 3], ["down", 0.08, 0.3], ["fire", 0.08, 0.6], ["lsoft", 0.08, 0.6]]
        for _ in range(n_ok - 1):
            setup += [["waitok", 25, 0.3], ["waitnook", 5]]
    setup += [["waitok", 25, 0.4, 0]]
    events = [{"t": 0, "key": "lsoft", "action": "down"}, {"t": 80, "key": "lsoft", "action": "up"}]
    events += [dict(e, t=e["t"]) for e in parse_keys(keys)]
    return {"mission": mission, "setup": setup, "events": events, "duration": dur, "keys": keys}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("name")
    ap.add_argument("out")
    ap.add_argument("--mission", default="w1")
    ap.add_argument("--from", dest="start", default="game")
    ap.add_argument("--keys", default="")
    ap.add_argument("--dur", type=float, default=6)
    ap.add_argument("--fps", type=float, default=60)
    ap.add_argument("--save", default=None, help="also save scenario JSON here")
    a = ap.parse_args()
    sc = build(a.mission, a.start, a.keys, a.dur)
    sc["name"] = a.name
    if a.save:
        with open(a.save, "w") as f:
            json.dump(sc, f, indent=1)
    m = capture.run(sc, a.out, a.fps, None, 0.3)
    print(json.dumps({k: v for k, v in m.items() if k != "scenario"}))


