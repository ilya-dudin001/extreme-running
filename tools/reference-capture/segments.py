"""Split a clip into runs of identical frames (screen states) and report their timing.

usage: python segments.py CLIP_DIR [--region x0 y0 x1 y1] [--thresh N] [--keyframes OUT_DIR]
Prints: start_ms dur_ms n_frames diff_px_from_previous_state.
With --keyframes, writes the first frame of every state whose difference from the
previous *saved* keyframe exceeds --thresh pixels (for menu/transition timelines).
Used for menus, transitions, countdowns and HUD pop-up timings (game ticks are 33 ms).
"""
import argparse
import csv
import glob
import os

import cv2
import numpy as np


def load(clip):
    files = sorted(glob.glob(os.path.join(clip, "f_*.png")))
    with open(os.path.join(clip, "frames.csv")) as f:
        t = [float(r["t_ms"]) for r in csv.DictReader(f)]
    return files, t


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip")
    ap.add_argument("--region", nargs=4, type=int)
    ap.add_argument("--thresh", type=int, default=0)
    ap.add_argument("--keyframes")
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()
    files, ts = load(a.clip)
    prev, prev_key = None, None
    states = []
    for i, p in enumerate(files):
        img = cv2.imread(p)
        if a.region:
            x0, y0, x1, y1 = a.region
            img = img[y0:y1, x0:x1]
        if prev is None or np.any(img != prev):
            d = 0 if prev is None else int((np.abs(img.astype(int) - prev).sum(2) > 0).sum())
            states.append([ts[i], i, d])
            prev = img
            if a.keyframes and (prev_key is None or int((np.abs(img.astype(int) - prev_key).sum(2) > 0).sum()) > a.thresh):
                os.makedirs(a.keyframes, exist_ok=True)
                cv2.imwrite(os.path.join(a.keyframes, f"k_{i:05d}_{int(ts[i]):06d}ms.png"), cv2.imread(p))
                prev_key = img
    for k, (t, i, d) in enumerate(states):
        t_next = states[k + 1][0] if k + 1 < len(states) else ts[-1]
        if not a.quiet:
            print(f"{t:9.1f} {t_next - t:7.1f} {i:5d} {d:6d}")
    print(f"{len(states)} states")


if __name__ == "__main__":
    main()
