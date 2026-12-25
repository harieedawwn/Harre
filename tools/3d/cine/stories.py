"""
The winner's scene when something out of the ordinary has happened (the plain one is winner.py):
  close     two in the dark side by side, a look, another look, both hold their breath; the lamp decides; hands together
  even      the same, and the lamp takes both
  comeback  running steps out of the dark from far behind, hands on the knees, then the head comes up: me?
  runaway   has been sitting there for a while, legs swinging; the other two arrive out of breath
"""
from scene import *


def duo(name, wins):
    """the figure on the left of the picture; its partner stands at x + 0.74, is the same act mirrored or the other one"""
    E = 9.0; c = Curves(name); ps = still(0.08, 4); D = 1 if wins else -1      # D: which side the partner is on (+x or −x)
    late = 0 if wins else 0.34
    keys(c, hy=[(0, -0.004), (4.2, -0.004), (4.7, 0.004), (5.5, 0.004)], hz=[(0, 0), (E, 0)], s_pitch=[(0, 2), (4.0, 2), (4.7, -2), (5.6, -2)], c_pitch=[(0, 1), (4.1, 0), (4.7, -5), (5.6, -5)], shrug=[(0, 0.1), (4.0, 0.2), (4.6, 1.1), (5.6, 1.2)])
    # looks across alone, is looked at alone, both at once: away!
    look = [(1.3, 0), (1.62, 40), (2.2, 42), (2.5, 2), (3.1, 0), (3.36, 44), (3.62, 44), (3.84, -16), (4.15, -14), (4.6, 0)] if wins else [(2.35, 0), (2.7, 40), (3.05, 41), (3.62, 43), (3.84, -18), (4.15, -14), (4.6, 0)]
    keys(c, d_yaw=[(0, 0)] + [(t, v * D) for t, v in look], c_yaw=[(0, 0)] + [(t + 0.06, v * D * 0.16) for t, v in look])
    keys(c, d_pitch=[(0, 7), (1.3, 6), (1.7, 1), (2.5, 6), (3.4, 1), (3.84, 5), (4.15, 3), (4.62, -13), (5.5, -14)], d_roll=[(0, 0), (1.62, -4 * D), (2.5, 0), (3.36, -4 * D), (3.9, 3 * D), (4.6, 0), (5.5, 0)])
    for s, a in SIDES:
        pole(c, s, E, 0.9, -0.55, -0.25); c.key(f"a.{s}.swing", (0, 2), (E, 2)); c.key(f"a.{s}.elbow", (0, 14), (4.1, 14), (4.6, 24), (5.4, 24), (6, 14), (E, 14)); c.key(f"w.{s}.bend", (0, 4), (4, 4), (4.6, 30), (5.4, 30), (5.8, 6), (E, 6))
    inner, outer = ("l", "r") if wins else ("r", "l"); ax = D * 0.37            # where the two hands meet, in the room of this figure
    if wins:
        # the lamp opens at 5.35: squints, sees it is only here, both fists, then the hand for the other
        keys(c, d_pitch=[(5.72, -8), (6.0, 4), (6.24, 8), (6.52, -13), (7.0, -4), (7.3, 0), (7.8, -4), (8.2, -9), (E, -5)], d_yaw=[(5.6, 0), (5.95, 12), (6.24, 0), (6.6, 0), (7.02, 38), (7.6, 36), (8.0, 8), (E, 4)], d_roll=[(6.24, 0), (6.6, -5), (7.1, 6), (8.0, -5), (E, -6)], shrug=[(5.95, 1.5), (6.4, 0.2), (E, 0.2)])
        keys(c, s_pitch=[(6.0, 1), (6.26, 13), (6.52, -6), (6.9, 0), (7.6, 0), (8.1, -3), (E, -2)], c_pitch=[(6.0, 0), (6.26, 7), (6.54, -9), (7.0, -1), (8.1, -7), (E, -5)], c_yaw=[(6.6, 0), (7.05, 13), (7.6, 12), (8.1, -2), (E, -2)], c_roll=[(6.9, 0), (7.4, 4), (8.1, 6), (E, 6)])
        keys(c, hy=[(6.0, -0.004), (6.26, -0.046), (6.44, 0), (6.76, -0.006), (6.92, -0.03), (7.2, -0.002), (7.8, -0.004), (7.98, -0.02), (8.2, 0), (E, -0.004)], hx=[(0, 0), (6.9, 0), (7.4, 0.03), (E, 0.035)], h_roll=[(0, 0), (6.9, 0), (7.4, -2), (E, -2)])
        for s, a in SIDES:
            d = 0.05 if s == outer else 0; c.key(f"i.{s}", (5.9, 0), (6.3, 1), (E, 1)); move(c, s, (5.9, 0.2, -0.24, 0.08), (6.24 + d, 0.22, -0.12, 0.16), (6.54 + d, 0.34, 0.19, 0.06), (6.86 + d, 0.31, 0.04, 0.14))
        jump(c, 6.4, 6.72, 0.11, E, True); keys(c, f_ball=[(0, 0), (6.24, 0), (6.4, 28), (6.6, 24), (6.74, 0), (E, 0)])
        c.key("g.l", (7.0, 0), (7.42, 1), (E, 1)); hold(c, "l", (7.0, 0.3, 0.6, 0.16), (7.42, ax, 0.66, 0.12), (7.62, ax, 0.64, 0.12), (8.05, ax, 0.69, 0.11), (E, ax, 0.685, 0.11))
        move(c, "r", (7.3, 0.21, -0.14, 0.12), (7.7, 0.2, -0.13, 0.14), (8.1, 0.325, 0.17, 0.07), (8.42, 0.3, 0.08, 0.13), (8.7, 0.325, 0.17, 0.07), (E, 0.32, 0.16, 0.08))
        face, blink = [(0, "walk"), (3.68, "fright"), (4.0, "light"), (5.62, "fright"), (6.2, "glad"), (6.5, "joy")], [0.9, 1.55, 2.44, 3.3, 3.96, 5.4, 5.58, 6.14, 6.46, 7.2, 8.3]
    else:
        # dark stays a moment longer here: a long breath out, shoulders down, a laugh, turns and gives the hand
        keys(c, d_pitch=[(5.78, 4), (6.14, 17), (6.5, 14), (6.84, 2), (7.3, -3), (7.8, 0), (8.2, -7), (E, -4)], d_yaw=[(5.6, 0), (6.4, 0), (6.8, -40), (7.6, -40), (8.05, -10), (E, -6)], d_roll=[(5.7, 0), (6.2, -7), (6.8, 5), (7.4, 0), (8.1, 6), (E, 6)], shrug=[(5.8, 1.5), (6.16, -0.5), (6.8, 0.2), (E, 0.2)])
        keys(c, s_pitch=[(5.8, -2), (6.2, 9), (6.55, 8), (6.95, 0), (8.1, -2), (E, -1)], c_pitch=[(5.8, -6), (6.2, 9), (6.55, 8), (7.0, -1), (8.1, -5), (E, -4)], c_yaw=[(6.4, 0), (6.9, -14), (7.6, -13), (8.1, 0), (E, 0)], c_roll=[(6.9, 0), (7.4, -4), (8.1, -6), (E, -6)])
        keys(c, hy=[(5.8, 0.002), (6.2, -0.014), (6.8, -0.004), (7.98, -0.02), (8.2, 0), (E, -0.004)], hx=[(0, 0), (6.9, 0), (7.4, -0.03), (E, -0.035)], h_roll=[(0, 0), (6.9, 0), (7.4, 2), (E, 2)])
        c.key("i.r", (6.85, 0), (7.3, 1), (E, 1)); move(c, "r", (6.85, 0.2, -0.22, 0.1), (7.3, 0.25, 0.05, 0.16), (E, 0.25, 0.1, 0.12)); c.key("g.r", (6.95, 0), (7.42, 1), (E, 1)); hold(c, "r", (6.95, -0.29, 0.56, 0.16), (7.42, ax, 0.66, 0.12), (7.62, ax, 0.64, 0.12), (8.05, ax, 0.69, 0.11), (E, ax, 0.685, 0.11))
        c.key("i.l", (7.7, 0), (8.15, 1), (E, 1)); move(c, "l", (7.7, 0.21, -0.22, 0.1), (8.15, 0.21, -0.115, 0.055), (E, 0.205, -0.115, 0.055)); c.key("w.l.bend", (7.7, 6), (8.2, 36), (E, 36))
        face, blink = [(0, "walk"), (3.68, "fright"), (4.0, "light"), (6.0, "worried"), (6.6, "smile"), (7.36, "laugh")], [1.2, 2.3, 3.0, 3.96, 4.9, 5.94, 6.54, 7.32, 8.5]
    alive(c, 0, E, 2.4, 1.2)
    S.act(name, c, ps, E, fast=[(6.2, 6.95), (6.96, 7.5)], face=face, blink=blink, marks=dict(clap=7.42))


def comeback(name="comeback"):
    """out of the dark at a run, brakes, hands on the knees, breath after breath; the head comes up into the light; me? from down there? and off the floor"""
    E, stop = 8.6, 2.75; c = Curves(name); ps = strides("l", 17, 0.21, 0.28, 0.07, stop, z=-0.06, stance=0.5)
    run(c, ps, swing=28, elbow=72, lean=10); swing_arms(c, 3.4)
    ps[-1].off = 99; ps[-1].push = 0; ps[-2].off = stop - 0.08; ps[-1].z = -0.02
    step(ps, "r", stop - 0.08, stop + 0.17, -0.1, 0.07, -8, push=30); step(ps, "l", stop + 0.2, stop + 0.4, 0.1, 0.03, 8)
    keys(c, hz=[(stop, -0.05), (3.0, 0.06), (3.35, 0.03), (3.8, 0.0), (4.9, 0.0), (5.4, 0.035), (E, 0.035)], hx=[(3.1, 0), (E, 0)], h_yaw=[(3.0, 0), (7.6, 0), (8.0, -5), (E, -5)], c_yaw=[(3.05, 0), (5.5, 0), (7.6, 0), (8.0, -7), (E, -6)], h_roll=[(3.0, 0), (7.6, 0), (8.1, 3), (E, 3)])
    keys(c, hy=[(stop + 0.05, -0.02), (3.05, -0.03), (3.4, -0.012), (3.75, -0.03), (4.9, -0.028), (5.4, -0.002), (6.5, -0.004), (6.86, -0.05), (7.04, 0.0), (7.42, -0.004), (7.6, -0.04), (7.9, 0), (E, -0.004)])
    keys(c, s_pitch=[(2.8, 4), (3.02, -9), (3.3, 6), (3.7, 32), (4.9, 30), (5.4, 0), (6.2, 1), (6.5, 2), (6.86, 15), (7.08, -6), (7.4, -3), (7.62, 9), (7.95, -3), (E, -2)], c_pitch=[(2.85, 2), (3.05, -6), (3.35, 4), (3.7, 15), (4.9, 13), (5.4, -3), (6.5, -2), (6.86, 9), (7.1, -9), (7.64, 5), (8.0, -8), (E, -6)])
    # chest pumps, slower and slower
    keys(c, d_pitch=[(2.95, 2), (3.3, 12), (3.7, 38), (4.5, 34), (4.9, 4), (5.12, -4), (5.4, -2), (5.72, 9), (5.95, 4), (6.3, -6), (6.5, -4), (6.86, 10), (7.1, -16), (7.62, 2), (8.0, -11), (E, -6)], d_yaw=[(0, 0), (4.6, 0), (5.0, -8), (5.4, 0), (5.72, 0), (6.05, 14), (6.3, 14), (6.7, 0), (E, 3)], d_roll=[(0, 0), (4.7, 0), (5.1, 8), (5.6, 0), (6.1, -8), (6.6, 0), (7.6, 0), (8.1, 7), (E, 6)])
    for s, a in SIDES:
        pole(c, s, E, 0.9, -0.55, -0.25); c.key(f"a.{s}.out", (0, 2), (stop, 3), (3.02, 34), (3.4, 12), (E, 4)); c.key(f"w.{s}.bend", (0, 4), (3.5, 4), (3.9, 24), (4.9, 24), (5.3, 6), (E, 6))
        hand(c, s, 3.35, 3.75, (3.35, 0.2, -0.2, 0.14), (3.8, 0.13, -0.2, 0.18), (4.9, 0.13, -0.2, 0.18), (5.3, 0.17, -0.17, 0.16))
    # a finger to the chest: me? both hands on the head: from down there?
    move(c, "r", (5.45, 0.15, -0.16, 0.16), (5.76, 0.05, -0.05, 0.18), (5.98, 0.05, -0.05, 0.18)); move(c, "l", (5.5, 0.19, -0.2, 0.12), (5.98, 0.2, -0.16, 0.14))
    for s, a in SIDES: move(c, s, (6.34, 0.28, 0.12, 0.19), (6.56, 0.26, 0.2, 0.15), (6.84, 0.29, -0.02, 0.17), (7.14 + (0.05 if s == "l" else 0), 0.35, 0.22, 0.05), (7.5, 0.32, 0.07, 0.13))
    move(c, "r", (7.86, 0.335, 0.2, 0.07), (8.2, 0.32, 0.12, 0.12), (E, 0.33, 0.18, 0.08)); move(c, "l", (8.0, 0.21, -0.115, 0.055), (E, 0.205, -0.115, 0.055)); c.key("w.l.bend", (7.5, 6), (8.0, 36))
    jump(c, 7.0, 7.38, 0.15, E, True); keys(c, f_ball=[(0, 0), (6.86, 0), (7.02, 34), (7.24, 28), (7.4, 0), (E, 0)])
    c.key("breath", (0, 0), (3.2, 0), (3.6, 4), (4.8, 3), (6, 1.2), (E, 1)); t = 3.2; k = 0.0; pts = [(0, 0, "lin"), (3.2, 0, "lin")]
    while t < E: t += 0.4 + 0.22 * max(0, t - 4); k += 1; pts.append((t, k, "lin"))
    c.key("breath.t", *pts); c.key("life", (0, 0), (3, 0), (4, 1), (E, 1))
    S.act(name, c, ps, E, lift=0.06, fast=[(0, 3.5), (6.7, 7.8)], face=[(0, "determined"), (3.1, "worried"), (4.86, "light"), (5.1, "surprised"), (5.9, "surprised"), (6.96, "joy")], blink=[1.4, 3.06, 3.9, 4.82, 5.06, 5.66, 6.4, 6.92, 7.9], marks=dict(stop=3.0, up=4.9))


def wait(name="wait"):
    """sits there with one leg over the other foot, counts the lamps; hears steps, looks, makes room; down from the crate, arms wide: where have you been?"""
    E, off, on = 10.2, 7.0, 7.28; c = Curves(name); up = 0.215     # the shoes hang before the front of the crate (z = 0.04)
    SIT = CRATE + 0.002 - 0.215                          # the seat rests on the top; thighs forward, knees over the edge
    ps = still(0.075, 5, z=(0.134, 0.134))
    for q in ps: q.off, q.push = off, 0
    for s, a in SIDES: ps.append(Plant(s, on, 99, a * 0.085, 0.36, a * 6, heel=0, push=0, roll=0))
    keys(c, f_pitch=[(0, 2), (off - 0.1, 2), (on, 0)], knees_up=[(0, 1.6), (off, 1.6), (on, 0)], f_y=[(0, up), (off - 0.08, up), (off, up - 0.01), (on - 0.02, 0.02), (on, 0), (E, 0)])
    keys(c, hy=[(0, SIT), (6.8, SIT), (6.94, SIT + 0.004), (7.08, SIT + 0.03), (7.3, -0.02), (7.42, -0.055), (7.7, 0.002), (8.3, -0.004), (8.6, -0.035), (8.9, 0), (E, -0.004)], hz=[(0, -0.03), (6.7, -0.03), (6.94, 0.0), (7.1, 0.16), (7.32, 0.33), (7.48, 0.355), (7.8, 0.345), (E, 0.345)], hx=[(0, 0), (7.7, 0), (8.2, 0.012), (E, 0.012)], h_pitch=[(0, -6), (6.7, -6), (6.98, 4), (7.33, 0), (E, 0)])
    keys(c, s_pitch=[(0, -8), (2.4, -8), (3.0, 4), (4.0, 2), (6.6, 0), (6.96, 14), (7.18, 2), (7.42, 16), (7.73, -3), (8.3, 0), (8.6, 8), (8.95, -4), (E, -2)], c_pitch=[(0, -3), (2.4, -3), (3.0, 3), (6.6, 0), (6.96, 8), (7.42, 8), (7.78, -6), (8.6, 4), (9.0, -8), (E, -6)])
    # up along the lamps, a sigh, to the left where the steps come from, from one to the other, to us
    keys(c, d_yaw=[(0, -18), (0.9, -16), (1.5, 16), (2.2, 18), (2.7, 2), (3.4, 0), (3.72, -58), (4.6, -56), (5.3, -46), (5.9, -60), (6.4, -58), (6.8, -10), (7.5, -30), (8.2, -36), (8.7, 0), (E, 2)], d_pitch=[(0, -20), (0.9, -20), (1.5, -23), (2.2, -20), (2.7, 8), (3.4, 4), (3.72, 0), (4.6, 2), (5.3, 5), (6.4, 0), (6.95, 10), (7.4, 11), (7.76, -5), (8.3, -2), (8.62, 5), (8.95, -12), (E, -6)], d_roll=[(0, 5), (1.5, -5), (2.6, 0), (3.7, 5), (4.6, 7), (5.6, 3), (6.6, 0), (7.8, 6), (8.6, 0), (9.1, -6), (E, -5)], c_yaw=[(0, -4), (1.5, 4), (2.7, 0), (3.8, -12), (6.4, -14), (6.9, 0), (7.8, -10), (8.6, 0), (9.0, -6), (E, -5)])
    for i in range(22): c.key("f.r.z", (0.1 + i * 0.29, (0.018 if i % 2 else -0.012) * (0.15 if 2.6 < i * 0.29 < 3.6 else 1))); c.key("f.l.z", (0.1 + i * 0.29, (-0.012 if i % 2 else 0.018) * (0.15 if 2.6 < i * 0.29 < 3.6 else 1)))
    c.key("f.r.z", (6.9, 0), (E, 0)); c.key("f.l.z", (6.9, 0), (E, 0))
    for s, a in SIDES:
        pole(c, s, E, 0.7, -0.2, -0.7); c.key(f"i.{s}", (0, 1), (E, 1)); hold(c, s, (0, a * 0.19, CRATE + 0.035, -0.17), (2.3, a * 0.19, CRATE + 0.035, -0.17), (6.7, a * 0.2, CRATE + 0.04, -0.06))
        c.key(f"g.{s}", *(((0, 1), (6.7, 1), (7.2, 0)) if s == "l" else ((0, 1), (1.5, 1), (2.9, 0), (3.32, 0), (4.35, 1), (6.7, 1), (7.2, 0))))
    # chin in the hand, till somebody comes; later a wave: over here
    move(c, "r", (1.7, 0.2, -0.2, 0.08), (2.85, 0.1, 0.06, 0.2), (3.32, 0.1, 0.06, 0.2), (4.2, 0.22, -0.18, 0.0))
    for s, a in SIDES:
        d = 0.05 if s == "l" else 0
        move(c, s, (6.7, 0.22, -0.2, 0.0), (7.16, 0.3, -0.04, 0.03), (7.44, 0.26, -0.15, 0.1), (7.86 + d, 0.33, -0.05, 0.12), (8.3 + d, 0.33, -0.06, 0.12), (8.62, 0.23, -0.1, 0.17))
    move(c, "r", (8.94, 0.34, 0.2, 0.06), (9.3, 0.32, 0.1, 0.12), (9.6, 0.335, 0.19, 0.07), (E, 0.33, 0.18, 0.08)); move(c, "l", (9.0, 0.205, -0.115, 0.055), (E, 0.205, -0.115, 0.055)); c.key("w.l.bend", (8.5, 6), (9.0, 36), (E, 36))
    jump(c, 0, 0.01, 0, E, True); alive(c, 0, E, 2.6, 1.1)
    # a second look at the lamps, legs still swinging, a longer breath
    for ch in c.keys: c.keys[ch] = L8(c.keys[ch])
    for i in range(8): c.key("f.r.z", (3.4 + i * 0.29, (0.018 if i % 2 else -0.012) * 0.6)); c.key("f.l.z", (3.4 + i * 0.29, (-0.012 if i % 2 else 0.018) * 0.6))
    c.key("d.yaw", (3.75, 20), (4.6, 22), (5.2, 4)); c.key("d.pitch", (3.8, -16), (4.6, -18), (5.2, 6)); c.key("d.roll", (4.2, -6), (5.2, 0)); c.key("s.pitch", (4.2, 1), (4.75, 9), (5.3, 3))
    for q in ps:
        if q.on > 3: q.on += D
        elif q.off < 90: q.off += D
    S.act(name, c, ps, E + D, fast=[(6.85 + D, 7.7 + D)], face=L8([(0, "light"), (1.5, "calm"), (3.8, "surprised"), (4.4, "glad"), (8.86, "joy")]), blink=[0.8, 1.44, 2.5, 3.7, 4.68] + [x + D for x in (3.66, 4.34, 5.6, 6.84, 8.0, 8.8)], marks=dict(off=off + D, hit=on + D))


def late(name, stop, first, second, dt=0.18):
    """comes running, bends over with the hands on the knees (`second`: or puts the head back, hands on the hips); up again, claps for the one who has been there all the time"""
    E = 6.4; c = Curves(name); n = math.ceil(stop / dt) + 3; ps = strides(first, n, dt, 0.28, 0.07, stop, z=-0.04, stance=0.5); T = stop
    run(c, ps, swing=22, elbow=64); swing_arms(c, T + 0.6); a = 1 if first == "l" else -1; other = "r" if first == "l" else "l"
    ps[-1].off = 99; ps[-1].push = 0; ps[-2].off = T - 0.07; step(ps, other, T - 0.07, T + 0.18, -a * 0.09, 0.08, -a * 6, push=30); step(ps, first, T + 0.2, T + 0.4, a * 0.09, 0.05, a * 6)
    keys(c, hz=[(T, -0.03), (T + 0.26, 0.1), (T + 0.5, 0.06), (E, 0.055)], hx=[(T + 0.3, 0), (E, 0)], hy=[(T + 0.05, -0.02), (T + 0.3, -0.032), (T + 0.7, -0.026), (T + 1.6, -0.024), (T + 2.1, 0), (E, -0.004)], h_yaw=[(T + 0.2, 0), (E, 0)], h_roll=[(T + 0.2, 0), (E, 0)])
    k = 0.15 if second else 1
    keys(c, s_pitch=[(T + 0.05, 4), (T + 0.25, -8), (T + 0.65, 30 * k), (T + 1.6, 28 * k), (T + 2.1, 0), (E, 0)], c_pitch=[(T + 0.07, 2), (T + 0.27, -6), (T + 0.65, 14 * k), (T + 1.6, 12 * k), (T + 2.1, -3), (E, -2)])
    # heading about 78°: the winner sits ahead, the audience is on the right hand
    keys(c, d_pitch=[(T + 0.15, 4), (T + 0.65, -14 if second else 30), (T + 1.3, -10 if second else 26), (T + 1.7, 0), (T + 2.6, -3), (E, -3)], d_yaw=[(0, 0), (T + 1.5, 0), (T + 2.0, -44), (T + 2.8, -42), (T + 3.3, -16), (E, -44)], d_roll=[(0, 0), (T + 0.4, 0), (T + 0.8, 6 if second else 0), (T + 2.0, -5), (E, 5)], c_yaw=[(T + 0.05, 0), (T + 1.5, 0), (T + 2.1, -20), (E, -22)])
    for s, b in SIDES:
        pole(c, s, E, 0.9, -0.55, -0.25); c.key(f"a.{s}.out", (0, 2), (T, 3), (T + 0.27, 34), (T + 0.6, 10), (E, 4)); c.key(f"w.{s}.bend", (0, 4), (T + 0.4, 4), (T + 0.8, 30), (T + 1.6, 30), (T + 2.1, 8), (E, 8))
        spot = (0.205, -0.12, 0.05) if second else (0.13, -0.2, 0.18); hand(c, s, T + 0.35, T + 0.8, (T + 0.35, 0.2, -0.2, 0.14), (T + 0.8, *spot), (T + 1.6, *spot), (T + 2.1, 0.12, -0.06, 0.2))
        t, i = T + 2.35, 0
        while t < E - 0.05: move(c, s, (t, 0.03 if i % 2 == 0 else 0.1, -0.03 + 0.008 * b, 0.205)); t += 0.17; i += 1
        c.key(f"i.{s}.x", (E, 0.06)); c.key(f"i.{s}.y", (E, -0.03)); c.key(f"i.{s}.z", (E, 0.205))
    c.key("breath", (0, 0), (T, 0), (T + 0.5, 4), (T + 1.6, 3), (T + 2.8, 1.2), (E, 1)); c.key("breath.t", (0, 0, "lin"), (T, 0, "lin"), (E, (E - T) / 0.62, "lin")); c.key("life", (0, 0), (T + 1, 1), (E, 1))
    S.act(name, c, ps, E, lift=0.06, fast=[(0, T + 0.7)], face=[(0, "determined"), (T + 0.3, "worried"), (T + 1.72, "surprised"), (T + 2.3, "smile" if second else "laugh")], blink=[0.5, T + 0.26, T + 1.1, T + 1.68, T + 2.26, T + 3.1], marks=dict(stop=T))


D = 2.3                                     # the waiting takes so much longer than it was first laid out: everything after 3.3 s comes later
L8 = lambda ks: [(k[0] + D if k[0] > 3.3 else k[0], *k[1:]) for k in ks]
L9 = lambda ks: [(k[0] if k[0] == 10.2 + D else L8([k])[0][0], *k[1:]) for k in ks]

S = Scene()
duo("close.a", True); duo("close.b", False); comeback(); wait(); late("late.a", 1.85, "l", False); late("late.b", 1.7, "r", True)
# ---------- close: x = ∓0.37 each; the hands meet in the middle
def pair(n, partner, both):
    E = 9.0
    S.edit(n, E, [["p1", "close.a", -0.37, 0, 0, 0], ["p2", partner, 0.37, 0, 0, 0]], [
        dict(id="two", t=(0, 3.24), mm=[(0, 44)], x=[(0, -0.35), (3.3, 0.1)], y=[(0, 0.66), (3.3, 0.7)], z=[(0, 3.9), (3.3, 3.6)], at=(0, 0.66, 0), shake=0.8),
        dict(id="eyes", t=(3.24, 5.36), mm=[(0, 66)], x=[(3.2, 0.1), (5.4, 0.0)], y=[(3.2, 0.86), (5.4, 0.84)], z=[(3.2, 3.7), (5.4, 3.3)], at=(0, 0.84, 0.05), shake=0.6),
        dict(id="joy", t=(5.36, E), mm=[(0, 38)], x=[(5.3, -0.16), (7.4, 0.06), (E, 0.04)], y=[(5.3, 0.5), (E, 0.56)], z=[(5.3, 3.5), (7.4, 3.3), (E, 3.15)], at=(0, 0.66, 0), shake=0.8),
    ], dict(back=[(0, 0), (0.4, 0), (1.2, 0.7), (E, 0.8)], rim=[(0, 0), (0.3, 0), (1.0, 0.95), (E, 0.6)], key=[(0, 0), (3.5, 0), (4.0, 0.4), (4.9, 0.3), (5.2, 0.05), (5.36, 0.05), (5.75, 1), (E, 1)], fill=[(0, 0), (1.2, 0.35), (3.4, 0.4), (4.3, 0.5), (5.2, 0.35), (6.2, 0.4), (7.2, 1), (E, 1)], wash=[(0, 0), (6.6, 0.05), (7.8, 0.6), (E, 0.6)], haze=[(0, 0), (1, 1), (5, 0.8), (7.4, 0.5), (E, 0.5)],
           key_x=[(0, 0.6), (3.7, 0.6), (4.3, -0.6), (4.9, 0.5), (5.3, 0.0 if both else -0.42), (6.6, 0.0 if both else -0.42), (7.4, 0), (E, 0)], back_x=[(0, 0), (E, 0)], wide=[(0, 0.35), (5.3, 0.8 if both else 0), (6.6, 0.8 if both else 0), (7.4, 1), (E, 1)]),
        dict(name=5.7, first=1.0, joy=6.4, print=8.75, side=1, look=0))
pair("close", "close.b", False); pair("even", "close.a", True)
# ---------- comeback
hip = S.hip("comeback"); E = 8.6
S.edit("comeback", E, [["p1", "comeback", 0, 0, 0, 0]], [
    dict(id="run", t=(0, 3.12), mm=[(0, 42)], x=[(0, -0.7), (3.1, -0.3)], y=[(0, 0.32), (3.1, 0.42)], z=[(0, 0.4), (0.9, 0.9), (2.0, 2.2), (2.8, 2.95), (3.2, 3.0)], at=lambda t: (0, 0.52, hip(t)[2]), side=[(0, -0.1), (3.1, -0.25)], shake=2.0),
    dict(id="knees", t=(3.12, 4.86), mm=[(0, 50)], x=[(3, -1.5), (4.9, -1.25)], y=[(3, 0.4), (4.9, 0.44)], z=[(3, 2.7), (4.9, 2.75)], at=(0, 0.6, 0.05), side=[(3, -0.34), (4.9, -0.34)], shake=0.9),
    dict(id="face", t=(4.86, 6.88), mm=[(0, 62)], x=[(4.8, -0.95), (6.9, -0.72)], y=[(4.8, 0.7), (6.9, 0.8)], z=[(4.8, 3.0), (6.9, 2.75)], at=(0, 0.83, 0.03), side=[(4.8, -0.27), (6.9, -0.28)], shake=0.7),
    dict(id="joy", t=(6.88, E), mm=[(0, 35)], x=[(6.8, -0.42), (E, -0.25)], y=[(6.8, 0.3), (E, 0.44)], z=[(6.8, 2.75), (E, 2.95)], at=(0, 0.7, 0), side=[(6.8, -0.5), (E, -0.5)], shake=0.9),
], dict(back=[(0, 0.25), (1.2, 0.7), (3, 0.8), (E, 1)], rim=[(0, 0.35), (1.2, 0.9), (4.8, 0.9), (E, 0.7)], key=[(0, 0), (4.5, 0), (4.8, 0.3), (5.3, 0.95), (E, 1)], fill=[(0, 0.1), (3.2, 0.3), (4.8, 0.35), (5.6, 0.6), (7.4, 1), (E, 1)], wash=[(0, 0), (6.4, 0), (7.6, 0.9), (E, 1)], haze=[(0, 0.7), (2, 1), (5, 0.6), (E, 0.45)], back_z=[(0, -0.5), (E, 0)]), dict(name=5.2, joy=6.95, print=8.5, side=-1, look=0))
# ---------- runaway: the crate on the right, the others come from the left, from outside the picture: they are not there before their second
E = 10.2 + D
S.edit("runaway", E, [["p1", "wait", 0.52, -0.34, 0, 0], ["p2", "late.a", -0.5, 0.02, 76, 3.64 + D], ["p3", "late.b", -1.1, -0.16, 80, 4.05 + D]], [
    dict(id="alone", t=(0, 3.62 + D), mm=[(0, 46)], x=L9([(0, -0.35), (3.7, 0.15)]), y=L9([(0, 0.5), (3.7, 0.6)]), z=L9([(0, 3.6), (3.7, 3.3)]), at=(0.52, 0.76, -0.25), side=L9([(0, 0.42), (3.7, 0.42)]), shake=0.8),
    dict(id="come", t=(3.62 + D, 8.62 + D), mm=[(0, 38)], x=L9([(3.6, 0.35), (8.7, -0.05)]), y=L9([(3.6, 0.55), (8.7, 0.6)]), z=L9([(3.6, 3.95), (8.7, 3.8)]), at=(-0.1, 0.62, -0.1), shake=1.0),
    dict(id="joy", t=(8.62 + D, E), mm=[(0, 40)], x=L9([(8.6, 0.5), (E, 0.4)]), y=L9([(8.6, 0.42), (E, 0.5)]), z=L9([(8.6, 3.35), (E, 3.2)]), at=(0.3, 0.68, 0), side=L9([(8.6, 0.2), (E, 0.2)]), shake=0.8),
], dict(back=L9([(0, 0), (0.6, 0.5), (E, 0.8)]), rim=L9([(0, 0), (0.6, 0.8), (E, 0.6)]), key=L9([(0, 0), (0.7, 0), (1.3, 0.9), (E, 1)]), fill=L9([(0, 0), (1.4, 0.35), (4, 0.6), (6, 0.9), (E, 1)]), wash=L9([(0, 0), (4, 0.05), (8, 0.35), (9.4, 0.9), (E, 0.9)]), haze=L9([(0, 0.3), (1, 0.9), (E, 0.45)]), key_x=L9([(0, 0.5), (3.6, 0.5), (5.0, -0.1), (E, 0)]), wide=L9([(0, 0), (3.6, 0), (5.0, 1), (E, 1)]), back_x=L9([(0, 0.4), (3.6, 0.4), (5, 0), (E, 0)])), dict(name=1.5, second=5.5 + D, third=6.1 + D, joy=8.8 + D, print=10.05 + D, side=1, look=0.52, crate=0.52, plain=1))
S.write("stories")
