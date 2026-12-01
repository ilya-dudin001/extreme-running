"""Track the runner and the camera in a captured clip.

usage:
  python track.py build-palette OUT.npy FRAME.png x0 y0 x1 y1 [FRAME2.png x0 y0 x1 y1 ...]
      Learns the runner's exact pixel-art palette: colours inside the given
      boxes that never occur outside them (in any of the given frames).
  python track.py track CLIP_DIR [--palette P.npy] [--overlay N]
      Writes CLIP_DIR/track.csv and (with --overlay N) every N-th frame with
      the bounding box drawn into CLIP_DIR/overlay/.

track.csv columns (phone-screen pixels, y down):
  idx,t_ms,changed,found,sx,sy,top,w,h,cam_dx,cam_dy,cam_x,cam_y,wx,wy
  sx,sy   bottom-centre of the runner on screen
  cam_*   camera motion estimated from the scenery (world = screen + cam)
  wx,wy   bottom-centre in world pixels (relative to the first frame)
"""
from __future__ import annotations

import argparse
import csv
import glob
import os

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PAL = os.path.join(HERE, "..", "..", "references", "private", "templates", "runner_palette.npy")
HUD_RECTS = [(0, 0, 240, 22), (160, 0, 240, 52), (0, 300, 240, 320)]  # flag/score/FLOW/softkeys


def pack(img: np.ndarray) -> np.ndarray:
    img = img.astype(np.int32)
    return (img[..., 0] << 16) | (img[..., 1] << 8) | img[..., 2]


def build_palette(out: str, specs: list[tuple[str, int, int, int, int]]) -> None:
    inside: set[int] = set()
    outside: set[int] = set()
    for path, x0, y0, x1, y1 in specs:
        p = pack(cv2.imread(path))
        m = np.zeros(p.shape, bool)
        m[y0:y1, x0:x1] = True
        inside |= set(np.unique(p[m]).tolist())
        outside |= set(np.unique(p[~m]).tolist())
    pal = np.array(sorted(inside - outside), dtype=np.int32)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    np.save(out, pal)
    print(f"palette: {len(pal)} colours ({len(inside)} inside, {len(inside & outside)} shared, dropped)")


def runner_mask(frame: np.ndarray, pal: np.ndarray) -> np.ndarray:
    m = np.isin(pack(frame), pal)
    for x0, y0, x1, y1 in HUD_RECTS:
        m[y0:y1, x0:x1] = False
    return m


def find_runner(frame, pal, prev=None):
    m = runner_mask(frame, pal).astype(np.uint8)
    if m.sum() < 15:
        return None
    # merge body parts separated by outline / non-palette pixels
    md = cv2.dilate(m, np.ones((7, 5), np.uint8))
    n, lab, stats, cent = cv2.connectedComponentsWithStats(md, connectivity=8)
    best, best_score = None, -1e9
    for i in range(1, n):
        area = int((m[lab == i]).sum())
        if area < 15:
            continue
        cx, cy = cent[i]
        score = area
        if prev is not None:
            score -= 4.0 * np.hypot(cx - prev[0], cy - prev[1])
        if score > best_score:
            best, best_score = i, score
    if best is None:
        return None
    ys, xs = np.nonzero((lab == best) & (m > 0))
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    # palette pixels exclude the 1px black outline -> pad by 1
    return dict(sx=(x0 + x1) / 2.0, sy=float(y1 + 1), top=float(y0 - 1), w=int(x1 - x0 + 3), h=int(y1 - y0 + 3),
                cx=float(xs.mean()), cy=float(ys.mean()))


def cam_shift(prev: np.ndarray, cur: np.ndarray, excl: list, rng: int = 24, pred=None, win: int = 8, band=None):
    """Scenery shift between frames: returns (dx, dy) such that
    cur(x, y) ~= prev(x + dx, y + dy), i.e. the camera moved by (dx, dy)."""
    g0 = cv2.cvtColor(prev, cv2.COLOR_BGR2GRAY).astype(np.float32)
    g1 = cv2.cvtColor(cur, cv2.COLOR_BGR2GRAY).astype(np.float32)
    H, W = g0.shape
    tpl = g1[rng:H - rng, rng:W - rng]
    mask = np.ones_like(tpl)
    for x0, y0, x1, y1 in excl:
        mask[max(0, y0 - rng):max(0, y1 - rng), max(0, x0 - rng):max(0, x1 - rng)] = 0
    if band is not None:  # only the foreground band around the runner (far layers scroll slower: parallax)
        b0, b1 = max(0, band[0] - rng), max(0, band[1] - rng)
        mask[:b0, :] = 0
        mask[b1:, :] = 0
    # ignore flat sky (no information, and it is a parallax layer)
    gy, gx = np.gradient(tpl)
    mask *= (np.hypot(gx, gy) > 6).astype(np.float32)
    if mask.sum() < 200:
        return 0, 0, 0.0
    res = cv2.matchTemplate(g0, tpl, cv2.TM_SQDIFF, mask=mask)
    if pred is not None:
        # repeating scenery (fence posts) aliases: only accept shifts near the
        # camera's current velocity
        px, py = int(round(pred[0])) + rng, int(round(pred[1])) + rng
        lim = np.full_like(res, np.inf)
        y0, y1 = max(0, py - win), min(res.shape[0], py + win + 1)
        x0, x1 = max(0, px - win), min(res.shape[1], px + win + 1)
        lim[y0:y1, x0:x1] = res[y0:y1, x0:x1]
        res = lim
    _, _, mn, _ = cv2.minMaxLoc(res)
    dx, dy = mn[0] - rng, mn[1] - rng
    q = float(res[mn[1], mn[0]] / mask.sum())
    return dx, dy, q


def track(clip: str, pal_path: str, overlay: int = 0) -> list[dict]:
    pal = np.load(pal_path)
    files = sorted(glob.glob(os.path.join(clip, "f_*.png")))
    with open(os.path.join(clip, "frames.csv")) as f:
        fr = list(csv.DictReader(f))
    rows, prev_pos, prev_img = [], None, None
    camx = camy = 0
    last_change_img = None
    pred = (0, 0)
    for i, path in enumerate(files):
        img = cv2.imread(path)
        changed = int(fr[i]["changed"]) if i < len(fr) else 1
        hint = int(fr[i].get("hint") or 0) if i < len(fr) else 0

        r = find_runner(img, pal, prev_pos)
        dx = dy = 0
        if last_change_img is not None and changed:
            excl = list(HUD_RECTS) + ([(0, 0, 240, 80)] if hint else [])
            if r:
                excl.append((int(r["sx"] - r["w"] / 2) - 3, int(r["top"]) - 3,
                             int(r["sx"] + r["w"] / 2) + 3, int(r["sy"]) + 3))
            band = (int(r["top"]) - 20, int(r["sy"]) + 70) if r else None
            dx, dy, _ = cam_shift(last_change_img, img, excl, pred=pred, band=band)
            pred = (dx, dy)
        if changed:
            last_change_img = img
        camx += dx
        camy += dy
        row = dict(idx=i, t_ms=float(fr[i]["t_ms"]) if i < len(fr) else None, changed=changed,
                   found=int(r is not None), cam_dx=dx, cam_dy=dy, cam_x=camx, cam_y=camy)
        if r:
            prev_pos = (r["cx"], r["cy"])
            row.update(sx=r["sx"], sy=r["sy"], top=r["top"], w=r["w"], h=r["h"],
                       wx=r["sx"] + camx, wy=r["sy"] + camy)
        rows.append(row)
        if overlay and i % overlay == 0:
            od = os.path.join(clip, "overlay")
            os.makedirs(od, exist_ok=True)
            o = img.copy()
            if r:
                x0 = int(r["sx"] - r["w"] / 2)
                cv2.rectangle(o, (x0, int(r["top"])), (x0 + r["w"] - 1, int(r["sy"])), (0, 255, 0), 1)
                cv2.circle(o, (int(r["sx"]), int(r["sy"])), 2, (255, 0, 255), -1)
            cv2.putText(o, f"{i} cam {camx},{camy}", (2, 70), cv2.FONT_HERSHEY_PLAIN, 0.8, (0, 0, 255), 1)
            cv2.imwrite(os.path.join(od, f"o_{i:05d}.png"), o)
    cols = ["idx", "t_ms", "changed", "found", "sx", "sy", "top", "w", "h",
            "cam_dx", "cam_dy", "cam_x", "cam_y", "wx", "wy"]
    with open(os.path.join(clip, "track.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, cols)
        w.writeheader()
        for r in rows:
            w.writerow({k: (round(r[k], 2) if isinstance(r.get(k), float) else r.get(k, "")) for k in cols})
    return rows


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build-palette")
    b.add_argument("out")
    b.add_argument("spec", nargs="+")
    t = sub.add_parser("track")
    t.add_argument("clip")
    t.add_argument("--palette", default=DEFAULT_PAL)
    t.add_argument("--overlay", type=int, default=0)
    a = ap.parse_args()
    if a.cmd == "build-palette":
        s = a.spec
        specs = [(s[k], int(s[k + 1]), int(s[k + 2]), int(s[k + 3]), int(s[k + 4])) for k in range(0, len(s), 5)]
        build_palette(a.out, specs)
    else:
        rows = track(a.clip, a.palette, a.overlay)
        print(f"{len(rows)} frames, runner found in {sum(r['found'] for r in rows)}")




