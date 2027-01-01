"""
First and second come out of the dark side by side with their eyes shut, stop, hope; the lamp decides.
  win.proud, win.shy, win.bouncy       feels the light, opens the eyes, understands, is glad
  other.proud, other.shy, other.bouncy  breathes out, smiles, is glad with them
Up to the lamp `win.x` and `other.x` are the same performance (`hope`, checked below): nothing tells who has won.
Every act has its partner on the left hand (+x), the figure on the right of the picture plays it mirrored. Who stands where and who stops
first is up to live/film/reel.ts; whoever is early began EARLY seconds before the other.
"""
from scene import *

E, SECS = 10.6, 11.3                        # the scene; an act, which may have begun earlier
STOP, EARLY, LAMP = 3.7, 0.3, 6.0           # last foot down (second of the act), head start, the key opens (second of the scene)
T0 = LAMP + EARLY + 0.2                     # until here (second of the act) nobody knows anything
X = 0.42                                    # from the middle of the picture


def hope(c, kind):
    """plain slow steps, arms hanging, eyes shut; stands; a breath, the shoulders sink; something small shows how much they wish it"""
    n, dt, length, width, yaw, bow = dict(proud=(9, 0.55, 0.165, 0.08, 4, 12), shy=(10, 0.5, 0.14, 0.068, 1, 16), bouncy=(10, 0.48, 0.155, 0.078, 4, 10))[kind]
    ps = path("l" if kind == "shy" else "r", n, dt, length, width, yaw, STOP, heel=10, push=22)
    swing, elbow = dict(proud=(11, (9, 15)), shy=(6, (12, 16)), bouncy=(14, (10, 20)))[kind]
    walk(c, ps, STOP, swing=swing, elbow=elbow, sway=0.004, low=-0.01, bob=0.016 if kind == "bouncy" else 0.01, tip=1.3, twist=3, nod=1.3)
    stand(c, STOP, SECS, over=0.01, breath=3.1)
    c.keys["d.pitch"] = [(t, v + bow) for t, v in c.keys["d.pitch"]]
    for s, _ in SIDES: c.key(f"a.{s}.out", (0, 2), (STOP, 2), (4.3, 0))
    if kind == "proud":                      # a deep breath, lets it go; one hand closes, and lets go again
        keys(c, s_pitch=[(0, 2), (4.1, 2), (4.65, -2), (5.35, 5), (6.2, 5)], c_pitch=[(0, 2), (4.1, 2), (4.65, -6), (5.35, 6), (6.2, 6)], shrug=[(0, 0), (4.1, 0), (4.65, 1.1), (5.35, -0.5), (6.2, -0.5)])
        keys(c, d_pitch=[(4.25, 13), (4.7, 8), (5.4, 18), (6.2, 18)], d_roll=[(0, 0), (4.3, 0), (5.3, -3), (6.2, -3)], hy=[(4.7, 0.001), (5.4, -0.007), (6.2, -0.007)])
        keys(c, w_r_curl=[(0, 4), (4.5, 4), (4.85, 58), (5.45, 62), (5.9, 10), (6.2, 10)], w_r_bend=[(0, 0), (4.5, 0), (4.9, 14), (5.45, 14), (5.95, 2), (6.2, 2)], a_r_elbow=[(4.5, 16), (4.95, 24), (5.45, 24), (6.0, 15), (6.2, 15)], w_l_curl=[(0, 6), (6.2, 6)])
    elif kind == "shy":                      # shoulders up, head deep; the fingers of one hand, then of the other
        keys(c, s_pitch=[(0, 4), (4.1, 4), (4.5, 2), (5.2, 7), (6.2, 7)], c_pitch=[(0, 4), (4.1, 4), (4.5, -1), (5.2, 7), (6.2, 7)], shrug=[(0, 0.5), (4.1, 0.6), (4.5, 1.7), (5.25, 0.1), (6.2, 0.1)])
        keys(c, d_pitch=[(4.2, 17), (4.55, 14), (5.25, 22), (6.2, 22)], d_roll=[(0, 2), (4.2, 2), (5.1, 6), (6.2, 6)], hx=[(4.5, 0.0), (5.2, 0.008), (6.2, 0.008)], h_roll=[(4.5, 0), (5.2, 1.5), (6.2, 1.5)])
        keys(c, w_l_curl=[(0, 10), (4.0, 10), (4.3, 50), (4.65, 14), (5.5, 12), (6.2, 12)], w_r_curl=[(0, 10), (4.55, 10), (4.9, 56), (5.5, 52), (5.9, 14), (6.2, 14)], a_swing=[(4.2, 4), (5.2, 8), (6.2, 8)], a_elbow=[(4.2, 20), (5.2, 26), (6.2, 26)])
    else:                                    # cannot quite stand still: two small dips in the knees, both fists shut, short nods; then that stops too
        keys(c, s_pitch=[(0, 1), (4.1, 1), (4.6, 0), (5.3, 4), (6.2, 4)], c_pitch=[(0, 0), (4.1, 1), (4.6, -4), (5.35, 5), (6.2, 5)], shrug=[(0, 0), (4.1, 0.3), (4.6, 1.5), (5.3, -0.2), (6.2, -0.2)])
        keys(c, d_pitch=[(4.1, 11), (4.35, 15), (4.6, 10), (4.85, 15), (5.1, 11), (5.4, 15), (6.2, 15)], d_roll=[(0, -2), (4.2, -3), (5.0, -7), (6.2, -6)], hy=[(4.5, -0.004), (4.68, -0.016), (4.88, -0.003), (5.08, -0.016), (5.35, -0.004), (6.2, -0.004)])
        keys(c, w_curl=[(0, 4), (4.15, 4), (4.45, 62), (5.5, 62), (5.9, 18), (6.2, 18)], w_bend=[(0, 0), (4.2, 0), (4.5, 16), (5.5, 16), (5.95, 4), (6.2, 4)], a_elbow=[(4.15, 16), (4.5, 30), (5.5, 30), (6.0, 17), (6.2, 17)], a_out=[(4.2, 1), (4.55, 5), (5.5, 4), (6.0, 0), (6.2, 0)])
    return ps


def start(kind):
    """the curves up to T0, held there; what follows begins from these values"""
    pre = Curves(f"pre.{kind}"); ps = hope(pre, kind); c = Curves(kind); pre.build()
    for ch, ks in pre.keys.items():
        if ch in ("breath", "breath.t", "life"): c.key(ch, *ks)
        else: c.key(ch, *[k for k in ks if k[0] < T0 - 0.35], (T0 - 0.3, pre.at(ch, T0 - 0.3)), (T0, pre.at(ch, T0)))
    zero = ["d.yaw", "c.yaw", "c.roll", "s.roll", "h.yaw", "hx", "h.roll"] + [f"{k}.{s}{x}" for s, _ in SIDES for k, x in (("i", ""), ("f", ".ball"), ("w", ".side"), ("w", ".bend"), ("w", ".curl"), ("a", ".twist"))]
    for ch in zero:
        if ch not in c.keys: c.key(ch, (0, 0), (T0 - 0.3, 0), (T0, 0))
    for s, _ in SIDES: pole(c, s, SECS, 0.9, -0.55, -0.25)
    c.key("jump", (0, 0, "lin"), (T0, 0, "lin"))
    return c, ps


def win(kind):
    c, ps = start(kind); fast = []
    if kind == "proud":
        # warm on the lids: the chin comes up, a breath in, then the eyes; down at the light on the own chest; a nod, one fist pulled in
        up = 7.4
        keys(c, d_pitch=[(6.95, 9), (7.35, -6), (7.65, -8), (7.95, -2), (8.2, 11), (8.42, 10), (8.75, -8), (9.05, 2), (9.35, -9), (9.8, -2), (10.1, 4), (10.4, -4), (SECS, -6)], d_roll=[(7.0, 0), (7.6, 3), (8.3, -2), (8.9, -5), (9.7, 5), (SECS, 4)], d_yaw=[(7.1, 0), (7.6, -8), (8.2, 3), (8.8, -3), (9.3, 0), (9.72, 36), (10.25, 34), (10.75, 6), (SECS, 5)])
        keys(c, s_pitch=[(7.0, 3), (7.55, -3), (8.2, 3), (8.72, 1), (9.02, 7), (9.32, -4), (SECS, -2)], c_pitch=[(7.0, 1), (7.55, -8), (8.2, 3), (8.72, -3), (9.02, 8), (9.35, -9), (10, -6), (SECS, -6)], shrug=[(7.0, 0), (7.55, 1.2), (8.25, -0.2), (9.05, 0.6), (9.6, 0), (SECS, 0)])
        keys(c, hy=[(7.0, -0.004), (7.6, 0.002), (8.3, -0.005), (9.02, -0.024), (9.33, 0.001), (9.7, -0.004), (SECS, -0.004)], c_yaw=[(7.2, 0), (8.7, 0), (9.05, 6), (9.35, -9), (9.85, 9), (10.3, 9), (SECS, -2)], h_yaw=[(8.9, 0), (9.35, -4), (9.9, 4), (SECS, 0)], h_roll=[(8.3, 0), (9.4, -2.5), (SECS, -3)], hx=[(8.3, 0), (9.4, -0.016), (SECS, -0.018)])
        keys(c, i_r=[(8.3, 0), (8.72, 1), (SECS, 1)], w_r_curl=[(8.3, 10), (8.7, 58), (SECS, 56)], w_r_bend=[(8.3, 2), (8.8, 16), (SECS, 14)]); move(c, "r", (8.3, 0.2, -0.24, 0.09), (8.72, 0.21, -0.1, 0.18), (9.0, 0.235, 0.03, 0.185), (9.3, 0.225, -0.13, 0.13), (9.7, 0.225, -0.115, 0.14), (SECS, 0.22, -0.12, 0.14))
        keys(c, i_l=[(9.5, 0), (10.0, 1), (SECS, 1)], w_l_bend=[(9.5, 2), (10.0, 36), (SECS, 36)]); move(c, "l", (9.5, 0.22, -0.22, 0.08), (10.0, 0.21, -0.116, 0.055), (SECS, 0.205, -0.116, 0.055))
        face, blink = [(0, "hope"), (4.66, "wish"), (6.95, "feel"), (7.66, "see"), (8.24, "know"), (8.66, "cheer"), (9.66, "happy")], [7.62, 8.2, 8.62, 9.62, 10.5]
    elif kind == "shy":
        # the light is a small fright behind the lids; opens them with care; a hand to the chest: me? a look across; both hands to the mouth, up on the toes
        up = 7.45
        keys(c, d_pitch=[(6.84, 25), (7.15, 15), (7.5, 3), (7.8, -2), (8.1, 2), (8.42, 3), (8.8, 11), (9.15, 13), (9.5, -7), (9.95, 1), (10.4, 5), (SECS, 1)], d_yaw=[(6.7, 0), (6.95, -7), (7.3, -5), (7.62, 4), (7.92, -14), (8.08, -13), (8.38, 32), (8.56, 31), (8.88, 2), (9.5, 0), (9.95, 30), (10.5, 27), (SECS, 9)], d_roll=[(7.0, 2), (7.6, 0), (8.4, -5), (8.9, 6), (9.5, -5), (10.0, 8), (SECS, 8)])
        keys(c, shrug=[(6.84, 1.9), (7.3, 1.3), (7.9, 0.5), (8.3, 1.2), (9.0, 1.5), (9.9, 0.6), (SECS, 0.5)], s_pitch=[(6.84, 3), (7.4, 3), (7.9, 0), (8.5, 2), (9.1, 7), (9.48, -3), (10, 1), (SECS, 0)], c_pitch=[(6.84, 1), (7.4, 3), (7.9, -3), (8.5, 0), (9.1, 7), (9.48, -7), (10, -2), (SECS, -3)], c_yaw=[(7.8, 0), (8.05, -4), (8.42, 8), (8.9, 0), (9.6, 0), (10.0, 8), (SECS, 3)])
        keys(c, hz=[(6.6, 0), (6.9, -0.012), (7.5, -0.004), (8.3, 0), (SECS, 0)], hx=[(8.6, 0.006), (9.2, 0), (10.0, 0.01), (SECS, 0.012)], h_roll=[(8.6, 1), (9.2, 0), (10.1, 2), (SECS, 2.5)], f_ball=[(9.1, 0), (9.42, 33), (9.64, 29), (9.9, 0), (SECS, 0)], hy=[(7.0, -0.008), (8.8, -0.005), (9.14, -0.02), (9.44, 0.029), (9.64, 0.025), (9.94, -0.012), (10.25, -0.003), (SECS, -0.004)])
        keys(c, w_curl=[(8.0, 14), (SECS, 12)], w_bend=[(7.6, 2), (8.0, 18), (SECS, 18)], i_py=[(8.5, -0.35), (8.9, -0.8), (SECS, -0.7)])
        keys(c, i_r=[(7.5, 0), (7.95, 1), (SECS, 1)]); move(c, "r", (7.5, 0.18, -0.2, 0.12), (7.95, 0.06, -0.06, 0.18), (8.5, 0.05, -0.055, 0.182), (8.7, 0.135, 0.06, 0.28), (8.92, 0.17, 0.148, 0.264), (9.2, 0.165, 0.145, 0.262), (9.55, 0.08, 0.04, 0.225), (10.0, 0.04, -0.07, 0.185), (SECS, 0.04, -0.08, 0.182))
        keys(c, i_l=[(8.25, 0), (8.7, 1), (SECS, 1)]); move(c, "l", (8.25, 0.19, -0.18, 0.14), (8.75, 0.145, 0.05, 0.278), (8.98, 0.17, 0.146, 0.264), (9.22, 0.165, 0.143, 0.262), (9.6, 0.075, 0.03, 0.22), (10.05, 0.035, -0.09, 0.182), (SECS, 0.035, -0.1, 0.18))
        face, blink = [(0, "hope"), (4.52, "wish"), (6.84, "feel"), (7.36, "light"), (8.16, "ask"), (8.84, "glad"), (9.4, "joy")], [7.66, 8.12, 8.8, 9.36, 10.3]
    else:
        # the eyes are open before the head is up; stares; down at the own two hands in the light; then the floor is too low
        up = 7.15; a, b = 8.62, 8.98; fast = [(8.3, 10.0)]
        keys(c, d_pitch=[(6.85, 9), (7.2, -5), (7.55, -11), (7.8, -9), (8.08, 17), (8.3, 15), (8.52, 9), (8.74, -14), (9.0, -4), (9.14, 2), (9.45, -11), (9.72, -4), (10.1, -6), (10.5, 0), (SECS, -6)], d_yaw=[(6.9, 0), (7.5, 7), (7.9, 4), (8.3, 0), (9.2, 0), (9.6, 10), (9.95, 34), (10.5, 32), (SECS, 12)], d_roll=[(7.1, -3), (7.6, 7), (8.1, 0), (8.7, 0), (9.5, -5), (10.0, 6), (SECS, 7)])
        keys(c, s_pitch=[(6.9, 3), (7.45, -3), (7.8, -2), (8.1, 6), (8.3, 6), (8.5, 15), (8.72, -5), (8.92, -5), (9.14, 12), (9.45, -3), (SECS, -2)], c_pitch=[(6.9, 3), (7.45, -7), (7.8, -6), (8.1, 6), (8.3, 5), (8.5, 9), (8.74, -9), (9.14, 7), (9.5, -7), (SECS, -5)], shrug=[(6.9, 0.3), (7.4, 1.4), (7.8, 1.2), (8.2, 0.4), (SECS, 0.2)], c_yaw=[(9.3, 0), (9.95, 9), (10.5, 9), (SECS, 3)], h_yaw=[(9.3, 0), (10.0, 4), (SECS, 2)])
        keys(c, hy=[(7.0, -0.004), (7.5, 0.002), (8.1, -0.008), (8.3, -0.012), (8.5, -0.05), (8.66, 0.0), (8.96, -0.006), (9.13, -0.05), (9.36, 0.002), (9.56, -0.024), (9.76, 0.0), (10.0, -0.018), (10.25, -0.002), (SECS, -0.005)], hx=[(9.4, 0), (10.2, 0.014), (SECS, 0.014)], h_roll=[(9.4, 0), (10.2, 2.5), (SECS, 2.5)], f_ball=[(8.46, 0), (8.62, 32), (8.84, 28), (8.98, 6), (9.06, 0), (9.62, 0), (9.77, 15), (9.94, 0), (SECS, 0)])
        jump(c, a, b, 0.135, SECS, False); c.key("jump", (SECS, 0, "lin"))
        keys(c, i_l=[(7.65, 0), (8.05, 1), (SECS, 1)], i_r=[(7.65, 0), (8.05, 1), (SECS, 1)], w_curl=[(7.7, 10), (8.1, 0), (8.4, 10), (8.7, 56), (SECS, 50)], w_bend=[(7.7, 4), (8.1, -6), (8.5, 6), (SECS, 14)])
        for s, _ in SIDES:
            d = 0 if s == "r" else 0.06
            move(c, s, (7.65, 0.21, -0.2, 0.1), (8.06, 0.17, -0.13, 0.2), (8.3, 0.17, -0.13, 0.2), (8.5, 0.24, -0.15, 0.12), (8.8 + d, 0.345, 0.2 - d, 0.06), (9.0 + d, 0.335, 0.16 - d, 0.08), (9.18 + d, 0.31, 0.05, 0.14))
        move(c, "r", (9.5, 0.345, 0.21, 0.07), (9.74, 0.325, 0.12, 0.12), (9.98, 0.345, 0.205, 0.07), (10.3, 0.325, 0.13, 0.12), (10.6, 0.34, 0.19, 0.08), (SECS, 0.335, 0.18, 0.08))
        move(c, "l", (9.56, 0.33, 0.1, 0.1), (9.95, 0.27, -0.04, 0.16), (10.4, 0.28, -0.03, 0.15), (SECS, 0.27, -0.05, 0.15))
        face, blink = [(0, "hope"), (4.6, "wish"), (6.9, "feel"), (7.1, "fright"), (7.96, "know"), (8.5, "glad"), (8.62, "joy")], [7.92, 8.46, 9.3, 10.4]
    S.act(f"win.{kind}", c, ps, SECS, shut=[(0, up)], fast=fast, face=face, blink=blink, marks=dict(open=up))


def other(kind):
    c, ps = start(kind)
    if kind == "proud":
        # still dark here: looks up, across; lets all the air go; a nod with respect, claps
        up = 7.62
        keys(c, d_pitch=[(6.95, 16), (7.55, 7), (7.95, -2), (8.3, 2), (8.75, 11), (9.0, 8), (9.25, -1), (9.5, 9), (9.8, -3), (SECS, -3)], d_yaw=[(7.1, 0), (7.6, 6), (8.0, 37), (8.4, 36), (8.8, 16), (9.2, 35), (SECS, 33)], d_roll=[(7.5, -2), (8.1, 3), (8.8, -4), (9.3, 2), (9.9, 5), (SECS, 5)])
        keys(c, s_pitch=[(7.5, 4), (8.3, -1), (8.8, 7), (9.25, 1), (SECS, 0)], c_pitch=[(7.5, 3), (8.3, -5), (8.82, 8), (9.3, -1), (SECS, -3)], shrug=[(7.5, 0), (8.3, 1.2), (8.85, -0.8), (9.4, 0), (SECS, 0)], c_yaw=[(7.6, 0), (8.1, 9), (8.8, 5), (9.3, 13), (SECS, 13)], h_yaw=[(8.8, 0), (9.4, 5), (SECS, 5)], hy=[(7.8, -0.006), (8.3, 0.001), (8.85, -0.01), (9.4, -0.004), (SECS, -0.004)])
        keys(c, i_l=[(9.0, 0), (9.45, 1), (SECS, 1)], i_r=[(9.0, 0), (9.45, 1), (SECS, 1)], w_bend=[(9.0, 2), (9.45, 18), (SECS, 18)]); clap(c, 9.0, 9.5, 0.23)
        face, blink = [(0, "hope"), (4.66, "wish"), (7.5, "look"), (8.7, "out"), (9.14, "kind"), (9.9, "happy")], [8.02, 8.66, 9.1, 9.86, 10.6]
    elif kind == "shy":
        # a hand to the heart and a long breath: over; the head tips, a smile; both hands together under the chin
        up = 7.55
        keys(c, d_pitch=[(6.95, 21), (7.5, 11), (7.9, 2), (8.3, 5), (8.75, 13), (9.15, 3), (9.6, -2), (10.0, 4), (10.4, -2), (SECS, 0)], d_yaw=[(7.2, 0), (7.7, 12), (8.05, 33), (8.45, 31), (8.8, 12), (9.2, 33), (SECS, 31)], d_roll=[(7.5, 4), (8.1, -3), (8.8, 3), (9.3, -10), (10.2, -8), (SECS, -10)])
        keys(c, s_pitch=[(7.5, 6), (8.25, 1), (8.8, 7), (9.3, 2), (SECS, 1)], c_pitch=[(7.5, 6), (8.25, -4), (8.8, 7), (9.3, 0), (SECS, -1)], shrug=[(7.5, 0.6), (8.25, 1.7), (8.85, -0.4), (9.5, 0.9), (SECS, 0.9)], c_yaw=[(7.6, 0), (8.1, 7), (8.8, 2), (9.3, 10), (SECS, 10)], hy=[(8.2, -0.002), (8.8, -0.009), (9.4, -0.004), (9.62, -0.016), (9.84, 0.0), (10.06, -0.014), (10.3, -0.002), (SECS, -0.004)], h_roll=[(8.8, 1), (9.4, -2), (SECS, -2)], hx=[(8.8, 0.006), (9.4, -0.008), (SECS, -0.008)])
        keys(c, w_curl=[(8.0, 14), (SECS, 14)], w_bend=[(7.7, 2), (8.2, 16), (SECS, 20)])
        keys(c, i_r=[(7.75, 0), (8.25, 1), (SECS, 1)]); move(c, "r", (7.75, 0.19, -0.19, 0.12), (8.25, 0.045, -0.06, 0.18), (8.85, 0.045, -0.085, 0.178), (9.5, 0.035, -0.035, 0.19), (SECS, 0.035, -0.04, 0.19))
        keys(c, i_l=[(9.0, 0), (9.5, 1), (SECS, 1)]); move(c, "l", (9.0, 0.2, -0.19, 0.12), (9.5, 0.03, -0.055, 0.192), (SECS, 0.03, -0.06, 0.19))
        face, blink = [(0, "hope"), (4.52, "wish"), (7.45, "look"), (8.7, "out"), (9.1, "kind"), (9.66, "happy")], [8.0, 8.66, 9.06, 9.62, 10.5]
    else:
        # head back: oh! so close; blows the air out, laughs at themselves; shows the winner to everybody
        up = 7.5
        keys(c, d_pitch=[(6.95, 13), (7.45, 3), (7.75, -4), (8.05, -3), (8.45, -19), (8.7, -17), (9.05, 11), (9.35, 2), (9.7, -6), (10.1, -2), (SECS, -6)], d_yaw=[(7.2, 0), (7.5, 8), (7.8, 35), (8.1, 34), (8.45, 4), (8.9, 0), (9.35, 36), (9.9, 34), (10.3, 12), (10.7, 30), (SECS, 30)], d_roll=[(7.5, -4), (7.9, 3), (8.5, -6), (9.05, 5), (9.5, -3), (10.2, 7), (SECS, 6)])
        keys(c, s_pitch=[(7.5, 2), (8.45, -6), (9.05, 11), (9.45, 0), (SECS, -1)], c_pitch=[(7.5, 2), (8.45, -7), (9.05, 9), (9.45, -3), (SECS, -4)], shrug=[(7.6, 0), (8.35, 1.6), (9.0, -0.6), (9.6, 0.2), (SECS, 0.2)], c_yaw=[(7.6, 0), (7.95, 8), (8.5, 0), (9.0, 0), (9.5, 14), (SECS, 13)], h_yaw=[(9.0, 0), (9.6, 5), (SECS, 5)], hy=[(8.0, -0.004), (8.45, 0.002), (9.03, -0.03), (9.35, 0.0), (9.7, -0.016), (9.95, 0.0), (10.2, -0.014), (10.45, -0.002), (SECS, -0.004)])
        keys(c, a_swing=[(8.0, 3), (8.45, -10), (9.0, 16)], a_elbow=[(8.0, 18), (8.5, 14), (9.0, 30)], i_l=[(9.05, 0), (9.55, 1), (SECS, 1)], i_r=[(9.05, 0), (9.55, 1), (SECS, 1)], w_curl=[(8.6, 12), (9.5, 4), (SECS, 4)], w_bend=[(9.0, 2), (9.6, -4), (SECS, -4)])
        move(c, "l", (9.05, 0.2, -0.18, 0.14), (9.55, 0.285, -0.02, 0.17), (9.85, 0.29, -0.05, 0.16), (10.1, 0.29, -0.015, 0.165), (SECS, 0.288, -0.03, 0.16)); move(c, "r", (9.05, 0.2, -0.18, 0.14), (9.6, 0.09, -0.05, 0.2), (9.9, 0.1, -0.075, 0.2), (10.15, 0.1, -0.045, 0.2), (SECS, 0.1, -0.06, 0.2))
        face, blink = [(0, "hope"), (4.6, "wish"), (7.4, "look"), (8.3, "out"), (9.0, "kind"), (9.4, "happy")], [7.82, 8.26, 8.96, 9.36, 10.3]
    S.act(f"other.{kind}", c, ps, SECS, shut=[(0, up)], face=face, blink=blink, marks=dict(open=up))


def clap(c, t0, t1, beat):
    for s, b in SIDES:
        move(c, s, (t0, 0.2, -0.19, 0.13), (t1, 0.11, -0.05, 0.2)); t, i = t1 + beat, 0
        while t < SECS - 0.05: move(c, s, (t, 0.032 if i % 2 == 0 else 0.1, -0.045 + 0.008 * b, 0.203)); t += beat * 0.9; i += 1
        move(c, s, (SECS, 0.07, -0.045, 0.203))


S = Scene()
for k in ("proud", "shy", "bouncy"):
    win(k); other(k); a, b = S.perf[f"win.{k}"], S.perf[f"other.{k}"]; n = round((LAMP + EARLY) * FPS)
    off = max(np.abs(a.poses[f][0][x] - b.poses[f][0][x]).max() for f in range(n) for x in a.poses[f][0])
    print(f"{k}: until the lamp both acts differ by {off:.1e}"); assert off < 1e-5
# ---------- the lens stays on the axis between the two until it is told
for name, wins in (("duo.l", -1), ("duo.r", 1), ("duo.even", 0)):
    S.edit(name, E, [["p1", "win", -X if wins <= 0 else X, 0, 0, 0], ["p2", "win" if not wins else "other", X if wins <= 0 else -X, 0, 0, 0]], [
        dict(id="walk", t=(0, 3.62), mm=[(0, 40)], y=[(0, 0.5), (3.7, 0.58)], z=[(0, 3.6), (3.7, 4.2)], at=(0, 0.6, 0), shake=0.5),
        dict(id="hope", t=(3.62, 8.06), mm=[(0, 50)], y=[(3.6, 0.76), (8.1, 0.78)], z=[(3.6, 4.2), (6.0, 3.95), (8.1, 3.8)], at=(0, 0.75, 0), shake=0.4),
        dict(id="joy", t=(8.06, E), mm=[(0, 42)], x=[(8.0, wins * 0.3), (E, wins * 0.16)], y=[(8.0, 0.44), (E, 0.54)], z=[(8.0, 3.35), (E, 3.5)], at=(wins * 0.06, 0.67, 0), shake=0.8),
    ], dict(back=[(0, 0), (0.2, 0.1), (1.3, 0.75), (5.2, 0.7), (5.8, 0.5), (LAMP, 0.5), (LAMP + 0.4, 0.34), (7.5, 0.4), (8.6, 0.8), (E, 0.8)], rim=[(0, 0), (0.15, 0.1), (1.1, 0.95), (5.2, 0.9), (5.8, 0.7), (LAMP, 0.7), (LAMP + 0.4, 0.5), (7.5, 0.5), (8.6, 0.65), (E, 0.6)],
           key=[(0, 0), (1.4, 0), (3.4, 0.28), (5.1, 0.3), (5.7, 0), (LAMP, 0), (LAMP + 0.3, 1), (E, 1)], fill=[(0, 0), (1.6, 0.2), (3.6, 0.42), (5.2, 0.42), (5.8, 0.2), (LAMP, 0.2), (LAMP + 0.4, 0.06), (7.3, 0.1), (8.3, 0.85), (E, 1)], wash=[(0, 0), (7.6, 0.03), (8.8, 0.5), (E, 0.6)], haze=[(0, 0), (1, 1), (5, 0.8), (8.4, 0.5), (E, 0.5)],
           # it goes out, turns in the dark (where it turns to would tell), opens again: aimed past the winner, so that its edge falls between the two
           key_x=[(0, 0), (5.76, 0), (LAMP - 0.02, wins * (X + 0.42)), (7.4, wins * (X + 0.42)), (8.5, wins * 0.1), (E, 0)], back_x=[(0, 0), (E, 0)], wide=[(0, 1), (5.76, 1), (LAMP - 0.02, 0.75 if not wins else 0), (7.4, 0.75 if not wins else 0), (8.5, 1), (E, 1)]),
        # the lamp shines across the two onto the winner, its other end falls outside the picture, not behind the one who waits in the dark
        dict(early=EARLY, first=1.5, light=LAMP, name=7.7, joy=8.5, print=10.4, side=1, look=0, **(dict(turn=LAMP - 0.15) if wins < 0 else {})))
S.write("duo")
