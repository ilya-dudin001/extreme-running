"""Low-rate exploration recording: auto-confirms tutorial bubbles (Ok), logs
their text frames, and optionally presses keys on a schedule.

usage: python explore.py OUT_DIR --dur 40 [--fps 10] [--keys "up@3,down@5"] [--setup lsoft]
Times in --keys are seconds from the start of recording (not of the run).
Writes OUT_DIR/e_XXXX.png, OUT_DIR/log.csv (t, event).
"""
import argparse
import os
import time

import cv2

import capture
import scen
import winutil as wu

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--dur", type=float, default=30)
ap.add_argument("--fps", type=float, default=10)
ap.add_argument("--keys", default="")
ap.add_argument("--setup", default="")
ap.add_argument("--ok-delay", type=float, default=0.6)
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
hwnd = wu.find_window("FreeJ2ME")
wu.focus(hwnd)
for k in [k for k in a.setup.split(",") if k]:
    wu.tap(k)
    time.sleep(0.5)
events = sorted(scen.parse_keys(a.keys), key=lambda e: e["t"])
sct = capture.mss.MSS() if hasattr(capture.mss, "MSS") else capture.mss.mss()
log = []
t0 = time.perf_counter()
n = 0
ok_seen = None
ei = 0
while (now := time.perf_counter() - t0) < a.dur:
    while ei < len(events) and events[ei]["t"] / 1000 <= now:
        e = events[ei]
        wu.send_key(e["key"], e["action"] == "down")
        log.append((round(now, 2), f"{e['key']} {e['action']}"))
        ei += 1
    f = capture.grab_phone(sct, hwnd)
    cv2.imwrite(os.path.join(a.out, f"e_{n:04d}.png"), f)
    if capture.is_ok_prompt(f):
        if ok_seen is None:
            ok_seen = now
            log.append((round(now, 2), f"ok_prompt frame {n}"))
        elif now - ok_seen > a.ok_delay:
            wu.tap("lsoft")
            log.append((round(now, 2), "lsoft (Ok)"))
            ok_seen = None
            time.sleep(0.3)
    else:
        ok_seen = None
    n += 1
    time.sleep(max(0, t0 + n / a.fps - time.perf_counter()))
with open(os.path.join(a.out, "log.csv"), "w") as fh:
    fh.write("t_s,event\n")
    for t, e in log:
        fh.write(f"{t},{e}\n")
print(n, "frames;", len(log), "events")
