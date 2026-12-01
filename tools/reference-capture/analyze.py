"""Per-clip analysis helpers + event extraction.

usage: python analyze.py summary CLIP_DIR [CLIP_DIR...]    # quick per-clip numbers (json)
       python analyze.py sheet CLIP_DIR OUT.png --from F --to T [--step S] [--cols 8] [--crop W H]
             contact sheet (x2 nearest) of frames F..T, cropped around the runner,
             with frame number, game time and key presses stamped on each tile.

All times are ms on the capture clock (t=0 at recording start; the run-start
Ok is pressed at pre=300 ms). 'run time' = t_ms - ok_press_ms.
"""
from __future__ import annotations

import argparse
import csv
import json
import os

import cv2
import numpy as np


def load(clip):
    with open(os.path.join(clip, "track.csv")) as f:
        tr = list(csv.DictReader(f))
    with open(os.path.join(clip, "keys.csv")) as f:
        keys = list(csv.DictReader(f))
    meta = json.load(open(os.path.join(clip, "meta.json")))
    rows = []
    for r in tr:
        d = {k: (float(v) if v not in ("", None) else None) for k, v in r.items()}
        rows.append(d)
    if "trigger_ms" in meta:  # session clips: t=0 is the trigger moment
        ok = float(meta["trigger_ms"])
    else:  # batch clips: t=0 is the Ok that starts the run
        ok = next((float(k["t_ms"]) for k in keys if k["key"] == "lsoft" and k["action"] == "down"), 300.0)
    presses = [(float(k["t_ms"]) - ok, k["key"]) for k in keys
               if k["action"] == "down" and k["key"] not in ("lsoft", "trigger", "hint")]
    return rows, presses, ok, meta


def updates(rows):
    """Keep only frames where the screen changed (real game frames)."""
    return [r for r in rows if r["changed"] and r["found"]]


def smooth_speed(rows, ok, t_from, t_to):
    pts = [(r["t_ms"] - ok, r["wx"]) for r in updates(rows) if t_from <= r["t_ms"] - ok <= t_to]
    if len(pts) < 3:
        return None
    t, x = np.array(pts).T
    return float(np.polyfit(t / 1000.0, x, 1)[0])


def game_tick_ms(rows):
    ts = [r["t_ms"] for r in rows if r["changed"]]
    d = np.diff(ts)
    return float(np.median(d)) if len(d) else None


def summary(clip):
    rows, presses, ok, meta = load(clip)
    u = updates(rows)
    wy = np.array([r["wy"] for r in u])
    wx = np.array([r["wx"] for r in u])
    t = np.array([r["t_ms"] - ok for r in u])
    out = {"clip": os.path.basename(clip), "presses": presses, "tick_ms": game_tick_ms(rows),
           "h_med": float(np.median([r["h"] for r in u])) if u else None}
    out["t_min_wy"] = float(t[np.argmin(wy)]) if len(t) else None
    out["min_wy"] = float(wy.min()) if len(t) else None
    out["max_wy"] = float(wy.max()) if len(t) else None
    out["final_wx"] = float(wx[-1]) if len(t) else None
    return out


def sheet(clip, out, f0=0, f1=10**9, step=1, cols=8, crop=(96, 120), scale=2, only_changed=True, center=None, t_range=None, n_tiles=None):
    rows, presses, ok, meta = load(clip)
    if t_range is not None:  # seconds relative to t=0 (trigger / run start)
        f0 = next(i for i, r in enumerate(rows) if r["t_ms"] - ok >= t_range[0] * 1000)
        f1 = max(i for i, r in enumerate(rows) if r["t_ms"] - ok <= t_range[1] * 1000)
    f1 = min(f1, len(rows) - 1)
    idxs = [i for i in range(f0, f1 + 1, step) if (not only_changed or rows[i]["changed"])]
    if n_tiles and len(idxs) > n_tiles:  # evenly pick n real game frames
        idxs = [idxs[int(round(k * (len(idxs) - 1) / (n_tiles - 1)))] for k in range(n_tiles)]
    tiles = []
    pk = [(t + ok, k) for t, k in presses]
    prev_t = rows[idxs[0] - 1]["t_ms"] if idxs and idxs[0] > 0 else -1e9
    for i in idxs:
        r = rows[i]
        img = cv2.imread(os.path.join(clip, f"f_{i:05d}.png"))
        cw, ch = crop
        if center:
            cx, cy = center
        elif r["found"]:
            cx, cy = r["sx"], r["sy"] - 26
        else:
            cx, cy = 120, 160
        x0 = int(min(max(cx - cw / 2, 0), 240 - cw))
        y0 = int(min(max(cy - ch * 0.55, 0), 320 - ch))
        c = img[y0:y0 + ch, x0:x0 + cw].copy()
        c = cv2.resize(c, None, fx=scale, fy=scale, interpolation=cv2.INTER_NEAREST)
        band = np.full((28, c.shape[1], 3), 255, np.uint8)
        cv2.putText(band, f"#{i} t={r['t_ms'] - ok:+.0f}ms", (3, 11), cv2.FONT_HERSHEY_PLAIN, 0.85, (0, 0, 0), 1)
        hit = [k for t, k in pk if prev_t < t <= r["t_ms"]]
        if hit:
            cv2.putText(band, "PRESS " + "+".join(hit).upper(), (3, 24), cv2.FONT_HERSHEY_PLAIN, 0.85, (0, 0, 220), 1)
            cv2.rectangle(c, (0, 0), (c.shape[1] - 1, c.shape[0] - 1), (0, 0, 255), 3)
        prev_t = r["t_ms"]
        tiles.append(np.vstack([band, c]))
    if not tiles:
        raise SystemExit("no frames")
    h, w = tiles[0].shape[:2]
    rows_n = (len(tiles) + cols - 1) // cols
    S = np.full((rows_n * (h + 4) + 4, cols * (w + 4) + 4, 3), 200, np.uint8)
    for k, tl in enumerate(tiles):
        rr, cc = divmod(k, cols)
        S[4 + rr * (h + 4):4 + rr * (h + 4) + h, 4 + cc * (w + 4):4 + cc * (w + 4) + w] = tl
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    cv2.imwrite(out, S)
    return len(tiles)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("summary")
    s.add_argument("clips", nargs="+")
    h = sub.add_parser("sheet")
    h.add_argument("clip")
    h.add_argument("out")
    h.add_argument("--from", dest="f0", type=int, default=0)
    h.add_argument("--to", dest="f1", type=int, default=10**9)
    h.add_argument("--t", type=float, nargs=2, default=None, help="time range in s relative to t=0")
    h.add_argument("--step", type=int, default=1)
    h.add_argument("--cols", type=int, default=8)
    h.add_argument("--crop", type=int, nargs=2, default=[96, 120])
    h.add_argument("--all", action="store_true", help="include duplicate frames")
    a = ap.parse_args()
    if a.cmd == "summary":
        for c in a.clips:
            print(json.dumps(summary(c)))
    else:
        print(sheet(a.clip, a.out, a.f0, a.f1, a.step, a.cols, tuple(a.crop), only_changed=not a.all, t_range=a.t), "tiles")



