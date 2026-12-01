"""Track score pop-ups ('100' etc.) and HUD changes in a gameplay clip.

usage: python popups.py CLIP_DIR [--y0 40 --y1 200]
Pop-up digits are drawn white with a dark outline; per frame the white pixels in the
play area (excluding the runner and HUD) are boxed. Prints first/last frame times, the
box per 100 ms and the colour histogram of the box (for the text colour).
"""
import argparse, csv, glob, os, collections
import cv2, numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("clip")
ap.add_argument("--y0", type=int, default=56)
ap.add_argument("--y1", type=int, default=200)
ap.add_argument("--rgb", default="ffffff")
a = ap.parse_args()
files = sorted(glob.glob(os.path.join(a.clip, "f_*.png")))
ts = [float(r["t_ms"]) for r in csv.DictReader(open(os.path.join(a.clip, "frames.csv")))]
col = np.array([int(a.rgb[4:6], 16), int(a.rgb[2:4], 16), int(a.rgb[0:2], 16)])
last = None
seen = []
for i, p in enumerate(files):
    img = cv2.imread(p)[a.y0:a.y1]
    m = (img == col).all(2)
    n, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(m.astype(np.uint8), np.ones((3, 9), np.uint8)))
    boxes = [st[k] for k in range(1, n) if st[k][4] > 25 and st[k][3] < 20]
    if boxes:
        b = max(boxes, key=lambda s: s[4])
        seen.append((ts[i], int(b[0]), int(b[1]) + a.y0, int(b[2]), int(b[3])))
if not seen:
    print("no popup"); raise SystemExit
print(f"first {seen[0][0]:.0f} ms, last {seen[-1][0]:.0f} ms, life {seen[-1][0]-seen[0][0]:.0f} ms")
nxt = -1
for t, x, y, w, h in seen:
    if t >= nxt:
        print(f"  t {t:7.0f} box x{x} y{y} w{w} h{h}")
        nxt = t + 100
