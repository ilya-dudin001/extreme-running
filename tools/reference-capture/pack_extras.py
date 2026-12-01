"""HUD close-ups and background layer mark-up for the private pack.

usage: python pack_extras.py  -> references/private/visual/hud/, references/private/visual/background/
"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, "..", "..", "references", "private")
V = os.path.join(P, "visual")


def crop_scale(path, box, s):
    im = Image.open(path).convert("RGB").crop(box)
    return im.resize((im.width * s, im.height * s), Image.NEAREST)


def row(images, labels, out):
    W = sum(i.width + 6 for i in images)
    H = max(i.height for i in images) + 16
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    x = 0
    for im, lab in zip(images, labels):
        img.paste(im, (x, 16))
        d.text((x + 2, 2), lab, fill=(0, 0, 0))
        x += im.width + 6
    img.save(out)


os.makedirs(os.path.join(V, "hud"), exist_ok=True)
os.makedirs(os.path.join(V, "background"), exist_ok=True)
fr = os.path.join(V, "clips", "flow_rolls")
idx = [150, 180, 240, 300, 360, 450, 570, 690, 840, 960]
row([crop_scale(os.path.join(fr, f"f_{i:05d}.png"), (170, 0, 240, 50), 5) for i in idx],
    [f"f{i}" for i in idx], os.path.join(V, "hud", "flow_fill_steps_x5.png"))
row([crop_scale(os.path.join(fr, f"f_{i:05d}.png"), (60, 50, 180, 120), 4) for i in (160, 165, 170, 225, 230, 235, 240, 250)],
    ["spawn", "+83ms", "+167ms", "next", "+83", "+167", "+250", "+417"], os.path.join(V, "hud", "popup_motion_x4.png"))
row([crop_scale(os.path.join(V, "clips", "sprint_go3", "f_00400.png"), (0, 0, 240, 60), 3),
     crop_scale(os.path.join(P, "clips", "tiger_vault_r1", "f_00189.png"), (0, 0, 240, 60), 3)],
    ["sprint HUD x3", "warm-up HUD x3"], os.path.join(V, "hud", "hud_layouts_x3.png"))
for name, src in (("w1_bubble", os.path.join(V, "clips", "w1_up", "f_00300.png")),
                  ("finish_coach", os.path.join(V, "clips", "finish_idle", "f_00010.png")),
                  ("briefing", os.path.join(V, "clips", "sprint_go", "f_00005.png"))):
    if os.path.exists(src):
        crop_scale(src, (0, 0, 240, 320), 2).save(os.path.join(V, "hud", f"{name}_x2.png"))

# background bands
for name, src, bands in (
        ("sprint_corridor", os.path.join(V, "clips", "sprint_long", "f_00000.png"),
         [(56, 134, "sky  factor 0  #d3dde1"), (134, 180, "far skyline  x0.125 / y0.12"), (180, 300, "foreground  x1 (fence wall, roof, building)")]),
        ("warmup2_jump", os.path.join(P, "clips", "jump_running_r1", "f_00060.png"),
         [(56, 120, "sky 0"), (120, 160, "far skyline 0.125"), (160, 215, "mid city 0.25"), (215, 320, "foreground 1")])):
    im = Image.open(src).convert("RGB")
    im = im.resize((im.width * 3, im.height * 3), Image.NEAREST)
    d = ImageDraw.Draw(im)
    cols = [(255, 0, 0), (0, 160, 255), (0, 200, 0), (255, 140, 0)]
    for k, (y0, y1, lab) in enumerate(bands):
        c = cols[k % 4]
        d.rectangle([2, y0 * 3, im.width - 3, y1 * 3 - 1], outline=c, width=3)
        d.rectangle([6, y0 * 3 + 4, 6 + 7 * len(lab), y0 * 3 + 18], fill=(255, 255, 255))
        d.text((8, y0 * 3 + 5), lab, fill=c)
    im.save(os.path.join(V, "background", f"layers_{name}_x3.png"))
print("ok")
