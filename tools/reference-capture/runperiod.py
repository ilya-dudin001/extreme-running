"""Run-cycle period in a gameplay clip: compares runner-only crops (material colours,
aligned on the bbox bottom-centre) between game ticks.

usage: python runperiod.py CLIP_DIR T0 T1
Prints the distinct runner images in the window, the sequence of image ids with how
many ms each stayed, and the best period (ms) by mean mask difference.
"""
import csv, glob, json, os, sys
import cv2, numpy as np
import poses as P

clip, t0, t1 = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
fr = list(csv.DictReader(open(os.path.join(clip, "frames.csv"))))
meta = json.load(open(os.path.join(clip, "meta.json"))) if os.path.exists(os.path.join(clip, "meta.json")) else {}
trig = float(meta.get("trigger_ms", 0))
files = sorted(glob.glob(os.path.join(clip, "f_*.png")))
crops, ts = [], []
near = None
for i, p in enumerate(files):
    t = float(fr[i]["t_ms"]) - trig
    if not (t0 * 1000 <= t <= t1 * 1000):
        continue
    img = cv2.imread(p)
    M = P.masks(img, near)
    allm = M["hair"] | M["shirt"] | M["pants"] | M["skin"]
    ys, xs = np.nonzero(allm)
    if len(xs) < 30:
        continue
    cx = int(np.median(xs)); near = (cx, int(np.median(ys)))
    by = ys.max()
    pk = P.pack(img)
    c = np.where(allm, pk, -1)[by - 64:by + 2, cx - 32:cx + 32]
    if c.shape != (66, 64):
        continue
    crops.append(c); ts.append(t)
# dedupe consecutive identical runner images (camera-only changes)
ids, seq = [], []
for c, t in zip(crops, ts):
    k = None
    for j, u in enumerate(ids):
        if u.shape == c.shape and np.array_equal(u, c):
            k = j; break
    if k is None:
        ids.append(c); k = len(ids) - 1
    if not seq or seq[-1][0] != k:
        seq.append([k, t])
for a in range(len(seq)):
    seq[a].append((seq[a + 1][1] if a + 1 < len(seq) else ts[-1]) - seq[a][1])
print("distinct runner images:", len(ids), "pose changes:", len(seq))
print(" ".join(f"{k}:{d:.0f}" for k, t, d in seq))
# period by mask diff
best = []
T = np.array(ts)
for lag_ms in range(200, 1400, 17):
    ds = []
    for i, t in enumerate(ts):
        j = np.argmin(np.abs(T - (t + lag_ms)))
        if abs(T[j] - t - lag_ms) < 9:
            ds.append(float(((crops[i] >= 0) != (crops[j] >= 0)).mean()))
    if len(ds) > 5:
        best.append((np.mean(ds), lag_ms))
best.sort()
print("best lags (diff, ms):", [(round(d, 4), l) for d, l in best[:6]])
