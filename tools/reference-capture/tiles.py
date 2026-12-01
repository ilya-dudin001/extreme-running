"""Labelled grid of images (nearest-neighbour scale), for reviewing frames and making sheets.

usage: python tiles.py OUT.png --cols 6 [--scale 1] [--crop x0 y0 x1 y1] img1.png img2.png ...
Each tile is labelled with the file name stem (or with --labels "a|b|c").
"""
import argparse
import os

from PIL import Image, ImageDraw


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("files", nargs="+")
    ap.add_argument("--cols", type=int, default=6)
    ap.add_argument("--scale", type=int, default=1)
    ap.add_argument("--crop", nargs=4, type=int)
    ap.add_argument("--labels")
    a = ap.parse_args()
    labels = a.labels.split("|") if a.labels else [os.path.splitext(os.path.basename(f))[0] for f in a.files]
    ims = []
    for f in a.files:
        im = Image.open(f).convert("RGB")
        if a.crop:
            im = im.crop(tuple(a.crop))
        ims.append(im.resize((im.width * a.scale, im.height * a.scale), Image.NEAREST))
    w = max(i.width for i in ims)
    h = max(i.height for i in ims)
    rows = (len(ims) + a.cols - 1) // a.cols
    sheet = Image.new("RGB", (a.cols * (w + 4), rows * (h + 16)), (200, 200, 200))
    d = ImageDraw.Draw(sheet)
    for k, im in enumerate(ims):
        r, c = divmod(k, a.cols)
        x, y = c * (w + 4), r * (h + 16)
        d.rectangle([x, y, x + w, y + 13], fill=(255, 255, 255))
        d.text((x + 2, y + 1), labels[k][:40], fill=(0, 0, 0))
        sheet.paste(im, (x, y + 14))
    os.makedirs(os.path.dirname(os.path.abspath(a.out)) or ".", exist_ok=True)
    sheet.save(a.out)


if __name__ == "__main__":
    main()
