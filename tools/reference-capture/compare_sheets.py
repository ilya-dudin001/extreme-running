"""Side-by-side 'original | remake' sheets at the same pixel scale (private pack only).

usage: python compare_sheets.py
Original side: runner crops from the captured clips (game ticks, from poses.csv) and full
screens; remake side: rows of public/assets/characters/dex.png (dex.json) and canvas
screenshots from remake_shots.mjs. Both sides are scaled by the same integer factor, so
one game pixel has the same size on both sides. Output: references/private/visual/compare/.
"""
import csv
import glob
import json
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
PRIV = os.path.join(ROOT, "references", "private")
C = os.path.join(PRIV, "clips")
V = os.path.join(PRIV, "visual")
OUT = os.path.join(V, "compare")
DEX = json.load(open(os.path.join(ROOT, "public", "assets", "characters", "dex.json")))
DEXIMG = Image.open(os.path.join(ROOT, "public", "assets", "characters", "dex.png")).convert("RGBA")
S = 4

# (sheet name, original clip, t0, t1, max tiles, remake animations)
PAIRS = [
    ("run", "w2_baseline_r1", 2.5, 3.25, 22, ["run"]),
    ("jump", "jump_running_r1", 0.0, 1.35, 22, ["jump_start", "airborne", "fall"]),
    ("roll", "roll_r1", 0.0, 0.95, 22, ["roll"]),
    ("tiger_vault", "tiger_vault_r1", 0.0, 1.75, 26, ["tiger_start", "tiger_dive", "dive_roll"]),
    ("front_flip", "front_flip_dt201_r1", 0.2, 1.3, 26, ["front_flip"]),
    ("back_flip_fail", "back_flip_r1", 0.3, 1.9, 26, ["back_flip", "land_hard"]),
    ("hard_landing", "w2_baseline_r1", 5.2, 5.85, 16, ["land_hard", "get_up"]),
    ("soft_landing", "w2_land_down_t04668", 4.75, 5.4, 16, ["land_soft"]),
    ("wall_auto_turn", "w2_baseline_r1", 8.2, 9.4, 26, ["wall_contact", "turn"]),
    ("turn_on_ground", "turn_ground_r1", 0.0, 1.0, 22, ["turn"]),
    ("ledge_climb", "ledge72_climb_up_r1", 2.2, 3.5, 26, ["ledge_hang", "ledge_climb"]),
    ("wall_flip", "wall_flip_d70_r1", 0.55, 1.6, 26, ["front_flip"]),
    ("ladder", "explore_w1_ladder", 9.3, 10.7, 24, ["wall_climb"]),
]


def orig_tiles(clip, t0, t1, n, box=(84, 84)):
    p = os.path.join(C, clip)
    rows = list(csv.DictReader(open(os.path.join(p, "poses.csv")))) if os.path.exists(os.path.join(p, "poses.csv")) else []
    ded = []
    for r in rows:
        if t0 * 1000 <= float(r["t_ms"]) <= t1 * 1000 and (not ded or ded[-1]["img"] != r["img"]):
            ded.append(r)
    step = max(1, len(ded) // n + (1 if len(ded) % n else 0))
    out = []
    for r in ded[::step]:
        im = Image.open(os.path.join(p, f"f_{int(r['idx']):05d}.png")).convert("RGB")
        cx, by = float(r["bx"]), int(r["by"])
        x0, y0 = int(round(cx - box[0] / 2)), by + 6 - box[1]
        out.append((im.crop((x0, y0, x0 + box[0], y0 + box[1])), f"{float(r['t_ms']):.0f}ms"))
    return out


def remake_tiles(names, bg=(184, 170, 163)):
    out = []
    fw, fh = DEX["frameWidth"], DEX["frameHeight"]
    for nm in names:
        a = DEX["animations"][nm]
        for i in range(a["frames"]):
            fr = DEXIMG.crop((i * fw, a["row"] * fh, (i + 1) * fw, (a["row"] + 1) * fh))
            tile = Image.new("RGBA", fr.size, bg + (255,))
            tile.alpha_composite(fr)
            out.append((tile.convert("RGB"), f"{nm[:8]} {i} {1000 / a['fps']:.0f}ms"))
    return out


def strip(tiles, cols, label):
    if not tiles:
        return Image.new("RGB", (10, 10), "white")
    w = max(t[0].width for t in tiles) * S
    h = max(t[0].height for t in tiles) * S
    rows = (len(tiles) + cols - 1) // cols
    img = Image.new("RGB", (cols * (w + 4), rows * (h + 14) + 18), "white")
    d = ImageDraw.Draw(img)
    d.text((4, 3), label, fill=(0, 0, 0))
    for k, (t, lab) in enumerate(tiles):
        r, c = divmod(k, cols)
        x, y = c * (w + 4), 18 + r * (h + 14)
        img.paste(t.resize((t.width * S, t.height * S), Image.NEAREST), (x, y + 12))
        d.text((x + 2, y), lab, fill=(60, 60, 60))
    return img


def stack(parts, out):
    W = max(p.width for p in parts)
    H = sum(p.height for p in parts) + 8 * len(parts)
    img = Image.new("RGB", (W, H), (210, 210, 210))
    y = 0
    for p in parts:
        img.paste(p, (0, y))
        y += p.height + 8
    img.save(out)


def screens():
    # same pixel scale (x2): original 240x320 vs remake 480x270
    pairs = [
        ("hud_run", os.path.join(C, "tiger_vault_r1", "f_00189.png"), sorted(glob.glob(os.path.join(V, "remake", "demo", "*.png")))[20]),
        ("hud_sprint", os.path.join(V, "clips", "flow_rolls", "f_00960.png"), sorted(glob.glob(os.path.join(V, "remake", "demo", "*.png")))[50]),
        ("menu_main", os.path.join(V, "menus", "03_main_menu.png"), sorted(glob.glob(os.path.join(V, "remake", "menu", "*.png")))[-1]),
    ]
    for name, o, r in pairs:
        a = Image.open(o).convert("RGB")
        b = Image.open(r).convert("RGB")
        a = a.resize((a.width * 2, a.height * 2), Image.NEAREST)
        b = b.resize((b.width * 2, b.height * 2), Image.NEAREST)
        img = Image.new("RGB", (a.width + b.width + 12, max(a.height, b.height) + 18), "white")
        d = ImageDraw.Draw(img)
        d.text((4, 3), "original 240x320 (x2)", fill=(0, 0, 0))
        d.text((a.width + 16, 3), "remake 480x270 (x2)", fill=(0, 0, 0))
        img.paste(a, (0, 18))
        img.paste(b, (a.width + 12, 18))
        img.save(os.path.join(OUT, f"screen_{name}.png"))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    import subprocess
    import sys
    for name, clip, t0, t1, n, anims in PAIRS:
        subprocess.run([sys.executable, os.path.join(HERE, "poses.py"), os.path.join(C, clip), "--t0", str(t0), "--t1", str(t1), "--quiet"],
                       check=True, stdout=subprocess.DEVNULL)
        o = orig_tiles(clip, t0, t1, n)
        r = remake_tiles(anims)
        stack([strip(o, 11, f"ORIGINAL {name} ({clip}, one tile per pose change, 1 tick = 33 ms, x{S})"),
               strip(r, 11, f"REMAKE {', '.join(anims)} (dex.png, x{S}; ms per frame from dex.json)")],
              os.path.join(OUT, f"anim_{name}.png"))
        print(name, len(o), len(r))
    screens()
