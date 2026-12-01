"""Procedural skeletal pixel-art character generator.

Each frame is produced from a pose (joint angles) and rasterised at 1x with
aliased capsules, then lit from the upper front (no body outline: only the
shoes get a dark 1px edge, as in the reference look). Because the skeleton is rasterised per frame
(not a rotated bitmap), flips/rolls keep crisp pixel-art edges, and hand/foot
contact points can be pinned exactly (ledge corner, pole anchor).

Conventions (character faces +x):
  * limb angle 0 = pointing straight down, positive = swung forward (+x)
  * torso angle 0 = upright, positive = leaning forward
  * rot = whole-body rotation in degrees, positive = forward (clockwise on screen)
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass, field, replace, fields
from pathlib import Path
from typing import Callable

from PIL import Image, ImageDraw

from pixel import capsule, hex_rgba, outline, rot, shade, lerp, smooth

FRAME = 64
FRAME_H = 96
ORIGIN = (32, 90)  # feet centre for ground animations (tall frame: headroom for climbs/flips)
# proportions measured on the reference (55 px runner) scaled to our 37 px runner:
# head ~12 px (a third of the height), legs ~19 px, torso ~9 px, big fists and sneakers
HIP_H = 16.0
THIGH = 7.8
SHIN = 7.8
TORSO = 9.0
UPPER_ARM = 5.6
FOREARM = 5.6
HEAD_R = 5.6
HK = HEAD_R / 4.3  # head feature scale


@dataclass
class Pose:
    rx: float = 0.0
    ry: float = 0.0
    torso: float = 3.0
    head: float = 0.0
    tF: float = 4.0
    kF: float = 4.0
    tB: float = -4.0
    kB: float = 6.0
    aF: float = -6.0
    eF: float = 25.0
    aB: float = 10.0
    eB: float = 25.0
    rot: float = 0.0
    hair: float = 0.0  # ponytail swing
    front: float = 0.0  # 0 = profile, 1 = facing the camera
    sp: float = 0.0  # front view: elbows pushed out (hands on hips)


def lerp_pose(a: Pose, b: Pose, t: float) -> Pose:
    return Pose(**{f.name: lerp(getattr(a, f.name), getattr(b, f.name), t) for f in fields(Pose)})


@dataclass
class Style:
    skin: str
    hair: str
    top: str
    top2: str
    sleeve_full: bool
    pants: str
    pant_w: float
    shoe: str
    sole: str
    hair_style: str  # 'spiky' | 'ponytail'
    accent: str


STYLES = {
    'dex': Style(skin='#E3A97C', hair='#2E1C14', top='#E74C2C', top2='#F6C843', sleeve_full=True,
                 pants='#3C4A6A', pant_w=5, shoe='#F2F1E9', sole='#C8C2B4', hair_style='spiky', accent='#F6C843'),
    'nova': Style(skin='#C98B62', hair='#4A1E1A', top='#1F8F8A', top2='#F6C843', sleeve_full=False,
                  pants='#2C2A3A', pant_w=4, shoe='#E74C2C', sole='#F2F1E9', hair_style='ponytail', accent='#F6C843'),
}
OUTLINE = hex_rgba('#202024')


def d(angle: float) -> tuple[float, float]:
    a = math.radians(angle)
    return (math.sin(a), math.cos(a))


def joints(p: Pose, origin: tuple[float, float]) -> dict[str, tuple[float, float]]:
    ox, oy = origin
    fr = max(0.0, min(1.0, p.front))
    xs = 1 - fr  # forward swings go into depth when facing the camera
    hip = (ox + p.rx, oy - HIP_H + p.ry)
    ta = math.radians(p.torso)
    tdir = (math.sin(ta), -math.cos(ta))
    neck = (hip[0] + tdir[0] * TORSO, hip[1] + tdir[1] * TORSO)
    shoulder = (hip[0] + tdir[0] * (TORSO - 1.5), hip[1] + tdir[1] * (TORSO - 1.5))
    ha = math.radians(p.torso + p.head)
    head = (neck[0] + math.sin(ha) * (HEAD_R + 0.5), neck[1] - math.cos(ha) * (HEAD_R + 0.5))
    j: dict[str, tuple[float, float]] = {'hip': hip, 'neck': neck, 'shoulder': shoulder, 'head': head}
    for side, t, k in (('F', p.tF, p.kF), ('B', p.tB, p.kB)):
        sg = 1 if side == 'F' else -1
        hp = (hip[0] + sg * 2.4 * fr, hip[1])
        dk = d(t)
        knee = (hp[0] + dk[0] * THIGH * xs + sg * 0.6 * fr, hp[1] + dk[1] * THIGH)
        s = t - k
        ds = d(s)
        ankle = (knee[0] + ds[0] * SHIN * xs, knee[1] + ds[1] * SHIN)
        toe_dir = (math.cos(math.radians(s)), -math.sin(math.radians(s)))
        tl = 4.4 * xs + 1.6 * fr
        toe = (ankle[0] + toe_dir[0] * tl + sg * 0.8 * fr, ankle[1] + toe_dir[1] * tl * xs)
        heel = (ankle[0] - toe_dir[0] * 1.4 * xs, ankle[1] - toe_dir[1] * 1.4 * xs)
        j['hip' + side] = hp
        j['knee' + side] = knee
        j['ankle' + side] = ankle
        j['toe' + side] = toe
        j['heel' + side] = heel
    for side, a, e in (('F', p.aF, p.eF), ('B', p.aB, p.eB)):
        sg = 1 if side == 'F' else -1
        sh = (shoulder[0] + sg * 3.6 * fr, shoulder[1] + 0.5 * fr)
        de = d(a)
        elbow = (sh[0] + de[0] * UPPER_ARM * xs + sg * p.sp * fr, sh[1] + de[1] * UPPER_ARM)
        dh = d(a + e)
        hand = (elbow[0] + dh[0] * FOREARM * xs - sg * p.sp * 0.8 * fr, elbow[1] + dh[1] * FOREARM)
        j['shoulder' + side] = sh
        j['elbow' + side] = elbow
        j['hand' + side] = hand
    if p.rot:
        pivot = (hip[0] + tdir[0] * 4, hip[1] + tdir[1] * 4)
        j = {k: rot(v[0], v[1], pivot[0], pivot[1], p.rot) for k, v in j.items()}
    j['_rot'] = (p.rot + p.torso + p.head, p.hair)  # type: ignore[assignment]
    j['_front'] = (fr, 0.0)  # type: ignore[assignment]
    return j


def draw_head(img: Image.Image, center: tuple[float, float], angle: float, st: Style, hair_swing: float, front: float = 0.0) -> None:
    """Big cartoon head (a third of the body height). Profile or facing the camera."""
    px = img.load()
    cx, cy = center
    skin = hex_rgba(st.skin)
    hair = hex_rgba(st.hair)
    hair_hi = shade(hair, 1.7)
    eye = hex_rgba('#1E1A22')
    a = math.radians(-angle)
    s, c = math.sin(a), math.cos(a)
    R = HEAD_R
    k = HK
    fv = front > 0.5
    r = R + 2.2 * k
    for y in range(int(cy - r - 2), int(cy + r + 3)):
        for x in range(int(cx - r - 2), int(cx + r + 3)):
            if not (0 <= x < img.width and 0 <= y < img.height):
                continue
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            lx = dx * c - dy * s  # local coords: +x = facing, -y = up
            ly = dx * s + dy * c
            # slightly taller than wide, jaw narrower
            dist = math.hypot(lx * (1.0 if ly < 0 else 1.08), ly * 0.95)
            col = None
            if dist <= R:
                col = skin
                if fv:
                    if ly < -1.6 * k or (abs(lx) > R - 1.3 and ly < 0.6 * k):
                        col = hair
                        if ly < -3.6 * k and abs(lx) < 2.2 * k:
                            col = hair_hi
                    if 1.1 * k < abs(lx) < 2.3 * k and -0.9 * k < ly < 0.5 * k:
                        col = eye
                    if abs(lx) < 1.2 * k and 2.2 * k < ly < 2.9 * k:
                        col = shade(skin, 0.7)
                else:
                    if ly < -1.5 * k - lx * 0.35 or lx < -1.6 * k or (ly < 0.6 * k and lx < -0.4 * k):
                        col = hair
                        if ly < -3.3 * k and lx > -1.8 * k:
                            col = hair_hi
                    if -1.2 * k < lx < 0.3 * k and 0.2 * k < ly < 1.7 * k:
                        col = shade(skin, 0.86)  # ear
                    if 1.6 * k < lx < 2.7 * k and -0.9 * k < ly < 0.5 * k:
                        col = eye
                    if 2.0 * k < lx < 3.2 * k and 2.2 * k < ly < 2.8 * k:
                        col = shade(skin, 0.7)  # mouth line
                    if lx > R - 0.9 and -0.2 * k < ly < 1.2 * k:
                        col = shade(skin, 1.08)  # nose tip
            elif st.hair_style == 'spiky':
                # a full mop of tufts: a jagged rim of hair around the top and back
                ang = math.degrees(math.atan2(lx, -ly))
                lim = (-95, 95) if fv else (-130, 55)
                if lim[0] < ang < lim[1]:
                    rr = R + k * (0.7 + 1.3 * abs(math.sin(math.radians(ang) * 4.5)))
                    if dist <= rr:
                        col = hair if dist < rr - 0.8 or ang < 0 else hair_hi
            elif st.hair_style == 'ponytail':
                if dist <= R + 0.9 and ly < -1.5 * k:
                    col = hair
            if col is not None:
                px[x, y] = col
    if st.hair_style == 'ponytail' and not fv:
        d0 = ImageDraw.Draw(img)
        base_l = (-3.4 * k, -2.6 * k)
        sw = math.radians(hair_swing)
        tail_l = (base_l[0] - 5.5 * math.cos(sw), base_l[1] + 5.5 * math.sin(sw) + 1.5)

        def world(l):
            lx, ly = l
            return (cx + lx * c + ly * s, cy - lx * s + ly * c)

        capsule(d0, world(base_l), world(tail_l), 3, hair)
        bx, by = world(base_l)
        px2 = img.load()
        if 0 <= int(bx) < img.width and 0 <= int(by) < img.height:
            px2[int(bx), int(by)] = hex_rgba(st.accent)


def light(img: Image.Image, shoe_cols: set) -> Image.Image:
    """Upper-front light instead of an outline: a highlight on top/front edges,
    a shade on bottom/back edges; the shoes alone get a dark 1px edge."""
    w, h = img.size
    src = img.load()
    out = img.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            c = src[x, y]
            if c[3] == 0:
                if any(0 <= x + ox < w and 0 <= y + oy < h and src[x + ox, y + oy][:3] in shoe_cols and src[x + ox, y + oy][3]
                       for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    dst[x, y] = OUTLINE
                continue
            if c[:3] in shoe_cols or c[:3] == (0x1E, 0x1A, 0x22):
                continue
            up = y == 0 or src[x, y - 1][3] == 0
            fwd = x == w - 1 or src[x + 1, y][3] == 0
            down = y == h - 1 or src[x, y + 1][3] == 0
            back = x == 0 or src[x - 1, y][3] == 0
            if down or back:
                dst[x, y] = shade(c, 0.74)
            elif up or fwd:
                dst[x, y] = shade(c, 1.16)
    return out


def render(p: Pose, st: Style, origin: tuple[float, float] = ORIGIN, pin: tuple[str, tuple[float, float]] | None = None) -> Image.Image:
    j = joints(p, origin)
    if pin:
        name, target = pin
        cur = j[name]
        dx, dy = target[0] - cur[0], target[1] - cur[1]
        j = {k: (v if k.startswith('_') else (v[0] + dx, v[1] + dy)) for k, v in j.items()}
    fr = j['_front'][0]  # type: ignore[index]
    img = Image.new('RGBA', (FRAME, FRAME_H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(img)
    skin = hex_rgba(st.skin)
    top = hex_rgba(st.top)
    top2 = hex_rgba(st.top2)
    pants = hex_rgba(st.pants)
    shoe = hex_rgba(st.shoe)
    sole = hex_rgba(st.sole)
    back = 0.84 + 0.16 * fr  # the far limbs are a touch darker in profile
    shoe_cols = {shade(shoe, f)[:3] for f in (1.0, back)} | {shade(sole, f)[:3] for f in (1.0, back)}

    def arm(side: str, f: float) -> None:
        sh, el, ha = j['shoulder' + side], j['elbow' + side], j['hand' + side]
        sleeve = shade(top, f)
        capsule(dr, sh, el, 3.2, sleeve)
        if st.sleeve_full:
            t = 0.72
            mid = (el[0] + (ha[0] - el[0]) * t, el[1] + (ha[1] - el[1]) * t)
            capsule(dr, el, mid, 3, sleeve)
            capsule(dr, mid, ha, 2.4, shade(skin, f))
        else:
            capsule(dr, el, ha, 2.6, shade(skin, f))
            capsule(dr, sh, (sh[0] + (el[0] - sh[0]) * 0.55, sh[1] + (el[1] - sh[1]) * 0.55), 3.4, shade(top2, f))
        # big cartoon fist
        r = 1.9
        dr.ellipse([round(ha[0] - r), round(ha[1] - r), round(ha[0] + r), round(ha[1] + r)], fill=shade(skin, f))

    def leg(side: str, f: float) -> None:
        hp, kn, an, toe, heel = j['hip' + side], j['knee' + side], j['ankle' + side], j['toe' + side], j['heel' + side]
        pc = shade(pants, f)
        capsule(dr, hp, kn, st.pant_w + 0.6, pc)
        capsule(dr, kn, an, st.pant_w, pc)
        capsule(dr, heel, toe, 3.2, shade(shoe, f))
        dr.line([(round(heel[0]), round(heel[1] + 1.4)), (round(toe[0]), round(toe[1] + 1.4))], fill=shade(sole, f))

    if fr <= 0.5:
        arm('B', back)
    leg('B', back)
    hip, neck = j['hip'], j['neck']
    capsule(dr, hip, neck, 6.8 + 2.6 * fr, top)
    mid = ((hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2)
    capsule(dr, (lerp(hip[0], neck[0], 0.25), lerp(hip[1], neck[1], 0.25)), mid, 1.4, top2)
    capsule(dr, hip, (lerp(hip[0], neck[0], 0.12), lerp(hip[1], neck[1], 0.12)), st.pant_w + 1.4 + 2.6 * fr, pants)
    rot_angle, hair_sw = j['_rot']  # type: ignore[misc]
    leg('F', 1.0)
    if fr > 0.5:
        arm('B', 1.0)
        arm('F', 1.0)
        draw_head(img, j['head'], rot_angle, st, hair_sw, fr)
    else:
        draw_head(img, j['head'], rot_angle, st, hair_sw, fr)
        arm('F', 1.0)
    return light(img, shoe_cols)


# ---------------------------------------------------------------------------
# Animation definitions
# ---------------------------------------------------------------------------
P = Pose
STAND = P()


# one leg over a stride (phase 0 = this foot touching down in front), from the
# reference key poses: contact 35/15, passing support 0/15, push-off -35/45,
# swing with the heel kicked up to the seat 10/115, knee drive 60/85
_LEG_KEYS = [(0.0, 35, 15), (0.22, 5, 18), (0.45, -30, 35), (0.58, -32, 60), (0.75, 10, 115), (0.88, 55, 85), (1.0, 35, 15)]


def _leg_at(ph: float) -> tuple[float, float]:
    ph %= 1.0
    for (t0, a0, k0), (t1, a1, k1) in zip(_LEG_KEYS, _LEG_KEYS[1:]):
        if t0 <= ph <= t1:
            u = smooth((ph - t0) / (t1 - t0))
            return lerp(a0, a1, u), lerp(k0, k1, u)
    return _LEG_KEYS[0][1], _LEG_KEYS[0][2]


def run_pose(phase: float, sprint: bool = False) -> Pose:
    """Run cycle (two steps per phase 0..1): upright torso 3-5 deg, arms +-40 with
    elbows at 90, a small bounce (highest while passing)."""
    tF, kF = _leg_at(phase)
    tB, kB = _leg_at(phase + 0.5)
    a = 2 * math.pi * phase
    arm = 42
    bounce = -1.2 * abs(math.sin(2 * a - 0.6))
    return P(rx=0, ry=bounce + 0.5, torso=4, head=-2,
             tF=tF, kF=kF, tB=tB, kB=kB, aF=-arm * math.cos(a) + 4, eF=92, aB=arm * math.cos(a) + 4, eB=92, hair=10 + 20 * abs(math.sin(a)))


def cycle(fn: Callable[[float], Pose], n: int) -> list[Pose]:
    return [fn(i / n) for i in range(n)]


def keys(kf: list[tuple[float, Pose]], n: int, ease: bool = True) -> list[Pose]:
    out = []
    for i in range(n):
        t = i / max(1, n - 1)
        for k in range(len(kf) - 1):
            t0, p0 = kf[k]
            t1, p1 = kf[k + 1]
            if t0 <= t <= t1:
                u = (t - t0) / max(1e-6, t1 - t0)
                out.append(lerp_pose(p0, p1, smooth(u) if ease else u))
                break
        else:
            out.append(kf[-1][1])
    return out


CROUCH = P(ry=5, torso=30, head=-12, tF=62, kF=104, tB=40, kB=96, aF=-40, eF=40, aB=-30, eB=40)
TUCK = P(ry=6, torso=55, head=10, tF=120, kF=150, tB=112, kB=150, aF=70, eF=80, aB=60, eB=80)
LAND = P(ry=6, torso=35, head=-14, tF=70, kF=110, tB=30, kB=95, aF=40, eF=40, aB=20, eB=40, hair=-20)

# Key poses read from the reference contact sheets (drawn from scratch, not traced):
TAKEOFF = P(ry=0, torso=5, head=-4, tF=20, kF=40, tB=-25, kB=20, aF=-30, eF=60, aB=-35, eB=60, hair=20)
JUMP_RISE = P(ry=-2, torso=-10, head=-4, tF=80, kF=100, tB=-20, kB=60, aF=120, eF=120, aB=110, eB=125, hair=40)
# the jump / fall tuck is one image held for the whole descent
AIR_TUCK = P(ry=-3, torso=12, head=-5, tF=85, kF=110, tB=80, kB=112, aF=70, eF=30, aB=62, eB=35, hair=60)
JUMP_FLOAT = AIR_TUCK
HANDS_DOWN = P(ry=8, torso=78, head=-40, tF=100, kF=140, tB=40, kB=90, aF=-2, eF=0, aB=4, eB=0, hair=20)
DIVE = P(ry=-4, torso=88, head=-60, tF=-10, kF=5, tB=-14, kB=8, aF=170, eF=0, aB=165, eB=5, hair=70)
SOFT_CROUCH = P(ry=6, torso=28, head=-8, tF=75, kF=115, tB=35, kB=100, aF=35, eF=60, aB=15, eB=60, hair=-10)
STAND_FRONT = P(front=1, torso=0, head=0, tF=0, kF=2, tB=0, kB=2, aF=4, eF=100, aB=4, eB=100, sp=3.2)
WALL_HANDS = P(ry=0, torso=2, head=-4, tF=10, kF=15, tB=-12, kB=15, aF=90, eF=10, aB=85, eB=15, hair=-10)
SKID = P(ry=4, torso=-35, head=12, tF=50, kF=10, tB=15, kB=70, aF=40, eF=40, aB=70, eB=50, hair=-30)


def anim_defs() -> dict[str, dict]:
    A: dict[str, dict] = {}

    def add(name: str, poses: list[Pose], fps: float, loop: bool, origin=ORIGIN, pin=None, pins=None):
        A[name] = {'poses': poses, 'fps': fps, 'loop': loop, 'origin': origin, 'pin': pin, 'pins': pins}

    def rotate_seq(n: int, start: Pose, tuck: Pose, end: Pose, turn: float, tuck_in: float = 0.18, open_out: float = 0.2, rot0: float = 0, extra=None) -> list[Pose]:
        out = []
        for i in range(n):
            u = i / (n - 1)
            ang = rot0 + turn * (0.5 - 0.5 * math.cos(math.pi * u))
            if u < tuck_in:
                pose = lerp_pose(start, tuck, smooth(u / tuck_in))
            elif u > 1 - open_out:
                pose = lerp_pose(tuck, end, smooth((u - (1 - open_out)) / open_out))
            else:
                pose = tuck
            k = replace(pose, rot=(ang % 360) if u < 1 else 0)
            if extra:
                k = extra(k, u)
            out.append(k)
        return out

    wave = lambda i, n: math.sin(i / n * 2 * math.pi)  # noqa: E731
    # idle: facing the camera, hands on the hips, still; a tiny breath every ~2 s
    idle = [STAND_FRONT] * 6 + [replace(STAND_FRONT, ry=0.6, sp=2.9), replace(STAND_FRONT, ry=0.3)]
    add('idle', idle, 4, True)
    # run: 21 poses per 0.7 s cycle (a new pose every game tick, like the reference)
    add('run', cycle(lambda t: run_pose(t), 21), 30, True)
    add('decelerate', keys([(0, run_pose(0.25)), (0.5, SKID), (1, replace(STAND_FRONT, front=0, sp=0))], 8), 12, False)
    # ground turn: low skid leaning back, a glance at the camera, then away
    add('turn', keys([(0, run_pose(0.1)), (0.35, SKID), (0.6, replace(SKID, torso=-20, front=0.7)),
                      (0.8, replace(STAND_FRONT, ry=1, aF=30, aB=-20, sp=0)), (1, replace(run_pose(0.0), front=0.3))], 12), 30, False)
    # running into a wall: brake, both palms flat on the wall (held), face the camera
    add('wall_contact', keys([(0, run_pose(0.0)), (0.3, WALL_HANDS), (0.72, WALL_HANDS), (1, replace(STAND_FRONT, aF=40, aB=30, eF=60, eB=60, sp=1))], 14), 24, False)
    # the turn that follows a wall contact starts from the front view
    add('wall_turn', keys([(0, replace(STAND_FRONT, aF=40, aB=30, eF=60, eB=60, sp=1)), (0.45, replace(STAND_FRONT, front=0.6, aF=20, aB=-10, sp=0.5)),
                           (1, replace(run_pose(0.0), front=0.15))], 10), 30, False)
    # take-off: keep striding, arms swing back
    add('jump_start', keys([(0, run_pose(0.5)), (1, TAKEOFF)], 6), 30, False)
    # rising: lean back, knee up, fists in front of the face -> tuck at the apex
    add('airborne', keys([(0, TAKEOFF), (0.45, JUMP_RISE), (0.75, replace(JUMP_RISE, torso=0, tF=85, kF=105, tB=40, kB=90, aF=95, eF=80)), (1, AIR_TUCK)], 10), 8, False)
    # falling: one held tuck image (the reference keeps it for the whole descent)
    add('fall', [AIR_TUCK], 1, True)
    # soft landing (DOWN): crouch, short hold, up into the run
    add('land_soft', keys([(0, AIR_TUCK), (0.3, SOFT_CROUCH), (0.55, SOFT_CROUCH), (1, run_pose(0.0))], 10), 30, False)
    add('land_hard', keys([(0, AIR_TUCK), (0.2, HANDS_DOWN), (1, HANDS_DOWN)], 8), 16, False)
    add('get_up', keys([(0, HANDS_DOWN), (0.45, P(ry=7, torso=50, head=-25, tF=80, kF=120, tB=40, kB=110, aF=20, eF=30, aB=10, eB=30)),
                        (0.8, P(ry=2, torso=20, tF=40, kF=60, tB=10, kB=50, aF=-10, eF=60, aB=20, eB=60)), (1, run_pose(0.0))], 10), 18, False)
    ROLL_TUCK = replace(TUCK, ry=8)
    roll = [lerp_pose(run_pose(0.5), CROUCH, 0.5), CROUCH]
    roll += rotate_seq(14, CROUCH, ROLL_TUCK, P(ry=3, torso=25, head=-8, tF=50, kF=80, tB=20, kB=90, aF=-30, eF=60, aB=-20, eB=60), 360,
                       extra=lambda k, u: replace(k, ry=k.ry + 1.5 * math.sin(u * math.pi)))
    roll.append(run_pose(0.0))
    add('roll', roll, 24, False)
    # tiger vault: lean, superman dive (rotating forward to hands-down), then the dive roll
    add('tiger_start', keys([(0, run_pose(0.25)), (0.5, P(ry=1, torso=30, head=-15, tF=50, kF=60, tB=-30, kB=40, aF=-60, eF=30, aB=-70, eB=30, hair=30)),
                             (1, P(ry=2, torso=45, head=-25, tF=60, kF=90, tB=10, kB=70, aF=-80, eF=10, aB=-90, eB=10, hair=40))], 7), 20, False)
    dive = keys([(0, P(ry=-2, torso=55, head=-35, tF=20, kF=30, tB=-30, kB=20, aF=140, eF=10, aB=130, eB=10, hair=60)), (0.4, DIVE),
                 (0.75, replace(DIVE, rot=40, aF=160, aB=155)), (1, replace(DIVE, rot=85, tF=20, kF=60, tB=0, kB=60, aF=180, aB=175))], 12)
    add('tiger_dive', dive, 20, False)
    add('dive_roll', rotate_seq(12, replace(DIVE, rot=85, tF=20, kF=60, tB=0, kB=60), ROLL_TUCK, run_pose(0.0), 275, tuck_in=0.25, open_out=0.3, rot0=85,
                                extra=lambda k, u: replace(k, ry=k.ry + 2 * math.sin(u * math.pi))), 24, False)
    add('dash_vault', keys([(0, run_pose(0.5)), (0.3, P(ry=-4, torso=35, head=-15, tF=95, kF=20, tB=-50, kB=20, aF=120, eF=10, aB=-40, eB=30, hair=60)),
                            (0.7, P(ry=-3, torso=25, head=-10, tF=80, kF=30, tB=-30, kB=50, aF=100, eF=20, aB=60, eB=30, hair=70)), (1, JUMP_FLOAT)], 10), 18, False)
    add('monkey_vault', keys([(0, JUMP_RISE), (0.25, P(ry=-6, torso=70, head=-30, tF=50, kF=40, tB=-10, kB=30, aF=30, eF=-5, aB=25, eB=-5, hair=60)),
                              (0.55, P(ry=-10, torso=60, head=-30, tF=120, kF=140, tB=115, kB=140, aF=0, eF=-5, aB=-5, eB=-5, hair=70)),
                              (0.8, P(ry=-6, torso=15, head=-6, tF=95, kF=30, tB=85, kB=40, aF=-40, eF=20, aB=-50, eB=20, hair=60)), (1, JUMP_FLOAT)], 14), 18, False)
    add('spider_vault', keys([(0, DIVE), (0.3, P(ry=-8, torso=75, head=-35, tF=60, kF=30, tB=-40, kB=20, aF=20, eF=-5, aB=15, eB=-5, hair=60)),
                              (0.6, P(ry=-10, torso=40, head=-20, tF=120, kF=60, tB=-60, kB=40, aF=-30, eF=10, aB=-40, eB=10, hair=70)), (1, JUMP_FLOAT)], 12), 18, False)
    # flips: arms up at take-off, eased rotation (no 45-degree jumps), open out at the end
    # front flip: one turn in 15 game ticks, slow-fast-slow (measured step profile),
    # fists to the face, tight tuck, legs open straight down before touchdown
    steps = [12, 10, 9, 10, 34, 24, 17, 36, 16, 55, 24, 23, 33, 9, 15]
    k_ = 360 / sum(steps)
    angs = [sum(steps[:i + 1]) * k_ for i in range(len(steps))]
    FLIP_SET = P(ry=-2, torso=5, head=-8, tF=40, kF=60, tB=10, kB=40, aF=150, eF=60, aB=140, eB=65, hair=50)
    FLIP_TUCK = replace(TUCK, ry=-1, torso=50, tF=110, kF=140, tB=105, kB=140, aF=70, eF=95, aB=62, eB=95, hair=60)
    FLIP_OPEN = P(ry=-1, torso=0, head=-5, tF=8, kF=5, tB=-4, kB=8, aF=170, eF=5, aB=165, eB=10, hair=70)
    ff = []
    for i, ang in enumerate(angs):
        u = i / (len(angs) - 1)
        pose = lerp_pose(FLIP_SET, FLIP_TUCK, smooth(min(1, u / 0.25))) if u < 0.8 else lerp_pose(FLIP_TUCK, FLIP_OPEN, smooth((u - 0.8) / 0.2))
        ff.append(replace(pose, rot=(ang % 360) if ang < 359 else 0))
    add('front_flip', ff, 30, False)
    # back flip / wall flip: an open layout (arms overhead, arched back, one leg bent), slow and even
    LAYOUT = P(ry=-2, torso=-22, head=-25, tF=-10, kF=10, tB=-30, kB=70, aF=175, eF=5, aB=170, eB=10, hair=70)
    bf = []
    for i in range(20):
        u = i / 19
        pose = lerp_pose(P(ry=-2, torso=-5, head=-15, tF=20, kF=30, tB=-5, kB=40, aF=150, eF=20, aB=140, eB=25, hair=40), LAYOUT, smooth(min(1, u / 0.2)))
        if u > 0.85:
            pose = lerp_pose(LAYOUT, P(ry=0, torso=5, tF=30, kF=30, tB=0, kB=40, aF=110, eF=30, aB=130, eB=30, hair=60), smooth((u - 0.85) / 0.15))
        bf.append(replace(pose, rot=(-360 * u) % 360 if u < 1 else 0))
    add('back_flip', bf, 20, False)
    add('crash', keys([(0, P(ry=-2, torso=-20, head=20, tF=20, kF=20, tB=-10, kB=30, aF=150, eF=20, aB=120, eB=40, hair=80)),
                       (0.5, P(ry=0, torso=-35, head=30, tF=40, kF=30, tB=10, kB=40, aF=100, eF=60, aB=140, eB=30, hair=90)),
                       (1, P(ry=2, torso=-45, head=30, tF=60, kF=60, tB=30, kB=60, aF=60, eF=60, aB=160, eB=30, hair=90))], 8), 12, False)

    def wallrun(t: float) -> Pose:
        a = 2 * math.pi * t
        s_ = math.sin(a)
        # hand over hand, body hanging ~20 deg off the wall, knees raised in turn (1.4 s loop)
        return P(ry=-1, torso=-14, head=-22, tF=80 + 30 * s_, kF=100 - 30 * s_, tB=80 - 30 * s_, kB=100 + 30 * s_,
                 aF=165 - 25 * s_, eF=15 + 25 * max(0, s_), aB=165 + 25 * s_, eB=15 + 25 * max(0, -s_), hair=-60)
    add('wall_climb', cycle(wallrun, 14), 10, True)
    WSLIDE = P(ry=-2, torso=10, head=-15, tF=80, kF=110, tB=40, kB=70, aF=160, eF=10, aB=120, eB=40, hair=-70)
    add('wall_slide', [WSLIDE, replace(WSLIDE, ry=-1.5, hair=-75), replace(WSLIDE, ry=-2.5, hair=-65)], 8, True)
    # climbing over a wall met high: run up, hands on top, knee over, stand on the roof
    add('climb_over', keys([(0, wallrun(0.0)), (0.3, wallrun(0.5)), (0.55, P(ry=-4, torso=40, head=-15, tF=110, kF=130, tB=60, kB=110, aF=150, eF=-40, aB=140, eB=-40, hair=-30)),
                            (0.8, P(ry=2, torso=45, head=-10, tF=100, kF=130, tB=20, kB=60, aF=10, eF=20, aB=0, eB=20, hair=0)), (1, run_pose(0.0))], 14), 16, False)
    add('wall_jump', keys([
        (0, P(ry=3, torso=-20, head=10, tF=-40, kF=60, tB=-60, kB=80, aF=-60, eF=30, aB=-80, eB=20, hair=-30)),
        (0.35, P(ry=0, torso=10, head=-10, tF=-30, kF=10, tB=-50, kB=20, aF=120, eF=30, aB=110, eB=40, hair=30)),
        (1, JUMP_RISE)], 8), 18, False)

    # ledges: origin is the ledge corner, hands pinned to it; knees up against the wall like the reference
    LEDGE_ORIGIN = (40, 58)
    hand = (LEDGE_ORIGIN[0] + 1, LEDGE_ORIGIN[1] - 1)
    # static hang: body vertical, chest at the wall, arms straight up, knees bent ~90 deg against the wall
    HANG = P(torso=-2, head=-8, tF=70, kF=95, tB=55, kB=90, aF=178, eF=0, aB=174, eB=4, hair=-80)
    add('ledge_grab', keys([(0, JUMP_FLOAT), (0.5, P(torso=6, head=-15, tF=60, kF=90, tB=30, kB=80, aF=175, eF=0, aB=170, eB=10, hair=-50)), (1, HANG)], 6), 18, False,
        origin=LEDGE_ORIGIN, pin=('handF', hand))
    add('ledge_hang', [HANG], 1, True,
        origin=LEDGE_ORIGIN, pin=('handF', hand))
    climb_pinned = keys([
        (0, HANG),
        (0.25, P(torso=10, head=-10, tF=60, kF=90, tB=30, kB=70, aF=200, eF=-80, aB=195, eB=-75, hair=-60)),
        (0.5, P(torso=25, head=-5, tF=50, kF=60, tB=20, kB=40, aF=-40, eF=-120, aB=-45, eB=-115, hair=-30)),
        (0.75, P(torso=50, head=-10, tF=110, kF=140, tB=0, kB=30, aF=-5, eF=0, aB=-10, eB=0, hair=0)),
        (1, P(torso=55, head=-15, tF=120, kF=150, tB=90, kB=130, aF=-10, eF=10, aB=-15, eB=10, hair=10))], 15)
    standup = keys([(0, P(ry=6, torso=40, head=-10, tF=90, kF=120, tB=60, kB=110, aF=10, eF=40, aB=0, eB=40)),
                    (0.6, P(ry=2, torso=20, tF=40, kF=50, tB=10, kB=40, aF=-20, eF=60, aB=20, eB=60)),
                    (1, run_pose(0.0))], 7)
    add('ledge_climb', climb_pinned + standup, 20, False, origin=LEDGE_ORIGIN, pins=[('handF', hand)] * len(climb_pinned) + [None] * len(standup))

    # vertical lamp post: hug and slide; spin = swing round the post with the body flung out
    POLE_HUG = P(ry=-4, torso=8, head=-10, tF=60, kF=100, tB=40, kB=100, aF=120, eF=-60, aB=100, eB=-50, hair=-60)
    add('pole_slide', [POLE_HUG, replace(POLE_HUG, ry=-3.5, hair=-65), replace(POLE_HUG, ry=-4.5, hair=-55)], 8, True)
    add('pole_spin', keys([(0, POLE_HUG), (0.3, P(ry=-6, torso=-40, head=-10, tF=-60, kF=20, tB=-80, kB=10, aF=80, eF=0, aB=70, eB=0, hair=-90)),
                           (0.6, P(ry=-8, torso=-75, head=-5, tF=-95, kF=10, tB=-100, kB=10, aF=60, eF=0, aB=50, eB=0, hair=-100)),
                           (1, JUMP_RISE)], 10), 20, False)
    add('rail_balance', [P(ry=-0.5 * wave(i, 6), torso=6 + 3 * wave(i, 6), head=-4, tF=18 * wave(i, 6), kF=20, tB=-18 * wave(i, 6), kB=25,
                           aF=90 + 15 * wave(i, 6), eF=10, aB=-90 - 15 * wave(i, 6), eB=-10, hair=20) for i in range(6)], 9, True)
    add('stumble', keys([
        (0, run_pose(0.5)),
        (0.25, P(ry=1, torso=45, head=-25, tF=-30, kF=60, tB=60, kB=20, aF=100, eF=20, aB=70, eB=20, hair=70)),
        (0.55, HANDS_DOWN),
        (1, CROUCH)], 10), 14, False)
    add('recovery', keys([(0, CROUCH), (0.5, P(ry=3, torso=20, tF=40, kF=60, tB=10, kB=50, aF=-20, eF=40, aB=10, eB=40)), (1, run_pose(0.0))], 8), 14, False)
    add('victory', keys([(0, STAND_FRONT), (0.4, replace(STAND_FRONT, ry=-1, aF=170, eF=-10, aB=165, eB=-10, sp=1)),
                         (0.7, replace(STAND_FRONT, ry=-2, aF=175, eF=-5, aB=170, eB=-5, sp=1)), (1, replace(STAND_FRONT, ry=-1, aF=170, eF=-10, aB=165, eB=-10, sp=1))], 6), 10, False)
    return A


def build(char_id: str, out_dir: Path) -> dict:
    st = STYLES[char_id]
    defs = anim_defs()
    cols = max(len(v['poses']) for v in defs.values())
    rows = len(defs)
    sheet = Image.new('RGBA', (cols * FRAME, rows * FRAME_H), (0, 0, 0, 0))
    meta = {'frameWidth': FRAME, 'frameHeight': FRAME_H, 'columns': cols, 'animations': {}}
    for r, (name, a) in enumerate(defs.items()):
        for c, pose in enumerate(a['poses']):
            pin = a['pins'][c] if a['pins'] else a['pin']
            origin = a['origin']
            if a['pins'] and pin is None:
                # stand-up frames after the pinned part of a ledge climb: feet on the ledge top
                origin = (origin[0] + 7, origin[1])
            img = render(pose, st, origin, pin)
            sheet.alpha_composite(img, (c * FRAME, r * FRAME_H))
        meta['animations'][name] = {
            'row': r, 'frames': len(a['poses']), 'fps': a['fps'], 'loop': a['loop'],
            'originX': a['origin'][0], 'originY': a['origin'][1],
        }
    out_dir.mkdir(parents=True, exist_ok=True)
    sheet.save(out_dir / f'{char_id}.png')
    (out_dir / f'{char_id}.json').write_text(json.dumps(meta, indent=1))
    return meta


if __name__ == '__main__':
    import sys
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('public/assets/characters')
    for cid in STYLES:
        build(cid, out)
        print('built', cid)
