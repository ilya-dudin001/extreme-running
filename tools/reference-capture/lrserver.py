"""Interactive headless FreeJ2ME-Plus server (for menus, HUD and free exploration).

Starts the game through `lrdriver.LR` (libretro pipe, no window) and keeps polling
frames at ~60 Hz into a ring buffer (last 12 s). Commands come over a local TCP
socket (127.0.0.1:PORT), one line each, answered with one line:

  tap KEY [HOLD_S]          press and release a key
  down KEY / up KEY         hold / release
  shot PATH                 save the current frame (PNG)
  rec DIR SECONDS [KEYS]    record SECONDS from now; KEYS = "up@0.5:0.08,fwd@1.2"
                            (fwd/back resolved from `face`), saved in the clip
                            layout used by session.py (f_*.png, frames.csv, keys.csv)
  dump DIR SECONDS          save the last SECONDS from the ring buffer as a clip
  face 1|-1                 running direction used to resolve fwd/back
  autook 1|0                confirm in-game 'Ok' tutorial bubbles automatically (after 0.4 s)
  nav TARGET                walk the menus to a mission (session.HeadlessBackend.navigate)
  ping / quit

Client: `python lrc.py tap lsoft`, `python lrc.py rec ../../references/private/v/x 3 "up@0.3"`.
Frames and clips go only to references/private/ (git-ignored).
"""
from __future__ import annotations

import json
import os
import socket
import sys
import threading
import time
from collections import deque

import cv2
import numpy as np

import lrdriver

PORT = int(os.environ.get("LRPORT", "47011"))
FPS = 60.0


class Server:
    def __init__(self):
        self.lr = lrdriver.LR()
        self.ring = deque(maxlen=int(12 * FPS))
        self.recs = []        # active recordings: dict(frames=[], rows=[], keys=[], t0, t_end, dir)
        self.pending = []     # (t_abs, key, down, rec)
        self.face = 1
        self.lock = threading.Lock()
        self.last = None
        self.t0 = time.perf_counter()
        self.alive = True
        self.autook = False
        self.ok_since = None
        self.ok_pressed = 0.0
        threading.Thread(target=self.loop, daemon=True).start()

    def loop(self):
        n = 0
        while self.alive:
            target = self.t0 + n / FPS
            while time.perf_counter() < target:
                time.sleep(0.0005)
            n += 1
            now = time.perf_counter()
            with self.lock:
                due = [e for e in self.pending if e[0] <= now]
                for e in due:
                    self.pending.remove(e)
            for t, key, down, rec in due:
                self.lr.key(key, down)
                if rec is not None:
                    rec["keys"].append(((now - rec["t0"]) * 1000, key, "down" if down else "up"))
            img = self.lr.frame()
            changed = int(self.last is None or np.any(img != self.last))
            self.last = img
            self.ring.append((now, img, changed))
            if self.autook and changed:
                import capture
                if capture.is_ok_prompt(img):
                    self.ok_since = self.ok_since or now
                    if now - self.ok_since > 0.4 and now - self.ok_pressed > 1.0:
                        self.lr.tap("lsoft", 0.06)
                        self.ok_pressed = now
                else:
                    self.ok_since = None
            with self.lock:
                for r in list(self.recs):
                    r["frames"].append(img)
                    r["rows"].append(((now - r["t0"]) * 1000, changed))
                    if now >= r["t_end"]:
                        self.recs.remove(r)
                        threading.Thread(target=save_clip, args=(r,), daemon=True).start()

    def resolve(self, k):
        if k == "fwd":
            return "right" if self.face > 0 else "left"
        if k == "back":
            return "left" if self.face > 0 else "right"
        return k

    def handle(self, line: str) -> str:
        p = line.strip().split(" ", 3)
        c = p[0]
        if c == "ping":
            return "pong"
        if c == "tap":
            hold = float(p[2]) if len(p) > 2 else 0.08
            self.lr.tap(self.resolve(p[1]), hold)
            return "ok"
        if c in ("down", "up"):
            self.lr.key(self.resolve(p[1]), c == "down")
            return "ok"
        if c == "autook":
            self.autook = p[1] == "1"
            return "ok"
        if c == "face":
            self.face = int(p[1])
            return "ok"
        if c == "shot":
            os.makedirs(os.path.dirname(os.path.abspath(p[1])), exist_ok=True)
            cv2.imwrite(p[1], self.ring[-1][1])
            return "ok"
        if c == "rec":
            now = time.perf_counter()
            r = dict(frames=[], rows=[], keys=[], t0=now, t_end=now + float(p[2]), dir=p[1],
                     meta={"keys": p[3] if len(p) > 3 else "", "face": self.face, "mode": "lrserver"})
            with self.lock:
                self.recs.append(r)
                if len(p) > 3:
                    for part in [x.strip() for x in p[3].strip('"').split(",") if x.strip()]:
                        k, rest = part.split("@")
                        t, hold = (rest.split(":") + ["0.08"])[:2]
                        key = self.resolve(k)
                        self.pending.append((now + float(t), key, True, r))
                        self.pending.append((now + float(t) + float(hold), key, False, r))
            return "recording"
        if c == "dump":
            secs = float(p[2])
            items = list(self.ring)
            t_end = items[-1][0]
            items = [x for x in items if x[0] >= t_end - secs]
            r = dict(frames=[x[1] for x in items], rows=[((x[0] - items[0][0]) * 1000, x[2]) for x in items],
                     keys=[], t0=items[0][0], dir=p[1], meta={"mode": "dump"})
            save_clip(r)
            return f"saved {len(items)}"
        if c == "nav":
            import session
            be = session.HeadlessBackend.__new__(session.HeadlessBackend)
            be.lr = self.lr
            be.navigate(p[1])
            return "ok"
        if c == "quit":
            self.alive = False
            return "bye"
        return "unknown"


def save_clip(r):
    out = r["dir"]
    os.makedirs(out, exist_ok=True)
    for i, f in enumerate(r["frames"]):
        cv2.imwrite(os.path.join(out, f"f_{i:05d}.png"), f)
    with open(os.path.join(out, "frames.csv"), "w") as fh:
        fh.write("idx,t_ms,changed,hint\n")
        for i, (t, c) in enumerate(r["rows"]):
            fh.write(f"{i},{t:.2f},{c},0\n")
    with open(os.path.join(out, "keys.csv"), "w") as fh:
        fh.write("t_ms,key,action\n")
        for t, k, a in r["keys"]:
            fh.write(f"{t:.2f},{k},{a}\n")
    with open(os.path.join(out, "meta.json"), "w") as fh:
        json.dump(r.get("meta", {}), fh, indent=1)
    open(os.path.join(out, "DONE"), "w").close()


def main():
    srv = Server()
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("127.0.0.1", PORT))
    s.listen(4)
    print(f"lrserver ready on {PORT}", flush=True)
    while srv.alive:
        conn, _ = s.accept()
        with conn:
            data = b""
            while not data.endswith(b"\n"):
                chunk = conn.recv(4096)
                if not chunk:
                    break
                data += chunk
            try:
                ans = srv.handle(data.decode())
            except Exception as e:  # report, keep serving
                ans = f"error {e!r}"
            conn.sendall((ans + "\n").encode())
    time.sleep(0.5)
    srv.lr.close()


if __name__ == "__main__":
    main()
