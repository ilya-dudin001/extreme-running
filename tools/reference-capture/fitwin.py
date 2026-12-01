"""Resize the emulator so the phone display is shown at an exact integer scale.

usage: python fitwin.py [scale=2] [menu_px=34]
"""
import sys

import winutil as wu

scale = int(sys.argv[1]) if len(sys.argv) > 1 else 2
menu = int(sys.argv[2]) if len(sys.argv) > 2 else 34
hwnd = wu.find_window("FreeJ2ME")
wu.set_client_size(hwnd, 240 * scale, 320 * scale + menu)
print("client", wu.client_rect(hwnd))
