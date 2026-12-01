"""Procedural skeletal pixel-art character generator.

Each frame is produced from a pose (joint angles) and rasterised at 1x with
aliased capsules, then outlined. Because the skeleton is rasterised per frame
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
HIP_H = 17.0
THIGH = 8.5
SHIN = 8.5
TORSO = 11.0
UPPER_ARM = 6.5
FOREARM = 6.5
HEAD_R = 4.3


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
    hip = (ox + p.rx, oy - HIP_H + p.ry)
    ta = math.radians(p.torso)
    tdir = (math.sin(ta), -math.cos(ta))
    neck = (hip[0] + tdir[0] * TORSO, hip[1] + tdir[1] * TORSO)
    shoulder = (hip[0] + tdir[0] * (TORSO - 1.5), hip[1] + tdir[1] * (TORSO - 1.5))
    ha = math.radians(p.torso + p.head)
    head = (neck[0] + math.sin(ha) * (HEAD_R + 0.5), neck[1] - math.cos(ha) * (HEAD_R + 0.5))
    j: dict[str, tuple[float, float]] = {'hip': hip, 'neck': neck, 'shoulder': shoulder, 'head': head}
    for side, t, k in (('F', p.tF, p.kF), ('B', p.tB, p.kB)):
        dk = d(t)
        knee = (hip[0] + dk[0] * THIGH, hip[1] + dk[1] * THIGH)
        s = t - k
        ds = d(s)
        ankle = (knee[0] + ds[0] * SHIN, knee[1] + ds[1] * SHIN)
        toe_dir = (math.cos(math.radians(s)), -math.sin(math.radians(s)))
        toe = (ankle[0] + toe_dir[0] * 3.2, ankle[1] + toe_dir[1] * 3.2)
        heel = (ankle[0] - toe_dir[0] * 0.8, ankle[1] - toe_dir[1] * 0.8)
        j['knee' + side] = knee
        j['ankle' + side] = ankle
        j['toe' + side] = toe
        j['heel' + side] = heel
    for side, a, e in (('F', p.aF, p.eF), ('B', p.aB, p.eB)):
        de = d(a)
        elbow = (shoulder[0] + de[0] * UPPER_ARM, shoulder[1] + de[1] * UPPER_ARM)
        dh = d(a + e)
        hand = (elbow[0] + dh[0] * FOREARM, elbow[1] + dh[1] * FOREARM)
        j['elbow' + side] = elbow
        j['hand' + side] = hand
    if p.rot:
        pivot = (hip[0] + tdir[0] * 4, hip[1] + tdir[1] * 4)
        j = {k: rot(v[0], v[1], pivot[0], pivot[1], p.rot) for k, v in j.items()}
    j['_rot'] = (p.rot + p.torso + p.head, p.hair)  # type: ignore[assignment]
    return j


def draw_head(img: Image.Image, center: tuple[float, float], angle: float, st: Style, hair_swing: float) -> None:
    px = img.load()
    cx, cy = center
    skin = hex_rgba(st.skin)
    hair = hex_rgba(st.hair)
    hair_hi = shade(hair, 1.6)
    a = math.radians(-angle)
    s, c = math.sin(a), math.cos(a)
    r = HEAD_R + 1.6
    for y in range(int(cy - r - 2), int(cy + r + 3)):
        for x in range(int(cx - r - 2), int(cx + r + 3)):
            if not (0 <= x < img.width and 0 <= y < img.height):
                continue
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            lx = dx * c - dy * s  # local coords: +x = facing, -y = up
            ly = dx * s + dy * c
            dist = math.hypot(lx, ly)
            col = None
            if dist <= HEAD_R:
                col = skin
                # hair cap: top and back of the head
                if ly < -1.2 + lx * 0.25 or lx < -1.6 or (ly < 0.5 and lx < 0.2):
                    col = hair
                    if ly < -3.0 and lx > -1.5:
                        col = hair_hi
                # ear
                if -1.2 < lx < 0.2 and 0.0 < ly < 1.6:
                    col = shade(skin, 0.85)
                # eye
                if 1.5 < lx < 2.6 and -0.9 < ly < 0.4:
                    col = OUTLINE
                # chin / jaw shadow
                if ly > 3.2:
                    col = shade(skin, 0.85)
            elif st.hair_style == 'spiky':
                # spikes on top/back
                if ly < -2.5 and dist <= HEAD_R + 1.6:
                    ang = math.degrees(math.atan2(lx, -ly))
                    if int((ang + 90) / 22) % 2 == 0 and -110 < ang < 50:
                        col = hair
            elif st.hair_style == 'ponytail':
                if dist <= HEAD_R + 0.7 and ly < -1.5:
                    col = hair
            if col is not None:
                px[x, y] = col
    if st.hair_style == 'ponytail':
        d0 = ImageDraw.Draw(img)
        # tie at back-top of head, tail swings with motion
        base_l = (-3.4, -2.6)
        sw = math.radians(hair_swing)
        tail_l = (base_l[0] - 4.5 * math.cos(sw), base_l[1] + 4.5 * math.sin(sw) + 1.5)

        def world(l):
            lx, ly = l
            return (cx + lx * c + ly * s, cy - lx * s + ly * c)

        capsule(d0, world(base_l), world(tail_l), 2.6, hair)
        bx, by = world(base_l)
        px2 = img.load()
        if 0 <= int(bx) < img.width and 0 <= int(by) < img.height:
            px2[int(bx), int(by)] = hex_rgba(st.accent)


def render(p: Pose, st: Style, origin: tuple[float, float] = ORIGIN, pin: tuple[str, tuple[float, float]] | None = None) -> Image.Image:
    j = joints(p, origin)
    if pin:
        name, target = pin
        cur = j[name]
        dx, dy = target[0] - cur[0], target[1] - cur[1]
        j = {k: (v if k == '_rot' else (v[0] + dx, v[1] + dy)) for k, v in j.items()}
    img = Image.new('RGBA', (FRAME, FRAME_H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(img)
    skin = hex_rgba(st.skin)
    top = hex_rgba(st.top)
    top2 = hex_rgba(st.top2)
    pants = hex_rgba(st.pants)
    shoe = hex_rgba(st.shoe)
    sole = hex_rgba(st.sole)
    back = 0.72

    def arm(side: str, f: float) -> None:
        sh, el, ha = j['shoulder'], j['elbow' + side], j['hand' + side]
        sleeve = shade(top, f)
        capsule(dr, sh, el, 3.2, sleeve)
        if st.sleeve_full:
            # forearm sleeve to just before the hand
            t = 0.7
            mid = (el[0] + (ha[0] - el[0]) * t, el[1] + (ha[1] - el[1]) * t)
            capsule(dr, el, mid, 3, sleeve)
            capsule(dr, mid, ha, 2.4, shade(skin, f))
        else:
            capsule(dr, el, ha, 2.4, shade(skin, f))
            capsule(dr, sh, (sh[0] + (el[0] - sh[0]) * 0.55, sh[1] + (el[1] - sh[1]) * 0.55), 3.4, shade(top2, f))

    def leg(side: str, f: float) -> None:
        hip, kn, an, toe, heel = j['hip'], j['knee' + side], j['ankle' + side], j['toe' + side], j['heel' + side]
        pc = shade(pants, f)
        capsule(dr, hip, kn, st.pant_w, pc)
        capsule(dr, kn, an, st.pant_w - 0.8, pc)
        capsule(dr, heel, toe, 2.6, shade(shoe, f))
        # sole line
        dr.line([(round(heel[0]), round(heel[1] + 1)), (round(toe[0]), round(toe[1] + 1))], fill=shade(sole, f))

    arm('B', back)
    leg('B', back)
    # torso
    hip, neck = j['hip'], j['neck']
    capsule(dr, hip, neck, 6.4, top)
    # accent stripe along torso (jacket zipper / hoodie print)
    mid = ((hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2)
    capsule(dr, (lerp(hip[0], neck[0], 0.25), lerp(hip[1], neck[1], 0.25)), mid, 1.4, top2)
    # belt / pelvis
    capsule(dr, hip, (lerp(hip[0], neck[0], 0.12), lerp(hip[1], neck[1], 0.12)), st.pant_w + 1, pants)
    rot_angle, hair_sw = j['_rot']  # type: ignore[misc]
    draw_head(img, j['head'], rot_angle, st, hair_sw)
    leg('F', 1.0)
    arm('F', 1.0)
    return outline(img, OUTLINE)


# ---------------------------------------------------------------------------
# Animation definitions
# ---------------------------------------------------------------------------
P = Pose
STAND = P()


def run_pose(phase: float, sprint: bool = False) -> Pose:
    a = 2 * math.pi * phase
    amp = 52 if sprint else 44
    s = math.sin(a)

    def leg(off: float) -> tuple[float, float]:
        aa = a + off
        t = 6 + amp * math.sin(aa)
        k = 16 + (95 if sprint else 82) * max(0.0, math.cos(aa)) ** 1.4
        return t, k

    tF, kF = leg(0)
    tB, kB = leg(math.pi)
    arm = 52 if sprint else 42
    return P(rx=0, ry=-1.6 * abs(math.sin(a)) + 0.6, torso=20 if sprint else 13, head=-8 if sprint else -4,
             tF=tF, kF=kF, tB=tB, kB=kB, aF=-arm * s + 8, eF=85, aB=arm * s + 8, eB=85, hair=10 + 25 * abs(s))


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
TUCK = P(ry=6, torso=55, head=10, tF=115, kF=140, tB=105, kB=140, aF=60, eF=70, aB=50, eB=70)
AIR_UP = P(ry=-1, torso=8, head=-6, tF=70, kF=80, tB=-25, kB=55, aF=150, eF=20, aB=-55, eB=30, hair=50)
FALL = P(ry=0, torso=6, head=6, tF=30, kF=45, tB=-5, kB=60, aF=110, eF=40, aB=135, eB=30, hair=70)
LAND = P(ry=6, torso=35, head=-14, tF=70, kF=110, tB=30, kB=95, aF=40, eF=40, aB=20, eB=40, hair=-20)


# Poses observed on the reference contact sheets (drawn from scratch, not traced):
# rising jump = knees up, fists forward near the face; floating fall = one knee up,
# arms forward; hard landing = on hands and knees; tiger vault = a straight
# superman dive into a forward roll.
JUMP_RISE = P(ry=-3, torso=6, head=-6, tF=85, kF=95, tB=20, kB=80, aF=60, eF=110, aB=40, eB=120, hair=40)
JUMP_FLOAT = P(ry=-2, torso=4, head=-2, tF=70, kF=95, tB=-10, kB=70, aF=70, eF=100, aB=50, eB=110, hair=60)
HANDS_DOWN = P(ry=8, torso=75, head=-50, tF=100, kF=150, tB=85, kB=150, aF=-5, eF=0, aB=5, eB=0, hair=20)
DIVE = P(ry=-4, torso=85, head=-60, tF=-5, kF=5, tB=-15, kB=10, aF=175, eF=0, aB=170, eB=5, hair=70)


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
    add('idle', [P(ry=0.6 * wave(i, 8), torso=3 + wave(i, 8), aF=-6 + 3 * wave(i, 8), aB=10 - 3 * wave(i, 8), hair=5 * wave(i, 8)) for i in range(8)], 6, True)
    add('run', cycle(lambda t: run_pose(t), 16), 24, True)
    SKID = P(ry=3, torso=-14, head=8, tF=45, kF=8, tB=10, kB=60, aF=40, eF=40, aB=70, eB=50, hair=-30)
    add('decelerate', keys([(0, run_pose(0.25)), (0.5, SKID), (1, STAND)], 8), 12, False)
    # ground turn (~0.35 s skid + pivot; acceleration afterwards is the run cycle)
    add('turn', keys([(0, run_pose(0.1)), (0.3, SKID), (0.6, P(ry=3, torso=-6, head=10, tF=20, kF=30, tB=10, kB=40, aF=80, eF=40, aB=90, eB=40, hair=-40)),
                      (0.85, P(ry=1, torso=4, tF=4, kF=20, tB=-4, kB=20, aF=20, eF=50, aB=20, eB=50)),
                      (1, P(ry=1, torso=12, tF=-20, kF=30, tB=30, kB=50, aF=40, eF=80, aB=-40, eB=80))], 10), 16, False)
    # bump at a wall: hands on the wall, a step back, then the turn animation takes over
    add('wall_contact', keys([(0, run_pose(0.0)), (0.2, P(ry=1, torso=20, head=-10, tF=30, kF=30, tB=-20, kB=30, aF=95, eF=10, aB=85, eB=20, hair=-30)),
                              (0.6, P(ry=2, torso=10, head=-4, tF=20, kF=30, tB=-10, kB=30, aF=80, eF=30, aB=70, eB=40)), (1, STAND)], 8), 12, False)
    # take-off: 0.18 s crouch then spring
    add('jump_start', keys([(0, run_pose(0.5)), (0.55, P(ry=5, torso=26, head=-10, tF=60, kF=100, tB=30, kB=90, aF=-50, eF=50, aB=-40, eB=50)),
                            (1, P(ry=-1, torso=10, head=-8, tF=40, kF=40, tB=-15, kB=20, aF=40, eF=110, aB=20, eB=110, hair=30))], 7), 30, False)
    # rising part of the jump: progress = how far up the arc
    add('airborne', keys([(0, P(ry=-1, torso=10, head=-8, tF=40, kF=40, tB=-15, kB=20, aF=40, eF=110, aB=20, eB=110, hair=30)), (0.6, JUMP_RISE), (1, JUMP_FLOAT)], 8), 8, False)
    add('fall', [lerp_pose(JUMP_FLOAT, replace(JUMP_FLOAT, tF=60, kF=85, tB=-5, kB=75, aF=78, ry=-1.5), 0.5 - 0.5 * math.cos(i / 6 * 2 * math.pi)) for i in range(6)], 5, True)
    add('land_soft', keys([(0, JUMP_FLOAT), (0.35, P(ry=6, torso=30, head=-10, tF=70, kF=110, tB=30, kB=95, aF=30, eF=60, aB=10, eB=60)),
                           (0.7, P(ry=3, torso=20, tF=45, kF=60, tB=10, kB=60, aF=-10, eF=70, aB=20, eB=70)), (1, run_pose(0.0))], 8), 24, False)
    add('land_hard', keys([(0, JUMP_FLOAT), (0.25, HANDS_DOWN), (0.75, replace(HANDS_DOWN, ry=9, head=-45)), (1, HANDS_DOWN)], 8), 12, False)
    add('get_up', keys([(0, HANDS_DOWN), (0.4, P(ry=8, torso=50, head=-25, tF=80, kF=120, tB=40, kB=110, aF=20, eF=30, aB=10, eB=30)),
                        (0.75, P(ry=3, torso=25, tF=40, kF=60, tB=10, kB=50, aF=-10, eF=60, aB=20, eB=60)), (1, run_pose(0.0))], 10), 12, False)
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
    FLIP_START = P(ry=-3, torso=4, head=-10, tF=40, kF=40, tB=10, kB=30, aF=172, eF=0, aB=168, eB=5, hair=50)
    FLIP_END = P(ry=0, torso=10, tF=40, kF=40, tB=10, kB=40, aF=120, eF=30, aB=110, eB=30, hair=60)
    add('front_flip', rotate_seq(18, FLIP_START, replace(TUCK, ry=-1, tF=100, kF=120, tB=90, kB=120, hair=60), FLIP_END, 360), 20, False)
    add('back_flip', rotate_seq(18, P(ry=-2, torso=-10, head=-20, tF=20, kF=30, tB=-5, kB=40, aF=170, eF=10, aB=165, eB=10, hair=40),
                                replace(TUCK, torso=40, ry=-1, aF=40, aB=30, hair=60),
                                P(ry=0, torso=0, tF=30, kF=30, tB=0, kB=40, aF=110, eF=30, aB=130, eB=30, hair=60), -360), 20, False)
    add('crash', keys([(0, P(ry=-2, torso=-20, head=20, tF=20, kF=20, tB=-10, kB=30, aF=150, eF=20, aB=120, eB=40, hair=80)),
                       (0.5, P(ry=0, torso=-35, head=30, tF=40, kF=30, tB=10, kB=40, aF=100, eF=60, aB=140, eB=30, hair=90)),
                       (1, P(ry=2, torso=-45, head=30, tF=60, kF=60, tB=30, kB=60, aF=60, eF=60, aB=160, eB=30, hair=90))], 8), 12, False)

    def wallrun(t: float) -> Pose:
        a = 2 * math.pi * t
        s_ = math.sin(a)
        return P(ry=-1, torso=12, head=-25, tF=95 + 30 * s_, kF=95 - 40 * s_, tB=95 - 30 * s_, kB=95 + 40 * s_,
                 aF=150 - 30 * s_, eF=20, aB=150 + 30 * s_, eB=20, hair=-60)
    add('wall_climb', cycle(wallrun, 10), 16, True)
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
    HANG = P(torso=-4, head=-12, tF=55, kF=100, tB=40, kB=95, aF=178, eF=0, aB=172, eB=6, hair=-80)
    add('ledge_grab', keys([(0, JUMP_FLOAT), (0.5, P(torso=6, head=-15, tF=60, kF=90, tB=30, kB=80, aF=175, eF=0, aB=170, eB=10, hair=-50)), (1, HANG)], 6), 18, False,
        origin=LEDGE_ORIGIN, pin=('handF', hand))
    add('ledge_hang', [replace(HANG, tF=55 + 4 * wave(i, 6), tB=40 - 4 * wave(i, 6), hair=-80 + 4 * i) for i in range(6)], 5, True,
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
    add('victory', keys([(0, STAND), (0.4, P(ry=-1, torso=-5, head=-15, aF=170, eF=-20, aB=-20, eB=60)),
                         (0.7, P(ry=-2, torso=-6, head=-18, aF=175, eF=-10, aB=-10, eB=70, hair=20)), (1, P(ry=-1, torso=-5, head=-15, aF=170, eF=-20, aB=-20, eB=60))], 6), 10, False)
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
