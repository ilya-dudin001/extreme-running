"""Parallax of the pale background layers (sky-coloured pixels only).

usage: python parallax2.py CLIP_DIR Y0 Y1 [--lag 30] [--minv 165]
Only pixels whose B,G,R are all >= minv (sky / distant silhouettes) in both frames
take part, so the foreground, the runner and the HUD drop out. The foreground shift
comes from track.csv (cam_x) when present, else from the bottom band.
Prints per pair: layer dx, foreground dx, ratio; then the median ratio.
"""
import argparse, csv, glob, os
import cv2, numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("clip"); ap.add_argument("y0", type=int); ap.add_argument("y1", type=int)
ap.add_argument("--lag", type=int, default=30); ap.add_argument("--minv", type=int, default=165)
ap.add_argument("--fg", default="250-300")
a = ap.parse_args()
files = sorted(glob.glob(os.path.join(a.clip, "f_*.png")))


def best_dx(A, B, M, rng=40):
    best = (1e9, 0)
    W = A.shape[1]
    for dx in range(-rng, rng + 1):
        x0, x1 = max(0, dx), min(W, W + dx)
        m = M[0][:, x0:x1] & M[1][:, x0 - dx:x1 - dx]
        if m.sum() < 150:
            continue
        v = np.abs(A[:, x0:x1] - B[:, x0 - dx:x1 - dx])[m].mean()
        if v < best[0]:
            best = (v, dx)
    return best[1]


fy0, fy1 = map(int, a.fg.split("-"))
rat = []
for i in range(0, len(files) - a.lag, a.lag // 2):
    A = cv2.imread(files[i]).astype(np.int16); B = cv2.imread(files[i + a.lag]).astype(np.int16)
    la, lb = A[a.y0:a.y1], B[a.y0:a.y1]
    ma = (la >= a.minv).all(2); mb = (lb >= a.minv).all(2)
    dl = best_dx(la.sum(2), lb.sum(2), (ma, mb))
    fa, fb = A[fy0:fy1].sum(2), B[fy0:fy1].sum(2)
    ones = np.ones(fa.shape, bool)
    df = best_dx(fa, fb, (ones, ones))
    if abs(df) >= 6:
        rat.append(dl / df)
        print(i, "layer", dl, "fg", df, round(dl / df, 3))
print("median ratio", round(float(np.median(rat)), 3), "n", len(rat))
