"""19 hats. All sit on one tilted plane (HAT_N . p = HAT_D): a hat hides `hair_XX_top` (the hair above that plane) and brings
its own smooth hair dome where the hair would be seen, so any hat fits any hairstyle. The frog hood hides all hair."""
import numpy as np
from kit import *
import body
from outfits import flower3, star3, P

from body import O, RT, HAT_N, HAT_D
def T(m): return m.map(lambda p: p @ RT.T + O).weigh(rigid('head'))
def L(keys, n=2.2): return rings(keys, n)
def shell(f, lo, hi, col, th=.02, n=24, m=5, off=0., rim=None, lip=(0, 0, 1, 0), u=(0, 360), **k):
    full = u[1] - u[0] >= 360; return sheet(f, n, m, lambda s, t: (u[0] + s * (u[1] - u[0]), lo + (hi - lo) * t), off, th, col, rim, 'head', close=full, lip=lip, crease=k.pop('crease', 180), **k)
SKULL = [(-.01, .545, .505), (.08, .525, .490), (.17, .475, .445), (.25, .385, .360), (.315, .25, .235), (.345, .11, .10), (.352, .004, .004)]
grow = lambda d, up=1., keys=SKULL: [(y * up, a + d, c + d) if a > .02 else (y * up + d * .6, a, c) for y, a, c in keys]
def hairdome(lo=.30, n=24):
    """what an open hat shows of the hair: n / 3 clumps flowing from the crown (it also clears the skull after the shift in make()).
    lo: where the clumps start to stand out, above whatever band the hat has"""
    f = L([(y + .050 * (y > .05), a, c) for y, a, c in SKULL]); ridge = np.tile([0., 1., .8], n // 3); return shell(f, -.040, .402, 'HAIR', lambda s, t: .034 * ridge[np.round(s * n).astype(int) % n] * sstep(lo, lo + .32, t) * sstep(1.02, .72, t), n, 5 if n > 18 else 4, lip=(0, 0, 0, 0), crease=70)
def ring(y, a, c, r, col, n=22, k=6, h=None): q = np.linspace(0, 2 * np.pi, n + 1); return tube(np.stack([np.sin(q) * a, 0 * q + y, np.cos(q) * c], 1), r, h or r, (0, 1, 0), k, col, 'head', 2.2, (0, 0), 0, 180)


def non_la():
    """leaf rows on bamboo hoops; the inside is the same cone, smaller, so the two never cross"""
    k = [(-.06, .86, .84), (.10, .64, .62), (.30, .345, .335), (.46, .10, .10), (.52, .004, .004)]; f = L(k, 2); g = L([(y - .045, a, c) for y, a, c in k], 2); T_ = np.array([0, .14, .30, .46, .64, .82, 1.]); hoop = ('#f3e1b6', '#e9d09c')
    return sheet(f, 20, T_, lambda s, t: (s * 360, -.06 + .58 * t), 0, 0, '#f3e1b6', None, 'head', close=True, lip=(0, 0, 0, 0), crease=180, colf=lambda j, i: hoop[j % 2]) + sheet(g, 20, 2, lambda s, t: (s * 360, -.100 + .56 * t), 0, 0, '#d9bd84', None, 'head', close=True, lip=(0, 0, 0, 0), crease=180) + ring(-.066, .858, .838, .018, '#c79d5c', 20, 4)
def khan_dong():
    """five soft folds, crossing over the forehead like the real turban"""
    def f(u, v):
        u, v = np.broadcast_arrays(A(u), A(v)); r = np.radians(u); fold = np.abs(np.sin(v * np.pi * 5)) ** .6; tip = np.exp(-(((u + 180) % 360 - 180) / 30) ** 2); w = .548 + .052 * fold * np.sqrt(np.clip(1.05 - (2 * v - 1) ** 8, 0, 1)); return np.stack([np.sin(r) * w, -.012 + .262 * v + .034 * tip * np.sin(v * np.pi * 2 + np.pi), np.cos(r) * (w - .035)], -1)
    S = Surf(f); T_ = np.array([0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1.]); return hairdome(.66) + sheet(S, 20, T_, lambda s, t: (s * 360, t), 0, .004, '#c92f3e', None, 'head', close=True, lip=(0, 0, 0, 1), crease=180, colf=lambda j, i: ('#c22f3c', '#d3404a')[(j // 2) % 2]) + flat_star((0, .125, .585), .052)
def flat_star(p, r, col='gold'): return star3(A(p), (0, .05, 1), r, col, 'head')
def helmet():
    f = L(grow(.035, 1.12)); m = shell(f, -.01, .41, 'red', .0, 26, 6, lip=(0, 0, 0, 0)) + ring(.0, .578, .538, .022, 'ink') + shell(L(grow(.040, 1.12)), .0, .41, 'white', .0, 3, 6, u=(-9, 9), lip=(0, 0, 0, 0))
    return m + shell(L([(-.03, .60, .78), (.05, .60, .57)]), -.02, .045, '#a92f34', .022, 12, 2, u=(-58, 58), lip=(1, 1, 1, 0)) + star_h(f, 62) + star_h(f, -62)
def star_h(f, u): return star3(f.at(u, .16, .004), f.normal(u, .16), .070, 'yellow', 'head', .012)
def bucket(col='olive', band_='#667240'):
    c = L([(-.02, .580, .545), (.14, .535, .500), (.29, .480, .450), (.345, .40, .375), (.36, .004, .004)]); b = Surf(lambda u, v: np.stack([np.sin(np.radians(u)) * (.575 + v * 1.0), .032 - v * .25 + .016 * np.cos(np.radians(A(u) * 6)) * v / .2, np.cos(np.radians(u)) * (.54 + v * 1.0)], -1))
    return shell(c, -.02, .36, col, .0, 24, 6, lip=(0, 0, 0, 0), crease=50) + sheet(b, 30, 2, lambda s, t: (s * 360, .19 * t), 0, .022, col, band_, 'head', close=True, lip=(0, 0, 0, 1)) + shell(c, .0, .055, band_, .010, 24, 1, lip=(0, 0, 0, 1))
def ran_wrap():
    f = L(grow(.018)); m = hairdome(.38) + shell(f, -.005, .125, P('ran'), .030, 24, 1, rim='white', lip=(0, 0, 1, 1), rep=(8, 1)); k = f.at(72, .06, .05)
    m += blob(k, (.060, .055, .055), 'ink', 'head', 2, 2.4, crease=180)
    for d in ((.14, .10, .02), (.15, -.02, .07)): m += tube([k, k + A(d) * .6, k + A(d) * 1.35], [.020, .046, .056], .014, (0, 0, 1), 6, 'white', 'head', 3)
    return m
def cap(col='blue', peak='white', back=False):
    f = L(grow(.030, 1.06)); s = -1 if back else 1; v = Surf(lambda u, v: np.stack([np.sin(np.radians(u)) * (.50 + v * .20), .036 - v * .17 + .030 * np.cos(np.radians(u * 2)) * (v / .3), s * (np.cos(np.radians(u)) * (.52 + v * 1.05))], -1))
    m = shell(f, -.012, .388, col, .0, 24, 6, lip=(0, 0, 0, 0)) + ring(-.004, .572, .534, .016, peak, 24, 5) + sheet(v, 12, 3, lambda a, t: ((a - .5) * 118, .30 * t), 0, .024, peak, None, 'head', lip=(1, 1, 0, 1), crease=180) + blob((0, .395, 0), (.034, .018, .034), peak, 'head', 2, crease=180)
    return m + (star3(f.at(0, .15, .004), f.normal(0, .15), .085, 'yellow', 'head') if not back else sheet(L(grow(.030, 1.06)), 8, 3, lambda s, t: ((s - .5) * 74 * np.sqrt(1.02 - t * t), .02 + .125 * t), .004, .012, 'HAIR', 'red', 'head', crease=180) + shell(L(grow(.034, 1.06)), .0, .035, peak, .026, 6, 1, u=(-38, 38), lip=(0, 0, 1, 1)))
def cap_back(): return cap('red', 'ink', True)
def beanie():
    f = L(grow(.035, 1.20)); m = shell(f, .06, .435, 'mint', .0, 24, 6, lip=(0, 0, 0, 0)) + sheet(f, 40, 1, lambda s, t: (s * 360, -.012 + .125 * t), .004, lambda s, t: .034 + .010 * (np.round(s * 40) % 2), '#7fc9a4', None, 'head', close=True, lip=(0, 0, 1, 1)); return m + blob((0, .47, 0), .095, 'cream', 'head', 3, crease=180)
def beret():
    f = Surf(lambda u, v: _beret(u, v)); return shell(f, 0, 1, '#b83245', 0, 24, 6, lip=(0, 0, 0, 0)) + ring(.004, .562, .524, .022, '#8f2335') + tube([(-.06, .37, 0), (-.06, .45, 0)], .014, .012, (0, 0, 1), 5, '#8f2335')
def _beret(u, v):
    u, v = np.broadcast_arrays(A(u), A(v)); k = curve([(0, .556, .0, .52), (.16, .66, .055, .62), (.36, .70, .14, .66), (.62, .54, .285, .51), (.85, .26, .355, .25), (1, .004, .375, .004)], np.clip(v, 0, 1).reshape(-1)).reshape(v.shape + (3,)); a = np.radians(u)
    return np.stack([np.sin(a) * k[..., 0] - .06 * v, k[..., 1] + .05 * np.sin(a) * sstep(0, .3, v), np.cos(a) * k[..., 2]], -1)
def brim(w, col, rim=None, curl=0., y=.0, n=28):
    b = Surf(lambda u, v: np.stack([np.sin(np.radians(u)) * (.56 + v), y + .026 - v * .10 + curl * (v / w) ** 2 * np.abs(np.sin(np.radians(u))) ** 2, np.cos(np.radians(u)) * (.525 + v * (1.0 if not curl else .8))], -1)); return sheet(b, n, 3, lambda s, t: (s * 360, w * t), 0, .024, col, rim, 'head', close=True, lip=(0, 0, 0, 1), crease=180)
def straw():
    f = L([(-.01, .572, .535), (.18, .540, .505), (.30, .46, .43), (.35, .30, .28), (.362, .004, .004)]); return shell(f, -.01, .362, '#f0cf84', 0, 24, 6, lip=(0, 0, 0, 0)) + brim(.26, '#f0cf84', '#d8ae5a') + shell(f, .012, .10, 'red', .010, 24, 1, lip=(0, 0, 1, 1)) + sum((flower3(f.at(u, .06, .022), f.normal(u, .06), r, c, w='head') for u, r, c in ((38, .075, 'white'), (52, .055, 'yellow'), (25, .050, 'pink'))), 0)
def headphones():
    a = np.linspace(-1, 1, 13) * 1.36; m = hairdome(-.1) + tube(np.stack([np.sin(a) * .625, .065 + np.cos(a) * .372, 0 * a], 1), .050, .026, np.stack([np.sin(a), np.cos(a), 0 * a], 1), 7, 'white', 'head', 3, (0, 0), 0, 180)
    return m + sum((blob((s * .600, .135, 0), (.055, .130, .125), 'ink', 'head', 3, 2.2, crease=180) + blob((s * .655, .135, 0), (.048, .115, .110), 'red', 'head', 3, 2.4, crease=180) + blob((s * .700, .135, 0), (.016, .055, .052), 'white', 'head', 2, 2.2, crease=180) for s in (1, -1)), 0)
def big_bow():
    m = hairdome() + ring(.07, .556, .516, .024, 'red', 24, 5, .030)
    for s in (1, -1): m += blob((s * .215, .465, .06), (.215, .150, .085), 'red', 'head', 3, 2.3, rotm(0, 0, s * 16), f=lambda p, s=s: p * np.stack([np.ones_like(p[..., 0]), .42 + .58 * sstep(-1, .5, p[..., 0] * s), .55 + .45 * sstep(-1, .3, p[..., 0] * s)], -1), crease=180) + tube([(s * .03, .43, .09), (s * .12, .35, .17), (s * .20, .315, .235)], [.03, .055, .070], .016, (0, 1, .5), 6, '#c93a42', 'head', 3)
    return m + blob((0, .452, .08), (.066, .074, .078), '#c93a42', 'head', 2, 2.5, crease=180)
def cowboy():
    f = Surf(lambda u, v: _cowboy(u, v)); return shell(f, 0, 1, '#a9693a', 0, 24, 6, lip=(0, 0, 0, 0)) + brim(.30, '#a9693a', '#7f4a26', .30) + shell(f, .03, .17, '#5f3a22', .012, 24, 1, lip=(0, 0, 1, 1)) + star3(f.at(0, .11, .014), f.normal(0, .11), .062, 'gold', 'head')
def _cowboy(u, v):
    u, v = np.broadcast_arrays(A(u), A(v)); k = curve([(0, .572, -.01, .535), (.5, .50, .26, .48), (.75, .43, .43, .44), (.90, .28, .475, .31), (1, .004, .44, .004)], np.clip(v, 0, 1).reshape(-1)).reshape(v.shape + (3,)); a = np.radians(u); return np.stack([np.sin(a) * k[..., 0], k[..., 1] - .03 * sstep(.6, 1, v) * np.cos(a) ** 2, np.cos(a) * k[..., 2]], -1)
def chef():
    m = shell(L([(-.01, .572, .535), (.34, .560, .525)]), -.01, .34, 'white', .0, 24, 1, lip=(0, 0, 0, 0)) + ring(.0, .572, .535, .016, 'cream', 24, 5)
    for i in range(7): a = i * 2 * np.pi / 7; m += blob((np.sin(a) * .37, .385 + .02 * (i % 2), np.cos(a) * .35), (.275, .200, .265), '#fffdf7', 'head', 2, 2, crease=180)
    return m + blob((0, .50, 0), (.33, .17, .32), '#fffdf7', 'head', 3, 2, crease=180)
def party():
    f = L([(.30, .235, .225), (.86, .004, .004)], 2); m = hairdome(-.1); r = np.random.RandomState(3); R = rotm(0, 0, -9); c = shell(f, .30, .86, 'yellow', 0, 16, 4, lip=(0, 0, 0, 0)) + ring(.305, .235, .225, .026, 'pink', 16, 5) + blob((0, .875, 0), .065, 'pink', 'head', 2, crease=180)
    for i in range(9): u, y = i * 137.5, .38 + .37 * ((i * .37) % 1); c += blob(f.at(u, y, .002), (.026, .026, .026), ('red', 'blue', 'green')[i % 3], 'head', 1, 2, crease=180)
    return m + c.map(lambda p: p @ R.T)
def lion():
    f = L(grow(.045, 1.18)); m = shell(f, .0, .43, 'red', 0, 24, 6, lip=(0, 0, 0, 0)); fur = 0
    for i in range(18): a = i * 2 * np.pi / 18; fur = fur + blob((np.sin(a) * .60, .030, np.cos(a) * .565), (.092, .062, .080), 'white', 'head', 1, 2, crease=180)
    m += fur + blob((0, .455, .06), (.060, .14, .060), 'gold', 'head', 2, 2, crease=180) + ring(.36, .10, .16, .030, 'white', 10, 5)
    for s in (1, -1):
        e = f.at(s * 28, .205, .015); n = f.normal(s * 28, .205); m += blob(e, (.115, .105, .070), 'white', 'head', 2, 2, crease=180) + blob(e + n * .045 + [0, -.008, .012], (.060, .066, .050), 'ink', 'head', 2, 2, crease=180) + blob(e + n * .088 + [s * .012, .024, .010], .018, 'white', 'head', 1, 2, crease=180)
        m += tube([e + [-s * .10, .10, .02], e + [0, .155, .02], e + [s * .13, .13, -.03]], [.030, .048, .022], .034, (0, 0, 1), 6, 'yellow', 'head', 2) + blob((s * .50, .33, -.10), (.075, .115, .045), 'yellow', 'head', 2, 2.2, rotm(0, 0, -s * 38), crease=180) + blob((s * .512, .335, -.066), (.040, .070, .025), 'green', 'head', 2, 2.2, rotm(0, 0, -s * 38), crease=180)
    return m + blob((0, .105, .600), (.095, .058, .060), 'green', 'head', 2, 2.2, crease=180) + sum((blob((s * .105, .095, .585), (.042, .040, .042), 'yellow', 'head', 1, 2, crease=180) for s in (1, -1)), 0)
def frog():
    """a hood: covers the whole head, opens round the face, hides all hair and brings a little fringe of its own"""
    def f(u, v):
        u, v = np.broadcast_arrays(A(u), A(v)); a, t = np.radians(u), np.radians(v); return body.head_point(norm(np.stack([np.sin(a) * np.sin(t), np.cos(a) * np.sin(t) + .0, np.cos(t)], -1)))
    H = Surf(f, .4); edge = lambda s: 61 + 5 * np.cos(np.radians(s * 360 * 2)) - 9 * np.cos(np.radians(s * 360)); m = sheet(H, 26, 6, lambda s, t: (s * 360, edge(s) + (179.5 - edge(s)) * t), .055, .035, 'green', '#8fd18a', 'head', close=True, lip=(0, 0, 1, 0), crease=180)
    m += sheet(H, 18, 2, lambda s, t: ((s - .5) * 250, 44 + 22 * t + 5 * np.abs(np.sin(s * np.pi * 5))), .006, .040, 'HAIR', None, 'head', lip=(1, 1, 1, 0), crease=180); y = body.HEAD['y']
    for s in (1, -1): m += blob((s * .235, y + .435, .10), (.135, .130, .125), 'green', 'head', 3, 2, crease=180) + blob((s * .240, y + .455, .190), (.088, .090, .060), 'white', 'head', 2, 2, crease=180) + blob((s * .235, y + .455, .238), (.046, .054, .026), 'ink', 'head', 2, 2, crease=180) + blob((s * .222, y + .478, .262), .015, 'white', 'head', 1, 2, crease=180)
    return m
def crown():
    n = 28; f = L([(.0, .560, .522), (.30, .625, .585)], 2); hi = lambda s: .115 + .135 * np.abs(((s * 7) % 1) * 2 - 1); m = hairdome() + sheet(f, n, 2, lambda s, t: (s * 360, .0 + hi(s) * t), 0, .026, 'gold', None, 'head', close=True, lip=(0, 0, 1, 1), crease=50) + ring(.012, .582, .544, .026, '#d99f2f', 24, 5)
    for i in range(7): u = i * 360 / 7; m += blob(f.at(u, .262, .013), .030, ('red', 'blue')[i % 2], 'head', 1, 2, crease=180) + blob(f.at(u + 25.7, .075, .028), (.026, .032, .020), ('blue', 'red')[i % 2], 'head', 1, 2, crease=180)
    return m
def garland():
    f = L(SKULL); m = hairdome(.30, 18) + ring(.066, .560, .520, .026, 'green', 14, 3); c = ('pink', 'white', 'yellow', 'red', 'white')
    for i in range(7): u = i * 360 / 7; q = f.at(u, .074, .036); m += flower3(q, norm(f.normal(u, .062) + [0, .25, 0]), .092 if i % 2 else .072, c[i % 5], 'orange' if c[i % 5] != 'red' else 'yellow', 'head', 10)
    return m


HATS = [None, non_la, khan_dong, helmet, bucket, ran_wrap, cap, cap_back, beanie, beret, straw, headphones, big_bow, cowboy, chef, party, lion, frog, crown, garland]
BRIMS, CUT = (non_la, bucket, cap, cap_back, straw, cowboy), .047      # hair is cut CUT below the plane, so it ends under every brim
def under(): return shell(L([(-.055, .548, .508), (.02, .540, .500)]), -.055, .02, 'HAIR', 0, 18, 1, lip=(0, 0, 0, 0))      # the hair seen in a brim's shade


def make(i):
    f = HATS[i]
    if f is frog: return f().weigh(rigid('head'))
    return T(f() + under() if f in BRIMS else f().map(lambda p: p - [0, .035, 0]))

def hides(i): return 'all' if HATS[i] is frog else 'top'
def split(hair_):
    """(below, above) the hat line"""
    return hair_.clip(HAT_N, HAT_D - CUT)
