"""Continuous, state-triggered capture in a level loop (no restarts per trick).

Built for Mill Brook / Warm-up 2: the runner bounces between two walls of a
rooftop corridor forever (automatic turn at each wall). The script tracks the
runner and the camera live, learns both wall positions from the first two
automatic turns, and then fires one trial per corridor crossing when the
trial's condition is met:
  "flat"   вЂ“ on the ground, at full speed, >= FLAT_MIN px from the next wall
  "wall"   вЂ“ distance to the next wall drops to trial['d'] px
Each trial is recorded from 0.6 s before the trigger to trial['dur'] after
it into references/private/clips/<name>_<rep>/ (same layout as capture.py,
plus meta.json['trigger_ms']).

usage: python session.py PLAN.json [--reps 3] [--max-min 25]
PLAN.json: {"trials": [{"name": "jump", "when": "flat", "keys": "up@0"},
                       {"name": "fast_turn_d30", "when": "wall", "d": 30, "keys": "back@0"}]}
Keys use fwd/back (relative to the running direction) or absolute names.

Safety: stops (never presses blind) if the pause menu shows up, the runner
leaves the corridor, or the emulator loses focus.
"""
from __future__ import annotations

import argparse
import json
import os
import queue
import threading
import time
from collections import deque

import cv2
import numpy as np

import capture
import track
import winutil as wu

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "references", "private", "clips")
PRE_S = 0.6
FLAT_MIN = 150


class Live:
    """Online runner + camera tracking on real (changed) game frames."""

    def __init__(self, pal):
        self.pal = pal
        self.prev = None
        self.last_frame = None
        self.camx = self.camy = 0
        self.pred = (0, 0)
        self.hist = deque(maxlen=90)  # (t, wx, wy, sx, sy, h)
        self.pos = None

    def update(self, t, img, hint):
        changed = self.last_frame is None or np.any(img != self.last_frame)
        self.last_frame = img
        if not changed:
            return False
        r = track.find_runner(img, self.pal, self.pos)
        if self.prev is not None:
            excl = list(track.HUD_RECTS) + ([(0, 0, 240, 80)] if hint else [])
            if r:
                excl.append((int(r["sx"] - r["w"] / 2) - 3, int(r["top"]) - 3,
                             int(r["sx"] + r["w"] / 2) + 3, int(r["sy"]) + 3))
            band = (int(r["top"]) - 20, int(r["sy"]) + 70) if r else None
            dx, dy, _ = track.cam_shift(self.prev, img, excl, pred=self.pred, band=band)
            self.pred = (dx, dy)
            self.camx += dx
            self.camy += dy
        self.prev = img
        if r:
            self.pos = (r["cx"], r["cy"])
            self.hist.append((t, r["sx"] + self.camx, r["sy"] + self.camy, r["sx"], r["sy"], r["h"]))
        return True

    def vel(self, span=0.25):
        if len(self.hist) < 3:
            return 0.0, 0.0
        t1, x1, y1 = self.hist[-1][:3]
        for t0, x0, y0, *_ in reversed(self.hist):
            if t1 - t0 >= span:
                return (x1 - x0) / (t1 - t0), (y1 - y0) / (t1 - t0)
        return 0.0, 0.0


def resolve(key, facing):
    if key == "fwd":
        return "right" if facing > 0 else "left"
    if key == "back":
        return "left" if facing > 0 else "right"
    return key


def parse(keys):
    out = []
    for part in [p.strip() for p in keys.split(",") if p.strip()]:
        k, rest = part.split("@")
        t, hold = (rest.split(":") + ["0.08"])[:2]
        out.append((float(t), k, float(hold)))
    return out


def writer(q):
    while True:
        job = q.get()
        if job is None:
            return
        out, frames, rows, keys, meta = job
        os.makedirs(out, exist_ok=True)
        for old in os.listdir(out):
            if old.startswith("f_"):
                os.remove(os.path.join(out, old))
        for i, f in enumerate(frames):
            cv2.imwrite(os.path.join(out, f"f_{i:05d}.png"), f)
        with open(os.path.join(out, "frames.csv"), "w") as fh:
            fh.write("idx,t_ms,changed,hint\n")
            for i, (t, c, h) in enumerate(rows):
                fh.write(f"{i},{t:.2f},{c},{h}\n")
        with open(os.path.join(out, "keys.csv"), "w") as fh:
            fh.write("t_ms,key,action\n")
            for t, k, a in keys:
                fh.write(f"{t:.2f},{k},{a}\n")
        with open(os.path.join(out, "meta.json"), "w") as fh:
            json.dump(meta, fh, indent=1)
        try:
            track.track(out, track.DEFAULT_PAL)
        except Exception as e:  # tracking problems must not stop capture
            print("track failed", out, e)


class WindowBackend:
    """Visible FreeJ2ME-Plus window: screen grab + SendInput (needs focus)."""

    def __init__(self):
        self.hwnd = wu.find_window("FreeJ2ME")
        wu.focus(self.hwnd)
        self.sct = capture.mss.MSS() if hasattr(capture.mss, "MSS") else capture.mss.mss()
        x, y, _, _ = wu.client_rect(self.hwnd)
        self.box = wu.find_screen_box(wu.grab_client(self.sct, self.hwnd))
        self.mon = {"left": x + self.box[0], "top": y + self.box[1], "width": 240 * self.box[2], "height": 320 * self.box[2]}

    def grab(self):
        s = self.box[2]
        img = np.asarray(self.sct.grab(self.mon))[:, :, :3]
        if s > 1:
            img = img[s // 2::s, s // 2::s]
        return np.ascontiguousarray(img)

    def key(self, name, down):
        wu.send_key(name, down)

    def tap(self, name, hold=0.08):
        wu.tap(name, hold)

    def close(self):
        pass


class HeadlessBackend:
    """Windowless FreeJ2ME-Plus (libretro pipe). Boots the game and walks the
    menus to Mill Brook / Warm-up 2 by itself; the desktop is not touched."""

    box = [0, 0, 1]
    _next = 0.0

    def __init__(self):
        import lrdriver
        self.lr = lrdriver.LR()
        self.navigate("mission_w2")
        cv2.imwrite(os.path.join(ROOT, "headless_boot_check.png"), self.lr.frame())

    # which key to press on each recognised menu screen to reach a mission
    ACTIONS = {"sound": "rsoft", "intro": "lsoft", "main": "lsoft", "char": "lsoft",
               "level_millbrook": "lsoft", "level_other": "left", "level_other2": "left", "level_other3": "left",
               "mission_w1": "right", "mission_sprint": "left", "mission_flag": "left", "mission_w2": "left"}

    def classify(self, f):
        best, name = 1e9, None
        for n, ref in self.refs.items():
            d = float((np.abs(f.astype(np.int16) - ref).sum(2) > 30).mean())  # share of differing pixels
            if d < best:
                best, name = d, n
        # the intro is animated: recognise it by its 'Skip intro' soft-key label
        # (headless vs window rendering differ in ~2% of pixels; W1 vs W2 differ in ~6%)
        if best > 0.035:
            lab = float((np.abs(f[300:320, 0:70].astype(np.int16) - self.refs["intro"][300:320, 0:70]).sum(2) > 30).mean())
            return ("intro", lab) if lab < 0.1 else (None, best)
        return name, best

    def navigate(self, target, timeout=90):
        tdir = os.path.join(ROOT, "..", "templates", "menus_headless")
        self.refs = {os.path.splitext(n)[0]: cv2.imread(os.path.join(tdir, n)).astype(np.int16)
                     for n in os.listdir(tdir) if n.endswith(".png") and n != "paused.png"}
        end = time.time() + timeout
        last = None
        while time.time() < end:
            f = self.lr.frame()
            name, d = self.classify(f)
            if name == target:
                self.lr.tap("lsoft")  # Play
                print(f"menu: {name} -> Play", flush=True)
                return
            if name is None or name == last and time.time() < self._next:
                time.sleep(1 / 30)
                continue
            key = self.ACTIONS[name]
            print(f"menu: {name} (d={d:.3f}) -> {key}", flush=True)
            self.lr.tap(key)
            last, self._next = name, time.time() + 1.0
        raise RuntimeError("could not reach the mission through the menus")

    def grab(self):
        return self.lr.frame()

    def key(self, name, down):
        self.lr.key(name, down)

    def tap(self, name, hold=0.08):
        self.lr.tap(name, hold)

    def close(self):
        self.lr.close()


def restart_mission(be, say) -> bool:
    """Pause -> 'Try again' -> confirm, each step verified on screen."""
    def frames(s):
        t = time.time() + s
        f = be.grab()
        while time.time() < t:
            f = be.grab()
            time.sleep(1 / 30)
        return f
    for attempt in range(3):
        be.tap("rsoft")
        if capture.is_paused(frames(1.2)):
            break
    else:
        return False
    be.tap("down"); frames(0.4)
    be.tap("fire"); frames(0.8)          # 'Try again?'
    be.tap("lsoft"); f = frames(1.5)     # Yes
    if capture.is_paused(f):
        return False
    say("mission restarted")
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("plan")
    ap.add_argument("--reps", type=int, default=3)
    ap.add_argument("--max-min", type=float, default=25)
    ap.add_argument("--fps", type=float, default=60)
    ap.add_argument("--headless", action="store_true",
                    help="run FreeJ2ME-Plus without a window (libretro pipe); the PC stays free")
    a = ap.parse_args()
    plan = json.load(open(a.plan))
    todo = []
    for rep in range(1, a.reps + 1):  # round-robin so repeats are spread out
        for tr in plan["trials"]:
            n = tr.get("reps", a.reps)
            done = os.path.exists(os.path.join(ROOT, f"{tr['name']}_r{rep}", "track.csv"))
            if rep <= n and not done:
                todo.append((tr, rep))
    print(f"{len(todo)} trials")

    be = HeadlessBackend() if a.headless else WindowBackend()
    box = getattr(be, "box", [0, 0, 1])
    live = Live(np.load(track.DEFAULT_PAL))
    ring = deque(maxlen=int(PRE_S * a.fps) + 2)  # (t, img, changed, hint)
    q: queue.Queue = queue.Queue()
    wt = threading.Thread(target=writer, args=(q,), daemon=True)
    wt.start()

    walls: dict[int, float] = {}
    cand: dict[int, float] = {}  # unconfirmed wall positions (drift check)
    outside_since = None
    moving_at = 0.0
    drift_times: list = []
    floor_y = None
    at_wall = None          # facing at the last wall contact
    armed = True            # one trial per corridor crossing
    hint_since = None
    hint_pressed = False
    hint_pressed_at = 0.0
    rec = None              # active recording
    run_dir = 0             # sustained running direction (+1/-1)
    next_status = 10.0
    pending: list = []      # scheduled key events (t_abs, key, down)
    held: set = set()
    log = open(os.path.join(ROOT, "session.log"), "a")
    t0 = time.perf_counter()
    n = 0
    period = 1.0 / a.fps

    def say(msg):
        line = f"{time.perf_counter() - t0:8.2f} {msg}"
        print(line, flush=True)
        log.write(line + "\n")
        log.flush()

    try:
        while todo or rec:
            target = t0 + n * period
            while time.perf_counter() < target:
                time.sleep(0.0005)
            n += 1
            now = time.perf_counter() - t0
            if now > a.max_min * 60:
                say("time limit")
                break
            # fire due key events
            for ev in [e for e in pending if e[0] <= now]:
                pending.remove(ev)
                _, key, down = ev
                be.key(key, down)
                (held.add if down else held.discard)(key)
                if rec:
                    rec["keys"].append(((now - rec["t_start"]) * 1000, key, "down" if down else "up"))
            img = be.grab()
            hint = capture.is_ok_prompt(img)
            if capture.is_paused(img):
                say("pause menu on screen -> stop")
                break
            # tutorial hint bubbles: confirm after 0.4 s, re-checking right before
            if hint:
                if hint_since is None:
                    hint_since = now
                elif hint_pressed and now - hint_pressed_at > 1.0:
                    hint_pressed = False  # the press was lost: try again
                elif now - hint_since > 0.4 and not hint_pressed:
                    if capture.is_ok_prompt(be.grab()):
                        be.tap("lsoft", 0.06)
                        hint_pressed = True
                        hint_pressed_at = now
                        if rec:
                            rec["keys"].append(((now - rec["t_start"]) * 1000, "lsoft", "auto_ok"))
            else:
                hint_since, hint_pressed = None, False
            changed = live.update(now, img, hint)
            ring.append((now, img, int(changed), int(hint)))
            if rec:
                rec["frames"].append(img)
                rec["rows"].append(((now - rec["t_start"]) * 1000, int(changed), int(hint)))
                if now >= rec["t_end"] and not pending:
                    tr, rep = rec["trial"], rec["rep"]
                    name = f"{tr['name']}_r{rep}"
                    meta = {"trial": tr, "rep": rep, "trigger_ms": rec["trigger_ms"], "facing": rec["facing"],
                            "walls_world_x": walls, "d_at_trigger": rec["d"], "fps_target": a.fps,
                            "box": list(box), "pre_s": PRE_S, "mode": "session"}
                    q.put((os.path.join(ROOT, name), rec["frames"], rec["rows"], rec["keys"], meta))
                    say(f"saved {name} d={rec['d']}")
                    rec = None
                continue
            if not changed or len(live.hist) < 5:
                continue
            t, wx, wy, sx, sy, h = live.hist[-1]
            vx, vy = live.vel()
            # stuck (e.g. hanging on a ledge after a trial) -> restart the mission
            if abs(vx) > 15 or abs(vy) > 15:
                moving_at = now
            elif len(walls) == 2 and now - moving_at > 6.0 and not pending:
                say(f"runner idle for 6 s at x={wx:.1f} -> restart mission")
                if not restart_mission(be, say):
                    say("restart failed -> stop")
                    break
                walls.clear(); cand.clear(); at_wall = None; armed = True; run_dir = 0
                live = Live(live.pal)
                moving_at = now
                continue
            if now > next_status:
                next_status = now + 10
                cv2.imwrite(os.path.join(ROOT, "session_last_status.png"), img)
                say(f"status x={wx:.1f} y={wy:.1f} vx={vx:.0f} walls={walls} armed={armed} next={todo[0][0]['name'] if todo else None}")
            # any reversal of the running direction re-arms (covers early turns caused by trials)
            if abs(vx) > 50:
                d_now = 1 if vx > 0 else -1
                if run_dir and d_now != run_dir and not armed:
                    armed = True
                    say(f"reversal at x={wx:.1f} -> armed")
                run_dir = d_now
            grounded = abs(vy) < 25 and h >= 48  # running sprite is 51-56 px; no absolute floor (camera y can drift)
            # wall contact = standing still on the ground after running
            if abs(vx) < 12 and abs(vy) < 25 and len(live.hist) > 30:
                # running steadily one way for >= 0.8 s, then stopped on the ground
                run = [p for p in live.hist if t - 1.3 <= p[0] <= t - 0.35]
                if len(run) >= 8 and run[-1][0] - run[0][0] > 0.6:
                    v_run = (run[-1][1] - run[0][1]) / (run[-1][0] - run[0][0])
                    ys = [p[2] for p in run]
                else:
                    v_run, ys = 0.0, [0, 100]
                face = 1 if v_run > 0 else -1
                other = walls.get(-face)
                far_enough = other is None or abs(wx - other) > 150
                accept = False
                if at_wall != face and abs(v_run) > 60 and max(ys) - min(ys) < 20 and far_enough:
                    if len(walls) < 2:
                        if other is not None and not (240 <= abs(wx - other) <= 310):
                            walls.clear()  # corridor is ~274 px wide: the earlier stop was not a wall
                        accept = True
                    elif abs(wx - walls[face]) <= 15:
                        accept = True
                    elif abs(cand.get(face, 1e9) - wx) <= 6:
                        # same unexpected position twice: camera estimate drifted -> shift both walls
                        delta = wx - walls[face]
                        walls[-face] += delta
                        say(f"camera drift {delta:+.1f} px -> walls shifted")
                        accept = True
                        drift_times.append(now)
                        if len([x for x in drift_times if now - x < 20]) > 2:
                            say("repeated drift: not in the learned corridor -> restart mission")
                            if not restart_mission(be, say):
                                say("restart failed -> stop")
                                break
                            walls.clear(); cand.clear(); at_wall = None; armed = True; run_dir = 0
                            live = Live(live.pal); drift_times.clear(); moving_at = now
                            continue
                    else:
                        cand[face] = wx
                if accept:
                    cand.pop(face, None)
                    walls[face] = wx
                    floor_y = wy if floor_y is None else 0.8 * floor_y + 0.2 * wy
                    at_wall = face
                    armed = True
                    say(f"wall {'R' if face > 0 else 'L'} at x={wx:.1f} y={wy:.1f} walls={walls}")
            if len(walls) < 2 or not armed or not todo:
                continue
            facing = 1 if vx > 0 else -1
            xr, xl = max(walls.values()), min(walls.values())
            if not (xl - 60 < wx < xr + 60):
                outside_since = outside_since or now
                if now - outside_since > 2.0:
                    say(f"runner left the corridor (x={wx:.1f}) -> restart mission")
                    if not restart_mission(be, say):
                        say("restart failed -> stop")
                        break
                    walls.clear(); cand.clear(); at_wall = None; armed = True; floor_y = None; run_dir = 0
                    live = Live(live.pal)
                    outside_since = None
                continue
            outside_since = None
            if abs(vx) < 80 or not grounded:
                continue
            d = (xr - wx) if facing > 0 else (wx - xl)
            tr, rep = todo[0]
            ok = (tr["when"] == "flat" and d >= FLAT_MIN) or (tr["when"] == "wall" and d <= tr["d"] + 1.5)
            if tr["when"] == "wall" and d < tr["d"] - 8:
                continue  # missed it on this crossing (too late); wait for next
            if not ok:
                continue
            todo.pop(0)
            armed = False
            pre = list(ring)
            t_start = pre[0][0]
            rec = {"trial": tr, "rep": rep, "t_start": t_start, "trigger_ms": (now - t_start) * 1000,
                   "t_end": now + tr.get("dur", 3.0), "facing": facing, "d": round(float(d), 1),
                   "frames": [p[1] for p in pre], "rows": [((p[0] - t_start) * 1000, p[2], p[3]) for p in pre],
                   "keys": [((now - t_start) * 1000, "trigger", "mark")]}
            for dt, k, hold in parse(tr["keys"]):
                key = resolve(k, facing)
                pending.append((now + dt, key, True))
                pending.append((now + dt + hold, key, False))
            say(f"trigger {tr['name']} r{rep} facing={facing} d={d:.1f} vx={vx:.0f}")
    finally:
        for k in list(held):
            be.key(k, False)
        q.put(None)
        wt.join()
        be.close()
        say(f"done, {len(todo)} trials left")


if __name__ == "__main__":
    main()
















