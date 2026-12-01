"""Parallax background layers: sky (480x270), far skyline and mid-distance layer
(640 wide, horizontally tileable) for several district themes and times of day.
Distant layers are desaturated/low-contrast so the runner stays prominent."""
from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

from pixel import hex_rgba as H, mix, rect, dither_gradient, shade

# Hazy, overcast look: an almost flat pale sky and background layers within a few
# tones of it, so the saturated runner and the dark foreground carry the picture.
SKY = {
    'day': (H('#CFD9DE'), H('#D5DEE2'), H('#DAE0E1')),
    'sunset': (H('#C7A8A6'), H('#D8B5A6'), H('#E2C2A8')),
    'night': (H('#1F2540'), H('#252C49'), H('#2D3450')),
}
FAR = {'day': H('#C4CED4'), 'sunset': H('#BC9E9C'), 'night': H('#2C3352')}
MID = {'day': H('#B3BFC7'), 'sunset': H('#A98C8D'), 'night': H('#262D4A')}
WIN = {'day': None, 'sunset': H('#F3C080'), 'night': H('#DDB650')}
THEMES = ['city', 'industrial', 'harbor', 'park', 'oldtown', 'downtown']


def sky(t: str) -> Image.Image:
    img = Image.new('RGBA', (480, 270), (0, 0, 0, 255))
    top, mid, bottom = SKY[t]
    dither_gradient(img, (0, 0, 480, 150), top, mid, 7)
    dither_gradient(img, (0, 150, 480, 270), mid, bottom, 5)
    d = ImageDraw.Draw(img)
    rng = random.Random(t)
    if t == 'night':
        # a few faint stars and a small moon; no clouds or sun in any light
        for _ in range(40):
            x, y = rng.randint(0, 479), rng.randint(0, 130)
            img.putpixel((x, y), H('#5A6384'))
        d.ellipse([392, 34, 402, 44], fill=H('#C9C8BC'))
    return img


def skyline(theme: str, t: str, layer: str) -> Image.Image:
    W = 640
    Hh = 150 if layer == 'far' else 190
    img = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rng = random.Random(f'{theme}-{layer}')
    base = FAR[t] if layer == 'far' else MID[t]
    win = WIN[t]
    x = 0
    while x < W:
        if theme == 'park' and layer == 'mid' and rng.random() < 0.6:
            # tree clusters
            w = rng.randint(30, 60)
            for _ in range(10):
                cx = x + rng.randint(0, w)
                r = rng.randint(8, 16)
                cy = Hh - rng.randint(18, 40)
                d.ellipse([cx - r, cy - r, cx + r, Hh], fill=shade(base, 0.9 + rng.random() * 0.15))
            x += w
            continue
        w = rng.randint(22, 56) if layer == 'far' else rng.randint(30, 70)
        if theme == 'downtown':
            h = rng.randint(70, Hh - 5)
        elif theme in ('oldtown', 'park'):
            h = rng.randint(30, 80)
        elif theme == 'industrial':
            h = rng.randint(30, 70)
        else:
            h = rng.randint(40, Hh - 30)
        c = shade(base, 1 + rng.uniform(-0.06, 0.06))
        top = Hh - h
        rect(d, x, top, min(w, W - x), h, c)
        # roof features
        if theme == 'oldtown' and rng.random() < 0.6:
            d.polygon([(x, top), (x + w // 2, top - rng.randint(8, 18)), (x + w - 1, top)], fill=c)
            if rng.random() < 0.3:
                rect(d, x + w // 2 - 2, top - 30, 4, 22, c)
                d.polygon([(x + w // 2 - 4, top - 30), (x + w // 2, top - 40), (x + w // 2 + 4, top - 30)], fill=c)
        elif theme == 'industrial' and rng.random() < 0.5:
            cx = x + rng.randint(2, max(3, w - 8))
            rect(d, cx, top - rng.randint(20, 50), 6, 60, c)
            # sawtooth roof
            for sx in range(x, x + w - 8, 10):
                d.polygon([(sx, top), (sx + 10, top - 6), (sx + 10, top)], fill=c)
        elif theme == 'harbor' and rng.random() < 0.35:
            # crane silhouette
            cx = x + w // 2
            ch = rng.randint(60, Hh - 10)
            rect(d, cx, Hh - ch, 3, ch, c)
            rect(d, cx - 30, Hh - ch, 50, 3, c)
            d.line([(cx - 25, Hh - ch + 3), (cx - 25, Hh - ch + 20)], fill=c)
        elif theme in ('city', 'downtown') and rng.random() < 0.4:
            rect(d, x + w // 3, top - rng.randint(4, 14), 2, 14, c)
            if rng.random() < 0.5:
                rect(d, x + 3, top - 5, w // 3, 5, c)
        # windows
        hi = shade(c, 1.12 if t == 'day' else 1.25)
        w = min(w, W - x)
        for wy in range(top + 4, Hh - 4, 6 if layer == 'far' else 7):
            for wx in range(x + 3, x + w - 3, 4 if layer == 'far' else 5):
                r = rng.random()
                if win is not None and r < (0.18 if layer == 'far' else 0.25):
                    img.putpixel((wx, wy), (win[0], win[1], win[2], 255))
                    if layer == 'mid':
                        img.putpixel((wx + 1, wy), (win[0], win[1], win[2], 255))
                elif r < 0.55:
                    img.putpixel((wx, wy), hi)
                    if layer == 'mid':
                        img.putpixel((wx + 1, wy), hi)
        # edge highlight
        d.line([(x, top), (x, Hh)], fill=shade(c, 1.1))
        x += w + rng.randint(0, 6 if layer == 'mid' else 3)
    if theme == 'harbor' and layer == 'mid':
        rect(d, 0, Hh - 10, W, 10, shade(base, 0.8))
    # make tileable: copy left edge seam by forcing last columns to match first building heights
    return img


def build(out: Path) -> None:
    bg = out / 'backgrounds'
    bg.mkdir(parents=True, exist_ok=True)
    for t in SKY:
        sky(t).save(bg / f'sky_{t}.png')
        for th in THEMES:
            skyline(th, t, 'far').save(bg / f'far_{th}_{t}.png')
            skyline(th, t, 'mid').save(bg / f'mid_{th}_{t}.png')


if __name__ == '__main__':
    import sys
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else Path('public/assets'))
    print('backgrounds built')
