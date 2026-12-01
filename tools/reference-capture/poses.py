"""Per-tick pose numbers of the runner in a gameplay (or Moves-page) clip.

usage: python poses.py CLIP_DIR [--t0 S --t1 S] [--bg flat]
For every *changed* frame (= one game tick, 33 ms) inside the window:
  * runner mask from material colours (hair, skin, shirt, pants, shoes, wrist bands);
  * bbox w/h, bottom-centre on screen;
  * centroids of hair, shirt, pants and shoes;
  * body angle = direction pants->hair, 0 = upright, + = leaning forward (facing-relative),
    unwrapped over time (flips accumulate 360 per turn);
  * spread of the shoes (stride, px) and shoe height above the bbox bottom.
Writes CLIP_DIR/poses.csv and prints a compact table.
The material colours are measured on screen (see VISUAL_FINDINGS.md); they classify
pixels only and are not written anywhere else.
"""
from __future__ import annotations

import argparse
import hashlib
import csv
import glob
import json
import math
import os

import cv2
import numpy as np

MAT = {  # RGB hex lists measured on the Moves pages (flat background)
    "hair": ["de5500", "bd4d00", "9c3c00", "e77500", "a54100", "911f00", "f79200", "f77900", "e78200"],
    "shirt": ["e70000", "ef0000", "a50800", "ad0808", "631408", "730c08"],
    "pants": ["42494a", "525d6b", "6b7994", "848ea5", "423c5a"],
    "skin": ["ffd794", "e7aa6b", "bd7942", "f7ba7b", "e7a66b", "a55129", "fff3bd", "de9e5a", "f7ba73",
             "ffe3ad", "a56531", "de9663", "ffcb84", "7b2c00", "5a2400", "734521", "b58e4a"],
}
HUD = [(0, 0, 240, 22), (160, 0, 240, 52), (0, 300, 240, 320)]


def packs(hexes):
    return np.array([int(h[4:6], 16) << 16 | int(h[2:4], 16) << 8 | int(h[0:2], 16) for h in hexes], np.int32)


def pack(img):
    img = img.astype(np.int32)
    return (img[..., 0] << 16) | (img[..., 1] << 8) | img[..., 2]


def masks(img, near=None):
    p = pack(img)
    out = {k: np.isin(p, packs(v)) for k, v in MAT.items()}
    for x0, y0, x1, y1 in HUD:
        for m in out.values():
            m[y0:y1, x0:x1] = False
    if near is not None:  # keep only the neighbourhood of the last position
        cx, cy = near
        win = np.zeros(p.shape, bool)
        win[max(0, int(cy) - 60):int(cy) + 60, max(0, int(cx) - 60):int(cx) + 60] = True
        for m in out.values():
            m &= win
    return out


def centroid(m):
    ys, xs = np.nonzero(m)
    if len(xs) < 3:
        return None
    return float(xs.mean()), float(ys.mean())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip")
    ap.add_argument("--t0", type=float, default=-1e9)
    ap.add_argument("--t1", type=float, default=1e9)
    ap.add_argument("--facing", type=int, default=0, help="force facing (+1 right, -1 left)")
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()
    files = sorted(glob.glob(os.path.join(a.clip, "f_*.png")))
    with open(os.path.join(a.clip, "frames.csv")) as f:
        fr = list(csv.DictReader(f))
    meta = json.load(open(os.path.join(a.clip, "meta.json"))) if os.path.exists(os.path.join(a.clip, "meta.json")) else {}
    trig = float(meta.get("trigger_ms", 0))
    facing = a.facing or int(meta.get("facing", 1) or 1)
    rows, near, prev_ang, unwrap = [], None, None, 0.0
    for i, p in enumerate(files):
        t = float(fr[i]["t_ms"]) - trig
        if not (a.t0 * 1000 <= t <= a.t1 * 1000) or fr[i]["changed"] != "1":
            continue
        img = cv2.imread(p)
        M = masks(img, near)
        body = M["hair"] | M["shirt"] | M["pants"]
        c = {k: centroid(M[k]) for k in M}
        if c["hair"] is None or c["pants"] is None:
            continue
        allm = body | M["skin"]
        ys, xs = np.nonzero(cv2.dilate(allm.astype(np.uint8), np.ones((3, 3), np.uint8)) & 0 | allm)
        # largest blob near the hair
        n, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(allm.astype(np.uint8), np.ones((5, 5), np.uint8)))
        hx, hy = c["hair"]
        li = lab[int(hy), int(hx)]
        sel = (lab == li) & allm if li else allm
        ys, xs = np.nonzero(sel)
        x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
        near = ((x0 + x1) / 2, (y0 + y1) / 2)
        dx = (c["hair"][0] - c["pants"][0]) * facing
        dy = c["pants"][1] - c["hair"][1]
        ang = math.degrees(math.atan2(dx, dy))
        if prev_ang is not None:
            d = ang - prev_ang
            d = (d + 180) % 360 - 180
            unwrap += d
        else:
            unwrap = ang
        prev_ang = ang
        pk = pack(img)
        crop = np.where(sel, pk, -1)[y0:y1 + 1, x0:x1 + 1]
        hsh = hashlib.md5(crop.tobytes() + bytes(str(crop.shape), "ascii")).hexdigest()[:8]
        rows.append(dict(idx=i, img=hsh, t_ms=round(t, 1), x0=int(x0), y0=int(y0), w=int(x1 - x0 + 1), h=int(y1 - y0 + 1),
                         bx=round((x0 + x1) / 2, 1), by=int(y1), body_deg=round(unwrap, 1),
                         hair_dx=round(dx, 1), hair_dy=round(dy, 1)))
    cols = list(rows[0].keys()) if rows else []
    with open(os.path.join(a.clip, "poses.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, cols)
        w.writeheader()
        w.writerows(rows)
    if not a.quiet:
        for r in rows:
            print(f"{r['t_ms']:8.1f} w{r['w']:3d} h{r['h']:3d} by{r['by']:4d} body{r['body_deg']:7.1f}")
    print(f"{len(rows)} ticks")


if __name__ == "__main__":
    main()
