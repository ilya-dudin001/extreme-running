"""UI art: graffiti-style logo, panels, icons, medals, touch-control glyphs, PWA icons."""
from __future__ import annotations

import random
from pathlib import Path

from PIL import Image, ImageDraw

from font import G
from pixel import hex_rgba as H, rect, outline, shade, capsule, scaled

DARK = H('#202024')


def text_mask(text: str, scale: int, slant: float = 0.0) -> Image.Image:
    w = sum(len(G[c][0]) + 1 for c in text) * scale + 16
    h = 7 * scale + 8
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    x = 4
    px = img.load()
    for c in text:
        rows = G[c]
        for yy, row in enumerate(rows):
            for xx, ch in enumerate(row):
                if ch == '#':
                    for sy in range(scale):
                        for sx in range(scale):
                            py = yy * scale + sy + 4
                            off = int((7 * scale - (py - 4)) * slant)
                            px[x + xx * scale + sx + off, py] = (255, 255, 255, 255)
        x += (len(rows[0]) + 1) * scale
    return img


def logo() -> Image.Image:
    l1 = text_mask('URBAN', 4, 0.18)
    l2 = text_mask('FLOW', 5, 0.18)
    W = max(l1.width, l2.width) + 24
    Hh = l1.height + l2.height + 14
    img = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
    rng = random.Random(7)

    def paint(mask: Image.Image, ox: int, oy: int, top: tuple, bot: tuple) -> None:
        m = mask.load()
        p = img.load()
        for y in range(mask.height):
            for x in range(mask.width):
                if m[x, y][3]:
                    t = y / mask.height
                    c = top if t < 0.55 else bot
                    if 0.5 < t < 0.58:
                        c = shade(top, 0.85)
                    p[ox + x, oy + y] = c
    paint(l1, 8, 2, H('#F2F1E9'), H('#C9C2B4'))
    paint(l2, 18, l1.height - 2, H('#F6C843'), H('#E74C2C'))
    # drips
    d = ImageDraw.Draw(img)
    for _ in range(9):
        x = rng.randint(24, W - 24)
        ys = [y for y in range(Hh) if img.getpixel((x, y))[3]]
        if ys:
            y0 = max(ys)
            ln = rng.randint(2, 7)
            d.line([(x, y0), (x, min(Hh - 3, y0 + ln))], fill=H('#E74C2C'))
    img = outline(img, DARK, diagonal=True)
    img = outline(img, DARK)
    # drop shadow
    sh = Image.new('RGBA', (W + 3, Hh + 3), (0, 0, 0, 0))
    a = img.split()[3]
    shadow = Image.new('RGBA', img.size, (32, 32, 36, 160))
    sh.paste(shadow, (3, 3), a)
    sh.alpha_composite(img, (0, 0))
    return sh


def panel() -> Image.Image:
    """24x24 nine-slice panel (8px corners)."""
    img = Image.new('RGBA', (24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rect(d, 1, 1, 22, 22, H('#202024'))
    rect(d, 2, 2, 20, 20, (42, 44, 52, 240))
    rect(d, 2, 2, 20, 2, H('#E74C2C'))
    d.point((1, 1), fill=(0, 0, 0, 0))
    d.point((22, 1), fill=(0, 0, 0, 0))
    d.point((1, 22), fill=(0, 0, 0, 0))
    d.point((22, 22), fill=(0, 0, 0, 0))
    rect(d, 3, 20, 18, 1, (60, 62, 72, 240))
    return img


def button(state: str) -> Image.Image:
    img = Image.new('RGBA', (24, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    face = {'idle': H('#343B43'), 'hover': H('#E74C2C'), 'disabled': H('#2A2C32')}[state]
    rect(d, 0, 1, 24, 14, DARK)
    rect(d, 1, 0, 22, 16, DARK)
    rect(d, 1, 1, 22, 14, face)
    rect(d, 1, 1, 22, 1, shade(face, 1.4))
    rect(d, 1, 13, 22, 2, shade(face, 0.7))
    return img


def icons() -> Image.Image:
    """Row of 12x12 icons: flag, clock, star, lock, medal bronze/silver/gold/none, trophy, person, check, flow."""
    names = ['flag', 'clock', 'star', 'lock', 'medal_bronze', 'medal_silver', 'medal_gold', 'medal_none', 'trophy', 'runner', 'check', 'flow']
    sheet = Image.new('RGBA', (12 * len(names), 12), (0, 0, 0, 0))
    for i, n in enumerate(names):
        im = Image.new('RGBA', (12, 12), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        if n == 'flag':
            rect(d, 2, 1, 1, 10, H('#C0C6CA'))
            d.polygon([(3, 1), (10, 3), (3, 6)], fill=H('#E74C2C'))
        elif n == 'clock':
            d.ellipse([1, 1, 10, 10], fill=H('#F2F1E9'))
            d.line([(5, 5), (5, 2)], fill=DARK)
            d.line([(5, 5), (8, 5)], fill=DARK)
        elif n == 'star':
            d.polygon([(5, 0), (7, 4), (11, 4), (8, 7), (9, 11), (5, 8), (2, 11), (3, 7), (0, 4), (4, 4)], fill=H('#F6C843'))
        elif n == 'lock':
            d.arc([2, 0, 8, 8], 180, 360, fill=H('#B9B8B3'))
            rect(d, 2, 4, 1, 2, H('#B9B8B3'))
            rect(d, 8, 4, 1, 2, H('#B9B8B3'))
            rect(d, 1, 5, 9, 6, H('#F6C843'))
            rect(d, 5, 7, 1, 2, DARK)
        elif n.startswith('medal'):
            col = {'medal_bronze': '#C87A42', 'medal_silver': '#C9CED2', 'medal_gold': '#F6C843', 'medal_none': '#4A4E58'}[n]
            d.polygon([(2, 0), (5, 4), (8, 0)], fill=H('#E74C2C') if n != 'medal_none' else H('#343B43'))
            d.ellipse([1, 3, 10, 11], fill=H(col))
            d.ellipse([3, 5, 8, 9], fill=shade(H(col), 1.2))
        elif n == 'trophy':
            rect(d, 2, 1, 7, 5, H('#F6C843'))
            d.point((1, 2), fill=H('#F6C843'))
            d.point((9, 2), fill=H('#F6C843'))
            rect(d, 5, 6, 1, 3, H('#F6C843'))
            rect(d, 3, 9, 5, 2, H('#C87A42'))
        elif n == 'runner':
            d.ellipse([5, 0, 8, 3], fill=H('#F2F1E9'))
            capsule(d, (6, 4), (5, 7), 2, H('#F2F1E9'))
            d.line([(5, 7), (2, 10)], fill=H('#F2F1E9'))
            d.line([(5, 7), (8, 10)], fill=H('#F2F1E9'))
            d.line([(6, 5), (9, 6)], fill=H('#F2F1E9'))
            d.line([(6, 5), (3, 5)], fill=H('#F2F1E9'))
        elif n == 'check':
            d.line([(1, 6), (4, 9), (10, 2)], fill=H('#8ECE6A'), width=2)
        elif n == 'flow':
            for k in range(3):
                d.polygon([(k * 4, 2), (k * 4 + 3, 6), (k * 4, 10), (k * 4 + 1, 6)], fill=H('#F6C843'))
        sheet.alpha_composite(outline(im, DARK), (i * 12, 0))
    return sheet


def touch_glyphs() -> Image.Image:
    """Row of 32x32 touch-control glyphs: left, right, up, down, action, pause."""
    sheet = Image.new('RGBA', (32 * 6, 32), (0, 0, 0, 0))
    for i, n in enumerate(['left', 'right', 'up', 'down', 'action', 'pause']):
        im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        c = H('#F2F1E9')
        if n == 'right':
            d.polygon([(10, 6), (24, 16), (10, 26)], fill=c)
        elif n == 'left':
            d.polygon([(22, 6), (8, 16), (22, 26)], fill=c)
        elif n == 'up':
            d.polygon([(6, 22), (16, 8), (26, 22)], fill=c)
        elif n == 'down':
            d.polygon([(6, 10), (16, 24), (26, 10)], fill=c)
        elif n == 'action':
            d.ellipse([8, 8, 24, 24], outline=c, width=3)
            d.ellipse([13, 13, 19, 19], fill=H('#F6C843'))
        elif n == 'pause':
            rect(d, 9, 7, 5, 18, c)
            rect(d, 18, 7, 5, 18, c)
        sheet.alpha_composite(outline(im, DARK), (i * 32, 0))
    return sheet


def flow_word() -> Image.Image:
    """The FLOW meter is the word itself (like the reference HUD): two stacked
    states of the same chunky outlined letters - empty (light grey) and full
    (yellow). The HUD crops the full one from the left in proportion to FLOW."""
    m = text_mask('FLOW', 2, 0.0)
    bb = m.getbbox()
    m = m.crop((bb[0], bb[1], bb[2], bb[3]))
    w, h = m.width + 2, m.height + 2
    sheet = Image.new('RGBA', (w, h * 2), (0, 0, 0, 0))
    for i, (face, low) in enumerate(((H('#C4C4C0'), H('#8E8E8A')), (H('#FFE23A'), H('#E0A21C')))):
        im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        mp = m.load()
        px = im.load()
        for y in range(m.height):
            for x in range(m.width):
                if mp[x, y][3]:
                    px[x + 1, y + 1] = low if y >= m.height - 3 else face
        im = outline(im, H('#101012'), diagonal=True)
        sheet.alpha_composite(im, (0, i * h))
    return sheet


def pwa_icon(size: int, char_sheet: Path) -> Image.Image:
    base = 64
    img = Image.new('RGBA', (base, base), H('#202024'))
    d = ImageDraw.Draw(img)
    for y in range(base):
        c = H('#E74C2C') if y < 40 else H('#F6C843')
        if y >= 46:
            c = H('#343B43')
        d.line([(0, y), (base, y)], fill=c)
    # skyline
    rng = random.Random(3)
    x = 0
    while x < base:
        w = rng.randint(6, 12)
        h = rng.randint(8, 22)
        rect(d, x, 46 - h, w, h, H('#202024'))
        x += w + 1
    # runner from sheet (sprint frame)
    try:
        sheet = Image.open(char_sheet)
        import json
        meta = json.loads(char_sheet.with_suffix('.json').read_text())
        r = meta['animations']['run']['row']
        fr = sheet.crop((4 * 64, r * 96 + 32, 5 * 64, r * 96 + 96))
        img.alpha_composite(fr, (0, -6))
    except Exception:
        pass
    return img.resize((size, size), Image.NEAREST)


def build(out: Path) -> None:
    ui = out / 'ui'
    ui.mkdir(parents=True, exist_ok=True)
    logo().save(ui / 'logo.png')
    panel().save(ui / 'panel.png')
    sheet = Image.new('RGBA', (24 * 3, 16), (0, 0, 0, 0))
    for i, s in enumerate(['idle', 'hover', 'disabled']):
        sheet.alpha_composite(button(s), (i * 24, 0))
    sheet.save(ui / 'button.png')
    icons().save(ui / 'icons.png')
    touch_glyphs().save(ui / 'touch.png')
    flow_word().save(ui / 'flow_word.png')
    root = out.parent if out.name == 'assets' else out
    icons_dir = root / 'icons'
    icons_dir.mkdir(parents=True, exist_ok=True)
    for s in (192, 512):
        pwa_icon(s, out / 'characters' / 'dex.png').save(icons_dir / f'icon-{s}.png')
    pwa_icon(180, out / 'characters' / 'dex.png').convert('RGB').save(icons_dir / 'apple-touch-icon.png')
    pwa_icon(64, out / 'characters' / 'dex.png').save(icons_dir / 'favicon.png')


if __name__ == '__main__':
    import sys
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else Path('public/assets'))
    print('ui built')
