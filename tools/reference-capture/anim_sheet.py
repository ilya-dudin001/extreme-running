"""Animation contact sheet: one tile per game tick, x3 nearest, runner-centred.

usage: python anim_sheet.py CLIP_DIR OUT.png --t0 S --t1 S [--title T] [--cols 10] [--box 84 84] [--scale 3]
Runs poses.py logic first (CLIP_DIR/poses.csv). Each tile: tick number, time from the
trigger, how long this tick's image stayed on screen (ms), bbox w x h and body angle.
Tiles follow the runner (crop centred on the bbox bottom-centre). Output is a screen
crop of the original: keep it in references/private/.
"""
import argparse
import csv
import json
import os
import subprocess
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip")
    ap.add_argument("out")
    ap.add_argument("--t0", type=float, required=True)
    ap.add_argument("--t1", type=float, required=True)
    ap.add_argument("--title", default="")
    ap.add_argument("--cols", type=int, default=10)
    ap.add_argument("--box", nargs=2, type=int, default=[84, 84])
    ap.add_argument("--scale", type=int, default=3)
    ap.add_argument("--facing", type=int, default=0)
    a = ap.parse_args()
    cmd = [sys.executable, os.path.join(HERE, "poses.py"), a.clip, "--t0", str(a.t0 - 0.05), "--t1", str(a.t1 + 0.2), "--quiet"]
    if a.facing:
        cmd += ["--facing", str(a.facing)]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
    rows = list(csv.DictReader(open(os.path.join(a.clip, "poses.csv"))))
    rows = [r for r in rows if a.t0 * 1000 <= float(r["t_ms"]) <= a.t1 * 1000 + 0.1] or rows
    allr = list(csv.DictReader(open(os.path.join(a.clip, "poses.csv"))))
    # one tile per pose change (frames that only differ by camera scroll are merged)
    ded = []
    for r in allr:
        if not ded or ded[-1]["img"] != r["img"]:
            ded.append(r)
    allr = ded
    rows = [r for r in allr if a.t0 * 1000 <= float(r["t_ms"]) <= a.t1 * 1000 + 0.1] or allr
    bw, bh = a.box
    s = a.scale
    tw, th = bw * s, bh * s + 26
    n = len(rows)
    cols = min(a.cols, n)
    nrows = (n + cols - 1) // cols
    sheet = np.full((nrows * (th + 4) + 22, cols * (tw + 4), 3), 255, np.uint8)
    cv2.putText(sheet, a.title, (4, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 0, 0), 1)
    keyt = []
    kp = os.path.join(a.clip, "keys.csv")
    meta = json.load(open(os.path.join(a.clip, "meta.json"))) if os.path.exists(os.path.join(a.clip, "meta.json")) else {}
    trig = float(meta.get("trigger_ms", 0))
    if os.path.exists(kp):
        keyt = [(float(r["t_ms"]) - trig, r["key"]) for r in csv.DictReader(open(kp)) if r["action"] == "down"]
    for k, r in enumerate(rows):
        img = cv2.imread(os.path.join(a.clip, f"f_{int(r['idx']):05d}.png"))
        cx, by = float(r["bx"]), int(r["by"])
        x0 = int(round(cx - bw / 2))
        y0 = by + 6 - bh
        pad = np.full((320 + 2 * bh, 240 + 2 * bw, 3), 128, np.uint8)
        pad[bh:bh + 320, bw:bw + 240] = img
        crop = pad[y0 + bh:y0 + 2 * bh, x0 + bw:x0 + 2 * bw]
        big = cv2.resize(crop, (bw * s, bh * s), interpolation=cv2.INTER_NEAREST)
        rr, cc = divmod(k, cols)
        X, Y = cc * (tw + 4), 22 + rr * (th + 4)
        sheet[Y + 26:Y + 26 + bh * s, X:X + bw * s] = big
        j = allr.index(r)
        nxt = float(allr[j + 1]["t_ms"]) if j + 1 < len(allr) else float(r["t_ms"]) + 33.3
        dur = nxt - float(r["t_ms"])
        t = float(r["t_ms"])
        pressed = [kn for kt, kn in keyt if t - 40 < kt <= t]
        col = (0, 0, 200) if pressed else (0, 0, 0)
        cv2.putText(sheet, f"#{k} t{t:+.0f} {dur:.0f}ms" + (f" {pressed[0].upper()}" if pressed else ""),
                    (X + 2, Y + 11), cv2.FONT_HERSHEY_PLAIN, 0.85, col, 1)
        cv2.putText(sheet, f"{r['w']}x{r['h']} body {float(r['body_deg']):.0f}", (X + 2, Y + 23),
                    cv2.FONT_HERSHEY_PLAIN, 0.85, (90, 90, 90), 1)
        if pressed:
            cv2.rectangle(sheet, (X, Y + 26), (X + bw * s - 1, Y + 25 + bh * s), (0, 0, 220), 2)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    cv2.imwrite(a.out, sheet)
    print(f"{a.out}: {n} ticks")


if __name__ == "__main__":
    main()
