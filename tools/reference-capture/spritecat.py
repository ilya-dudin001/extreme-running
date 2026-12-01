"""Animation frame catalogue for a clip with a static background (Moves pages, menus).

usage: python spritecat.py CLIP_DIR [--out DIR] [--region x0 y0 x1 y1] [--scale 4]

1. Finds the area that changes during the clip (union of changed pixels), or uses --region.
2. Per frame, the sprite = pixels inside that area that differ from the flat background
   colour, minus pixels that never change (static text).
3. Each distinct sprite image (cropped to its own bbox, position-independent) gets an id.
4. Prints the timeline: id, start ms, duration ms (game ticks = 33.3 ms), bbox x0 y0 w h.
   Detects the loop (shortest period of the id sequence) and prints frames/loop and
   per-frame durations in ticks.
Writes summary.json and (with --out) one PNG per unique sprite (x scale, nearest) plus
sheet.png. Those PNGs are screen crops of the original: keep them in references/private/.
"""
from __future__ import annotations

import argparse
import csv
import glob
import hashlib
import json
import os

import cv2
import numpy as np

TICK = 1000 / 30


def load(clip):
    files = sorted(glob.glob(os.path.join(clip, "f_*.png")))
    with open(os.path.join(clip, "frames.csv")) as f:
        ts = [float(r["t_ms"]) for r in csv.DictReader(f)]
    return [cv2.imread(p) for p in files], ts


def analyse(clip, region=None, bg=None):
    imgs, ts = load(clip)
    stack = np.stack(imgs).astype(np.int16)
    if region is None:
        var = (np.abs(stack - stack[0]).sum(3) > 0).any(0)
        var[:16] = False  # title bar
        ys, xs = np.nonzero(var)
        if len(xs) == 0:
            return None
        region = (int(xs.min()) - 2, int(ys.min()) - 2, int(xs.max()) + 3, int(ys.max()) + 3)
    x0, y0, x1, y1 = region
    sub = stack[:, y0:y1, x0:x1]
    if bg is None:
        flat = sub.reshape(-1, 3)
        vals, cnt = np.unique(flat, axis=0, return_counts=True)
        bg = vals[cnt.argmax()]
    bg = np.array(bg, np.int16)
    nonbg = (np.abs(sub - bg).sum(3) > 0)
    static = nonbg.all(0)
    ids, seq, crops = {}, [], {}
    for i in range(len(imgs)):
        m = nonbg[i] & ~static
        if m.sum() == 0:
            seq.append((None, None))
            continue
        yy, xx = np.nonzero(m)
        bx0, bx1, by0, by1 = xx.min(), xx.max() + 1, yy.min(), yy.max() + 1
        crop = sub[i, by0:by1, bx0:bx1].copy()
        cm = m[by0:by1, bx0:bx1]
        crop[~cm] = -1
        h = hashlib.md5(crop.tobytes() + bytes(crop.shape[:2])).hexdigest()[:10]
        if h not in ids:
            ids[h] = len(ids)
            img = sub[i, by0:by1, bx0:bx1].astype(np.uint8).copy()
            crops[ids[h]] = img
        seq.append((ids[h], (int(bx0 + x0), int(by0 + y0), int(bx1 - bx0), int(by1 - by0))))
    # timeline of runs
    runs = []
    for i, (sid, bb) in enumerate(seq):
        if runs and runs[-1]["id"] == sid and runs[-1]["bbox"] == bb:
            continue
        runs.append({"id": sid, "t": ts[i], "bbox": bb})
    for k in range(len(runs)):
        runs[k]["dur"] = (runs[k + 1]["t"] if k + 1 < len(runs) else ts[-1]) - runs[k]["t"]
    # loop: shortest period p over the inner runs (drop first/last, which are cut)
    inner = runs[1:-1]
    key = [(r["id"], r["bbox"]) for r in inner]
    period = None
    for p in range(1, len(key) // 2 + 1):
        if all(key[k] == key[k + p] for k in range(len(key) - p)):
            period = p
            break
    loop = None
    if period:
        cyc = inner[:period]
        reps = len(inner) / period
        # durations per position averaged over repeats
        durs = []
        for j in range(period):
            d = [inner[k]["dur"] for k in range(j, len(inner), period)]
            durs.append(round(float(np.median(d)) / TICK, 2))
        loop = {"period_runs": period, "repeats_seen": round(reps, 2),
                "ids": [r["id"] for r in cyc], "bbox": [r["bbox"] for r in cyc], "ticks": durs,
                "loop_ms": round(sum(durs) * TICK, 1), "unique_sprites_in_loop": len(set(r["id"] for r in cyc))}
    return {"region": region, "bg": [int(v) for v in bg[::-1]], "n_unique": len(ids), "runs": runs, "loop": loop}, crops


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip")
    ap.add_argument("--out")
    ap.add_argument("--region", nargs=4, type=int)
    ap.add_argument("--scale", type=int, default=4)
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()
    res, crops = analyse(a.clip, a.region)
    if not a.quiet:
        for r in res["runs"]:
            print(f"id {r['id']!s:>4} t {r['t']:8.1f} dur {r['dur']:6.1f} ({r['dur'] / TICK:4.1f}t) bbox {r['bbox']}")
    print("unique sprites:", res["n_unique"], "loop:", json.dumps(res["loop"]))
    with open(os.path.join(a.clip, "summary.json"), "w") as f:
        json.dump(res, f, indent=1)
    if a.out:
        os.makedirs(a.out, exist_ok=True)
        s = a.scale
        tiles = []
        for k, c in crops.items():
            big = cv2.resize(c, (c.shape[1] * s, c.shape[0] * s), interpolation=cv2.INTER_NEAREST)
            cv2.imwrite(os.path.join(a.out, f"s{k:02d}.png"), big)
            tiles.append((k, big))
        H = max(t.shape[0] for _, t in tiles) + 14
        W = sum(t.shape[1] + 6 for _, t in tiles)
        sheet = np.full((H, W, 3), 230, np.uint8)
        x = 0
        for k, t in tiles:
            sheet[14:14 + t.shape[0], x:x + t.shape[1]] = t
            cv2.putText(sheet, str(k), (x + 2, 11), cv2.FONT_HERSHEY_PLAIN, 0.9, (0, 0, 0), 1)
            x += t.shape[1] + 6
        cv2.imwrite(os.path.join(a.out, "sheet.png"), sheet)


if __name__ == "__main__":
    main()
