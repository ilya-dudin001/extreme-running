"""Windows helpers for observing a J2ME emulator window (FreeJ2ME-Plus).

Only *observes* the emulator: finds its window, grabs the client area and
sends keyboard events. Nothing here reads or unpacks the game JAR.
"""
from __future__ import annotations

import ctypes
import ctypes.wintypes as wt
import time

import numpy as np
import mss

user32 = ctypes.WinDLL("user32", use_last_error=True)
try:
    ctypes.windll.shcore.SetProcessDpiAwareness(2)  # physical pixels
except Exception:  # pragma: no cover
    user32.SetProcessDPIAware()

# --- phone key -> Windows virtual key (FreeJ2ME-Plus default freej2me.conf) ---
VK = {
    "0": 0x60, "1": 0x61, "2": 0x62, "3": 0x63, "4": 0x64,
    "5": 0x65, "6": 0x66, "7": 0x67, "8": 0x68, "9": 0x69,
    "up": 0x26, "down": 0x28, "left": 0x25, "right": 0x27,
    "fire": 0x0D, "lsoft": 0x51, "rsoft": 0x57, "star": 0x45, "pound": 0x52,
    "clr": 0x41, "pause": 0x58,
}
EXTENDED = {0x25, 0x26, 0x27, 0x28}


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [("wVk", wt.WORD), ("wScan", wt.WORD), ("dwFlags", wt.DWORD),
                ("time", wt.DWORD), ("dwExtraInfo", ctypes.c_size_t)]


class _U(ctypes.Union):
    _fields_ = [("ki", KEYBDINPUT), ("pad", ctypes.c_byte * 32)]


class INPUT(ctypes.Structure):
    _fields_ = [("type", wt.DWORD), ("u", _U)]


def send_key(key: str, down: bool) -> None:
    vk = VK[key]
    if down:
        ensure_foreground()
    scan = user32.MapVirtualKeyW(vk, 0)
    flags = 0 if down else 0x0002
    if vk in EXTENDED:
        flags |= 0x0001
    inp = INPUT(type=1)
    inp.u.ki = KEYBDINPUT(vk, scan, flags, 0, 0)
    if user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT)) != 1:
        raise OSError(ctypes.get_last_error())


def tap(key: str, hold_s: float = 0.08) -> None:
    send_key(key, True)
    time.sleep(hold_s)
    send_key(key, False)


def find_window(substr: str = "FreeJ2ME") -> int:
    found: list[int] = []
    PROC = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)

    def cb(hwnd, _):
        if not user32.IsWindowVisible(hwnd):
            return True
        n = user32.GetWindowTextLengthW(hwnd)
        buf = ctypes.create_unicode_buffer(n + 1)
        user32.GetWindowTextW(hwnd, buf, n + 1)
        if substr.lower() in buf.value.lower():
            found.append(hwnd)
        return True

    user32.EnumWindows(PROC(cb), 0)
    if not found:
        raise RuntimeError(f"window containing {substr!r} not found")
    return found[0]


def client_rect(hwnd: int) -> tuple[int, int, int, int]:
    r = wt.RECT()
    user32.GetClientRect(hwnd, ctypes.byref(r))
    pt = wt.POINT(0, 0)
    user32.ClientToScreen(hwnd, ctypes.byref(pt))
    return pt.x, pt.y, r.right, r.bottom


def set_client_size(hwnd: int, cw: int, ch: int) -> None:
    """Resize the window so that its client area is cw x ch physical px."""
    wr = wt.RECT()
    user32.GetWindowRect(hwnd, ctypes.byref(wr))
    _, _, w, h = client_rect(hwnd)
    dw = (wr.right - wr.left) - w
    dh = (wr.bottom - wr.top) - h
    user32.SetWindowPos(hwnd, 0, wr.left, max(0, wr.top), cw + dw, ch + dh, 0x0004)
    time.sleep(0.3)


_TARGET: list[int] = []


def focus(hwnd: int) -> None:
    """Bring the emulator to front and keep it topmost so screen grabs and
    key events always reach it."""
    user32.ShowWindow(hwnd, 9)
    user32.SetWindowPos(hwnd, -1, 0, 0, 0, 0, 0x0001 | 0x0002)  # HWND_TOPMOST, NOSIZE|NOMOVE
    user32.SetForegroundWindow(hwnd)
    time.sleep(0.2)
    _TARGET[:] = [hwnd]


def ensure_foreground() -> None:
    if not _TARGET:
        return
    hwnd = _TARGET[0]
    if user32.GetForegroundWindow() != hwnd:
        user32.SetForegroundWindow(hwnd)
        time.sleep(0.05)
        if user32.GetForegroundWindow() != hwnd:
            raise RuntimeError("emulator window lost focus; refusing to send keys elsewhere")


def grab_client(sct: "mss.base.MSSBase", hwnd: int) -> np.ndarray:
    x, y, w, h = client_rect(hwnd)
    img = np.asarray(sct.grab({"left": x, "top": y, "width": w, "height": h}))
    return img[:, :, :3]  # BGR


def find_screen_box(img: np.ndarray, phone_w: int = 240, phone_h: int = 320):
    """Locate the phone display inside the client area.

    Returns (x0, y0, scale) such that the display occupies
    img[y0:y0+phone_h*scale, x0:x0+phone_w*scale]. Assumes integer scaling and
    a uniform (usually black) letterbox around the display.
    """
    h, w = img.shape[:2]
    best = None
    for scale in range(max(1, min(w // phone_w, h // phone_h)), 0, -1):
        sw, sh = phone_w * scale, phone_h * scale
        # centred is the FreeJ2ME default; also try top-left
        # FreeJ2ME-Plus: menu bar on top, display fills the rest (bottom-aligned)
        for x0, y0 in (((w - sw) // 2, h - sh), ((w - sw) // 2, (h - sh) // 2), (0, 0)):
            if x0 >= 0 and y0 >= 0 and x0 + sw <= w and y0 + sh <= h:
                best = (x0, y0, scale)
                break
        if best:
            break
    if best is None:
        raise RuntimeError(f"client area {w}x{h} smaller than phone screen")
    return best


def phone_frame(img: np.ndarray, box, phone_w: int = 240, phone_h: int = 320) -> np.ndarray:
    x0, y0, s = box
    crop = img[y0:y0 + phone_h * s, x0:x0 + phone_w * s]
    if s > 1:
        crop = crop[s // 2::s, s // 2::s]  # nearest-neighbour back to 1:1
    return np.ascontiguousarray(crop)
