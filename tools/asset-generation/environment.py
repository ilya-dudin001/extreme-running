"""Environment art: facades, roof caps, ground strips, props, decor and pickups.

Everything is original pixel art drawn procedurally with a controlled palette.
Facade modules are tileable so the game can build arbitrarily sized buildings
from TileSprites without visible seams.
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

from pixel import hex_rgba as H, shade, mix, rect, outline, capsule, noise_fill

OUT_DARK = H('#202024')
TIMES = ['day', 'sunset', 'night']
# Global light tint per time of day (multiplicative-ish)
TINT = {'day': (1.0, 1.0, 1.0), 'sunset': (1.05, 0.86, 0.78), 'night': (0.42, 0.46, 0.66)}


def tint(c, t):
    r, g, b = TINT[t]
    return (min(255, int(c[0] * r)), min(255, int(c[1] * g)), min(255, int(c[2] * b)), c[3])


def tint_img(img: Image.Image, t: str) -> Image.Image:
    if t == 'day':
        return img
    out = img.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            c = px[x, y]
            if c[3] == 0:
                continue
            # keep emissive marker colour (pure lit-window yellow tagged with alpha 254)
            if c[3] == 254:
                px[x, y] = (c[0], c[1], c[2], 255)
                continue
            px[x, y] = tint(c, t)
    return out


# ---------------------------------------------------------------------------
# Facades (64x32 tileable modules)
# ---------------------------------------------------------------------------
LIT = (246, 210, 110, 254)  # alpha 254 = emissive, survives night tint
LIT2 = (255, 236, 160, 254)


def window(d, x, y, w, h, frame, glass, lit, rng, sill=None, blinds=False):
    rect(d, x - 1, y - 1, w + 2, h + 2, frame)
    g = LIT if lit else glass
    rect(d, x, y, w, h, g)
    if not lit:
        # reflection streak
        for i in range(min(w, h) - 1):
            if 0 <= i < w and 1 + i < h:
                d.point((x + w - 2 - i, y + 1 + i), fill=shade(glass, 1.35))
    else:
        rect(d, x + 1, y + 1, max(1, w // 3), 1, LIT2)
        if blinds:
            for yy in range(y + 1, y + h, 2):
                d.line([(x, yy), (x + w - 1, yy)], fill=(214, 170, 80, 254))
    # mullion
    d.line([(x + w // 2, y), (x + w // 2, y + h - 1)], fill=frame)
    if sill:
        rect(d, x - 2, y + h + 1, w + 4, 1, sill)


def facade(style: str, t: str, seed: int) -> Image.Image:
    rng = random.Random(seed)
    W, Hh = 64, 32
    img = Image.new('RGBA', (W, Hh), (0, 0, 0, 255))
    d = ImageDraw.Draw(img)
    night = t == 'night'

    def lit():
        return night and rng.random() < 0.45 or (t == 'sunset' and rng.random() < 0.12)

    if style in ('brick_red', 'brick_brown'):
        base = H('#9C4A36') if style == 'brick_red' else H('#7A5442')
        mortar = H('#C9B8A6') if style == 'brick_red' else H('#A89886')
        rect(d, 0, 0, W, Hh, mortar)
        for row in range(Hh // 4):
            off = 0 if row % 2 == 0 else 4
            for col in range(-1, W // 8 + 1):
                bx = col * 8 + off
                c = shade(base, 1 + rng.uniform(-0.1, 0.1))
                rect(d, bx, row * 4, 7, 3, c)
                if rng.random() < 0.3:
                    d.point((bx + rng.randint(0, 6), row * 4), fill=shade(c, 1.15))
        for wx in (10, 42):
            # lintel
            rect(d, wx - 2, 5, 16, 2, H('#6E3426') if style == 'brick_red' else H('#56382C'))
            window(d, wx, 8, 12, 14, H('#4A3A34'), H('#55708A'), lit(), rng, sill=H('#B9B8B3'))
    elif style == 'concrete':
        base = H('#B9B8B3')
        noise_fill(img, (0, 0, W, Hh), base, 0.06, rng, 0.3)
        d.line([(0, Hh - 1), (W, Hh - 1)], fill=H('#90979A'))
        d.line([(31, 0), (31, Hh)], fill=shade(base, 0.92))
        for wx in (6, 38):
            window(d, wx, 6, 20, 14, H('#606A73'), H('#6A8CA6'), lit(), rng, sill=H('#DDD8CC'), blinds=True)
        # stain streaks
        for _ in range(3):
            sx = rng.randint(0, W - 1)
            for yy in range(22, Hh - 1):
                if rng.random() < 0.7:
                    d.point((sx, yy), fill=shade(base, 0.9))
    elif style == 'panel':
        # prefab residential panel block
        base = H('#C8C4B4')
        rect(d, 0, 0, W, Hh, base)
        for px0 in (0, 32):
            rect(d, px0, 0, 32, Hh, shade(base, 1 + rng.uniform(-0.05, 0.03)))
            d.line([(px0, 0), (px0, Hh)], fill=H('#90979A'))
        d.line([(0, 0), (W, 0)], fill=H('#90979A'))
        for wx in (5, 37):
            window(d, wx, 6, 14, 12, H('#7C7A70'), H('#5F7C92'), lit(), rng)
            # balcony
            rect(d, wx - 2, 20, 26, 8, H('#9DA2A0'))
            for bx in range(wx - 1, wx + 24, 3):
                d.line([(bx, 21), (bx, 27)], fill=H('#7C8486'))
            rect(d, wx - 2, 20, 26, 1, H('#DDD8CC'))
            if rng.random() < 0.5:
                rect(d, wx + 18, 8, 4, 10, H('#E74C2C') if rng.random() < 0.5 else H('#4A7A9A'))  # curtain/door
    elif style == 'warehouse':
        base = H('#7E8C86')
        rect(d, 0, 0, W, Hh, base)
        for x in range(0, W, 4):
            d.line([(x, 0), (x, Hh)], fill=shade(base, 0.8))
            d.line([(x + 1, 0), (x + 1, Hh)], fill=shade(base, 1.12))
        if rng.random() < 0.7:
            # rust patches
            for _ in range(20):
                d.point((rng.randint(0, W - 1), rng.randint(0, Hh - 1)), fill=H('#8E5A3C'))
        rect(d, 24, 6, 16, 8, H('#4A5450'))
        window(d, 25, 7, 14, 6, H('#4A5450'), H('#7A9AA6'), lit(), rng)
    elif style == 'glass':
        base = H('#4E6E8E')
        for y in range(Hh):
            for x in range(W):
                band = ((x // 16) + (y // 16)) % 2
                c = shade(base, 1.0 + 0.08 * band + (0.12 if (x + y) % 23 == 0 else 0))
                img.putpixel((x, y), c)
        for x in range(0, W, 16):
            d.line([(x, 0), (x, Hh)], fill=H('#343B43'))
        for y in range(0, Hh, 16):
            d.line([(0, y), (W, y)], fill=H('#343B43'))
        if night:
            for x0 in range(0, W, 16):
                for y0 in range(0, Hh, 16):
                    if rng.random() < 0.4:
                        rect(d, x0 + 1, y0 + 1, 15, 15, (220, 200, 120, 254))
        # sky reflection stripes
        for i in range(0, 24):
            d.point((40 + i // 2, 2 + i), fill=shade(base, 1.4))
    elif style == 'oldtown':
        base = H('#E0C9A0')
        noise_fill(img, (0, 0, W, Hh), base, 0.05, rng, 0.25)
        rect(d, 0, Hh - 3, W, 3, H('#C2A57C'))
        for wx in (9, 41):
            # arched window with shutters
            rect(d, wx - 4, 6, 3, 16, H('#3F6E4E'))
            rect(d, wx + 15, 6, 3, 16, H('#3F6E4E'))
            window(d, wx, 8, 14, 14, H('#7A5A3C'), H('#5A7486'), lit(), rng, sill=H('#F2E8D0'))
            d.ellipse([wx - 1, 3, wx + 14, 12], fill=H('#7A5A3C'))
            d.ellipse([wx, 4, wx + 13, 13], fill=LIT if (night and rng.random() < 0.5) else H('#5A7486'))
    elif style == 'shop':
        base = H('#606A73')
        rect(d, 0, 0, W, Hh, base)
        rect(d, 0, 0, W, 6, H('#E74C2C') if seed % 2 else H('#2C7A8A'))
        for x in range(0, W, 6):
            rect(d, x, 0, 3, 6, H('#F2F1E9'))
        # rolling shutter with graffiti scribble
        rect(d, 4, 9, 56, 22, H('#9AA0A4'))
        for y in range(10, 31, 2):
            d.line([(4, y), (59, y)], fill=H('#80868A'))
        for _ in range(4):
            x0 = rng.randint(8, 50)
            capsule(d, (x0, rng.randint(14, 26)), (x0 + rng.randint(4, 10), rng.randint(14, 26)), 2, H('#F6C843') if rng.random() < 0.5 else H('#E74C2C'))
    elif style == 'stone':
        base = H('#8E8A80')
        rect(d, 0, 0, W, Hh, shade(base, 0.8))
        for row in range(4):
            off = (row % 2) * 8
            for col in range(-1, 5):
                c = shade(base, 1 + rng.uniform(-0.12, 0.1))
                rect(d, col * 16 + off + 1, row * 8 + 1, 15, 7, c)
                d.line([(col * 16 + off + 1, row * 8 + 1), (col * 16 + off + 15, row * 8 + 1)], fill=shade(c, 1.15))
    return tint_img(img, t)


FACADES = ['brick_red', 'brick_brown', 'concrete', 'panel', 'warehouse', 'glass', 'oldtown', 'shop', 'stone']


# ---------------------------------------------------------------------------
# Roof caps / ground strips / platform strips (16 wide tileable)
# ---------------------------------------------------------------------------
def strip(kind: str, t: str) -> Image.Image:
    rng = random.Random(hash(kind) & 0xffff)
    if kind == 'roof':
        img = Image.new('RGBA', (16, 6), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        # the one gameplay cue: every grabbable top is a dark coping band with a thin light lip
        rect(d, 0, 0, 16, 6, H('#33373B'))
        rect(d, 0, 0, 16, 1, H('#C3C7C8'))
        rect(d, 0, 1, 16, 1, H('#5C6166'))
        rect(d, 0, 5, 16, 1, H('#202326'))
        d.line([(15, 2), (15, 4)], fill=H('#2A2D31'))
    elif kind == 'roof_metal':
        img = Image.new('RGBA', (16, 6), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 16, 6, H('#3A4046'))
        rect(d, 0, 0, 16, 1, H('#C3C9CC'))
        for x in range(0, 16, 4):
            d.line([(x, 1), (x, 5)], fill=H('#2A2F34'))
    elif kind == 'street':
        img = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 32, 6, H('#B9B8B3'))  # sidewalk
        rect(d, 0, 0, 32, 1, H('#DDD8CC'))
        d.line([(15, 1), (15, 5)], fill=H('#90979A'))
        d.line([(31, 1), (31, 5)], fill=H('#90979A'))
        rect(d, 0, 6, 32, 2, H('#606A73'))  # curb
        noise_fill(img, (0, 8, 32, 32), H('#3E444C'), 0.12, rng, 0.35)
        rect(d, 4, 18, 12, 2, H('#C9C2A8'))  # lane mark
    elif kind == 'grass':
        img = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        noise_fill(img, (0, 4, 32, 32), H('#6A5440'), 0.15, rng, 0.4)
        rect(d, 0, 0, 32, 5, H('#5E9E4A'))
        for x in range(0, 32, 2):
            h = rng.randint(1, 3)
            d.line([(x, 0), (x, h)], fill=H('#7EBE5A'))
        for x in range(0, 32):
            if rng.random() < 0.3:
                d.point((x, 5), fill=H('#5E9E4A'))
    elif kind == 'gravel':
        img = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        noise_fill(img, (0, 0, 32, 32), H('#7A7268'), 0.2, rng, 0.6)
        # rail track
        rect(d, 0, 2, 32, 2, H('#5A4030'))
        rect(d, 2, 4, 4, 3, H('#5A4030'))
        rect(d, 18, 4, 4, 3, H('#5A4030'))
        rect(d, 0, 0, 32, 2, H('#A8AEB2'))
    elif kind == 'dock':
        img = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 32, 32, H('#6A665E'))
        rect(d, 0, 0, 32, 4, H('#8A6A48'))
        for x in range(0, 32, 8):
            d.line([(x, 0), (x, 3)], fill=H('#5A4230'))
        rect(d, 0, 4, 32, 1, H('#343B43'))
        rect(d, 0, 10, 32, 2, H('#F6C843'))
        for x in range(0, 32, 8):
            rect(d, x, 10, 4, 2, H('#202024'))
    elif kind == 'beam':
        img = Image.new('RGBA', (16, 8), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 16, 8, H('#C84E2C'))
        rect(d, 0, 0, 16, 2, H('#E8704A'))
        rect(d, 0, 6, 16, 2, H('#8E3420'))
        d.line([(0, 4), (15, 4)], fill=H('#A8402A'))
        d.point((3, 4), fill=H('#F2F1E9'))
        d.point((11, 4), fill=H('#F2F1E9'))
    elif kind == 'plank':
        img = Image.new('RGBA', (16, 6), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 16, 4, H('#B08850'))
        rect(d, 0, 0, 16, 1, H('#D0A868'))
        d.line([(9, 0), (9, 3)], fill=H('#7A5A34'))
        rect(d, 0, 4, 16, 2, H('#8A9094'))
        d.point((4, 5), fill=H('#C0C6CA'))
    elif kind == 'slab':
        img = Image.new('RGBA', (16, 8), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 16, 8, H('#B9B8B3'))
        rect(d, 0, 0, 16, 2, H('#DDD8CC'))
        rect(d, 0, 7, 16, 1, H('#606A73'))
        d.point((rng.randint(2, 13), rng.randint(3, 5)), fill=H('#90979A'))
    elif kind == 'rail':
        img = Image.new('RGBA', (16, 4), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 16, 2, H('#C9CED2'))
        rect(d, 0, 0, 16, 1, H('#F2F1E9'))
        rect(d, 0, 2, 16, 1, H('#606A73'))
    else:
        raise ValueError(kind)
    return tint_img(img, t)


STRIPS = ['roof', 'roof_metal', 'street', 'grass', 'gravel', 'dock', 'beam', 'plank', 'slab', 'rail']


# ---------------------------------------------------------------------------
# Props (solid / vaultable objects) and decor
# ---------------------------------------------------------------------------
def prop(kind: str) -> Image.Image:
    rng = random.Random(kind)
    if kind == 'bench':
        img = Image.new('RGBA', (28, 12), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 2, 5, 24, 3, H('#A0623A'))
        rect(d, 2, 5, 24, 1, H('#C8844E'))
        rect(d, 2, 1, 24, 2, H('#A0623A'))
        rect(d, 4, 8, 2, 4, H('#343B43'))
        rect(d, 22, 8, 2, 4, H('#343B43'))
        rect(d, 4, 3, 1, 2, H('#343B43'))
        rect(d, 23, 3, 1, 2, H('#343B43'))
    elif kind == 'barrier':
        img = Image.new('RGBA', (24, 12), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        d.polygon([(4, 0), (19, 0), (21, 7), (23, 11), (0, 11), (2, 7)], fill=H('#DDD8CC'))
        rect(d, 1, 8, 22, 1, H('#B9B8B3'))
        for x in range(4, 20, 6):
            rect(d, x, 2, 3, 4, H('#E74C2C'))
    elif kind == 'low_wall':
        img = Image.new('RGBA', (16, 14), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 16, 14, H('#C9B8A6'))
        for row in range(4):
            off = (row % 2) * 4
            for col in range(-1, 3):
                rect(d, col * 8 + off, 2 + row * 3, 7, 2, shade(H('#9C4A36'), 1 + rng.uniform(-0.1, 0.1)))
        rect(d, 0, 0, 16, 2, H('#B9B8B3'))
    elif kind == 'ac_unit':
        img = Image.new('RGBA', (20, 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 20, 16, H('#B9C2C6'))
        rect(d, 0, 0, 20, 1, H('#E6ECEE'))
        d.ellipse([3, 3, 12, 12], fill=H('#606A73'))
        d.ellipse([5, 5, 10, 10], fill=H('#343B43'))
        d.line([(7, 4), (8, 11)], fill=H('#90979A'))
        for y in range(3, 13, 2):
            d.line([(14, y), (17, y)], fill=H('#90979A'))
    elif kind == 'vent':
        img = Image.new('RGBA', (28, 20), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 4, 28, 16, H('#90979A'))
        rect(d, 0, 4, 28, 1, H('#C0C6CA'))
        rect(d, 2, 0, 10, 5, H('#7A8286'))
        for x in range(2, 26, 3):
            d.line([(x, 8), (x, 17)], fill=H('#606A73'))
    elif kind == 'crate':
        img = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 16, 16, H('#A0784A'))
        rect(d, 0, 0, 16, 2, H('#C09460'))
        d.line([(0, 15), (15, 0)], fill=H('#7A5634'))
        d.rectangle([0, 0, 15, 15], outline=H('#7A5634'))
    elif kind == 'dumpster':
        img = Image.new('RGBA', (32, 20), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 3, 32, 15, H('#3E7A4A'))
        rect(d, 0, 0, 32, 4, H('#2E5A38'))
        rect(d, 0, 0, 32, 1, H('#5E9E6A'))
        rect(d, 4, 8, 10, 4, H('#F2F1E9'))
        rect(d, 2, 18, 4, 2, H('#202024'))
        rect(d, 26, 18, 4, 2, H('#202024'))
    elif kind == 'planter':
        img = Image.new('RGBA', (24, 18), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 6, 24, 12, H('#B9B8B3'))
        rect(d, 0, 6, 24, 2, H('#DDD8CC'))
        for i in range(10):
            x = rng.randint(1, 20)
            d.ellipse([x, rng.randint(0, 4), x + 5, 8], fill=H('#5E9E4A') if i % 2 else H('#3E7A3A'))
    elif kind == 'railing':
        img = Image.new('RGBA', (32, 12), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 32, 2, H('#C9CED2'))
        rect(d, 0, 0, 32, 1, H('#F2F1E9'))
        for x in (0, 15, 30):
            rect(d, x, 0, 2, 12, H('#90979A'))
        rect(d, 0, 6, 32, 1, H('#90979A'))
    elif kind == 'fence':
        img = Image.new('RGBA', (32, 28), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        for x in (0, 30):
            rect(d, x, 0, 2, 28, H('#606A73'))
        rect(d, 0, 0, 32, 2, H('#90979A'))
        for y in range(2, 28, 4):
            for x in range(2, 30, 4):
                d.line([(x, y), (x + 3, y + 3)], fill=H('#90979A'))
                d.line([(x + 3, y), (x, y + 3)], fill=H('#7A8286'))
    elif kind == 'container_red' or kind == 'container_blue' or kind == 'container_yellow':
        col = {'container_red': '#A8402A', 'container_blue': '#2E5E8A', 'container_yellow': '#D8A030'}[kind]
        img = Image.new('RGBA', (64, 28), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        c = H(col)
        rect(d, 0, 0, 64, 28, c)
        for x in range(2, 62, 3):
            d.line([(x, 2), (x, 25)], fill=shade(c, 0.8))
        rect(d, 0, 0, 64, 2, shade(c, 1.25))
        rect(d, 0, 26, 64, 2, shade(c, 0.6))
        rect(d, 0, 0, 2, 28, shade(c, 0.7))
        rect(d, 62, 0, 2, 28, shade(c, 0.7))
        rect(d, 8, 8, 14, 5, H('#F2F1E9'))
    elif kind == 'water_tank':
        img = Image.new('RGBA', (28, 40), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 2, 4, 24, 24, H('#8A6A48'))
        for y in range(6, 28, 5):
            d.line([(2, y), (25, y)], fill=H('#5A4230'))
        d.polygon([(0, 5), (14, 0), (27, 5)], fill=H('#5A4230'))
        for x in (4, 22):
            rect(d, x, 28, 2, 12, H('#343B43'))
        d.line([(5, 30), (23, 38)], fill=H('#343B43'))
        d.line([(23, 30), (5, 38)], fill=H('#343B43'))
    elif kind == 'chimney':
        img = Image.new('RGBA', (12, 26), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 1, 3, 10, 23, H('#9C4A36'))
        for y in range(4, 26, 3):
            d.line([(1, y), (10, y)], fill=H('#C9B8A6'))
        rect(d, 0, 0, 12, 3, H('#606A73'))
    elif kind == 'stairs':
        img = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        for i in range(8):
            rect(d, i * 4, 28 - i * 4, 32 - i * 4, 4, H('#B9B8B3') if i % 2 else H('#A8A7A2'))
            rect(d, i * 4, 28 - i * 4, 32 - i * 4, 1, H('#DDD8CC'))
    else:
        raise ValueError(kind)
    return outline(img, OUT_DARK)


PROPS = ['bench', 'barrier', 'low_wall', 'ac_unit', 'vent', 'crate', 'dumpster', 'planter', 'railing', 'fence',
         'container_red', 'container_blue', 'container_yellow', 'water_tank', 'chimney', 'stairs']


def decor(kind: str) -> Image.Image:
    rng = random.Random(kind)
    if kind == 'antenna':
        img = Image.new('RGBA', (16, 30), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        d.line([(8, 2), (8, 29)], fill=H('#606A73'))
        for y, w in ((6, 6), (11, 5), (16, 4)):
            d.line([(8 - w, y), (8 + w, y)], fill=H('#606A73'))
        d.point((8, 1), fill=H('#E74C2C'))
    elif kind == 'dish':
        img = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        d.ellipse([1, 1, 12, 12], fill=H('#DDD8CC'))
        d.ellipse([3, 3, 10, 10], fill=H('#B9B8B3'))
        d.line([(7, 7), (12, 2)], fill=H('#606A73'))
        rect(d, 6, 11, 3, 5, H('#606A73'))
    elif kind == 'lamp':
        img = Image.new('RGBA', (20, 56), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 3, 4, 2, 52, H('#343B43'))
        rect(d, 2, 52, 4, 4, H('#343B43'))
        d.line([(4, 4), (14, 4)], fill=H('#343B43'))
        rect(d, 11, 4, 7, 3, H('#343B43'))
        rect(d, 12, 7, 5, 1, (246, 210, 110, 254))
    elif kind == 'tree':
        img = Image.new('RGBA', (48, 64), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 22, 34, 5, 30, H('#5A4230'))
        d.line([(24, 40), (14, 30)], fill=H('#5A4230'), width=2)
        for _ in range(26):
            x, y = rng.randint(6, 36), rng.randint(2, 34)
            r = rng.randint(5, 9)
            d.ellipse([x - r // 2, y - r // 2, x + r, y + r], fill=rng.choice([H('#3E7A3A'), H('#5E9E4A'), H('#4E8A40')]))
        for _ in range(12):
            x, y = rng.randint(10, 34), rng.randint(4, 14)
            d.point((x, y), fill=H('#8ECE6A'))
    elif kind == 'bush':
        img = Image.new('RGBA', (28, 14), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        for _ in range(12):
            x = rng.randint(0, 20)
            d.ellipse([x, rng.randint(1, 6), x + 8, 14], fill=rng.choice([H('#3E7A3A'), H('#5E9E4A')]))
    elif kind.startswith('tag'):
        n = int(kind[3:])
        img = Image.new('RGBA', (40, 18), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        cols = [('#F6C843', '#E74C2C'), ('#4ECDC4', '#2E5E8A'), ('#E74C2C', '#F2F1E9'), ('#9B5DE5', '#F6C843'), ('#8ECE6A', '#202024')][n % 5]
        r2 = random.Random(n * 77)
        pts = []
        x = 3
        while x < 36:
            pts.append((x, r2.randint(4, 13)))
            x += r2.randint(3, 6)
        for i in range(len(pts) - 1):
            capsule(d, pts[i], pts[i + 1], 4, H(cols[1]))
        for i in range(len(pts) - 1):
            capsule(d, pts[i], pts[i + 1], 2, H(cols[0]))
        for p in pts[::2]:
            d.line([(p[0], p[1] + 2), (p[0], p[1] + 2 + r2.randint(0, 3))], fill=H(cols[1]))
        img = outline(img, OUT_DARK)
        # partially transparent spray look
        px = img.load()
        for yy in range(img.height):
            for xx in range(img.width):
                c = px[xx, yy]
                if c[3]:
                    px[xx, yy] = (c[0], c[1], c[2], 225)
        return img
    elif kind == 'sign':
        img = Image.new('RGBA', (24, 14), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 0, 24, 12, H('#2C7A8A'))
        rect(d, 1, 1, 22, 10, H('#3A9AAA'))
        rect(d, 4, 4, 16, 2, H('#F2F1E9'))
        rect(d, 4, 7, 10, 1, H('#F2F1E9'))
        rect(d, 11, 12, 2, 2, H('#343B43'))
    elif kind == 'pipe':
        img = Image.new('RGBA', (6, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 1, 0, 4, 32, H('#90979A'))
        rect(d, 1, 0, 1, 32, H('#C0C6CA'))
        rect(d, 0, 10, 6, 2, H('#606A73'))
        rect(d, 0, 26, 6, 2, H('#606A73'))
    elif kind == 'fire_escape':
        img = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 0, 22, 32, 2, H('#343B43'))
        for x in range(0, 32, 4):
            d.line([(x, 14), (x, 22)], fill=H('#343B43'))
        rect(d, 0, 14, 32, 1, H('#343B43'))
        d.line([(4, 22), (24, 0)], fill=H('#343B43'), width=2)
    elif kind == 'clothesline':
        img = Image.new('RGBA', (40, 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        d.line([(0, 2), (20, 5), (39, 2)], fill=H('#DDD8CC'))
        for x, c in ((6, '#E74C2C'), (16, '#F2F1E9'), (27, '#4A7A9A')):
            rect(d, x, 4, 6, 8, H(c))
    elif kind == 'crane':
        img = Image.new('RGBA', (96, 120), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        c = H('#F6C843')
        for y in range(10, 120, 8):
            d.line([(40, y), (48, y + 8)], fill=c)
            d.line([(48, y), (40, y + 8)], fill=c)
        d.line([(40, 10), (40, 120)], fill=c)
        d.line([(48, 10), (48, 120)], fill=c)
        d.line([(0, 10), (95, 10)], fill=c, width=2)
        d.line([(0, 16), (95, 16)], fill=c)
        for x in range(0, 96, 6):
            d.line([(x, 10), (x + 6, 16)], fill=c)
        rect(d, 48, 16, 10, 8, H('#343B43'))
        d.line([(80, 16), (80, 60)], fill=H('#343B43'))
        rect(d, 76, 60, 9, 4, H('#343B43'))
        rect(d, 0, 12, 10, 8, H('#606A73'))
    else:
        raise ValueError(kind)
    return outline(img, OUT_DARK)


DECOR = ['antenna', 'dish', 'lamp', 'tree', 'bush', 'tag0', 'tag1', 'tag2', 'tag3', 'tag4', 'sign', 'pipe', 'fire_escape', 'clothesline', 'crane']


def pole_img() -> Image.Image:
    img = Image.new('RGBA', (8, 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rect(d, 0, 0, 8, 3, H('#C9CED2'))
    rect(d, 0, 0, 8, 1, H('#F2F1E9'))
    rect(d, 0, 3, 8, 1, H('#4A525A'))
    return img


def flag_frames() -> Image.Image:
    sheet = Image.new('RGBA', (16 * 4, 24), (0, 0, 0, 0))
    for f in range(4):
        img = Image.new('RGBA', (16, 24), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 3, 2, 2, 21, H('#343B43'))
        pts = []
        for i in range(10):
            pts.append((5 + i, 3 + int(round(1.5 * math.sin((i + f * 2.5) * 0.7)))))
        bottom = [(x, y + 7) for (x, y) in reversed(pts)]
        d.polygon(pts + bottom, fill=H('#E74C2C'))
        for (x, y) in pts[1:8]:
            d.point((x, y + 3), fill=H('#F6C843'))
        d.point((4, 1), fill=H('#F6C843'))
        sheet.alpha_composite(outline(img, OUT_DARK), (f * 16, 0))
    return sheet


def checkpoint_frames() -> Image.Image:
    """Checkpoint: a short post with a chevron sign (grey = not reached, orange = reached)."""
    sheet = Image.new('RGBA', (12 * 2, 32), (0, 0, 0, 0))
    for f, (col, chev) in enumerate((('#606A73', '#B9B8B3'), ('#E74C2C', '#F6C843'))):
        img = Image.new('RGBA', (12, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        rect(d, 5, 10, 2, 22, H('#343B43'))
        rect(d, 1, 1, 10, 10, H(col))
        for k in range(2):
            d.line([(3 + k * 3, 3), (5 + k * 3, 6), (3 + k * 3, 9)], fill=H(chev))
        rect(d, 3, 30, 6, 2, H('#343B43'))
        sheet.alpha_composite(outline(img, OUT_DARK), (f * 12, 0))
    return sheet


def finish_banner() -> Image.Image:
    img = Image.new('RGBA', (40, 56), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rect(d, 1, 0, 3, 56, H('#343B43'))
    rect(d, 36, 0, 3, 56, H('#343B43'))
    rect(d, 4, 2, 32, 12, H('#F2F1E9'))
    for y in range(2):
        for x in range(8):
            if (x + y) % 2 == 0:
                rect(d, 4 + x * 4, 2 + y * 6, 4, 6, H('#202024'))
    return outline(img, OUT_DARK)


def water(t: str) -> Image.Image:
    img = Image.new('RGBA', (32, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    base = {'day': H('#3A7A9A'), 'sunset': H('#7A5A72'), 'night': H('#1E2A48')}[t]
    for y in range(64):
        c = shade(base, 1.0 - y / 140)
        d.line([(0, y), (31, y)], fill=c)
    hi = shade(base, 1.6)
    for x in range(32):
        y = 1 + int(round(math.sin(x / 32 * 2 * math.pi) * 1.5))
        d.point((x, y), fill=hi)
        d.point((x, y + 1), fill=shade(base, 1.25))
    for (x, y) in ((5, 12), (20, 20), (12, 34), (27, 44)):
        d.line([(x, y), (x + 4, y)], fill=shade(base, 1.3))
    return img


def particles() -> Image.Image:
    sheet = Image.new('RGBA', (8 * 8, 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(sheet)
    # 0-3 dust puff growing/fading
    for i in range(4):
        r = 1 + i
        c = (221, 216, 204, 230 - i * 50)
        d.ellipse([i * 8 + 4 - r, 4 - r, i * 8 + 3 + r, 3 + r], fill=c)
    # 4-5 sparkle
    for i, s in enumerate((2, 3)):
        cx = (4 + i) * 8 + 3
        d.line([(cx - s, 3), (cx + s, 3)], fill=H('#F6C843'))
        d.line([(cx, 3 - s), (cx, 3 + s)], fill=H('#F6C843'))
        d.point((cx, 3), fill=H('#F2F1E9'))
    # 6 speed line, 7 pixel
    d.line([(48, 4), (55, 4)], fill=(242, 241, 233, 160))
    rect(d, 59, 3, 2, 2, H('#F2F1E9'))
    return sheet


def build(out: Path) -> dict:
    env = out / 'environments'
    env.mkdir(parents=True, exist_ok=True)
    manifest: dict = {'facades': FACADES, 'strips': STRIPS, 'props': {}, 'decor': {}, 'times': TIMES}
    for t in TIMES:
        sheet = Image.new('RGBA', (64 * 4, 32 * len(FACADES)), (0, 0, 0, 0))
        for i, f in enumerate(FACADES):
            for v in range(4):
                sheet.alpha_composite(facade(f, t, seed=i * 31 + v * 7 + 1), (v * 64, i * 32))
        sheet.save(env / f'facades_{t}.png')
        for s in STRIPS:
            strip(s, t).save(env / f'strip_{s}_{t}.png')
        water(t).save(env / f'water_{t}.png')
    for p in PROPS:
        im = prop(p)
        im.save(env / f'prop_{p}.png')
        manifest['props'][p] = [im.width, im.height]
    for k in DECOR:
        im = decor(k)
        im.save(env / f'decor_{k}.png')
        manifest['decor'][k] = [im.width, im.height]
    pole_img().save(env / 'pole.png')
    flag_frames().save(env / 'flag.png')
    checkpoint_frames().save(env / 'checkpoint.png')
    finish_banner().save(env / 'finish.png')
    particles().save(env / 'particles.png')
    (env / 'manifest.json').write_text(json.dumps(manifest, indent=1))
    return manifest


if __name__ == '__main__':
    import sys
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else Path('public/assets'))
    print('environment built')
