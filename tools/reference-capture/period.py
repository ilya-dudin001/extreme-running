"""Loop period of an animation on a static background (Moves pages).

usage: python period.py CLIP_DIR [--region x0 y0 x1 y1] [--max-s 4]
The runner is a cut-out (part-based) animation that changes every rendered frame, so
frames are compared by pixel difference instead of identity. For each lag L the mean
share of differing pixels between frame i and i+L (time-based lag) is computed; the
smallest lag with a deep minimum is the loop period. Also reports whether exact
repeats exist (identical frames at that lag) and how many distinct images there are.
"""
import argparse
import csv
import glob
import os

import cv2
import numpy as np


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip")
    ap.add_argument("--region", nargs=4, type=int, default=[0, 40, 240, 140])
    ap.add_argument("--max-s", type=float, default=4.0)
    a = ap.parse_args()
    files = sorted(glob.glob(os.path.join(a.clip, "f_*.png")))
    with open(os.path.join(a.clip, "frames.csv")) as f:
        ts = np.array([float(r["t_ms"]) for r in csv.DictReader(f)])
    x0, y0, x1, y1 = a.region
    S = np.stack([cv2.imread(p)[y0:y1, x0:x1] for p in files]).astype(np.int16)
    n = len(S)
    res = []
    for L in range(6, min(n // 2, int(a.max_s * 60))):
        d = (np.abs(S[:-L] - S[L:]).sum(3) > 0).mean((1, 2))
        dt = float(np.median(ts[L:] - ts[:-L]))
        res.append((L, dt, float(d.mean()), float((d == 0).mean())))
    best = min(res, key=lambda r: r[2])
    # first lag whose difference is within 1.5x of the global minimum and is a local minimum
    first = None
    for k in range(1, len(res) - 1):
        if res[k][2] <= res[k - 1][2] and res[k][2] <= res[k + 1][2] and res[k][2] <= max(best[2] * 1.6, best[2] + 0.0004):
            first = res[k]
            break
    uniq = len({S[i].tobytes() for i in range(n)})
    print(f"frames {n}, distinct images {uniq}")
    print(f"best lag {best[0]} frames = {best[1]:.0f} ms, diff {best[2]:.5f}, exact repeats {best[3]:.2f}")
    if first:
        print(f"period  {first[0]} frames = {first[1]:.0f} ms, diff {first[2]:.5f}, exact repeats {first[3]:.2f}")


if __name__ == "__main__":
    main()
