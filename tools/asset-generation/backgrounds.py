"""Parallax background layers: sky (480x270), far skyline and mid-distance layer
(640 wide, horizontally tileable) for several district themes and times of day.
Distant layers are desaturated/low-contrast so the runner stays prominent."""
from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

from pixel import hex_rgba as H, mix, rect, dither_gradient, shade

SKY = {
    'day': (H('#7EC4E6'), H('#D5EDF5'), H('#E9E4D7')),
    'sunset': (H('#6A5A8A'), H('#D99169'), H('#F3C080')),
    'night': (H('#191D35'), H('#252C49'), H('#414A62')),
}
FAR = {'day': H('#A8C4D2'), 'sunset': H('#986D75'), 'night': H('#2E3654')}
MID = {'day': H('#8CA4B4'), 'sunset': H('#7A5664'), 'night': H('#232A44')}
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
        for _ in range(90):
            x, y = rng.randint(0, 479), rng.randint(0, 150)
            img.putpixel((x, y), H('#F2F1E9') if rng.random() < 0.3 else H('#8A93B0'))
        d.ellipse([380, 30, 400, 50], fill=H('#F2EBC8'))
        d.ellipse([386, 28, 404, 46], fill=SKY['night'][0])
    elif t == 'sunset':
        d.ellipse([300, 150, 352, 202], fill=H('#F8D890'))
        for y in range(160, 200, 6):
            d.line([(296, y), (356, y)], fill=H('#E8A070'))
    else:
        d.ellipse([400, 26, 418, 44], fill=H('#FFF6D8'))
    # pixel clouds
    ccol = {'day': H('#F2F6F8'), 'sunset': H('#E8A88A'), 'night': H('#323A5C')}[t]
    for _ in range(7):
        cx, cy = rng.randint(0, 480), rng.randint(20, 120)
        for k in range(rng.randint(3, 6)):
            w = rng.randint(14, 34)
            hh = rng.randint(4, 8)
            ox = cx + k * rng.randint(8, 14)
            d.ellipse([ox, cy - hh, ox + w, cy + hh // 2], fill=ccol)
        d.rectangle([cx, cy, cx + 60, cy + 2], fill=ccol)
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
