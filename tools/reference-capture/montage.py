"""Tile PNGs into one grid image (for quickly reviewing screens).

usage: python montage.py OUT.png COLS img1.png img2.png ...
"""
import sys

import cv2
import numpy as np

out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
imgs = [cv2.imread(f) for f in files]
h = max(i.shape[0] for i in imgs)
w = max(i.shape[1] for i in imgs)
rows = (len(imgs) + cols - 1) // cols
sheet = np.full((rows * (h + 4), cols * (w + 4), 3), 255, np.uint8)
for k, im in enumerate(imgs):
    r, c = divmod(k, cols)
    sheet[r * (h + 4):r * (h + 4) + im.shape[0], c * (w + 4):c * (w + 4) + im.shape[1]] = im
cv2.imwrite(out, sheet)
