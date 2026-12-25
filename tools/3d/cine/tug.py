"""
Kéo co: both teams come in, take the rope and hang on it (`grab.*`, ends in the pose of Pull_Idle); the rope gives way: the losing side
goes over one by one (`lose.*`), the winners stagger back and understand it a moment later (`win.*`); a draw (`tie.*`).
The figure looks along z to the middle, the rope runs at x = 0.065, y = 0.44; the audience is on its right (x < 0). live/tug.ts puts them in place.
"""
from scene import *

TAKE, TIGHT, SECS = 2.32, 3.0, 3.9      # hands on the rope, the rope goes tight, over
ROPE = 0.065


def grab(name, first, n, dt, length, look, spit=False):
    c = Curves(name); stop = 1.62
    ps = path(first, math.ceil(stop / dt) + 2, dt, length, 0.09, 4, stop, last=(-0.03, 0.02), heel=11, push=25)
    walk(c, ps, stop, swing=24, elbow=(18, 34), sway=0.004, low=-0.012, tip=1.4, twist=4)
    # one more step into the stand: left foot forward, right one back
    for q in ps:
        if q.off == 99: q.off = 2.86 if q.side == "l" else 2.7
    step(ps, "r", 2.66, 2.86, -0.1, -0.1, -14); step(ps, "l", 2.92, 3.08, 0.095, 0.085, 6)
    c.key("hz", (stop + 0.1, 0.004), (1.95, 0), (TAKE, -0.045), (2.6, -0.02), (2.86, -0.02), (TIGHT, 0.012), (3.2, -0.075), (3.45, -0.05), (SECS, -0.055)); c.key("hx", (stop + 0.2, 0), (SECS, 0))
    c.key("hy", (stop + 0.06, -0.012), (1.85, 0), (TAKE, -0.092), (2.4, -0.09), (2.7, -0.012), (TIGHT, -0.012), (3.2, -0.05), (3.45, -0.028), (SECS, -0.03))
    c.key("h.yaw", (stop + 0.1, 0), (2.7, 0), (3.1, -9), (SECS, -8)); c.key("c.yaw", (stop + 0.1, 0), (2.7, 0), (3.1, 5), (SECS, 4)); c.key("h.roll", (stop + 0.2, 0))
    c.key("s.pitch", (0, 3), (1.8, 2), (TAKE, 40), (2.4, 40), (2.74, 3), (TIGHT, 9), (3.2, -17), (3.45, -11), (SECS, -11)); c.key("c.pitch", (0, 1), (1.85, 1), (TAKE, 27), (2.4, 26), (2.76, 2), (TIGHT, 7), (3.22, -8), (3.5, -4), (SECS, -4))
    # eyes on the rope, then along it to the others; the jolt throws the head
    c.key("d.pitch", (stop, 8), (1.8, 20), (TAKE, 42), (2.42, 38), (2.78, 2), (TIGHT, 0), (3.14, 14), (3.3, -4), (3.55, 2), (SECS, 1)); c.key("d.roll", (2.7, 0), (3.3, 5 if look > 0 else -5), (SECS, 3 if look > 0 else -3))
    c.key("d.yaw", (0, 0), (0.55, 0), (0.9, look), (1.35, look * 0.8), (1.75, 0), (SECS, 0))
    for s, a in SIDES:
        c.key(f"a.{s}.swing", (stop + 0.2, 4)); c.key(f"a.{s}.elbow", (stop + 0.2, 18)); pole(c, s, SECS, 0.95, -0.35, -0.2)
        c.key(f"i.{s}", (1.72, 0), (2.12, 1), (SECS, 1)); c.key(f"g.{s}", (1.72, 1), (SECS, 1)); c.key(f"w.{s}.bend", (0, 6), (2.2, 6), (2.4, 24), (SECS, 24))
        z0 = 0.3 if s == "l" else 0.2
        hold(c, s, (1.72, a * 0.16, 0.3, 0.1), (2.05, ROPE + a * 0.05, 0.2, z0 - 0.02), (TAKE, ROPE + a * 0.012, 0.085, z0), (2.42, ROPE + a * 0.012, 0.085, z0), (2.8, ROPE + a * 0.012, 0.45, z0 - 0.04), (TIGHT, ROPE + a * 0.012, 0.45, z0 - 0.02), (3.2, ROPE + a * 0.012, 0.455, z0 - 0.16), (3.45, ROPE + a * 0.012, 0.45, z0 - 0.13), (SECS, ROPE + a * 0.012, 0.45, z0 - 0.135))
    if spit:                                    # rubs the hands on the way
        for s, a in SIDES:
            c.key(f"i.{s}", (0.15, 0), (0.8, 1), (1.3, 1), (1.7, 0)); c.key(f"g.{s}", (0, 0), (1.7, 0))
            for i in range(6): c.key(f"i.{s}.y", (0.75 + i * 0.13, -0.05 + a * 0.016 * (1 if i % 2 else -1)))
            c.key(f"i.{s}.x", (0.35, 0.14), (0.8, 0.018), (1.3, 0.018), (1.7, 0.14)); c.key(f"i.{s}.z", (0.35, 0.18), (0.8, 0.2), (1.3, 0.2), (1.7, 0.18))
    alive(c, 3.2, SECS, 1.6)
    S.act(name, c, ps, SECS, lift=0.028, fast=[(2.9, 3.4)], face=[(0, "neutral"), (TIGHT + 0.12, "determined")], blink=[0.55 + 0.02 * n, 1.72, TIGHT + 0.04], marks=dict(take=TAKE, tight=TIGHT))


def held(c, end, elbows=True):
    """where the match leaves them: far back on the rope"""
    keys(c, hy=[(0, -0.066)], s_pitch=[(0, -26)], c_pitch=[(0, -14)], d_pitch=[(0, -14)], h_yaw=[(0, -6)], hx=[(0, 0), (end, 0)], knees_up=[(0, 0)], f_pitch=[(0, 0)], f_y=[(0, 0)])
    for s, a in SIDES:
        if elbows: pole(c, s, end, 0.95, -0.35, -0.2)
        c.key(f"w.{s}.bend", (0, 22), (end, 8)); c.key(f"g.{s}", (0, 1)); c.key(f"i.{s}", (0, 1), (end, 1)); hold(c, s, (0, ROPE + a * 0.01, 0.46, -0.06 if s == "l" else -0.12))
    return [Plant("l", -1, 0.3, 0.096, -0.02, 4, heel=0, push=30), Plant("r", -1, 0.16, -0.1, -0.07, -10, heel=0, push=30)]


def fly(c, far=0.5):
    """the rope tears them out of their stand: hands first, the back after them, the hips last"""
    keys(c, hy=[(0.12, -0.06), (0.46, -0.014)], s_pitch=[(0.1, -20), (0.5, 22)], c_pitch=[(0.1, -8), (0.48, 14)], d_pitch=[(0.1, -4), (0.28, -18), (0.55, -10)], h_yaw=[(0.4, 0)])
    for s, a in SIDES: hold(c, s, (0.05, ROPE + a * 0.01, 0.46, -0.05 if s == "l" else -0.11), (0.5, ROPE + a * 0.015, 0.42, far + (0.03 if s == "l" else -0.05)))
START = [(0, -0.14), (0.1, -0.13)]


def knees(name="lose.a"):
    """hurries after the rope, both knees, both hands; sits back on the heels, looks at us, has to laugh"""
    E = 3.8; c = Curves(name); ps = held(c, E); fly(c)
    follow(c, ps, START + [(0.5, 0.08), (0.85, 0.34), (1.1, 0.44)], 0.22, 0.67, 0.15, stay=False)
    drop(ps, "r", 0.8, 1.04, -0.1, 0.325); drop(ps, "l", 0.74, 0.98, 0.1, 0.32)
    keys(c, f_pitch=[(0.76, 0), (1.05, 64), (E, 64)], f_y=[(0.76, 0), (1.05, 0.018), (E, 0.018)])
    keys(c, hz=[(1.35, 0.43), (1.8, 0.36), (2.1, 0.35), (E, 0.35)], hy=[(0.74, -0.02), (1.02, -0.108), (1.16, -0.1), (1.4, -0.104), (1.8, -0.122), (E, -0.12)])
    keys(c, h_pitch=[(0, 0), (0.7, 6), (1.08, 42), (1.35, 40), (1.85, 0), (E, 0)], s_pitch=[(0.8, 26), (1.12, 36), (1.35, 30), (1.8, 6), (2.0, 2), (2.6, 4), (2.9, 9), (3.3, 0), (E, 1)], c_pitch=[(0.8, 14), (1.12, 10), (1.4, 14), (1.9, 6), (2.7, 0), (E, -2)])
    keys(c, d_pitch=[(0.8, -8), (1.12, 14), (1.3, 0), (1.5, 14), (1.8, 12), (2.15, -2), (2.8, 6), (3.05, -6), (E, -2)], d_yaw=[(0, 0), (1.5, 0), (2.05, -62), (E, -58)], d_roll=[(0, 0), (1.55, 0), (2.1, 8), (2.8, -4), (3.2, 6), (E, 5)], c_yaw=[(0, 0), (1.6, 0), (2.2, -26), (E, -24)], h_yaw=[(1.6, 0), (2.2, -14), (E, -14)])
    for s, a in SIDES:
        hold(c, s, (0.78, a * 0.12, 0.26, 0.72), (1.1, a * 0.16, 0.045, 0.74), (1.4, a * 0.16, 0.045, 0.73)); c.key(f"g.{s}", (1.38, 1), (1.8, 0))
        move(c, s, (1.3, 0.17, -0.2, 0.14), (1.85, 0.14, -0.27, 0.16), (2.3, 0.14, -0.27, 0.16)); c.key(f"w.{s}.bend", (1.0, -30), (1.35, -30), (1.8, 10), (E, 10))
    move(c, "l", (E, 0.14, -0.27, 0.16))
    move(c, "r", (2.38, 0.17, -0.22, 0.14), (2.66, 0.31, -0.02, 0.1), (2.96, 0.3, 0.2, -0.04), (E, 0.3, 0.2, -0.04))
    for i in range(4): c.key("w.r.side", (2.9 + i * 0.16, 12 if i % 2 else -10))
    alive(c, 2.0, E, 1.5, 1.3)
    S.act(name, c, ps, E, fast=[(0, 1.4)], lift=0.035, face=[(0, "angry_cute"), (0.16, "surprised"), (1.1, "dizzy"), (1.84, "worried"), (2.62, "laugh")], blink=[1.08, 1.8, 2.56, 3.4], marks=dict(let=0.75, hit=1.05))


def belly(name="lose.b"):
    """does not let go in time: flies after the rope, lands flat, slides on a little; chin on the hands"""
    E = 3.8; c = Curves(name); ps = held(c, E); fly(c, 0.54)
    follow(c, ps, START + [(0.5, 0.1), (0.8, 0.42), (1.08, 0.68), (1.45, 0.82), (E, 0.82)], 0.22, 0.52, 0.15, stay=False)
    drop(ps, "l", 0.5, 1.02, 0.08, 0.57); drop(ps, "r", 0.66, 1.08, -0.08, 0.57)
    keys(c, f_pitch=[(0.52, 0), (1.04, 84), (E, 84)], f_y=[(0.62, 0), (0.84, 0.05), (1.06, 0.006), (E, 0.006)], f_z=[(0, 0), (0.7, -0.08), (1.06, -0.09), (1.4, 0), (E, 0)], knees_up=[(0.6, 0), (0.9, -4), (E, -4)])
    keys(c, hy=[(0.62, -0.004), (0.8, 0.0), (1.06, -0.12), (1.18, -0.112), (1.32, -0.12), (E, -0.12)])
    keys(c, h_pitch=[(0, 0), (0.5, 8), (1.04, 78), (E, 80)], s_pitch=[(0.72, 30), (1.06, 42), (1.4, 40), (1.9, 28), (E, 29)], c_pitch=[(0.72, 6), (1.04, -10), (1.4, -4), (1.95, -34), (E, -32)])
    keys(c, d_pitch=[(0.8, 0), (1.1, 40), (1.24, 26), (1.42, 38), (1.75, 32), (2.15, 0), (2.7, 6), (3.0, -4), (E, 0)], d_yaw=[(0, 0), (1.6, 0), (2.15, -46), (E, -44)], d_roll=[(0, 0), (1.7, 0), (2.25, 8), (2.9, -6), (3.4, 7), (E, 6)], c_yaw=[(0, 0), (1.6, 0), (2.15, -6), (E, -6)], h_yaw=[(E, 0)])
    for s, a in SIDES:
        hold(c, s, (0.8, a * 0.08 + 0.02, 0.32, 0.86), (1.08, a * 0.13, 0.045, 1.24), (1.42, a * 0.14, 0.04, 1.34), (1.6, a * 0.14, 0.04, 1.34), (2.1, a * 0.075 - 0.05, 0.13, 1.27), (E, a * 0.075 - 0.05, 0.13, 1.27)); c.key(f"g.{s}", (E, 1)); c.key(f"w.{s}.bend", (1.5, 4), (2.1, 40), (E, 40))
    for i in range(5): c.key("f.l.y", (2.1 + i * 0.36, 0.006 + 0.08 * (i % 2))); c.key("f.r.y", (2.28 + i * 0.36, 0.006 + 0.08 * (i % 2)))
    alive(c, 2.0, E, 1.5, 0.8)
    S.act(name, c, ps, E, fast=[(0, 1.4)], lift=0.035, face=[(0, "determined"), (0.18, "surprised"), (1.06, "dizzy"), (1.9, "worried"), (2.5, "smile")], blink=[1.02, 1.84, 2.44, 3.3], marks=dict(let=0.95, hit=1.06))


def bottom(name="lose.c"):
    """runs after the rope, nearly saves it with the arms going round, sits down with a bump"""
    E = 3.8; c = Curves(name); ps = held(c, E, False); fly(c)
    follow(c, ps, START + [(0.5, 0.08), (0.9, 0.38), (1.15, 0.48), (1.4, 0.45), (1.68, 0.4), (E, 0.4)], 0.22, 1.12, 0.15, last=(0.06, 0.1))
    drop(ps, "l", 1.36, 1.68, 0.11, 0.555, 8); drop(ps, "r", 1.44, 1.72, -0.11, 0.555, -8)
    keys(c, f_pitch=[(1.36, 0), (1.7, -50), (E, -46)], f_y=[(1.36, 0), (1.54, 0.04), (1.72, -0.016), (E, -0.016)], knees_up=[(1.3, 0), (1.6, 3), (E, 3)])
    keys(c, hy=[(0.8, -0.012), (1.15, -0.004), (1.36, -0.012), (1.68, -0.13), (1.8, -0.116), (1.94, -0.13), (E, -0.129)])
    keys(c, h_pitch=[(0, 0), (1.36, 0), (1.68, -12), (E, -8)], s_pitch=[(0.8, 14), (1.05, -8), (1.24, 14), (1.44, -8), (1.7, 14), (1.95, 2), (2.7, 4), (3.0, 10), (3.4, 0), (E, 1)], c_pitch=[(0.8, 6), (1.1, -4), (1.5, -6), (1.72, 12), (2.0, 2), (E, 0)], c_roll=[(0, 0), (0.85, 0), (1.12, 8), (1.38, -8), (1.7, 0), (E, 0)])
    keys(c, d_pitch=[(0.9, 0), (1.15, 6), (1.46, -8), (1.72, 20), (1.92, 2), (2.3, 6), (2.9, 10), (3.15, -8), (E, -2)], d_yaw=[(0, 0), (1.78, 0), (1.98, 14), (2.16, -14), (2.34, 10), (2.75, -52), (E, -50)], d_roll=[(0, 0), (1.76, 0), (2.02, -7), (2.24, 7), (2.7, 6), (3.1, -5), (E, 5)], c_yaw=[(0, 0), (2.2, 0), (2.8, -20), (E, -18)], h_yaw=[(E, 0)])
    pole(c, "l", E, 0.35, -0.8, -0.45); pole(c, "r", E, 0.35, -0.8, -0.45)
    for s, a in SIDES:                       # arms go round like a mill, then prop behind
        c.key(f"g.{s}", (0.42, 1), (0.95, 0)); ph = 0 if s == "l" else math.pi
        for i in range(8):
            t = 0.6 + i * 0.11; w = ph + i * 1.05; move(c, s, (t, 0.27, 0.06 + 0.1 * math.sin(w), 0.06 + 0.1 * math.cos(w)))
        move(c, s, (1.7, 0.22, -0.2, -0.04), (1.86, 0.21, -0.27, -0.1), (2.4, 0.21, -0.27, -0.1)); c.key(f"w.{s}.bend", (0.6, 0), (1.7, -20), (E, -20))
    move(c, "l", (E, 0.21, -0.27, -0.1)); move(c, "r", (2.56, 0.21, -0.26, -0.08), (2.9, 0.14, -0.24, 0.16), (E, 0.14, -0.24, 0.16))
    alive(c, 2.0, E, 1.5, 1.2)
    S.act(name, c, ps, E, fast=[(0, 1.95)], lift=0.035, stiff=3, face=[(0, "angry_cute"), (0.2, "surprised"), (1.7, "dizzy"), (2.42, "neutral"), (2.84, "laugh")], blink=[1.66, 2.36, 2.78, 3.5], marks=dict(let=0.6, hit=1.7))


def turned(ps, a, b, x=0.0, z=-0.34, yaw=-74, half=0.1):
    """both feet leave at a and stand at b, turned to the audience"""
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    for q, k in SIDES:
        last = max((p for p in ps if p.side == q), key=lambda p: p.on); last.off = a; last.push, last.rise = 34, 0.12
        ps.append(Plant(q, b, 99, x + c * k * half, z - s * k * half, yaw + k * 6, heel=0, push=0, roll=0))


def slack(c):
    """the rope gives way: they go back with it"""
    keys(c, s_pitch=[(0.1, -25), (0.5, -10)], c_pitch=[(0.1, -14), (0.45, 0)], d_pitch=[(0.12, -10), (0.36, 10)], hy=[(0.1, -0.064), (0.5, -0.02)])
    for s, a in SIDES: hold(c, s, (0.1, ROPE + a * 0.01, 0.46, -0.07 if s == "l" else -0.13), (0.5, ROPE + a * 0.03, 0.4, -0.12 if s == "l" else -0.18))
UP = lambda c, s, t0, seq: move(c, s, *[(t0 + t, x, y, z) for t, x, y, z in seq])


def upright(name="win.a"):
    """a few quick steps back, stands, the rope loose in the hands; looks at it, along it, understands, throws it away and jumps round to us"""
    E = 4.0; c = Curves(name); ps = held(c, E); slack(c)
    follow(c, ps, [(0, -0.14), (0.1, -0.15), (0.5, -0.33), (0.85, -0.41), (1.15, -0.38), (E, -0.38)], 0.24, 0.84, 0.15, first="l", push=10, heel=0)
    keys(c, hy=[(0.62, -0.02), (0.95, -0.004), (1.72, -0.004), (2.0, -0.045), (2.18, 0), (2.46, -0.006), (2.62, -0.04), (2.9, 0.0), (3.15, -0.02), (3.4, 0), (E, -0.004)])
    keys(c, s_pitch=[(0.95, 6), (1.3, 7), (1.65, 0), (2.0, 14), (2.24, -6), (2.44, -4), (2.64, 9), (2.96, -3), (E, -2)], c_pitch=[(0.95, 3), (1.7, -2), (2.0, 8), (2.28, -9), (2.62, 5), (2.98, -7), (E, -5)])
    keys(c, d_pitch=[(0.6, 0), (0.95, 26), (1.3, 27), (1.58, 0), (1.76, -5), (2.0, 7), (2.26, -14), (2.64, 3), (3.0, -10), (E, -6)], d_yaw=[(0, 0), (1.76, 0), (2.06, -30), (2.46, -72), (E, -74)], d_roll=[(0, 0), (1.35, 0), (1.6, 5), (2.05, 0), (2.95, -6), (3.45, 5), (E, 4)])
    keys(c, h_yaw=[(1.9, -4), (2.48, -74), (E, -74)], c_yaw=[(0, 0), (1.85, 0), (2.14, -12), (2.55, 4), (3.05, -5), (E, 3)])
    for s, a in SIDES:
        c.key(f"g.{s}", (1.7, 1), (2.0, 0)); hold(c, s, (0.95, ROPE + a * 0.06, 0.4, -0.17), (1.35, ROPE + a * 0.06, 0.41, -0.17), (1.85, ROPE + a * 0.1, 0.38, -0.17)); d = 0.06 if s == "l" else 0
        UP(c, s, d, [(1.7, 0.2, -0.16, 0.16), (2.0, 0.28, -0.1, 0.15), (2.34, 0.345, 0.19, 0.05), (2.66, 0.33, 0.07, 0.13), (2.96, 0.345, 0.2, 0.06), (3.24, 0.335, 0.12, 0.1), (3.54, 0.345, 0.19, 0.06)]); move(c, s, (E, 0.34, 0.18, 0.07)); c.key(f"w.{s}.bend", (1.8, 22), (2.3, 8))
    turned(ps, 2.12, 2.48, z=-0.38); jump(c, 2.12, 2.48, 0.14, E, True)
    alive(c, 2.8, E, 2.0)
    S.act(name, c, ps, E, fast=[(0, 1), (1.65, 3)], lift=0.03, face=[(0, "angry_cute"), (0.3, "surprised"), (0.92, "neutral"), (1.6, "surprised"), (2.06, "laugh")], blink=[0.88, 1.54, 2.02, 3.05], marks=dict(let=1.85, joy=2.15))


def seated(name="win.b"):
    """sits down with the rope in the lap, looks round who has seen it, then both fists"""
    E = 4.0; c = Curves(name); ps = held(c, E); slack(c)
    follow(c, ps, [(0, -0.14), (0.1, -0.15), (0.45, -0.28), (0.75, -0.4), (E, -0.4)], 0.2, 0.35, 0.15, first="l", stay=False, push=10, heel=0)
    drop(ps, "l", 0.5, 0.78, 0.11, -0.25, 8); drop(ps, "r", 0.56, 0.84, -0.11, -0.25, -8)
    keys(c, f_pitch=[(0.5, 0), (0.82, -48), (E, -46)], f_y=[(0.5, 0), (0.66, 0.06), (0.86, -0.016), (E, -0.016)], knees_up=[(0.4, 0), (0.7, 3), (E, 3)])
    keys(c, hy=[(0.42, -0.05), (0.72, -0.13), (0.86, -0.114), (1.0, -0.13), (1.8, -0.129), (2.04, -0.13), (2.2, -0.114), (2.38, -0.13), (2.6, -0.114), (2.8, -0.13), (E, -0.13)])
    keys(c, h_pitch=[(0, 0), (0.42, 0), (0.76, -12), (E, -7)], s_pitch=[(0.74, 4), (1.0, 6), (1.75, 3), (2.04, 13), (2.24, -4), (2.46, 3), (2.68, -5), (E, -2)], c_pitch=[(0.74, 10), (1.0, 0), (2.0, 5), (2.26, -8), (2.5, 0), (2.7, -8), (E, -4)])
    keys(c, d_pitch=[(0.74, 18), (0.95, 2), (1.15, 9), (1.45, 0), (2.04, 5), (2.28, -13), (2.7, -10), (E, -5)], d_yaw=[(0, 0), (1.0, 0), (1.32, 34), (1.48, 32), (1.9, -46), (2.1, -48), (2.5, -56), (E, -56)], d_roll=[(0, 0), (1.05, 0), (1.4, -6), (1.95, 6), (2.6, -5), (3.2, 6), (E, 5)], c_yaw=[(0, 0), (1.05, 0), (1.4, 8), (1.95, -14), (2.5, -24), (E, -24)], h_yaw=[(0.8, 0), (1.9, 0), (2.5, -14), (E, -14)])
    for s, a in SIDES:
        c.key(f"g.{s}", (1.74, 1), (2.04, 0)); hold(c, s, (0.8, ROPE + a * 0.06, 0.24, -0.2), (1.8, ROPE + a * 0.06, 0.24, -0.2)); d = 0.05 if s == "r" else 0
        UP(c, s, d, [(1.74, 0.17, -0.2, 0.18), (2.02, 0.26, -0.1, 0.17), (2.34, 0.34, 0.18, 0.06), (2.6, 0.31, 0.03, 0.15), (2.88, 0.34, 0.19, 0.06), (3.14, 0.32, 0.09, 0.12), (3.44, 0.335, 0.18, 0.07)]); move(c, s, (E, 0.33, 0.17, 0.08)); c.key(f"w.{s}.bend", (1.8, 22), (2.3, 8))
    alive(c, 2.8, E, 1.8)
    S.act(name, c, ps, E, fast=[(0, 1), (1.7, 3)], face=[(0, "determined"), (0.26, "surprised"), (1.24, "worried"), (1.82, "surprised"), (2.16, "laugh")], blink=[0.7, 1.2, 1.78, 2.12, 3.3], marks=dict(let=1.85, joy=2.2))


def hops(name="win.c"):
    """bumps back on the heels, turns round to the others: have we…? and hops on the spot"""
    E = 4.0; c = Curves(name); ps = held(c, E); slack(c)
    follow(c, ps, [(0, -0.14), (0.1, -0.15), (0.5, -0.33), (0.85, -0.42), (1.12, -0.39), (E, -0.39)], 0.24, 0.84, 0.15, first="l", push=10, heel=0)
    keys(c, hy=[(0.62, -0.022), (0.95, -0.006), (1.7, -0.006), (1.92, -0.04), (2.1, 0.0), (2.38, -0.036), (2.54, 0.0), (2.82, -0.036), (2.98, 0), (3.24, -0.03), (3.5, 0), (E, -0.004)])
    keys(c, s_pitch=[(0.95, 3), (1.7, 0), (1.92, 11), (2.14, -5), (2.38, 7), (2.58, -4), (2.82, 7), (3.02, -4), (3.24, 5), (3.5, -3), (E, -2)], c_pitch=[(0.95, 0), (1.92, 5), (2.16, -8), (E, -5)])
    keys(c, d_pitch=[(0.6, 0), (0.95, 7), (1.2, 0), (1.92, 3), (2.18, -12), (2.8, -6), (3.45, -10), (E, -5)], d_yaw=[(0, 0), (0.9, 0), (1.25, 58), (1.45, 60), (1.86, -10), (2.1, -30), (2.55, -70), (E, -72)], d_roll=[(0, 0), (1.0, 0), (1.3, 7), (1.75, 0), (2.45, -6), (3.05, 7), (E, -5)])
    keys(c, h_yaw=[(1.0, 4), (1.35, 8), (1.85, 0), (2.5, -72), (E, -72)], c_yaw=[(0, 0), (0.9, 0), (1.25, 24), (1.45, 24), (1.85, 0), (2.35, -8), (2.95, 6), (3.45, -5), (E, 3)])
    for s, a in SIDES:
        c.key(f"g.{s}", *(((1.0, 1), (1.3, 0)) if s == "r" else ((1.6, 1), (1.9, 0)))); hold(c, s, (0.95, ROPE + a * 0.05, 0.4, -0.16), (1.8, ROPE + a * 0.05, 0.4, -0.16)); d = 0.05 if s == "l" else 0
        UP(c, s, d, [(1.9, 0.27, -0.1, 0.15), (2.22, 0.34, 0.18, 0.06), (2.44, 0.325, 0.08, 0.12), (2.66, 0.34, 0.19, 0.06), (2.88, 0.325, 0.08, 0.12), (3.1, 0.34, 0.19, 0.06), (3.32, 0.33, 0.11, 0.1), *([(3.6, 0.34, 0.18, 0.07)] if s == "r" else [])]); move(c, s, (E, 0.335, 0.17, 0.08)) if s == "r" else None; c.key(f"w.{s}.bend", (1.8, 22), (2.3, 8))
    move(c, "r", (1.0, 0.18, -0.16, 0.16), (1.36, 0.25, -0.08, 0.17), (1.62, 0.23, -0.1, 0.17)); move(c, "l", (1.6, 0.2, -0.16, 0.15), (3.75, 0.25, -0.14, 0.1), (E, 0.25, -0.14, 0.1))
    turned(ps, 2.06, 2.34, z=-0.39); turned(ps, 2.5, 2.78, z=-0.39); turned(ps, 2.94, 3.2, z=-0.39)
    c.key("jump", (0, 0, "lin"), (E, 0, "lin")); jump(c, 2.06, 2.34, 0.09, E); jump(c, 2.5, 2.78, 0.09, E); jump(c, 2.94, 3.2, 0.07, E)
    alive(c, 3.4, E, 2.0)
    S.act(name, c, ps, E, fast=[(0, 1), (1.7, 3.4)], lift=0.025, face=[(0, "angry_cute"), (0.28, "surprised"), (1.02, "worried"), (1.76, "surprised"), (2.04, "laugh")], blink=[0.96, 1.7, 2.0, 3.3], marks=dict(let=1.8, joy=2.1))


def tie(name="tie.a"):
    """nobody moved it: lets go, hands on the knees, a look across, a wave: next time"""
    E = 3.6; c = Curves(name); ps = held(c, E)
    follow(c, ps, [(0, -0.14), (0.15, -0.14), (0.6, -0.04), (1.0, -0.05), (1.7, -0.05), (2.2, -0.02), (E, -0.02)], 0.42, 0.62, 0.2, stance=0.7, push=12, heel=0)
    keys(c, hy=[(0.15, -0.06), (0.65, -0.012), (1.05, -0.03), (1.7, -0.03), (2.2, 0), (E, -0.004)], h_yaw=[(0.8, 0), (E, 0)])
    keys(c, s_pitch=[(0.2, -20), (0.7, 8), (1.1, 30), (1.7, 28), (2.2, -2), (E, 0)], c_pitch=[(0.2, -8), (0.7, 5), (1.1, 14), (1.7, 12), (2.25, -5), (E, -3)])
    keys(c, d_pitch=[(0.6, 2), (1.1, 28), (1.35, 24), (1.7, -4), (2.2, 2), (E, -3)], d_yaw=[(0, 0), (2.2, 0), (2.7, -50), (E, -52)], d_roll=[(0, 0), (1.5, 0), (1.9, 8), (E, 5)], c_yaw=[(0, 0), (2.2, 0), (2.75, -18), (E, -18)])
    for s, a in SIDES:
        c.key(f"g.{s}", (0.36, 1), (0.8, 0)); hold(c, s, (0.6, ROPE + a * 0.08, 0.4, 0.13)); move(c, s, (0.4, 0.17, -0.16, 0.18), (1.1, 0.13, -0.2, 0.17), (1.7, 0.13, -0.2, 0.17)); c.key(f"w.{s}.bend", (0.9, 24), (1.7, 24))
    move(c, "l", (2.2, 0.21, -0.25, 0.06), (E, 0.21, -0.25, 0.05)); move(c, "r", (2.05, 0.26, -0.1, 0.17), (2.45, 0.335, 0.14, 0.1), (E, 0.335, 0.16, 0.1))
    for i in range(5): c.key("w.r.side", (2.4 + i * 0.22, 18 if i % 2 else -16))
    alive(c, 1.0, E, 1.0, 2.0)
    S.act(name, c, ps, E, fast=[(0, 0.9)], face=[(0, "determined"), (0.7, "worried"), (1.66, "smile"), (2.4, "laugh")], blink=[0.66, 1.6, 2.36, 3.2], marks=dict(let=0.5))


S = Scene()
grab("grab.a", "l", 5, 0.36, 0.2, 0); grab("grab.b", "r", 5, 0.33, 0.2, -34); grab("grab.c", "l", 6, 0.3, 0.17, 26, True)
knees(); belly(); bottom(); upright(); seated(); hops(); tie()
S.write("tug")
