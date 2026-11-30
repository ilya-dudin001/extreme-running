"""Shared pixel-art helpers for the URBAN FLOW asset pipeline.

All drawing happens at native (1x) resolution with aliased primitives so the
output stays crisp under nearest-neighbour scaling.
"""
from __future__ import annotations

import math
import random
from typing import Iterable, Sequence

from PIL import Image, ImageDraw

RGBA = tuple[int, int, int, int]


def hex_rgba(h: str, a: int = 255) -> RGBA:
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def shade(c: RGBA, f: float) -> RGBA:
    return (max(0, min(255, int(c[0] * f))), max(0, min(255, int(c[1] * f))), max(0, min(255, int(c[2] * f))), c[3])


def mix(a: RGBA, b: RGBA, t: float) -> RGBA:
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(4))  # type: ignore[return-value]


def capsule(d: ImageDraw.ImageDraw, p0: Sequence[float], p1: Sequence[float], w: float, color: RGBA) -> None:
    """Thick aliased line with rounded ends."""
    x0, y0 = p0
    x1, y1 = p1
    d.line([(round(x0), round(y0)), (round(x1), round(y1))], fill=color, width=max(1, int(round(w))))
    r = (w - 1) / 2
    if r >= 0.5:
        for (x, y) in ((x0, y0), (x1, y1)):
            d.ellipse([round(x - r), round(y - r), round(x + r), round(y + r)], fill=color)


def outline(img: Image.Image, color: RGBA, diagonal: bool = False) -> Image.Image:
    """Add a 1px outline around all opaque pixels."""
    w, h = img.size
    src = img.load()
    out = img.copy()
    dst = out.load()
    offs = [(1, 0), (-1, 0), (0, 1), (0, -1)]
    if diagonal:
        offs += [(1, 1), (-1, -1), (1, -1), (-1, 1)]
    for y in range(h):
        for x in range(w):
            if src[x, y][3] != 0:
                continue
            for dx, dy in offs:
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 0:
                    dst[x, y] = color
                    break
    return out


def dither_gradient(img: Image.Image, box: tuple[int, int, int, int], top: RGBA, bottom: RGBA, steps: int = 6) -> None:
    """Vertical banded gradient with an ordered-dither seam between bands (retro look)."""
    x0, y0, x1, y1 = box
    h = y1 - y0
    px = img.load()
    bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
    for y in range(y0, y1):
        t = (y - y0) / max(1, h - 1)
        band = t * (steps - 1)
        lo = int(band)
        frac = band - lo
        c_lo = mix(top, bottom, lo / (steps - 1))
        c_hi = mix(top, bottom, min(steps - 1, lo + 1) / (steps - 1))
        for x in range(x0, x1):
            thr = (bayer[y % 4][x % 4] + 0.5) / 16
            px[x, y] = c_hi if frac > thr else c_lo


def noise_fill(img: Image.Image, box: tuple[int, int, int, int], base: RGBA, var: float, rng: random.Random, density: float = 0.25) -> None:
    px = img.load()
    x0, y0, x1, y1 = box
    for y in range(y0, y1):
        for x in range(x0, x1):
            px[x, y] = base
            if rng.random() < density:
                px[x, y] = shade(base, 1 + rng.uniform(-var, var))


def rect(d: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, c: RGBA) -> None:
    if w <= 0 or h <= 0:
        return
    d.rectangle([x, y, x + w - 1, y + h - 1], fill=c)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def smooth(t: float) -> float:
    return t * t * (3 - 2 * t)


def rot(px: float, py: float, cx: float, cy: float, deg: float) -> tuple[float, float]:
    a = math.radians(deg)
    s, c = math.sin(a), math.cos(a)
    dx, dy = px - cx, py - cy
    return (cx + dx * c - dy * s, cy + dx * s + dy * c)


def scaled(img: Image.Image, f: int) -> Image.Image:
    return img.resize((img.width * f, img.height * f), Image.NEAREST)


def contact_sheet(images: Iterable[Image.Image], cols: int, bg: RGBA = (60, 66, 80, 255), pad: int = 2) -> Image.Image:
    ims = list(images)
    if not ims:
        return Image.new('RGBA', (1, 1), bg)
    w = max(i.width for i in ims)
    h = max(i.height for i in ims)
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * (w + pad) + pad, rows * (h + pad) + pad), bg)
    for n, im in enumerate(ims):
        x = pad + (n % cols) * (w + pad)
        y = pad + (n // cols) * (h + pad)
        sheet.alpha_composite(im, (x, y))
    return sheet
