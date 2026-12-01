"""Record the emulator screen at a fixed rate while replaying a key script.

usage:
  python capture.py SCENARIO.json OUT_DIR [--fps 60] [--dur 4.0] [--pre 0.3]

SCENARIO.json is either a list of events or an object
  {"setup": [["key", hold_s, gap_s], ...],   # untimed menu navigation (optional)
   "events": [{"t": 0, "key": "6", "action": "down"}, ...],
   "duration": 4.0}
Event times are ms relative to the start of recording + --pre seconds, so the
first frames always show the state *before* the first key.

Output in OUT_DIR:
  f_00000.png ...   phone screen at 1:1 (240x320), every captured tick
  frames.csv        idx,t_ms,changed      (changed = differs from previous frame)
  keys.csv          t_ms,key,action        (actual SendInput time, same clock)
  meta.json         fps, box, scenario, timing stats
"""
from __future__ import annotations

import argparse
import json
import os
import threading
import time

import cv2
import mss
import numpy as np

import winutil as wu


def load_scenario(path: str):
    with open(path, encoding="utf-8") as f:
        sc = json.load(f)
    if isinstance(sc, list):
        sc = {"events": sc}
    sc.setdefault("setup", [])
    sc.setdefault("events", [])
    return sc


TEMPL_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "references", "private", "templates")


def _templ_match(frame: np.ndarray, name: str, x: int, y: int) -> bool:
    """True if the white/black pixels of a saved UI template appear at (x, y)."""
    t = cv2.imread(os.path.join(TEMPL_DIR, name))
    if t is None:
        raise FileNotFoundError(f"template {name} missing in {TEMPL_DIR}")
    reg = frame[y:y + t.shape[0], x:x + t.shape[1]].astype(int)
    tw = t.min(axis=2) > 230
    tb = t.max(axis=2) < 40
    ok_w = (reg.min(axis=2) > 200)[tw].mean() if tw.any() else 1
    ok_b = (reg.max(axis=2) < 70)[tb].mean() if tb.any() else 1
    return ok_w > 0.9 and ok_b > 0.8


def grab_phone(sct, hwnd) -> np.ndarray:
    img = wu.grab_client(sct, hwnd)
    return wu.phone_frame(img, wu.find_screen_box(img))


def wait_for(sct, hwnd, pred, timeout: float) -> bool:
    end = time.perf_counter() + timeout
    while time.perf_counter() < end:
        if pred(grab_phone(sct, hwnd)):
            return True
        time.sleep(0.03)
    return False


def _templ_close(frame, name, x, y, tol=12.0) -> bool:
    t = cv2.imread(os.path.join(TEMPL_DIR, name))
    reg = frame[y:y + t.shape[0], x:x + t.shape[1]].astype(float)
    return reg.shape == t.shape and float(np.abs(reg - t).mean()) < tol


def is_paused(f):
    return _templ_close(f, "paused.png", 80, 0, tol=2.5) or (
        os.path.exists(os.path.join(TEMPL_DIR, "paused_headless.png")) and _templ_close(f, "paused_headless.png", 80, 0, tol=2.5))


def is_ok_prompt(f):
    # window capture and headless (libretro) rendering place the label 1 px apart
    return _templ_match(f, "ok.png", 0, 306) or _templ_match(f, "ok_headless.png", 0, 306)


def run_setup(steps, hwnd):
    """Setup steps: [key, hold, gap] | ["wait", s] | ["waitok", timeout, settle]
    ("waitok" waits for the in-game 'Ok' soft label, then presses it) |
    ["waitnook", timeout] (waits until no 'Ok' label is shown)."""
    sct = mss.MSS() if hasattr(mss, "MSS") else mss.mss()
    for step in steps:
        if not isinstance(step, list):
            step = [step]
        key = step[0]
        if key == "wait":
            time.sleep(step[1])
        elif key == "waitok":
            if not wait_for(sct, hwnd, is_ok_prompt, step[1] if len(step) > 1 else 15):
                raise RuntimeError("timeout waiting for Ok prompt")
            time.sleep(step[2] if len(step) > 2 else 0.2)
            if len(step) < 4 or step[3]:
                wu.tap("lsoft")
            time.sleep(0.2)
        elif key == "expect_paused":
            if not wait_for(sct, hwnd, is_paused, step[1] if len(step) > 1 else 3):
                raise RuntimeError("expected the pause menu but it is not on screen; stopping")
        elif key == "waitnook":
            wait_for(sct, hwnd, lambda f: not is_ok_prompt(f), step[1] if len(step) > 1 else 5)
        else:
            hold = step[1] if len(step) > 1 else 0.08
            gap = step[2] if len(step) > 2 else 0.35
            wu.tap(key, hold)
            time.sleep(gap)


def run(sc: dict, out: str, fps: float, dur: float | None, pre: float, title: str = "FreeJ2ME"):
    os.makedirs(out, exist_ok=True)
    for old in os.listdir(out):  # drop frames of an earlier, longer take
        if old.startswith("f_") and old.endswith(".png"):
            os.remove(os.path.join(out, old))
    hwnd = wu.find_window(title)
    wu.focus(hwnd)
    run_setup(sc["setup"], hwnd)

    events = sorted(sc["events"], key=lambda e: e["t"])
    if dur is None:
        dur = sc.get("duration") or (max([e["t"] for e in events] + [0]) / 1000 + 1.5)
    total = pre + dur

    sct = mss.MSS() if hasattr(mss, "MSS") else mss.mss()
    first = wu.grab_client(sct, hwnd)
    box = wu.find_screen_box(first)
    x, y, _, _ = wu.client_rect(hwnd)
    mon = {"left": x + box[0], "top": y + box[1], "width": 240 * box[2], "height": 320 * box[2]}

    key_log: list[tuple[float, str, str]] = []
    # tutorial/hint bubbles are auto-confirmed; the game keeps running under
    # them, st["paused"] only reports how long a bubble covered the screen
    st = {"paused": 0.0, "since": None, "auto_ok": sc.get("auto_ok", True)}
    t0 = time.perf_counter()

    def key_thread():
        for e in events:
            while True:
                # hint bubbles do NOT freeze the game (verified), so no shift
                target = t0 + pre + e["t"] / 1000.0
                d = target - time.perf_counter()
                if d <= 0:
                    break
                time.sleep(min(d, 0.002) if d > 0.003 else 0)
            wu.send_key(e["key"], e["action"] == "down")
            key_log.append(((time.perf_counter() - t0) * 1000.0, e["key"], e["action"]))

    th = threading.Thread(target=key_thread, daemon=True)
    th.start()

    frames: list[np.ndarray] = []
    times: list[float] = []
    period = 1.0 / fps
    n = 0
    paused_flags: list[int] = []
    while True:
        target = t0 + n * period
        now = time.perf_counter()
        if now - t0 > total:
            break
        if now < target:
            d = target - now
            if d > 0.002:
                time.sleep(d - 0.0015)
            while time.perf_counter() < target:
                pass
        ts = (time.perf_counter() - t0) * 1000.0
        img = np.asarray(sct.grab(mon))[:, :, :3]
        s = box[2]
        if s > 1:
            img = img[s // 2::s, s // 2::s]
        img = np.ascontiguousarray(img)
        frames.append(img)
        times.append(ts)
        pz = 0
        if st["auto_ok"] and ts > (pre + 0.6) * 1000 and is_ok_prompt(img):
            pz = 1
            if st["since"] is None:
                st["since"] = ts
                key_log.append((ts, "hint", "shown"))
            elif ts - st["since"] > 400 and not st.get("pressed"):
                wu.send_key("lsoft", True)
                time.sleep(0.06)
                wu.send_key("lsoft", False)
                st["pressed"] = True
                key_log.append(((time.perf_counter() - t0) * 1000.0, "lsoft", "auto_ok"))
        elif st["since"] is not None:
            st["paused"] += (ts - st["since"]) / 1000.0
            key_log.append((ts, "hint", "closed"))
            st["since"] = None
            st["pressed"] = False
        paused_flags.append(pz)
        n += 1
        # if we fell behind by more than a period, skip ticks (keeps fixed grid)
        lag = int(((time.perf_counter() - t0) - n * period) / period)
        if lag > 0:
            n += lag
    th.join(timeout=2)
    # release anything still held (safety)
    for e in events:
        if e["action"] == "down":
            try:
                wu.send_key(e["key"], False)
            except Exception:
                pass

    changed = [1] + [int(np.any(frames[i] != frames[i - 1])) for i in range(1, len(frames))]
    for i, f in enumerate(frames):
        cv2.imwrite(os.path.join(out, f"f_{i:05d}.png"), f)
    with open(os.path.join(out, "frames.csv"), "w") as f:
        f.write("idx,t_ms,changed,hint\n")
        for i, (t, c, pz) in enumerate(zip(times, changed, paused_flags)):
            f.write(f"{i},{t:.2f},{c},{pz}\n")
    with open(os.path.join(out, "keys.csv"), "w") as f:
        f.write("t_ms,key,action\n")
        for t, k, a in key_log:
            f.write(f"{t:.2f},{k},{a}\n")
    dt = np.diff(times) if len(times) > 1 else np.array([0])
    upd = [times[i] for i in range(len(times)) if changed[i]]
    meta = {
        "fps_target": fps,
        "fps_actual": round(1000.0 / float(np.mean(dt)), 2) if len(times) > 1 else None,
        "frame_dt_ms_p95": round(float(np.percentile(dt, 95)), 2),
        "n_frames": len(frames),
        "n_changed": int(sum(changed)),
        "screen_update_hz": round((len(upd) - 1) / ((upd[-1] - upd[0]) / 1000.0), 2) if len(upd) > 2 else None,
        "box": box,
        "pre_s": pre,
        "hint_visible_s": round(st["paused"], 3),
        "scenario": sc,
    }
    with open(os.path.join(out, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    return meta


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("scenario")
    ap.add_argument("out")
    ap.add_argument("--fps", type=float, default=60)
    ap.add_argument("--dur", type=float, default=None)
    ap.add_argument("--pre", type=float, default=0.3)
    ap.add_argument("--title", default="FreeJ2ME")
    a = ap.parse_args()
    m = run(load_scenario(a.scenario), a.out, a.fps, a.dur, a.pre, a.title)
    print(json.dumps({k: v for k, v in m.items() if k != "scenario"}))







