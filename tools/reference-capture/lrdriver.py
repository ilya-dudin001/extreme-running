"""Headless FreeJ2ME-Plus driver: no window, no keyboard, no screen grabbing.

Talks to `freej2me_plus-lr.jar` (the libretro build of FreeJ2ME-Plus) over
stdin/stdout using the same pipe protocol the libretro core uses
(see FreeJ2ME-Plus src/org/recompile/freej2me/Libretro.java, GPL):
  stdin  : 5-byte commands [cmd, int32 big-endian code] (+ payload)
           2/3 = key up/down, 10 = load jar, 11 = data path, 12 = settings, 13 = run, 15 = frame request
  stdout : "+READY\\n", then per frame request a 16-byte header (0xFE, w, h, ...) + w*h*3 RGB bytes
The game runs in its own thread in real time; frames are snapshots.
Because nothing touches the desktop, the PC can be used normally meanwhile.
"""
from __future__ import annotations

import os
import shutil
import struct
import subprocess
import threading
import time

import numpy as np

KEYCODE = {"up": 0, "down": 1, "left": 2, "right": 3, "fire": 7, "rsoft": 8, "lsoft": 9,
           "1": 10, "3": 11, "star": 12, "pound": 13, "2": 14, "4": 15, "6": 16, "8": 17, "5": 18,
           "9": 4, "7": 5, "0": 6}

# token order of Libretro.java case 12 (indices 3..43)
OPTS = [0, 0, 60,          # rotate, phone=Standard, fps
        0, 0, 0, 2,        # sound off, soundfont, dumpAudio, logLevel
        0, 0, 0, 0,        # noalpha, backlight, fantasyzone, transToOrigin
        0, 0, 0, 1,        # textfont, fontoffset, dumpGraphics, deleteKJX
        0, 0, 0, 0,        # M3GUntextured, M3GWireframe, fpshack, immediateRepaints
        1, 0, 0, 200,      # overridePlatChecks (as in game.conf), siemens, m3gHalfRes, doja
        0, 0, 0, 0,        # ignoreVolume, mcv3 half, mcv3 nolight, mcv3 fov
        0, 0, 1, 1,        # heap, time metrics, m3g AA, bilinear
        1, 1, 7, 1,        # dither, perspcorr, subfactor, mipmap
        0, 0, 0, 0,        # disableFog, repaintOnSetCurrent, nightBike, noTranslateDrawRGB
        4, 0]              # numsynths, noPcmUpsample

HERE = os.path.dirname(os.path.abspath(__file__))
EMU_DIR = os.path.normpath(os.path.join(HERE, "..", "..", "..", "tools-bin", "freej2me-plus"))
WORK_DIR = os.path.normpath(os.path.join(HERE, "..", "..", "..", "tools-bin", "freej2me-lr-work"))
DEFAULT_JAR = os.path.normpath(os.path.join(HERE, "..", "..", "..", "PlaymanExtremeRunning_s40v3a-N6233.jar"))


class LR:
    def __init__(self, jar: str = DEFAULT_JAR, w: int = 240, h: int = 320, emu_dir: str = EMU_DIR,
                 work_dir: str = WORK_DIR, copy_saves: bool = True):
        self.w, self.h = w, h
        os.makedirs(work_dir, exist_ok=True)
        if copy_saves:  # private copy of the save data so the windowed emulator is untouched
            sysconf = os.path.join(emu_dir, "freej2me_system", "freej2me.conf")
            os.makedirs(os.path.join(work_dir, "freej2me_system"), exist_ok=True)
            if os.path.exists(sysconf) and not os.path.exists(os.path.join(work_dir, "freej2me_system", "freej2me.conf")):
                shutil.copy(sysconf, os.path.join(work_dir, "freej2me_system"))
            for sub in ("rms", "config"):
                src = os.path.join(emu_dir, sub)
                if os.path.isdir(src) and not os.path.isdir(os.path.join(work_dir, sub)):
                    shutil.copytree(src, os.path.join(work_dir, sub))
        java = shutil.which("java") or "java"
        self.p = subprocess.Popen(
            [java, "-Dfile.encoding=ISO_8859_1", "-Djava.awt.headless=true",
             "-jar", os.path.join(emu_dir, "freej2me_plus-lr.jar"), str(w), str(h)],
            cwd=work_dir, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=open(os.path.join(work_dir, "stderr.log"), "wb"),
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        self.lock = threading.Lock()
        line = self.p.stdout.readline()
        if b"+READY" not in line:
            raise RuntimeError(f"emulator did not start: {line!r}")
        opts = f"FJ2ME_LR_OPTS:|{w}x{h}|" + "|".join(str(v) for v in OPTS)
        uri = "file:///" + os.path.abspath(jar).replace("\\", "/")
        self._cmd(10, uri.encode())   # load first: the config object exists only after a load
        time.sleep(1.0)
        # run first: with sound off before start, prepareMediaEngine() crashes (no synths);
        # settings (incl. sound off) are applied right after the start instead
        self._cmd(13, b"")
        # settings sent during boot stall the MIDlet; send them once the first screen is up
        t_end = time.time() + 15
        while time.time() < t_end:
            f = self.frame()
            if f.mean() > 20 and time.time() > t_end - 11:
                break
            time.sleep(1 / 30)
        self._cmd(12, opts.encode())
        self.t0 = time.perf_counter()

    def _cmd(self, cmd: int, payload: bytes = b"", code: int | None = None):
        with self.lock:
            c = len(payload) if code is None else code
            self.p.stdin.write(struct.pack(">BI", cmd, c) + payload)
            self.p.stdin.flush()

    def key(self, name: str, down: bool):
        self._cmd(3 if down else 2, code=KEYCODE[name])

    def tap(self, name: str, hold: float = 0.08):
        self.key(name, True)
        time.sleep(hold)
        self.key(name, False)

    def frame(self) -> np.ndarray:
        """Request one frame; returns BGR uint8 (h, w, 3)."""
        with self.lock:
            self.p.stdin.write(bytes([15, 0, 0, 0, 0]))
            self.p.stdin.flush()
            hdr = self._read(16)
            if hdr[0] != 0xFE:
                raise RuntimeError(f"bad frame header {hdr[:4]!r}")
            if hdr[14] == 1:
                raise RuntimeError("emulator requested a restart (text encoding); start java with the requested encoding")
            w = (hdr[1] << 8) | hdr[2]
            h = (hdr[3] << 8) | hdr[4]
            buf = self._read(w * h * 3)
        rgb = np.frombuffer(buf, np.uint8).reshape(h, w, 3)
        return np.ascontiguousarray(rgb[:, :, ::-1])

    def _read(self, n: int) -> bytes:
        out = bytearray()
        while len(out) < n:
            chunk = self.p.stdout.read(n - len(out))
            if not chunk:
                raise RuntimeError("emulator process ended")
            out += chunk
        return bytes(out)

    def close(self):
        try:
            self.p.stdin.close()
        except Exception:
            pass
        try:
            self.p.wait(timeout=3)
        except Exception:
            self.p.kill()


if __name__ == "__main__":  # smoke test: boot, decline sound, save a few frames
    import sys
    import cv2
    out = sys.argv[1] if len(sys.argv) > 1 else "lr_test"
    os.makedirs(out, exist_ok=True)
    lr = LR()
    for i in range(12):
        time.sleep(0.5)
        f = lr.frame()
        cv2.imwrite(os.path.join(out, f"boot_{i:02d}.png"), f)
    lr.close()
    print("ok", f.shape)





