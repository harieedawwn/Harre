"""
The winner comes out of the dark: performances, cameras and light keys of one scene.
  node tools/3d/cine/plain.mjs avatar-plain.glb
  python3 tools/3d/cine/winner.py avatar-plain.glb out/ [--clay proud,shy,bouncy] [--blend]     → out/winner.json, then pack.mjs
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from perform import *

SECS = 12.6
STOP, LIGHT, NAME = 5.05, 5.85, 6.95        # last foot down, the key opens, the name stands there


def path(c, first, n, dt, length, width, yaw, stop=STOP, last=(0.02, 0.0), **kw):
    """n steps that end at the mark; the last two stand side by side"""
    ps, z = [], last[0]
    for i in range(n):                       # backwards from the end
        t = stop - i * dt - (0.06 if i else 0)
        s = first if i % 2 == 0 else ("l" if first == "r" else "r")
        a = 1 if s == "l" else -1
        zz = last[1] if i == 0 else last[0] if i == 1 else last[0] - (i - 1) * length
        off = 99 if i < 2 else t + dt * 1.15
        ps.append(Plant(s, t, off, a * width, zz, a * yaw, **({**kw, "heel": 5, "roll": 0.12} if i == 0 else kw)))
    return ps[::-1]


def stand(c, t, x=0.0, z=0.0, over=0.014, y=-0.004):
    """the body arrives after the feet: a little too far, back, still"""
    c.key("hz", (t + 0.1, z + over), (t + 0.5, z - 0.004), (t + 0.85, z)); c.key("hx", (t + 0.12, x * 0.5), (t + 0.7, x), (SECS, x))
    c.key("hy", (t + 0.05, y - 0.012), (t + 0.42, y + 0.003), (t + 0.8, y)); c.key("h.roll", (t + 0.2, 1), (t + 0.7, 0)); c.key("h.yaw", (t + 0.15, 0)); c.key("c.yaw", (t + 0.2, 0))
    c.key("d.pitch", (t + 0.12, 5))
    for s, _ in SIDES: c.key(f"a.{s}.swing", (t + 0.25, 2)); c.key(f"a.{s}.elbow", (t + 0.3, 16))
    c.key("life", (t, 0), (t + 1, 1), (SECS, 1))
    c.key("breath", (t, 0), (t + 0.7, 1), (SECS, 1)); c.key("breath.t", (0, 0, "lin"), (SECS, SECS / 2.7, "lin"))


def hand(c, s, t0, t1, *way, off=None, wrist=None):
    """a hand leaves at t0 and is there at t1; `way` = (second, x, y, z) in the space of the chest; `off` = (lets go, hangs again)"""
    c.key(f"i.{s}", (t0, 0), (t1, 1))
    for t, x, y, z in way: c.key(f"i.{s}.x", (t, x)); c.key(f"i.{s}.y", (t, y)); c.key(f"i.{s}.z", (t, z))
    if off: c.key(f"i.{s}", (off[0], 1), (off[1], 0))


def proud(rig):
    """takes their time: heels first, chest open, chin up to the light, a nod to themselves, one fist"""
    c = Curves("proud")
    ps = path(c, "r", 13, 0.5, 0.182, 0.08, 4, heel=13, push=27)
    walk(c, ps, STOP, swing=27, elbow=(12, 26), sway=0.004, low=-0.012, tip=1.4, twist=4)
    stand(c, STOP, x=0.012)
    for s, _ in SIDES: c.key(f"a.{s}.out", (0, 3), (4.8, 3), (5.6, 0), (SECS, 0))
    c.key("c.pitch", (0, -5), (STOP, -5), (5.6, 1), (6.5, -6), (7.4, -5), (8.6, -3), (9.25, 5), (9.7, -9), (10.2, -7), (SECS, -7)).key("s.pitch", (0, 3), (STOP, 2), (5.6, 3), (6.6, -1), (9.2, 5), (9.65, -3), (SECS, -2))
    # head: down in the dark, up into the light, round to us, a nod
    c.key("d.pitch", (5.55, 13), (5.95, 12), (6.75, -9), (7.05, -9), (7.5, -2), (7.95, -3), (8.18, 9), (8.5, -5), (9.2, 4), (9.62, -11), (10.3, -7), (SECS, -6))
    c.key("d.yaw", (0, 0), (5.5, 0), (5.95, -4), (6.7, -26), (7.1, -25), (7.6, 12), (8.6, 14), (9.25, 8), (9.7, 2), (SECS, 5)).key("d.roll", (6.4, 0), (7.0, -3), (7.9, 7), (8.7, 5), (9.6, -4), (10.4, 3), (SECS, 3))
    c.key("c.yaw", (6.1, 0), (6.95, -8), (7.8, 6), (8.7, 6), (9.7, -10), (SECS, -7)).key("h.yaw", (6.2, 0), (7.1, -3), (8, 3), (9.2, 4), (9.75, -5), (SECS, -4))
    c.key("h.roll", (6.3, 0), (7.4, 3), (8.9, 3), (9.4, 0), (9.9, -3.4), (SECS, -3)).key("hx", (6.3, 0.012), (7.4, 0.02), (9.0, 0.02), (9.8, -0.018), (SECS, -0.018))
    # sink, then all of it goes up into the fist
    c.key("hy", (8.8, -0.004), (9.28, -0.024), (9.62, 0.001), (9.9, -0.004), (10.55, -0.004), (10.75, -0.014), (11.0, -0.002), (SECS, -0.004))
    hand(c, "l", 8.35, 8.95, (8.35, 0.2, -0.15, 0.03), (8.95, 0.2, -0.13, 0.055), (9.3, 0.2, -0.14, 0.055), (9.7, 0.205, -0.115, 0.05), (SECS, 0.205, -0.118, 0.05))
    c.key("i.l.px", (8.3, 1), (SECS, 1)).key("i.l.py", (8.3, 0.1), (SECS, 0.1)).key("i.l.pz", (8.3, -0.5), (SECS, -0.5)).key("w.l.bend", (8.4, 0), (9, 38), (SECS, 38))
    hand(c, "r", 9.0, 9.3, (9.0, 0.17, -0.12, 0.12), (9.3, 0.15, -0.09, 0.15), (9.5, 0.25, 0.06, 0.19), (9.72, 0.3, 0.215, 0.11), (9.95, 0.3, 0.185, 0.12), (10.5, 0.3, 0.19, 0.115), (10.78, 0.29, 0.12, 0.16), (11.02, 0.3, 0.21, 0.11), (11.3, 0.3, 0.19, 0.115), (SECS, 0.3, 0.19, 0.115))
    c.key("i.r.px", (9, 0.9), (SECS, 1)).key("i.r.py", (9, -0.6), (9.7, -0.15), (SECS, -0.15)).key("i.r.pz", (9, -0.25), (9.7, 0.1), (SECS, 0.1))
    c.key("a.r.swing", (8.4, 2), (9.0, 14))
    return Performance(rig, "proud", c, Feet(rig, ps, 0.026), SECS), dict(
        face=[(0, "walk"), (6.42, "light"), (NAME + 0.42, "name"), (8.02, "smile"), (9.5, "joy")], blink=[1.7, 4.2, 5.35, 6.3, 6.52, 7.3, 7.95, 9.42, 11.2])


def shy(rig):
    """small steps, hands holding each other; the light is a fright; "me?"; then up on the toes"""
    c = Curves("shy")
    ps = path(c, "l", 13, 0.47, 0.125, 0.066, 0, heel=8, push=20, last=(0.012, 0.0))
    walk(c, ps, STOP, swing=4, sway=0.003, low=-0.008, tip=1, twist=2.5, chest=0.5, nod=1.8, arms=False)
    stand(c, STOP, over=0.008)
    c.key("s.pitch", (0, 5), (5.4, 6), (5.95, 6), (6.12, -4), (6.7, 3), (7.0, -1), (8.2, 1), (9.2, 6), (9.6, -3), (SECS, 0)).key("c.pitch", (0, 5), (5.9, 6), (6.12, -3), (6.8, 3), (7.05, -5), (8.3, 0), (9.2, 5), (9.6, -6), (SECS, -3))
    c.key("shrug", (0, 0.4), (5.9, 0.5), (6.1, 1.6), (6.9, 0.4), (7.05, 1.2), (8.2, 0.6), (8.6, 1.4), (9.6, 1.3), (10.6, 0.4), (SECS, 0.4))
    c.key("d.pitch", (0, 14), (5.0, 15), (5.6, 17), (5.95, 15), (6.14, 23), (6.45, 21), (6.8, 2), (6.98, 0), (7.1, -8), (7.35, -2), (7.75, 0), (8.15, 5), (8.45, 9), (8.9, 13), (9.25, 14), (9.62, -7), (10.3, -2), (SECS, 1))
    c.key("d.yaw", (0, 0), (5.9, 0), (6.14, 16), (6.45, 14), (6.85, -16), (7.05, -14), (7.38, 27), (7.52, 27), (7.88, -24), (8.0, -24), (8.35, 8), (9.2, 4), (9.7, -4), (10.5, 9), (SECS, 7)).key("d.roll", (5.9, 0), (6.2, -7), (6.9, 0), (8.05, 0), (8.45, 9), (9.2, 7), (9.7, -6), (10.4, 8), (SECS, 6))
    c.key("c.yaw", (5.9, 0), (6.14, 9), (6.9, -5), (7.4, 8), (7.9, -8), (8.4, 2), (9.7, 0), (SECS, 3)).key("h.yaw", (5.95, 0), (6.2, 4), (7, -2), (7.95, -3), (8.5, 0), (9.6, 0), (SECS, 2))
    c.key("hz", (5.95, 0), (6.16, -0.02), (6.9, -0.004), (7.12, -0.012), (8.2, 0), (9.6, 0.004), (10.3, 0), (SECS, 0))
    c.key("hx", (7.2, 0), (7.5, 0.009), (7.95, -0.009), (8.4, 0), (10.2, 0), (10.7, 0.012), (SECS, 0.012)).key("h.roll", (8.3, 0), (8.7, -2), (9.5, 0), (10.2, 0), (10.8, 3), (SECS, 3))
    # up on the toes, twice, and down softly
    for s, _ in SIDES: c.key(f"f.{s}.ball", (9.22, 0), (9.52, 34), (9.72, 30), (9.98, 0), (10.06, 0), (10.28, 24), (10.52, 0), (SECS, 0))
    c.key("hy", (8.9, -0.005), (9.25, -0.02), (9.54, 0.03), (9.72, 0.026), (10.02, -0.013), (10.29, 0.02), (10.55, -0.01), (10.9, -0.004), (SECS, -0.004))
    # hands: held together · up against the light · "me?" · to the mouth · a small wave
    for s, k in SIDES:
        c.key(f"i.{s}", (0, 1), (5, 1))
        c.key(f"i.{s}.px", (0, 1), (SECS, 1)).key(f"i.{s}.py", (0, -0.35), (8.3, -0.35), (8.7, -0.8), (SECS, -0.7)).key(f"i.{s}.pz", (0, -0.1), (SECS, -0.1))
        c.key(f"w.{s}.bend", (0, 18), (SECS, 18))
        for t, d in zip(np.arange(0.1, 5, 0.47), [1, -1] * 6): c.key(f"i.{s}.y", (t, -0.125 + 0.005 * d)); c.key(f"i.{s}.x", (t, 0.03 + 0.004 * d * k))
        c.key(f"i.{s}.z", (0, 0.172), (5.0, 0.172))
    c.key("i.r.x", (5.2, 0.03), (5.88, 0.03), (6.17, 0.12), (6.5, 0.12), (6.95, 0.05), (7.75, 0.04), (8.05, 0.03), (8.28, 0.03), (8.47, 0.135), (8.66, 0.17), (9.2, 0.165), (9.6, 0.07), (10.05, 0.08), (10.3, 0.24), (10.6, 0.33), (SECS, 0.325))
    c.key("i.r.y", (5.2, -0.13), (5.88, -0.13), (6.17, 0.085), (6.5, 0.08), (6.95, -0.07), (7.75, -0.06), (8.05, 0.075), (8.17, 0.058), (8.28, 0.075), (8.66, 0.15), (9.2, 0.145), (9.6, 0.04), (10.05, 0.0), (10.3, 0.0), (10.62, 0.16), (SECS, 0.16))
    c.key("i.r.z", (5.2, 0.172), (5.88, 0.172), (6.17, 0.255), (6.5, 0.25), (6.95, 0.18), (7.75, 0.18), (8.05, 0.195), (8.17, 0.21), (8.28, 0.195), (8.47, 0.283), (8.66, 0.262), (9.2, 0.262), (9.6, 0.23), (10.05, 0.2), (10.3, 0.19), (10.62, 0.13), (SECS, 0.13))
    for i in range(6): c.key("w.r.side", (10.6 + i * 0.27, (18 if i % 2 else -16) * (1 - i * 0.12)))
    c.key("w.r.side", (0, 0), (10.4, 0), (SECS, 0))
    c.key("i.l.x", (5.2, 0.03), (5.95, 0.03), (6.2, 0.05), (6.9, 0.04), (8.35, 0.04), (8.54, 0.135), (8.72, 0.17), (9.22, 0.165), (9.62, 0.07), (10.1, 0.06), (10.6, 0.04), (SECS, 0.04))
    c.key("i.l.y", (5.2, -0.13), (5.95, -0.13), (6.2, -0.04), (6.9, -0.09), (8.35, -0.08), (8.72, 0.15), (9.22, 0.145), (9.62, 0.04), (10.1, 0.03), (10.6, -0.03), (SECS, -0.04))
    c.key("i.l.z", (5.2, 0.172), (6.2, 0.19), (6.9, 0.18), (8.35, 0.18), (8.54, 0.283), (8.72, 0.262), (9.22, 0.262), (9.62, 0.23), (10.6, 0.175), (SECS, 0.172))
    return Performance(rig, "shy", c, Feet(rig, ps, 0.018), SECS), dict(
        face=[(0, "walk"), (6.06, "fright"), (6.62, "light"), (NAME + 0.1, "name"), (8.12, "ask"), (8.5, "smile"), (9.48, "joy")], blink=[1.2, 3.4, 5.5, 5.98, 6.74, 7.45, 7.62, 8.06, 8.46, 9.42, 10.9])


def bouncy(rig):
    """springs along, brakes too late, cannot believe it, and leaves the floor"""
    c = Curves("bouncy")
    ps = path(c, "l", 15, 0.415, 0.185, 0.08, 3, heel=11, push=29, last=(0.03, -0.005))
    walk(c, ps, STOP, swing=36, elbow=(26, 56), sway=0.004, low=-0.014, bob=0.03, tip=1.6, twist=5, nod=3, lag=0.045)
    stand(c, STOP, over=0.03, y=-0.006)
    c.key("s.pitch", (0, 2), (4.8, 1), (5.12, -5), (5.4, 9), (5.75, 2), (6.2, -3), (7.0, -2), (7.2, -8), (7.6, 0), (8.7, 4), (9.18, 15), (9.42, -4), (9.6, -7), (9.92, 11), (10.3, -3), (SECS, -2)).key("c.pitch", (0, -3), (5.0, -3), (5.4, 6), (5.8, 0), (6.3, -5), (7.2, -9), (7.7, 2), (9.18, 9), (9.45, -9), (9.95, 7), (10.35, -8), (SECS, -5))
    c.key("d.pitch", (5.42, 10), (5.8, 1), (6.15, -13), (6.9, -11), (7.14, -17), (7.5, -3), (8.1, 2), (8.7, 5), (9.18, 10), (9.45, -16), (9.68, -9), (9.94, -1), (10.35, -11), (10.9, -5), (11.4, -9), (SECS, -6))
    c.key("d.yaw", (0, 0), (5.7, 0), (6.1, -20), (6.35, -20), (6.62, 17), (6.9, 15), (7.14, 0), (7.7, 9), (9, 4), (9.6, 0), (10.5, 9), (11.3, -6), (SECS, 3)).key("d.roll", (5.8, 0), (6.35, -9), (6.9, 7), (7.15, 0), (8, -6), (9, 3), (9.6, 0), (10.4, -4), (11.0, 8), (SECS, 6))
    c.key("c.yaw", (5.8, 0), (6.2, -7), (6.7, 7), (7.15, 0), (SECS, 0)).key("h.yaw", (5.6, 0), (9.9, 0), (10.9, -6), (SECS, -5)).key("hx", (9.9, 0), (10.9, 0.018), (SECS, 0.018)).key("h.roll", (9.9, 0), (10.9, 4), (SECS, 3.4))
    # a tremble before it bursts
    for i in range(8): c.key("hy", (7.9 + i * 0.12, -0.014 - 0.012 * (i % 2)))
    c.key("hy", (6.9, -0.006), (7.14, 0.004), (7.6, -0.01), (9.0, -0.02), (9.2, -0.052), (9.4, 0.0), (9.72, -0.004), (9.9, -0.05), (10.2, 0.0), (10.5, -0.02), (10.75, 0.0), (11.05, -0.018), (11.3, 0), (11.7, -0.005), (SECS, -0.005))
    a, b, h = 9.38, 9.76, 0.15
    for i in range(24): u = i / 23; c.key("jump", (a + (b - a) * u, 4 * h * u * (1 - u), "lin"))
    c.key("jump", (0, 0, "lin"), (SECS, 0, "lin"))
    for s, k in SIDES:
        c.key(f"f.{s}.ball", (0, 0), (7.0, 0), (7.15, 16), (7.5, 0), (9.22, 0), (9.4, 34), (9.6, 30), (9.76, 8), (9.84, 0), (10.62, 0), (10.75, 14), (10.92, 0), (SECS, 0)).key(f"f.{s}.y", (9.4, 0), (9.58, 0.035), (9.76, 0), (SECS, 0))
        c.key(f"a.{s}.out", (0, 4), (4.9, 4), (5.25, 34), (5.7, 12), (6.2, 16), (7.0, 14), (7.16, 38), (7.5, 20)).key(f"a.{s}.elbow", (6.2, 24), (7.0, 20), (7.16, 40))
        c.key(f"i.{s}.px", (0, 1), (SECS, 1)).key(f"i.{s}.py", (0, -0.6), (SECS, -0.6 if s == "r" else 0.1)).key(f"w.{s}.bend", (0, 6), (7.4, 6), (7.8, 20), (SECS, 14 if s == "r" else 38))
        hand(c, s, 7.38, 7.78, (7.38, 0.19, -0.1, 0.12), (7.78, 0.1, 0.02, 0.19), (8.9, 0.1, 0.01, 0.185))
        for i in range(7): c.key(f"i.{s}.y", (7.93 + i * 0.13, 0.028 - 0.022 * (i % 2)))
        # the right hand leads and stays up; the left comes later, lower, and goes to the hip
        d = 0 if s == "r" else 0.1
        c.key(f"i.{s}.x", (9.14, 0.21), (9.6 + d / 2, 0.345), (9.8 + d, 0.335), (9.98 + d, 0.3)); c.key(f"i.{s}.y", (9.14, -0.1), (9.6 + d / 2, 0.23 - d * 0.5), (9.8 + d, 0.2 - d * 0.6), (10.0 + d, 0.07)); c.key(f"i.{s}.z", (9.14, 0.06), (9.38, 0.16), (9.62 + d / 2, 0.06), (9.98 + d, 0.15))
    c.key("i.r.x", (10.25, 0.345), (10.52, 0.32), (10.78, 0.345), (11.05, 0.32), (11.32, 0.342), (SECS, 0.335)).key("i.r.y", (10.25, 0.235), (10.52, 0.13), (10.78, 0.235), (11.05, 0.15), (11.32, 0.215), (SECS, 0.2)).key("i.r.z", (10.25, 0.07), (10.52, 0.13), (10.78, 0.07), (11.05, 0.12), (11.32, 0.075), (SECS, 0.08))
    c.key("i.l.x", (10.42, 0.31), (10.95, 0.21), (SECS, 0.205)).key("i.l.y", (10.42, 0.12), (10.95, -0.12), (SECS, -0.118)).key("i.l.z", (10.42, 0.12), (10.95, 0.055), (SECS, 0.05))
    c.key("i.l.py", (10.3, -0.6), (10.95, 0.1)).key("i.l.pz", (10.3, -0.25), (10.95, -0.5), (SECS, -0.5)).key("w.l.bend", (10.4, 18), (11, 38))
    return Performance(rig, "bouncy", c, Feet(rig, ps, 0.04), SECS, stiff=2.9, loose=0.45), dict(
        face=[(0, "walk"), (5.2, "fright"), (6.12, "light"), (NAME + 0.12, "name"), (7.82, "smile"), (9.3, "joy")], blink=[0.9, 3.1, 5.6, 6.06, 6.48, 6.78, 7.76, 9.12, 10.95])


ACTS = {"proud": proud, "shy": shy, "bouncy": bouncy}


def cameras(name, p, joy):
    """Four set-ups along one performance; every cut lies on a movement. Lenses in mm on a 36 × 20.25 frame.
    `side` = metres the figure stands right of the middle: the name has the left."""
    hip = lambda t: p.poses[min(len(p.poses) - 1, max(0, round(t * FPS)))][1]["hips"]
    feet, face, joy = 3.42, 5.26, joy
    S = [
        # out from behind the curtain, sideways: the figure far away between two darks
        dict(id="dark", t=(0, feet), mm=[(0, 50)], x=[(0.7, 1.95), (3.5, 1.05)], y=[(0.7, 0.7), (3.5, 0.62)], z=[(0.7, 4.35), (3.5, 4.0)],
             at=lambda t: (0.02, 0.62, hip(t)[2] * 0.5 - 0.5), side=[(0.7, -0.05), (3.5, 0.18)], shake=1.0),
        # on the boards: shoes come at the lens and stop
        dict(id="feet", t=(feet, face), mm=[(0, 50)], x=[(3.3, 0.5), (5.3, 0.36)], y=[(3.3, 0.15), (5.3, 0.17)], z=[(3.3, 0.95), (5.3, 1.24)],
             at=lambda t: (0, 0.155, -0.1), side=[(3.3, 0.0), (5.3, 0.05)], shake=0.8),
        # the face: far, waiting; the push arrives with the smile
        dict(id="face", t=(face, joy), mm=[(0, 75)], x=[(5.1, 1.16), (6.4, 1.08), (8.25, 0.8), (9.9, 0.76)], y=[(5.1, 0.74), (8.25, 0.82), (9.9, 0.82)], z=[(5.1, 3.2), (6.4, 3.05), (8.25, 2.76), (9.9, 2.7)],
             at=lambda t: (0, 0.845, 0.02), side=[(5.1, 0.25), (8.25, 0.27), (9.9, 0.27)], shake=0.7),
        # from the floor up, everything awake
        dict(id="joy", t=(joy, SECS), mm=[(0, 35)], x=[(9.0, 0.42), (10.4, 0.3), (SECS + 1, 0.2)], y=[(9.0, 0.3), (10.4, 0.4), (SECS + 1, 0.46)], z=[(9.0, 2.62), (10.4, 2.86), (SECS + 1, 2.98)],
             at=lambda t: (0, 0.7, 0), side=[(9.0, 0.5), (SECS + 1, 0.5)], shake=0.8),
    ]
    c = Curves(f"cam_{name}")
    for i, s in enumerate(S):
        for k in ("mm", "x", "y", "z", "side"): c.key(f"{i}.{k}", *s[k])
    c.build(); out = []
    for i, s in enumerate(S):
        rows, t0 = [], max(0, round(s["t"][0] * FPS) - 2)
        for f in range(t0, min(round(SECS * FPS), round(s["t"][1] * FPS) + 2) + 1):
            t = f / FPS; g = lambda k: c.at(f"{i}.{k}", t); q = s["shake"]
            eye = np.array([g("x"), g("y"), g("z")]); at = np.array(s["at"](t), float)
            # held by somebody who breathes: slow, never the same twice
            eye += q * np.array([0.004 * math.sin(t * 1.7 + i) + 0.002 * math.sin(t * 3.9), 0.003 * math.sin(t * 2.1 + 2 * i) + 0.0016 * math.sin(t * 4.7 + 1), 0])
            right = unit(np.cross(at - eye, [0, 1, 0])); d = np.linalg.norm(at - eye)
            at = at - right * g("side") + d * q * np.array([0.0016 * math.sin(t * 1.31 + i), 0.0013 * math.sin(t * 1.83 + 3), 0])
            m = look(eye, at, q * 0.22 * math.sin(t * 0.9 + i)); w = m.to_quaternion()
            if rows and np.dot(rows[-1][3:7], (w.x, w.y, w.z, w.w)) < 0: w = -w
            rows.append([*eye.tolist(), w.x, w.y, w.z, w.w, math.degrees(2 * math.atan(10.125 / g("mm")))])
        out.append(dict(id=s["id"], t=[round(x, 4) for x in s["t"]], start=t0 / FPS, rows=rows))
    return out


def lights():
    """0 … 1 per lamp over the scene (how strong 1 is, and its colour, is the player's business)"""
    c = Curves("lights")
    c.key("back", (0.85, 0), (1.9, 0.4), (3.4, 0.6), (5.3, 0.7), (6.4, 0.65), (9.3, 0.75), (10.2, 1), (SECS, 1))
    c.key("rim", (0.85, 0), (1.6, 0.7), (3.2, 0.85), (5.3, 0.9), (6.6, 0.6), (SECS, 0.7))
    c.key("key", (LIGHT, 0), (LIGHT + 0.3, 0.3), (LIGHT + 0.95, 0.92), (7.6, 1), (SECS, 1))
    c.key("fill", (LIGHT + 0.2, 0), (6.9, 0.5), (9.3, 0.6), (10.3, 1), (SECS, 1))
    # the ground last
    c.key("wash", (7.6, 0), (9.25, 0.12), (10.5, 1), (SECS, 1))
    c.key("haze", (0.8, 0), (2.2, 1), (5.4, 1), (7.4, 0.55), (10.4, 0.45), (SECS, 0.45))
    c.build(); n = round(SECS * FPS) + 1
    return {k: [round(max(0, c.at(k, f / FPS)), 5) for f in range(n)] for k in c.fc}


JOY = {"proud": 9.42, "shy": 9.36, "bouncy": 9.3}     # the cut to the last picture: on the way up

if __name__ == "__main__":
    glb, out = sys.argv[1], sys.argv[2]
    opt = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else None
    os.makedirs(out, exist_ok=True)
    arm = stage(glb, None); rig = Rig(glb); heads = Heads(rig)
    data = dict(fps=FPS, secs=SECS, lights=lights(), acts={}, marks=dict(light=LIGHT, name=NAME))
    for n, f in ACTS.items():
        p, cue = f(rig)
        deep = {k: tuple(map(str, v)) for k, v in heads.worst(p).items() if not k.startswith("hair_1")}
        print(n, f"legs too short by {p.stretch * 1000:.1f} mm @{p.late:.2f}, hips sunk (most mm, when, median mm) {p.sunk}; arms in head or hat (cm, s): {deep}")
        steps = sorted([round(q.on, 3), q.side] for s, _ in SIDES for q in p.feet.by[s] if q.on > 0)
        data["acts"][n] = dict(**p.tracks(), cams=cameras(n, p, JOY[n]), steps=steps, joy=JOY[n], **cue)
        if opt("--clay") and n in opt("--clay").split(","):
            if not bpy.context.scene.camera: cam = clay({"body_0", "outfit_00", "hair_00", "scalp", "eyes_open", "brows_soft", "mouth_soft"})
            mine = "--cams" in sys.argv
            for t in [float(x) for x in (opt("--at") or "1.2,2.6,3.6,4.3,5.0,5.6,6.3,7.2,8.2,9.2,9.7,11.4").split(",")]:
                fr = round(t * FPS); p.pose(arm, fr); z = p.poses[fr][1]["hips"][2]
                if mine:
                    s = next(s for s in data["acts"][n]["cams"] if s["t"][0] <= t < s["t"][1]); r = s["rows"][fr - round(s["start"] * FPS)]
                    m = Quaternion((r[6], *r[3:6])).to_matrix().to_4x4(); m.translation = r[:3]; cam.matrix_world = C @ m; cam.data.lens = 10.125 / math.tan(math.radians(r[7] / 2))
                elif t < 5: aim(cam, (2.6, 0.6, z + 1.0), (0, 0.55, z), 62)
                else: aim(cam, (0.9, 0.75, 2.75), (0, 0.6, 0), 62)
                shoot(f"{out}/clay-{n}-{t:05.2f}.png", *((480, 270) if mine else (260, 300)))
    json.dump(data, open(f"{out}/winner.json", "w"))
    if "--blend" in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f"{out}/winner.blend"))
