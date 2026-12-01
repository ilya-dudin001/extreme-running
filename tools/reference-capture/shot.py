"""Grab one frame of the emulator (optionally after tapping keys).

usage: python shot.py OUT.png [--raw] [--keys 6,6,fire] [--wait 0.5]
"""
import argparse
import time

import cv2
import mss

import winutil as wu

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--raw", action="store_true", help="save whole client area")
ap.add_argument("--keys", default="")
ap.add_argument("--hold", type=float, default=0.08)
ap.add_argument("--gap", type=float, default=0.35)
ap.add_argument("--wait", type=float, default=0.4)
ap.add_argument("--title", default="FreeJ2ME")
a = ap.parse_args()

hwnd = wu.find_window(a.title)
wu.focus(hwnd)
for k in [k for k in a.keys.split(",") if k]:
    wu.tap(k, a.hold)
    time.sleep(a.gap)
time.sleep(a.wait)
with mss.mss() as sct:
    img = wu.grab_client(sct, hwnd)
if a.raw:
    print("client", img.shape, wu.client_rect(hwnd))
    cv2.imwrite(a.out, img)
else:
    box = wu.find_screen_box(img)
    cv2.imwrite(a.out, wu.phone_frame(img, box))
    print("box", box)
