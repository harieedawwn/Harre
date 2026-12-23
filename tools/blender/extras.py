"""Face accessories (9) and things on the back or in the hand (11)."""
import numpy as np
from kit import *
import body, face3d
from face3d import F, EX, EY
from outfits import TOP, P, star3, ribbon, flower3
from atlas import NAMES

R0 = lambda k: 'head'


def rim(shape, col, r=.0125, off=.034, bridge=True, n=18):
    """frames that follow the face, plus arms back to the ears"""
    m = 0; a = np.linspace(0, 2 * np.pi, n + 1)
    for s in (1, -1):
        x, y = shape(a); q = F(s * (EX + x), EY + y); q[:, 2] = q[:, 2].max() * .55 + q[:, 2] * .45 + off; m = m + tube(q, r, r, (0, 0, 1), 5, col, 'head', 2, (0, 0), 0, 180); o = q[np.argmax(q[:, 0] * s)]
        e = body.HEADS_SURF.at(s * 84, 1, .012); g = body.HEADS_SURF.at(s * 62, 0, .030); m += tube(spline([o, g, e], 6), r * .8, r * .8, (0, 1, 0), 4, col, 'head', 2, (1, 1), 0, 180)
    if bridge: i = np.max(shape(a)[0]); z = F(0, EY + .02)[2] + off + .010; m += tube([(-(EX - i) - .004, body.HEAD['y'] + EY + .016, z - .010), (0, body.HEAD['y'] + EY + .034, z), ((EX - i) + .004, body.HEAD['y'] + EY + .016, z - .010)], r * .9, r * .9, (0, 0, 1), 5, col, 'head', 2, (1, 1), 0, 180)
    return m


circ = lambda r: (lambda a: (np.cos(a) * r, np.sin(a) * r))
def sq(rx, ry, k=5): return lambda a: tuple(np.stack([np.cos(a) * rx, np.sin(a) * ry]) * (np.abs(np.cos(a)) ** k + np.abs(np.sin(a)) ** k) ** (-1 / k))
def heart(r): return lambda a: (r * 1.12 * np.sin(a) ** 3, r * (.90 * np.cos(a) - .36 * np.cos(2 * a) - .14 * np.cos(3 * a) - .06 * np.cos(4 * a)) + r * .12)
def lens(shape, col, off=.034, shine=True):
    m = 0; a = np.linspace(0, 2 * np.pi, 16, endpoint=False); x, y = shape(a)
    for s in (1, -1):
        q = F(s * (EX + x), EY + y); z = q[:, 2].max() * .55 + q[:, 2] * .45 + off; e = np.stack([s * (EX + x), body.HEAD['y'] + EY + y, z], 1); c = e.mean(0) + [0, 0, .016]; m = m + grid(np.stack([np.repeat(c[None], 16, 0) + (e - c) * k * [1, 1, k] for k in (1e-3, .55, 1)]), col, 'head', True, None, [0, 0, 1], 180)
        if shine: m += tube([c + [-.045, .030, .012], c + [-.010, .055, .012]], [.010, .010], .004, (0, 0, 1), 5, 'white')
    return m


def f_round(): return rim(circ(.112), '#5a3a2c')
def f_square(): return rim(sq(.118, .092), 'ink', .0155)
def f_sun(): return rim(sq(.124, .094, 3.4), 'ink', .013) + lens(sq(.120, .090, 3.4), '#3b3f5c')
def f_heart(): return rim(heart(.125), 'red', .0165)
def shell_face(rx, y0, y1, bulge, col, rimc=None, n=12, m=7, k=2.6, off=.012, rs=1):
    """a rounded shield standing off the face"""
    a = np.linspace(-1, 1, n + 1); yc, hy = (y0 + y1) / 2, (y1 - y0) / 2; t = np.linspace(-1, 1, m + 1); X = np.zeros((m + 1, n + 1)); Y = X.copy()
    for j, v in enumerate(np.sin(t * np.pi / 2)): w = rx * (1 - np.abs(v) ** k) ** (1 / k) + .012; X[j] = np.sin(a * np.pi / 2) * w; Y[j] = yc + v * hy
    r = np.clip(np.sqrt((X / rx) ** 2 + ((Y - yc) / hy) ** 2), 0, 1); q = F(X, Y, off + bulge * np.sqrt(np.clip(1 - r * r, 0, 1))); m_ = grid(q, col, 'head', out=[0, 0, 1], crease=180); ed = np.concatenate([q[0], q[1:, -1], q[-1, -2::-1], q[-2:0:-1, 0], q[:1, 0]]); ed = np.r_[ed[:-1][::rs], ed[-1:]]; return m_ + tube(ed, .012, .012, (0, 0, 1), 5 if rs == 1 else 4, rimc or col, 'head', 2, (0, 0), 0, 180)
def loops(y, col): return sum((tube(spline([F(s * .24, y + dy, .020), body.HEADS_SURF.at(s * 60, -14 + dy * 60, .016), body.HEADS_SURF.at(s * 84, -5 + dy * 40, .016)], 6), .006, .006, (0, 1, 0), 4, col, 'head') for s in (1, -1) for dy in (.05, -.05)), 0)
def f_mask():
    m = shell_face(.250, -.375, -.120, .058, '#a9d3ee', '#86bfe3') + loops(-.235, 'white')
    for y in (-.22, -.265): m += tube(F(np.linspace(-.17, .17, 7), y, .068), .005, .005, (0, 0, 1), 4, '#86bfe3', 'head')
    return m
def f_goggles():
    m = rim(sq(.150, .118, 3), 'orange', .024, .040, False); z = F(0, EY)[2] + .045; m += tube([(-.05, body.HEAD['y'] + EY, z), (.05, body.HEAD['y'] + EY, z)], .020, .030, (0, 1, 0), 6, 'orange', 'head')
    for s in (1, -1): m += tube(spline([F(s * .33, EY, .042), body.HEADS_SURF.at(s * 66, -3, .022), body.HEADS_SURF.at(s * 88, 2, .016)], 6), .010, .036, (0, 1, 0), 6, 'ink', 'head', 3)
    return m
def f_paper():
    """the smiling paper mask of Mid-Autumn night: one shell with its red rim, everything on it follows the same surface"""
    RX, RY, YC = .345, .262, -.105; h = lambda x, y: .058 + .066 * np.sqrt(np.clip(1 - (x / RX) ** 2 - ((y - YC) / RY) ** 2, 0, 1)); on = lambda x, y, d: F(x, y, h(x, y) + d); n = 18
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); X, Y = sq(RX, RY, 2.3)(a); ring = lambda k, d: F(X * k, YC + Y * k, h(X * k, Y * k + YC) + d); P_ = np.stack([ring(1e-3, 0), ring(.5, 0), ring(.80, 0), ring(.94, 0), ring(.955, .016), ring(1.05, .010), ring(1.06, -.022)])
    m = grid(P_, '#fff0d6', 'head', True, None, [0, 0, 1], 60, lambda j, i: 'red' if j > 2 else '#fff0d6'); q = np.linspace(0, np.pi, 5); w = lambda k: A([.004, .9 * k, k, .9 * k, .004]); arc = lambda x, y, k: tube(on(x, y, .004), w(k), w(k) * .6, (0, 0, 1), 3, 'ink', 'head', 2, (0, 0), 0, 180)
    for s in (1, -1): m += arc(s * np.linspace(.08, .235, 5), -.065 + .050 * np.sin(q), .018) + arc(s * np.linspace(.07, .235, 5), .030 + .030 * np.sin(q), .022)
    t = np.linspace(-1, 1, 7); return m + blob(on(0, -.140, -.034), (.044, .036, .034), 'orange', 'head', 1, 2, crease=180) + grid(np.stack([on(t * .135 * k, -.205 - .090 * v * np.sqrt(1 - t * t), .010) for v, k in ((0, 1), (.5, .99), (1, .96))]), 'crimson', 'head', out=[0, 0, 1], crease=180) + blob(on(0, .088, .002), (.022, .022, .010), 'red', 'head', 1, 2, crease=180)


def f_plaster():
    """a blue plaster with a white pad, wrapped onto the front of the cheek"""
    a = np.linspace(-1, 1, 9); b = np.linspace(-1, 1, 5)[:, None]; co, si = np.cos(.42), np.sin(.42)
    def on(rx, ry, p, h, flat): x = a * rx; y = b * ry * np.clip(1 - np.abs(a) ** p, .02, 1) ** (1 / p); return F(.275 + x * co - y * si, -.205 + x * si + y * co, h * np.clip(1 - np.maximum(np.abs(a), np.abs(b)) ** flat, 0, 1) - .002)
    return grid(on(.098, .042, 4, .016, 6), '#7cc4e8', 'head', out=[.5, 0, 1], crease=180) + grid(on(.036, .032, 8, .024, 8), 'white', 'head', out=[.5, 0, 1], crease=180)
def f_moustache(): return sum((tube(spline([F(0, -.180, .018), F(s * .055, -.188, .022), F(s * .115, -.180, .016), F(s * .150, -.145, .014)], 7), A([.020, .027, .029, .025, .018, .011, .004]), .014, (0, 0, 1), 6, 'HAIR#8d8488', 'head', 2, (1, 1), 0, 180) for s in (1, -1)), 0)


# ---- back
C3 = lambda p, r, col, k=3.4, n=3, w='chest', **q: blob(p, r, col, w, n, k, crease=q.pop('crease', 60), **q)
def strap(pts, w, col, off=.050, m=10): q = spline(A(pts), m); return tube(TOP.at(q[:, 0], q[:, 1], off), w, .012, TOP.normal(q[:, 0], q[:, 1]), 4, col, w_torso, 3.4, (0, 0))
def straps(col, w=.036, lo=.80):
    """flat bands over the shoulders and back under the arms, both ends hidden behind the load"""
    return sum((strap([(s * 156, 1.02), (s * 128, 1.155), (s * 82, 1.172), (s * 50, 1.10), (s * 38, .98), (s * 48, .87), (s * 82, lo), (s * 128, lo - .02), (s * 170, lo)], w, col) for s in (1, -1)), 0)
Z = -.285
def b_school(): return C3((0, .86, Z - .105), (.225, .255, .115), 'blue') + C3((0, .74, Z - .215), (.165, .110, .040), '#5f97e0') + C3((0, 1.02, Z - .115), (.215, .075, .118), '#2f62b8') + C3((0, .815, Z - .254), (.035, .020, .010), 'yellow', n=1) + tube([(-.05, 1.10, Z - .07), (-.03, 1.16, Z - .08), (.03, 1.16, Z - .08), (.05, 1.10, Z - .07)], .012, col='#2f62b8', w='chest', n=5) + C3((.235, .76, Z - .10), (.040, .105, .060), 'white', n=2) + straps('#2f62b8')
def b_mini(): return C3((0, .92, Z - .070), (.150, .155, .075), 'pink', 2.8) + C3((0, .86, Z - .145), (.095, .060, .020), '#f8c9d4', 2.8, 2) + sum((blob((s * .095, 1.075, Z - .060), (.050, .058, .030), 'pink', 'chest', 2, 2, crease=180) for s in (1, -1)), 0) + straps('#e58ca0', .032)
def b_tote():
    m = C3((-.345, .52, -.02), (.040, .150, .150), 'cream', 4, 2, 'hips') + flower3(A([-.388, .53, -.02]), (-1, 0, 0), .075, 'orange', w='hips'); return m + ribbon([(-88, .66), (-80, .84), (-50, 1.04), (0, 1.06), (40, 1.155), (100, 1.165), (150, 1.07), (200, .86), (262, .66)], .028, 'cream', .056, .010, 13, n=5)
def hand(m): return m.weigh(rigid('handslot.l'))
HX, HY_ = .883, 1.030
def b_lantern():
    """five-point star lantern of Mid-Autumn night on its stick, held in the left hand"""
    c = A([HX, HY_ - .02, .62]); m = tube([(HX, HY_, -.14), (HX, HY_, .20), c + [0, .05, -.10]], .014, col='wood', n=6, w='head'); a = np.radians(np.arange(10) * 36 + 90); q = np.where(np.arange(10) % 2 == 0, .27, .112); st = np.stack([np.cos(a) * q, np.sin(a) * q], 1)
    f = lambda z: np.stack([c[0] + st[:, 0], c[1] + st[:, 1], np.full(10, c[2] + z)], 1); m += grid(np.stack([np.repeat((c + [0, 0, .080])[None], 10, 0), f(0), np.repeat((c - [0, 0, .080])[None], 10, 0)]), 'red', 'head', True, None, np.stack([np.tile([0, 0, 1.], (10, 1)), f(0) - c, np.tile([0, 0, -1.], (10, 1))]), 20, colf=lambda j, i: ('red', '#f0615c')[i % 2]); t = np.linspace(0, 2 * np.pi, 21)
    m += tube(np.stack([c[0] + np.cos(t) * .285, c[1] + np.sin(t) * .285, c[2] + 0 * t], 1), .011, .011, (0, 0, 1), 5, 'yellow', 'head', 2, (0, 0))
    for i in range(5): b = np.radians(i * 72 + 90); m += blob(c + [np.cos(b) * .30, np.sin(b) * .30, 0], (.030, .030, .020), 'green', 'head', 1, 2)
    return hand(m)
def b_kite():
    c = A([.02, .98, Z - .06]); p = [(0, .42), (.30, .06), (0, -.40), (-.30, .06)]; m = 0; q = [A([x, y + c[1], c[2]]) for x, y in p]; o = c + [0, .06, -.045]
    for i, col in enumerate(('red', 'yellow', 'blue', 'green')): a, b = q[i], q[(i + 1) % 4]; m = m + grid(np.stack([[o, o], [a, b]]), col, 'chest', out=[0, 0, -1], crease=10) + grid(np.stack([[o + [0, 0, .012], o + [0, 0, .012]], [a + [0, 0, .008], b + [0, 0, .008]]]), col, 'chest', out=[0, 0, 1], crease=10) + tube([a, b], .011, col='wood', n=4, w='chest')
    t = spline([q[2], q[2] + [.05, -.12, -.04], q[2] + [-.03, -.24, -.08], q[2] + [.06, -.34, -.13]], 9); m += tube(t, .007, col='white', n=4, w='chest'); return m + sum((blob(t[i], (.050, .020, .014), c2, 'chest', 1, 3) for i, c2 in ((2, 'yellow'), (5, 'red'), (8, 'blue'))), 0) + straps('wood', .026)
def b_gui():
    f = rings([(.60, .150, .115), (.80, .185, .150), (1.06, .240, .195)], 2.6); f2 = Surf(lambda u, v: f.f(u, v) + [0, 0, Z - .165]); m = sheet(f2, 16, 5, lambda s, t: (s * 360, .60 + .46 * t), 0, .012, 'tan', 'brown', 'chest', close=True, lip=(0, 0, 1, 1), crease=60, colf=lambda j, i: ('tan', '#bb8a58')[(i // 1 + j) % 2])
    m += blob((0, 1.035, Z - .165), (.215, .05, .17), 'green', 'chest', 2, 2, crease=180)
    for x, z, c in ((-.09, -.04, 'orange'), (.08, .02, 'yellow'), (0, -.09, 'red'), (.02, .07, 'orange')): m += blob((x, 1.085, Z - .165 + z), .062, c, 'chest', 1, 2, crease=180)
    return m + straps('brown', .034)
def b_guitar():
    def g(p): k = .74 + .26 * np.cos((p[..., 1] - .18) * 4.6) * np.sign(1); return p * np.stack([np.where(p[..., 1] > .1, .78 * np.ones_like(k), 1.) * (1 - .20 * np.exp(-((p[..., 1] - .12) / .22) ** 2)), np.ones_like(k), np.ones_like(k)], -1)
    R = rotm(0, 0, -34); c = A([.02, .80, Z - .070]); at = lambda x, y, z=0: c + R @ A([x, y, z]); m = blob(c, (.205, .270, .052), '#d98a3d', 'chest', 3, 2.4, R, g, crease=60) + blob(at(0, .03, -.046), (.066, .066, .012), 'ink', 'chest', 2, 2, R) + blob(at(0, -.14, -.052), (.075, .018, .014), 'brown', 'chest', 1, 3, R)
    m += tube([at(0, .16, -.020), at(0, .56, -.020)], .034, .022, (0, 0, 1), 6, 'brown', 'chest', 3) + blob(at(0, .62, -.020), (.050, .080, .022), '#5f3a22', 'chest', 1, 3.4, R) + sum((blob(at(s * .062, .59 + .05 * i, -.02), .016, 'steel', 'chest', 1) for s in (1, -1) for i in (0, 1)), 0)
    for x in (-.014, 0, .014): m += tube([at(x, -.14, -.068), at(x, .56, -.046)], .0032, col='white', n=3, w='chest', caps=(0, 0))
    return m + strap([(158, 1.06), (122, 1.16), (76, 1.172), (40, 1.09), (8, .98), (-28, .87), (-66, .77), (-112, .70), (-160, .70)], .034, '#5f3a22', .052, 13)
def b_cape():
    f = Surf(lambda u, v: _cape(u, v)); W = w_skirt(.95, .20, .34, split=.3)
    def w(p): a = sstep(1.05, .55, p[:, 1])[:, None]; return rigid('chest')(p) * (1 - a) + W(p) * a
    m = sheet(f, 16, 6, lambda s, t: (s, 1 - t), 0, .020, 'red', 'gold', w, crease=180); return m + ribbon([(-70, 1.165), (-30, 1.13), (0, 1.10), (30, 1.13), (70, 1.165)], .022, 'red', .052, .014, 7) + star3(TOP.at(0, 1.09, .068), (0, .1, 1), .046, 'gold', 'chest')
def _cape(s, k):
    s, k = np.broadcast_arrays(A(s), A(k)); k = np.clip(k, 0, 1); d = 1 - k; a = np.radians(180 + (s - .5) * lerp(196, 150, d)); r = lerp(.225, .50, d ** .85) + .018 * d * np.cos(s * np.pi * 8); return np.stack([np.sin(a) * r, lerp(1.17, .16, d), np.cos(a) * r * .92 - .03], -1)
def b_ring():
    q = np.linspace(0, 2 * np.pi, 25); m = tube(np.stack([np.sin(q) * .420, 0 * q + .66, np.cos(q) * .390], 1), .100, .098, (0, 1, 0), 9, 'white', 'spine', 2, (0, 0), 0, 180, colf=lambda j, i: ('yellow', 'white')[(j // 3) % 2]); c = A([0, .74, .47]); m += tube(spline([c, c + [0, .10, .05], c + [0, .20, .0]], 5), .052, .052, (0, 0, 1), 7, 'yellow', 'spine') + blob(c + [0, .235, .02], (.082, .074, .078), 'yellow', 'spine', 2, crease=180) + blob(c + [0, .215, .105], (.036, .018, .040), 'orange', 'spine', 1, 2.4)
    return m + sum((blob(c + [s * .042, .255, .078], .013, 'ink', 'spine', 1) for s in (1, -1)), 0)
def b_tea():
    """held upright once the arm hangs down (the hand turns the cup about 60 degrees)"""
    c = A([0, 0, 0.]); f = Surf(lambda u, v: np.stack([np.sin(np.radians(u)) * (.070 + v * .11), -.10 + v, np.cos(np.radians(u)) * (.070 + v * .11)], -1)); m = sheet(f, 12, 3, lambda s, t: (s * 360, .26 * t), 0, .002, '#c9935f', None, 'head', close=True, lip=(0, 0, 0, 0), colf=lambda j, i: ('#6b463a', '#d9a878', '#ecd0ac')[j], crease=180)
    m += blob((0, .175, 0), (.108, .030, .108), 'white', 'head', 2, 2.6) + blob((0, -.10, 0), (.070, .008, .070), '#6b463a', 'head', 1) + tube([(.01, .12, 0), (.05, .36, .02)], .015, col='pink', n=5, w='head'); R = rotm(0, 0, 62); return hand(m.map(lambda p: p @ R.T + [HX - .03, HY_ + .04, .14]))
def b_wings():
    m = 0
    for s in (1, -1):
        for a, l, w in ((42, .60, .110), (14, .54, .105), (-16, .42, .090), (-46, .28, .070)): d = A([s * np.cos(np.radians(a)), np.sin(np.radians(a)), -.28]); b = A([s * .06, .98, Z - .01]); m = m + tube([b, b + d * l * .5, b + d * l], [w * .55, w, w * .55], .030, (0, 0, 1), 7, 'white', 'chest', 2.2, (1, 1), 0, 180)
    return m + straps('cream', .026)


FACE = [None, f_round, f_square, f_sun, f_heart, f_mask, f_goggles, f_paper, f_plaster, f_moustache]
BACK = [None, b_school, b_mini, b_tote, b_lantern, b_kite, b_gui, b_guitar, b_cape, b_ring, b_tea, b_wings]
