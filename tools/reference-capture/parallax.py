"""Parallax: horizontal shift of each screen band between frames, relative to the foreground.

usage: python parallax.py CLIP_DIR --bands "y0-y1,y0-y1,..." [--lag 8] [--step 4]
For frame pairs (i, i+lag) every band's shift dx is found by brute force (|dx| <= 40,
mean absolute difference, columns near the runner and the HUD masked out). The ratio
band_dx / foreground_dx (last band = foreground) is the parallax factor. Prints the
median factor per band over all pairs where the foreground moved >= 4 px.
"""
import argparse, csv, glob, os
import cv2, numpy as np
import poses as P

ap = argparse.ArgumentParser()
ap.add_argument("clip")
ap.add_argument("--bands", required=True)
ap.add_argument("--lag", type=int, default=8)
ap.add_argument("--step", type=int, default=6)
ap.add_argument("--fg", default=None, help="foreground band y0-y1 (default: last band)")
a = ap.parse_args()
files = sorted(glob.glob(os.path.join(a.clip, "f_*.png")))
bands = [tuple(map(int, b.split("-"))) for b in a.bands.split(",")]


def shift(g0, g1, mask):
    best = (1e9, 0)
    W = g0.shape[1]
    for dx in range(-40, 41):
        x0, x1 = max(0, dx), min(W, W + dx)
        d = np.abs(g1[:, x0 - dx:x1 - dx] - g0[:, x0:x1])
        m = mask[:, x0 - dx:x1 - dx] & mask[:, x0:x1]
        if m.sum() < 200:
            continue
        v = d[m].mean()
        if v < best[0]:
            best = (v, dx)
    return best[1], best[0]


ratios = {b: [] for b in bands}
raw = {b: [] for b in bands}
for i in range(0, len(files) - a.lag, a.step):
    f0 = cv2.imread(files[i]).astype(np.float32).sum(2)
    f1 = cv2.imread(files[i + a.lag]).astype(np.float32).sum(2)
    im0 = cv2.imread(files[i]); im1 = cv2.imread(files[i + a.lag])
    mask = np.ones(f0.shape, bool)
    mask[:56] = False
    for im in (im0, im1):
        M = P.masks(im)
        r = M["hair"] | M["shirt"] | M["pants"] | M["skin"]
        xs = np.nonzero(r.any(0))[0]
        if len(xs):
            mask[:, max(0, xs.min() - 6):xs.max() + 7] = False
    res = {}
    for b in bands:
        y0, y1 = b
        g0, g1 = f0[y0:y1], f1[y0:y1]
        tex = np.abs(np.gradient(g0, axis=1)) > 6
        res[b] = shift(g0, g1, mask[y0:y1] & tex)
    fg = bands[-1]
    if abs(res[fg][0]) >= 4:
        for b in bands:
            ratios[b].append(res[b][0] / res[fg][0])
            raw[b].append(res[b][0])
for b in bands:
    r = np.array(ratios[b])
    print(f"band y{b[0]}-{b[1]}: factor median {np.median(r):.3f} (n={len(r)}, p25 {np.percentile(r,25):.3f}, p75 {np.percentile(r,75):.3f})")
