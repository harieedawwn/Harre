"""
Đua: on the line (`mark.*`: shakes out the legs, a look beside, goes down into the start; GO = the push off), and over the finish (`tape.*`: begins at
full run, SPEED metres a second along z, a metre to come to a stand, then the joy). host/live/race.ts blends them with the run between.
"""
from scene import *

GO, SPEED = 2.3, 1.8


def crouch(c, ps, t, first="l"):
    """down into the standing start: one foot ahead, the other back, arms ready"""
    o = "r" if first == "l" else "l"; a = 1 if first == "l" else -1; E = 2.6
    step(ps, o, t, t + 0.24, -a * 0.075, -0.13, -a * 6, heel=0); step(ps, first, t + 0.2, t + 0.42, a * 0.075, 0.08, 0, heel=0)
    c.key(f"f.{o}.ball", (0, 0), (t + 0.2, 0), (t + 0.5, 30), (E, 34))
    keys(c, hz=[(t, 0), (t + 0.5, 0.0), (GO - 0.2, -0.02), (GO, 0.02), (E, 0.07)], hy=[(t, -0.004), (t + 0.5, -0.045), (GO - 0.2, -0.055), (GO, -0.035), (E, -0.02)], s_pitch=[(t, 2), (t + 0.5, 24), (GO - 0.2, 28), (E, 20)], c_pitch=[(t, 0), (t + 0.5, 8), (E, 6)], d_pitch=[(t, 4), (t + 0.3, 10), (t + 0.6, -4), (E, -3)], d_yaw=[(t, 0), (E, 0)], d_roll=[(t, 0), (E, 0)], h_yaw=[(t, 0), (t + 0.5, -a * 10), (E, -a * 8)], c_yaw=[(t, 0), (t + 0.5, a * 14), (E, a * 12)], hx=[(0, 0), (E, 0)])
    c.key(f"a.{first}.swing", (t, 2), (t + 0.5, -34), (E, -36)); c.key(f"a.{o}.swing", (t, 2), (t + 0.5, 40), (E, 42)); keys(c, a_elbow=[(t, 16), (t + 0.5, 74), (E, 76)]); alive(c, 0, E, 1.3, 1.2)


def mark(name, first, look, limber):
    E = 2.6; c = Curves(name); ps = still(0.08, 4); limber(c, ps); keys(c, d_yaw=[(0, 0), (0.75, 0), (1.0, look), (1.35, look)]); crouch(c, ps, 1.42, first)
    S.act(name, c, ps, E, face=[(0, "neutral"), (0.98, "smile" if look > 0 else "neutral"), (1.62, "determined")], blink=[0.4, 0.94, 1.56], marks=dict(go=GO))


def shake(c, ps):
    """one foot loose, then the other"""
    for s, t in (("l", 0.1), ("r", 0.75)):
        c.key(f"f.{s}.y", (0, 0), (t, 0), (t + 0.18, 0.05), (t + 0.4, 0.05), (t + 0.58, 0), (2.6, 0)); c.key(f"f.{s}.z", (t, 0), (t + 0.18, 0.05), (t + 0.29, 0.015), (t + 0.4, 0.05), (t + 0.58, 0)); c.key(f"f.{s}.pitch", (t, 0), (t + 0.2, 18), (t + 0.3, -10), (t + 0.4, 18), (t + 0.58, 0), (2.6, 0))
    keys(c, h_roll=[(0, 0), (0.25, -3), (0.7, 0), (0.95, 3), (1.35, 0), (2.6, 0)], hy=[(0, -0.004), (1.3, -0.004)], a_out=[(0, 2), (0.3, 10), (1.2, 8), (1.6, 2), (2.6, 2)], d_pitch=[(0, 6), (0.7, 8)])


def bounce(c, ps):
    """up and down on the balls of the feet"""
    for i in range(5): c.key("hy", (0.05 + i * 0.27, -0.012)); c.key("hy", (0.185 + i * 0.27, 0.018)); keys(c, f_ball=[(0.05 + i * 0.27, 0), (0.185 + i * 0.27, 22)])
    keys(c, f_ball=[(1.4, 0)], a_elbow=[(0, 40), (1.2, 40)], a_out=[(0, 8), (1.3, 6), (1.8, 2), (2.6, 2)], a_swing=[(0, 8), (1.2, 8)])


def reach(c, ps):
    """arms over the head to one side, breath out"""
    keys(c, s_roll=[(0, 0), (0.45, -9), (0.8, -8), (1.2, 0), (2.6, 0)], c_roll=[(0, 0), (0.5, -8), (0.8, -7), (1.25, 0), (2.6, 0)], hy=[(0, -0.004), (1.3, -0.004)], d_pitch=[(0, 0), (0.8, 2)])
    for s, a in SIDES: pole(c, s, 2.6, 0.7, -0.6, -0.2); hand(c, s, -0.3, 0.4, (0, 0.22, -0.12, 0.1), (0.5, 0.36, 0.17, 0.07), (0.85, 0.36, 0.17, 0.07), (1.3, 0.22, -0.16, 0.12), off=(1.0, 1.45))


def tape(name, first, dt, arms):
    """still running, chest through the tape, shorter and shorter steps, then what the arms do"""
    E = 3.4; c = Curves(name); ps = []
    way = [(0.12 * i, SPEED * 0.12 * i) for i in range(-4, 4)] + [(0.56, 0.86), (0.88, 1.08), (1.15, 1.1), (1.4, 1.08), (E, 1.08)]
    ps = [Plant("l", -9, -0.45, 0.07, -0.9, 2, heel=0), Plant("r", -9, -0.45, -0.07, -0.9, -2, heel=0)]
    follow(c, ps, way, -2 * dt, 0.98, dt, first=first, stance=0.37, half=0.075, push=30, heel=8)
    for i in range(3):
        sg = 1 if (first == "l") == (i % 2 == 0) else -1; t = i * dt
        for s, a in SIDES: c.key(f"a.{s}.swing", (t + 0.03, -sg * a * 24)); c.key(f"a.{s}.elbow", (t + 0.03, 64))
        c.key("h.yaw", (t, -sg * 7)); c.key("c.yaw", (t, sg * 12))
    keys(c, a_elbow=[(1.2, 18), (E, 16)], a_swing=[(1.2, 2), (E, 2)], h_yaw=[(1.0, 0)], c_yaw=[(1.0, 0)], hx=[(0, 0), (E, 0)], hy=[(0, -0.012), (0.2, 0.004), (0.4, -0.016), (0.8, -0.03), (1.2, -0.006)], s_pitch=[(0, 8), (0.25, -2), (0.6, -8), (0.9, 4)], c_pitch=[(0, 4), (0.25, -9), (0.6, -6), (0.92, 2)], d_pitch=[(0, 0), (0.25, -12), (0.7, -6)])
    arms(c, ps, E); alive(c, 1.2, E, 0.9, 2.2)
    return c, ps, E


def high(c, ps, E):
    """arms up from the tape on, turns round to us and jumps"""
    for s, a in SIDES: pole(c, s, E, 0.6, -0.7, -0.3); d = 0.05 * (s == "l"); hand(c, s, -0.05, 0.42, (0.0, 0.22, -0.1, 0.14), (0.45 + d, 0.355, 0.15, 0.07), (1.3 + d, 0.335, 0.14, 0.08), (1.75, 0.25, -0.08, 0.14), (2.1 + d, 0.345, 0.2, 0.05), (2.5 + d, 0.325, 0.08, 0.12), (2.8 + d, 0.34, 0.19, 0.06), (E, 0.335, 0.18, 0.07))
    keys(c, h_yaw=[(1.55, 0), (2.05, -58), (E, -58)], d_yaw=[(0, 0), (1.1, 0), (1.6, -40), (2.05, -58), (E, -60)], d_pitch=[(1.75, 6), (2.05, -12), (2.5, -2), (2.85, -9), (E, -6)], d_roll=[(1.0, 0), (2.3, -6), (3.0, 6), (E, 5)], hy=[(1.5, -0.004), (1.76, -0.045), (1.94, 0), (2.24, -0.02), (2.5, 0), (E, -0.004)], s_pitch=[(1.5, 1), (1.76, 13), (2.05, -5), (E, -2)], c_pitch=[(1.5, 0), (1.76, 6), (2.08, -8), (E, -5)])
    around(ps, 1.88, 2.2, 1.08, -58); jump(c, 1.88, 2.2, 0.12, E, True)


def spent(c, ps, E):
    """nothing left: hands on the knees, then the head comes up to us, one fist"""
    for s, a in SIDES: pole(c, s, E, 0.9, -0.55, -0.25); hand(c, s, 0.75, 1.2, (0.75, 0.2, -0.2, 0.14), (1.22, 0.13, -0.2, 0.18), (1.95, 0.13, -0.2, 0.18))
    move(c, "l", (2.4, 0.205, -0.12, 0.055), (E, 0.205, -0.118, 0.055)); c.key("w.l.bend", (0, 6), (1.9, 20), (2.4, 36), (E, 36)); move(c, "r", (2.3, 0.21, -0.1, 0.17), (2.66, 0.325, 0.2, 0.07), (E, 0.32, 0.18, 0.08))
    keys(c, s_pitch=[(1.25, 28), (1.95, 25), (2.45, -1), (2.68, -3), (E, -2)], c_pitch=[(1.25, 13), (1.95, 11), (2.45, -3), (2.7, -8), (E, -5)], d_pitch=[(1.3, 28), (1.7, 22), (2.05, -4), (2.45, 2), (2.7, -10), (E, -6)], d_yaw=[(0, 0), (1.6, 0), (2.1, -56), (E, -58)], d_roll=[(1.7, 0), (2.2, 7), (2.8, -5), (E, -4)], c_yaw=[(1.9, 0), (2.4, -26), (E, -26)], h_yaw=[(1.9, 0), (2.45, -14), (E, -14)], hy=[(1.3, -0.026), (1.95, -0.024), (2.4, 0), (E, -0.004)])
    c.key("jump", (0, 0), (E, 0))


def round_(c, ps, E):
    """arms like wings, leans into a half turn, a bow with one arm"""
    for s, a in SIDES: pole(c, s, E, 0.4, -0.8, -0.35); d = 0.04 * (s == "l"); hand(c, s, -0.05, 0.4, (0.0, 0.24, -0.1, 0.1), (0.42, 0.36, 0.06, 0.02), (1.7 + d, 0.36, 0.05, 0.03))
    move(c, "r", (2.2, 0.07, -0.08, 0.19), (2.6, 0.07, -0.08, 0.19), (3.0, 0.32, 0.1, 0.12), (E, 0.32, 0.11, 0.12)); move(c, "l", (2.2, 0.34, 0.02, -0.02), (2.6, 0.34, 0.02, -0.02), (3.05, 0.21, -0.12, 0.06), (E, 0.205, -0.118, 0.055))
    keys(c, c_roll=[(0, 0), (0.4, 8), (0.9, -8), (1.4, 4), (1.9, 0), (E, 0)], h_yaw=[(1.3, 0), (1.95, -60), (E, -60)], d_yaw=[(0, 0), (1.1, 0), (1.7, -50), (2.0, -60), (E, -60)], d_pitch=[(1.9, -4), (2.25, 14), (2.6, 14), (3.0, -8), (E, -5)], d_roll=[(0.4, 5), (0.9, -5), (1.6, 0), (3.0, -7), (E, -6)], s_pitch=[(1.9, 0), (2.25, 19), (2.6, 19), (3.0, -2), (E, -2)], c_pitch=[(1.9, 0), (2.25, 10), (2.6, 10), (3.05, -7), (E, -5)], hy=[(1.6, -0.004), (2.2, -0.012), (E, -0.004)])
    around(ps, 1.5, 1.74, 1.08, -30, one="r"); around(ps, 1.76, 2.0, 1.08, -60, one="l"); around(ps, 2.02, 2.2, 1.08, -60, one="r"); c.key("jump", (0, 0), (E, 0))


def around(ps, a, b, z, yaw, half=0.09, one=None):
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    for q, k in SIDES:
        if one and q != one: continue
        last = max((p for p in ps if p.side == q), key=lambda p: p.on); last.off = a; last.push, last.rise = 24, 0.1
        ps.append(Plant(q, b, 99, c * k * half, z - s * k * half, yaw + k * 6, heel=0, push=0, roll=0))


S = Scene()
mark("mark.a", "l", 34, shake); mark("mark.b", "r", -30, bounce); mark("mark.c", "l", 0, reach)
for n, first, arms, f, b in (("tape.a", "r", high, [(0, "determined"), (0.2, "surprised"), (0.75, "laugh")], [0.7, 1.7, 2.7]), ("tape.b", "l", spent, [(0, "determined"), (0.85, "worried"), (1.9, "smile"), (2.5, "laugh")], [0.8, 1.84, 2.44, 3.1]), ("tape.c", "r", round_, [(0, "determined"), (0.25, "smile"), (2.9, "laugh")], [0.9, 2.0, 2.84])):
    c, ps, E = tape(n, first, 0.18, arms); S.act(n, c, ps, E, lift=0.055, fast=[(0, 2.4)], face=f, blink=b)
S.write("race")
