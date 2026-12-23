"""36 outfits built from about ten garment bases. Every outfit carries the bare skin it shows (hands, forearms, shins, neck),
so nothing is hidden under cloth and nothing can poke through it."""
import numpy as np
from kit import *
import body, prints
from body import TORSO, LEGX, neck, hands, arm_skin, leg_skin, chest_skin

TOP = rings([(.30, .285, .255), (.42, .285, .250), (.52, .280, .244), (.64, .264, .230), (.84, .248, .210), (.98, .248, .200), (1.07, .240, .188), (1.13, .206, .172), (1.18, .156, .150), (1.225, .122, .128), (1.32, .116, .120)])
N = 20
P = lambda k: (k,)       # a print from prints.py
LIFT = .028              # thickness of a normal garment


# ---- bodies
def top(lo=.52, col='white', th=LIFT, hi=1.165, off=0., rim=None, n=N, m=6, rep=(1, 1), **k): return sheet(TOP, n, m, lambda s, t: (s * 360, lo + (hi - lo) * t), off, th, col, rim, w_torso, close=True, lip=(0, 0, 1, 1), rep=rep, **k)


def jacket(col, lo=.50, gap=16, off=.030, th=.030, rim=None, hi=1.17, m=6, taper=0., rep=(1, 1), w=w_torso, **k):
    """open at the front by `gap` degrees each side (taper opens it further at the hem)"""
    g = lambda t: gap + taper * (1 - t); return sheet(TOP, 18, m, lambda s, t: (g(t) + s * (360 - 2 * g(t)), lo + (hi - lo) * t), off, th, col, rim, w, rep=rep, **k)


def front(col, half=30, lo=.52, hi=1.165, off=0., th=LIFT, rep=(1, 1), m=4): return sheet(TOP, 4, m, lambda s, t: ((s - .5) * 2 * half, lo + (hi - lo) * t), off, th, col, None, w_torso, lip=(0, 0, 1, 1), rep=rep)


def decal(col, u=0, y=.86, w=22, h=.20, off=LIFT, th=.006, n=4, bg=None): return sheet(TOP, n, 3, lambda s, t: (u + (s - .5) * w * 2, y + (t - .5) * h), off, th, col, bg, w_torso, tuv=lambda s, t: (s, 1 - t), lip=(1, 1, 1, 1))


def band(y, h, col, off=LIFT, th=.018, n=N, w=w_torso, rep=(1, 1), sf=None): return sheet(sf or TOP, n, 1, lambda s, t: (s * 360, y + (t - .5) * h), off, th, col, None if isinstance(col, str) else 'ink', w, close=True, lip=(0, 0, 1, 1), rep=rep)


def ribbon(pts, wd, col, off=LIFT, th=.012, m=7, w=w_torso, k=3.4, sf=None, n=6):
    """a flat strip laid on the torso through (azimuth, height) points; wd half width (scalar or list)"""
    q = spline(A(pts), m); s = sf or TOP; p = s.at(q[:, 0], q[:, 1], off); return tube(p, np.interp(np.linspace(0, 1, m), np.linspace(0, 1, np.size(wd)), np.atleast_1d(wd)), th, s.normal(q[:, 0], q[:, 1]), n, col, w, k, (1, 1))


def pocket(u, y, w=.062, h=.07, col='white', off=LIFT, flap=None, y0=None):
    p = TOP.at(u, y, off); n = TOP.normal(u, y); R = np.stack([norm(np.cross([0, 1, 0], n)), np.cross(n, norm(np.cross([0, 1, 0], n))), n], 1); m = blob(p, (w, h, .016), col, w_torso, 1, 4, R, crease=50, skip=(1,))
    if flap: m += blob(p + R @ A([0, h * .72, .008]), (w * 1.10, h * .34, .016), flap, w_torso, 1, 4, R, crease=50, skip=(1,))
    return m


def buttons(ys, col='navy', off=LIFT + .012, r=.019, u=0.): return sum((blob(TOP.at(u, y, off), (r, r, .012), col, w_torso, 1, 2, crease=180, skip=(1,)) for y in ys), 0)


def zip_(lo, hi, col='steel', off=LIFT + .004): return ribbon([(0, lo), (0, hi)], .010, col, off, .010, 3) + blob(TOP.at(0, hi - .02, off + .014), (.013, .024, .008), col, w_torso, 1, 3)


# ---- necks
def collar(col='white', h=.075, gap=15, flare=.55, th=.022, y=1.205, r=.140, n=14):
    """folded shirt collar with two points"""
    f = Surf(lambda u, v: np.stack([np.sin(np.radians(u)) * (r + .002 + v * flare), y - v * (1 + .55 * np.exp(-(((A(u) + 180) % 360 - 180) / 44) ** 2)), np.cos(np.radians(u)) * (r + .010 + v * flare)], -1)); return sheet(f, n, 1, lambda s, t: (gap + s * (360 - 2 * gap), t * h), 0, th, col, None, w_torso, tuck=.012)


def stand(col, h=.05, gap=7, r=.146, y=1.155, th=.022): return sheet(Surf(lambda u, v: np.stack([np.sin(np.radians(u)) * r, np.broadcast_to(v, np.shape(u)) * 1., np.cos(np.radians(u)) * (r + .004)], -1)), 14, 1, lambda s, t: (gap + s * (360 - 2 * gap), y + t * h), 0, th, col, None, w_torso, tuck=.012)


def hood(col, inner=None, r=.075):
    """hood lying on the back: a roll round the neck that widens into a soft flat pouch"""
    a = np.linspace(-126, 126, 10); q = np.abs(a) / 126; p = np.stack([np.sin(np.radians(a + 180)) * (.185 + .03 * (1 - q)), 1.165 + .015 * np.cos(np.radians(a)), np.cos(np.radians(a + 180)) * (.175 + .05 * (1 - q))], 1); k = 1 - .52 * q ** 1.5
    m = tube(p, r * k, r * 1.1 * k, (0, 1, 0), 7, col, 'chest', 2, (1, 1), 0, 180); return m + blob((0, 1.020, -.258), (.215, .195, .085), inner or col, 'chest', 2, 2.3, rotm(-8, 0, 0), lambda p: p * np.stack([1 - .35 * sstep(.1, -1, p[..., 1]), np.ones_like(p[..., 1]), np.ones_like(p[..., 1])], -1), crease=180)


def cross_collar(col, w=.034, off=LIFT, lo=.70, right_over=True, back=True, u0=18):
    """kimono/hanbok neck: two bands crossing on the chest"""
    s = 1 if right_over else -1; m = ribbon([(-s * 82, 1.175), (-s * 48, 1.135), (-s * 14, 1.0), (s * 22, .86), (s * 44, lo)], w, col, off + .006, .014, 8) + ribbon([(s * 82, 1.175), (s * 48, 1.135), (s * 14, 1.0), (s * 1, .945)], w, col, off, .014, 6)
    return m + (ribbon([(82, 1.175), (130, 1.17), (180, 1.165), (230, 1.17), (278, 1.175)], w, col, off, .014, 7) if back else 0)


def vneck_skin(depth=.99, u=24):
    """a wedge of bare chest showing in an open neck"""
    return sheet(TOP, 4, 4, lambda s, t: ((s - .5) * 2 * u * (t * .92 + .08), depth + (1.17 - depth) * t), LIFT, .003, 'SKIN', None, w_torso, lip=(0, 0, 0, 0), crease=180)


# ---- arms
def sleeve(x1=.45, col='white', r0=.122, r1=.128, cuff=None, cw=.05, n=9, puff=0., stripe=None, k=3, rep=(1, 1)):
    xs = np.r_[.12, .20, np.linspace(.28, x1, max(2, int((x1 - .28) / .11) + 2))]; t = np.linspace(0, 1, len(xs)); r = r0 + (r1 - r0) * t ** 1.3 + puff * np.sin(np.pi * t ** 1.3); r[0] = .09; r[1] = min(r0, .114)
    c = np.stack([xs, np.full_like(xs, 1.107), 0 * xs], 1); q = np.vstack([c, c[-1:] + [.012, 0, 0], c[-1:] + [-.03, 0, 0]]); f = (lambda j, i: stripe if i in (1, 2) else col) if stripe else None
    m = tube(q, np.r_[r, r[-1] * .92, r[-1] * .70], n=n, col=col, w=w_arm, caps=(0, 0), colf=f)
    if cuff: R = r1 + .012; m += tube([(x1 - cw, 1.107, 0), (x1 - cw + .010, 1.107, 0), (x1 + .008, 1.107, 0), (x1 + .018, 1.107, 0), (x1 - .02, 1.107, 0)], A([R - .025, R, R, R - .014, R - .05]), n=n, col=cuff, w=w_arm, caps=(0, 0))
    return m.both()


# ---- legs
def pants(y1=.17, col='navy', r=.124, r1=.120, cuff=None, waist=.60, n=9, stripe=None, hips=True, rep=(1, 1)):
    ys = np.r_[.50, .44, np.linspace(.36, y1, max(2, int((.36 - y1) / .09) + 2))]; t = np.linspace(0, 1, len(ys)); rr = r + (r1 - r) * t ** 1.2
    c = np.stack([LEGX - .012 * (1 - t), ys, curve([(.1, -.008), (.3, .006), (.55, 0)], ys)[:, 0]], 1); f = (lambda j, i: stripe if i == 4 else col) if stripe else None
    leg = tube(np.vstack([c, c[-1:] + [0, -.012, 0], c[-1:] + [0, .03, 0]]), np.r_[rr, r1 * .92, r1 * .7], up=(0, 0, 1), n=n, col=col, w=w_leg, caps=(0, 0), colf=f)
    if cuff: leg += tube([(LEGX, y1 + .045, -.006), (LEGX, y1 + .035, -.006), (LEGX, y1 - .004, -.006), (LEGX, y1 - .016, -.006), (LEGX, y1 + .02, -.006)], A([r1 - .012, r1 + .012, r1 + .012, r1, r1 - .04]), up=(0, 0, 1), n=n, col=cuff, w=w_leg, caps=(0, 0))
    m = leg.both()
    if hips: m += sheet(TOP, N, 2, lambda s, t: (s * 360, .43 + (waist - .43) * t), 0, .010, col, None, w_torso, close=True, lip=(0, 0, 1, 0), rep=rep)
    return m


def _flare(lo, hi, fl, pl, wave, e=.8):
    def f(u, v):
        u, v = np.broadcast_arrays(A(u), A(v)); b = TOP.f(u, np.full(u.shape, float(hi))); k = np.clip((hi - v) / (hi - lo), 0, 1.05); r = np.radians(u); d = fl * k ** e + wave * k * np.cos(r * 8)
        if pl: d = d + .020 * k * np.where(np.round(u / (180 / pl)) % 2 == 0, 1, -1)
        return np.stack([b[..., 0] + np.sin(r) * d, v * 1., b[..., 2] + np.cos(r) * d], -1)
    return Surf(f)


def skirt(lo=.30, hi=.62, col='navy', flare=.10, pleats=0, th=.022, amount=.85, rim=None, n=None, wave=0., rep=(1, 1), m=3, u=(0, 360), off=0., split=.16, e=.8, **k):
    """u = part of the circle it covers: (0, 360) closed, else an open panel"""
    n = n or (pleats * 2 if pleats else 22); full = u[1] - u[0] >= 360; return sheet(_flare(lo, hi, flare, pleats, wave, e), n, m, lambda s, t: (u[0] + s * (u[1] - u[0]), lo + (hi - lo) * t), off, th, col, rim, w_skirt(hi, lo, amount, split=split, knee=.35 if lo < .25 else 0), close=full, lip=(0, 0, 1, 0) if full else (1, 1, 1, 0), crease=40 if pleats else 62, rep=rep, **k)


# ---- feet
_heel = lambda p: np.stack([p[..., 0] * (1 - .16 * sstep(-.1, -1, p[..., 2])), p[..., 1] * (1 - .30 * sstep(-.15, .95, p[..., 2]) * (p[..., 1] > 0)), p[..., 2]], -1)
def sole(col='white', h=.040, z=.206): return blob((LEGX + .006, h, .056), (.128, h, z), col, w_foot, 2, 3.4, f=_heel, crease=60)
def shoes(col='white', sole_='white', toe=None, tongue=None, sock=None):
    m = blob((LEGX + .006, .112, .052), (.118, .088, .194), col, w_foot, 3, 2.5, f=_heel, crease=180, skip=(5,)) + sole(sole_)
    if toe: m += blob((LEGX + .006, .090, .150), (.124, .084, .108), toe, w_foot, 2, 2.3, crease=180, skip=(5, 1))
    if tongue: m += blob((LEGX + .004, .178, .098), (.050, .018, .072), tongue, w_foot, 1, 3, rotm(22, 0, 0), crease=180)
    if sock: m += tube([(LEGX, .235, 0), (LEGX, .225, 0), (LEGX, .13, -.008)], [.080, .098, .100], up=(0, 0, 1), n=8, col=sock, w=w_leg, caps=(1, 0))
    return m.both()


def boots(col='brown', sole_='ink', h=.27, top_=None, n=9):
    m = blob((LEGX + .006, .108, .052), (.120, .090, .192), col, w_foot, 3, 2.6, f=_heel, crease=180, skip=(5,)) + sole(sole_); y = np.linspace(.10, h, 3); m += tube(np.vstack([np.stack([0 * y + LEGX, y, 0 * y - .008], 1), [(LEGX, h + .010, -.008), (LEGX, h - .03, -.008)]]), [.112, .114, .124, .116, .09], up=(0, 0, 1), n=n, col=col, w=w_leg, caps=(0, 0))
    if top_: m += tube([(LEGX, h - .035, -.008), (LEGX, h - .028, -.008), (LEGX, h + .012, -.008), (LEGX, h + .020, -.008), (LEGX, h - .01, -.008)], [.118, .136, .136, .126, .09], up=(0, 0, 1), n=n, col=top_, w=w_leg, caps=(0, 0))
    return m.both()


def sandals(strap='brown', sole_='brown', kind='cross', h=.034):
    """bare foot, a sole and straps"""
    m = blob((LEGX + .004, h * 2 + .040, .052), (.098, .056, .172), 'SKIN', w_foot, 3, 2.3, f=_heel, crease=180, skip=(5,)) + sole(sole_, h, .200); y = h * 2
    if kind == 'slide': m += tube([(LEGX - .108, y - .01, .11), (LEGX - .085, y + .068, .11), (LEGX, y + .096, .105), (LEGX + .095, y + .068, .11), (LEGX + .118, y - .01, .11)], .016, .058, (0, 0, 1), 6, strap, w_foot, 3, (0, 0), 0) if isinstance(strap, str) else grid(np.stack([[(LEGX + .005 + .116 * np.sin(a), y + .004 + .100 * np.cos(a) ** .8 * (1 - .16 * (z > .13)), z) for a in np.linspace(-1.5, 1.5, 8)] for z in (.03, .035, .11, .175, .18)]) * 1., strap, w_foot, out=[0, 1, 0], rep=(2, 1))
    else:
        for x in (-1, 1): m += tube(spline([(LEGX + x * .100, y + .002, .03), (LEGX + x * .062, y + .070, .075), (LEGX, y + .066, .148)], 5), .015, .011, (0, 1, 0), 5, strap, w_foot, 2.5, (1, 1))
    return m.both()


def clogs(col='wood', strap='red'): return sandals(strap, col, 'slide', .046)


# ---- small things
def scarf(col='red'):
    """the red scarf of Vietnamese pupils: a roll round the collar, a knot, two tails"""
    m = ribbon([(12, 1.09), (50, 1.15), (110, 1.165), (180, 1.15), (250, 1.165), (310, 1.15), (348, 1.09)], [.020, .034, .040, .044, .040, .034, .020], col, .034, .016, 11) + sheet(TOP, 4, 2, lambda s, t: (180 + (s - .5) * 110 * t, .98 + .17 * t), .034, .010, col, None, w_torso)
    m += blob((0, 1.052, .238), (.036, .034, .028), col, 'chest', 2, 2.6, crease=180)
    for s in (1, -1): m += tube([(s * .012, 1.035, .240), (s * .050, .96, .254), (s * .070, .885, .256)], [.018, .036, .048], .012, up=(0, 0, 1), n=6, col=col, w='chest', k=3)
    return m


def ran_scarf():
    """khăn rằn: black and white check, both ends hanging in front"""
    m = ribbon([(24, 1.02), (46, 1.13), (110, 1.17), (180, 1.16), (250, 1.17), (314, 1.13), (336, 1.02)], .040, 'white', .036, .024, 10); pt = []
    for s in (1, -1): m += sheet(TOP, 2, 5, lambda a, t: (s * 23 + (a - .5) * 20, .60 + .50 * t), .040, .016, P('ran'), 'ink', w_torso, rep=(1, 4))
    for a in range(9): u = 40 + a * 35; m += blob(TOP.at(u, 1.165 if 80 < u < 280 else 1.14, .062), (.018, .026, .010), 'ink', w_torso, 1, 4)
    return m


def belt(y, col='brown', buckle='gold', h=.05, off=LIFT): return band(y, h, col, off) + (blob(TOP.at(0, y, off + .018), (.036, .032, .014), buckle, w_torso, 1, 4) if buckle else 0)
def tail(pts, w, col, tip=.2, n=7): return tube(spline(pts, 6), A(w) * np.linspace(1, tip, 6), None, (1, 0, 0), n, col, 'hips', 2, (1, 1), 0, 180)
def base(short=None, legs=None): return neck() + hands() + (arm_skin(short) if short else 0) + (leg_skin(*legs) if legs else 0)


# ==== 0-5 school and street
def o0(): return top(.565) + collar() + front('white', 6, .575, 1.12, LIFT, .008, m=2) + buttons((1.02, .90, .78, .66)) + pocket(34, .92, .050, .054, 'white', .036, 'cream') + sleeve(.43, cuff='white') + pants(.17, 'navy') + belt(.560, 'ink', 'steel', .05, .020) + shoes('ink', 'white', tongue='grey') + base(.36)
def o1(): return top(.575) + band(.590, .045, 'white', .020, .024) + collar(gap=20) + scarf() + sleeve(.41, puff=.02, cuff='white') + skirt(.33, .61, 'navy', .085, 10, e=1.3) + shoes('red', 'white', 'white', sock='white') + base(.34, (.18, .42))
def o2(): return top(.52, 'blue') + stand('white') + zip_(.54, 1.16, 'white') + ribbon([(-62, 1.09), (-30, .98), (0, .93), (30, .98), (62, 1.09)], .026, 'white', LIFT, .010) + sleeve(.68, 'blue', cuff='white', stripe='white') + band(.545, .05, 'white') + pants(.17, 'blue', stripe='white', cuff='white', r1=.112) + shoes('white', 'red', tongue='red') + base()
def o3():
    m = top(.52, 'orange', .036) + hood('orange', '#d9742c') + band(.545, .06, '#d9742c', .030) + sleeve(.68, 'orange', .130, .134, cuff='#d9742c') + decal(P('mountain'), 0, .93, 27, .20, .036, bg='orange'); m += blob(TOP.at(0, .69, .036), (.135, .068, .026), 'orange', w_torso, 2, 3, crease=60, skip=(1,))
    for s in (1, -1): m += tube([TOP.at(s * 16, 1.13, .05), TOP.at(s * 18, 1.03, .052), TOP.at(s * 17, .95, .056)], .009, None, (0, 0, 1), 5, 'white', w_torso)
    return m + pants(.18, '#4a4f68', cuff='#3a3e55', r1=.112) + shoes('white', 'white', 'orange') + base()
def o4(): return front('white', 34) + jacket('navy', .52, 15, .024, .030) + stand('red', gap=20) + band(.540, .07, 'red', .046, .022) + sleeve(.68, 'white', .130, .134, cuff='red') + decal(P('letter'), 36, .92, 13, .12, .054, bg='navy') + buttons((1.05, .93, .81, .69), 'yellow', .056, .017, 17) + pants(.17, '#5a7fb5', cuff='#8fb0dc') + shoes('red', 'white', 'white') + base()
def o5():
    m = top(.54, P('stripe_red'), rep=(1, 4), rim='white') + ribbon([(-60, 1.165), (0, 1.13), (60, 1.165)], .016, 'red', LIFT, .010, 5) + sleeve(.42, 'white', cuff='red') + front('#4b77b8', 40, .56, .96, LIFT, .016) + sheet(TOP, N, 1, lambda s, t: (s * 360, .50 + .16 * t), LIFT, .016, '#4b77b8', None, w_torso, close=True, lip=(0, 0, 0, 1))
    for s in (1, -1): m += ribbon([(s * 30, .94), (s * 36, 1.10), (s * 70, 1.17), (s * 130, 1.10), (s * 160, .82), (s * 164, .66)], .024, '#4b77b8', LIFT, .014, 9) + blob(TOP.at(s * 31, .925, LIFT + .024), (.022, .022, .012), 'yellow', w_torso, 1, 2)
    return m + pocket(0, .80, .082, .060, '#6d95cf', LIFT + .016) + pants(.19, '#4b77b8', .134, .134, cuff='#8fb0dc') + shoes('yellow', 'white', 'white') + base(.36)


# ==== 6-17 Vietnamese
def gown(lo, hi, fl, pinch=0., e=1.5):
    """the torso running on into a flared skirt without a waist seam"""
    F_ = _flare(lo, hi, fl, 0, 0, e)
    def f(u, v):
        u, v = np.broadcast_arrays(A(u), A(v)); p = np.where((v > hi)[..., None], TOP.f(u, v), F_.f(u, np.minimum(v, hi))); r = np.radians(u); return p - np.stack([np.sin(r), 0 * r, np.cos(r)], -1) * (pinch * np.exp(-((v - .73) / .085) ** 2))[..., None]
    return Surf(f)


def ao_dai(col, trousers, rim=None, long_=True, rep=(1, 1), collar_='', lo=.14):
    """front and back are one panel each from the neck to the hem, slit at the sides from the waist down over wide trousers"""
    G = gown(lo, .64, .055, .026); W = w_skirt(.64, lo, .72, split=.30, knee=.35 if lo < .25 else 0); r = rep[0] > 1; T_ = np.linspace(0, 1, 11); m = stand(collar_ or (col if isinstance(col, str) else rim), .058, 4) + sleeve(.69, col, .112, .110, rep=rep)
    for u in ((-72, 72), (108, 252)): m += sheet(G, 8, T_, lambda s, t, u=u: (u[0] + s * (u[1] - u[0]), lo + (1.165 - lo) * t), 0, .024, col, rim, W, lip=(1, 1, 1, 1), rep=(1.6, 10 / 3) if r else (1, 1))
    for u in (68, 248): m += sheet(G, 2, 5, lambda s, t, u=u: (u + s * 44, .615 + .55 * t), -.004, .022, col, rim, w_torso, lip=(0, 0, 1, 1), rep=(.4, 5 / 3) if r else (1, 1))
    return m + ribbon([(2, 1.16), (24, 1.10), (54, 1.03), (80, .92), (88, .76)], .007, rim or 'cream', .024, .007, 7, n=4) + pants(.12, trousers, .124, .156) + base()
def o6(): return ao_dai('white', '#dbe5f0', '#d8cdb4') + sum((flower3(_flare(.14, .64, .055, 0, 0, 1.5).at(u, y, .025), TOP.normal(u, .6), q, '#9cc3e6', w=w_skirt(.64, .20, .72, split=.30)) for u, y, q in ((-22, .40, .044), (-34, .50, .032), (-8, .30, .036))), 0) + buttons((1.13,), 'gold', .036, .013, 14) + clogs('wood', 'white')
def o7(): return ao_dai(P('brocade_red'), 'white', 'gold', rep=(4, 2), collar_='crimson', lo=.20) + buttons((1.12, 1.045), 'gold', .036, .015, 22) + shoes('ink', 'ink')
def o8(): return ao_dai('mint', '#fbf7ef', '#4fa58a', lo=.36) + sum((flower3(TOP.at(u, y, .030), TOP.normal(u, y), r, 'pink') for u, y, r in ((-28, .98, .045), (-8, .86, .036), (-34, .76, .040), (30, .66, .038))), 0) + shoes('pink', 'white')
def flower3(p, n, r, col, mid='yellow', w=w_torso, k=20):
    a = np.linspace(0, 2 * np.pi, k, endpoint=False); q = r * (1 + .30 * np.cos(5 * a)); return plate(np.stack([np.cos(a) * q, np.sin(a) * q], 1), p, n, th=.012, col=col, w=w) + blob(p + A(n) * .012, (r * .3, r * .3, r * .22), mid, w, 1, 2)
def o9(): return top(.50, '#5b4a78', .028) + vneck_skin(1.02, 20) + ribbon([(-46, 1.165), (-20, 1.10), (0, 1.0), (0, .52)], .012, '#77649a', LIFT, .010, 8) + ribbon([(46, 1.165), (20, 1.10), (0, 1.0)], .012, '#77649a', LIFT, .010, 5) + buttons((.93, .82, .71, .60), 'white', .042, .015) + pocket(36, .64, .062, .062, '#6a588c') + pocket(-36, .64, .062, .062, '#6a588c') + ran_scarf() + sleeve(.62, '#5b4a78', .120, .134) + pants(.12, 'ink', .126, .148) + sandals('ink', 'brown') + base(.56)
def o10():
    m = top(.60, 'white', .018) + vneck_skin(1.02, 24) + sheet(TOP, 4, 3, lambda s, t: ((s - .5) * 2 * (26 + 18 * (1 - t)), .66 + .36 * t), LIFT, .008, 'pink', None, w_torso) + jacket('#7a4b35', .60, 34, .032, .020, 'orange', taper=8) + sleeve(.66, '#7a4b35', .112, .130) + band(.655, .075, 'green', .042, .016) + skirt(.14, .64, 'ink', .10, th=.016, n=16, m=4)
    for u in ((26, 78), (282, 334), (116, 244)): m += skirt(.22, .64, '#7a4b35', .115, 0, .016, .8, 'orange', 6, u=u, off=.022, m=4)
    for s in (1, -1): m += tube([TOP.at(s * 6, .64, .06), TOP.at(s * 10, .52, .085) , TOP.at(s * 13, .38, .12)], [.016, .028, .036], .010, (0, 0, 1), 6, ('green', 'yellow')[s > 0], w_skirt(.64, .22, .8), 3)
    return m + sandals('ink', 'wood') + base()
def o11(): return top(.50, P('floral'), rep=(4, 2), rim='#6a49a3') + collar('#c3aee6', .07, 18, .6) + buttons((.98, .84, .70), 'yellow') + sleeve(.44, '#7d5bb5', .126, .138, cuff='#c3aee6') + pants(.20, '#7d5bb5', .134, .144, cuff='#c3aee6') + pocket(-34, .64, .060, .058, '#c3aee6') + sandals('pink', 'white', 'slide') + base(.38)
def o12():
    m = sheet(TOP, N, 6, lambda s, t: (s * 360, .54 + (1.085 - .54) * t), 0, .022, 'white', None, w_torso, close=True, lip=(0, 0, 1, 1)) + chest_skin(1.0) + arm_skin(.20)
    for s in (1, -1): m += ribbon([(s * 30, 1.06), (s * 34, 1.13), (s * 60, 1.185), (s * 140, 1.12), (180 - s * 30, 1.05)], .034, 'white', .006, .014, 7)
    return m + blob((.205, 1.10, 0), (.098, .092, .092), 'SKIN', w_arm, 2, 2, crease=180).both() + ribbon([(-38, 1.055), (0, .99), (38, 1.055)], .010, 'steel', .020, .010, 5) + pants(.33, 'sky', .134, .150, waist=.61) + belt(.585, 'white', None, .035, .012) + sandals(P('honey'), 'white', 'slide') + neck() + hands() + leg_skin(.14, .42)
def o13():
    m = top(.40, 'pink', .040, hi=1.17, m=6) + zip_(.42, 1.15, 'white', .046) + hood('pink', '#e58ca0', .095) + sleeve(.74, 'pink', .134, .146) + band(.425, .05, '#e58ca0', .036) + sum((sheet(TOP, N, 1, lambda s, t, y=y: (s * 360, y + .02 * t), .040, .006, 'white', None, w_torso, close=True, lip=(0, 0, 1, 1)) for y in (.86,)), 0)
    m += blob((0, 1.185, .135), (.120, .062, .052), '#6fa8d8', _mask, 2, 2.8, crease=180); return m + skirt(.17, .46, P('floral'), .05, th=.018, rep=(4, 1), n=16, amount=.85) + shoes('white', 'pink') + neck() + hands('#fbe9c6')
_mask = 'chest'
def o14():
    """plastic rain poncho: one wide bell from the neck, the arms lift its sides"""
    m = skirt(.36, 1.0, 'sky', .15, wave=.020, n=24, m=5, amount=.45, rim='#5fa9da', e=1.) + top(.96, 'sky', .030, m=2) + sleeve(.50, 'sky', .128, .190, cuff='#5fa9da', cw=.03) + hood('#5fa9da', None, .070) + buttons((1.08, .98, .88), 'white', .050, .019)
    return m + sheet(_flare(.36, 1.0, .15, 0, .020, 1.), 24, 1, lambda s, t: (s * 360, .47 + .05 * t), .022, .006, '#fbe08a', None, w_skirt(1.0, .36, .45), close=True, lip=(0, 0, 1, 1)) + pants(.27, '#8a94b8', .120, .112) + boots('yellow', '#d9a52f', .27, '#fbe08a') + arm_skin(.46) + neck() + hands()
def o15(): return front('white', 24) + jacket('green', .50, 9, .026, .030, m=6) + collar('#2f7d53', .07, 14, .62, r=.150) + zip_(.52, 1.13, 'white', .060) + sheet(TOP, 18, 1, lambda s, t: (9 + s * 342, .80 + .055 * t), .056, .008, 'white', None, w_torso) + decal(P('ride'), 34, .97, 12, .11, .056, bg='green') + decal(P('ride'), 180, 1.0, 24, .20, .056, bg='green') + sleeve(.68, 'green', .130, .132, cuff='#2f7d53', stripe='white') + pants(.17, '#4a4f68') + shoes('ink', 'white') + base()
def star3(p, n, r, col='yellow', w=w_torso, th=.014): a = np.radians(np.arange(10) * 36 + 90); q = r * np.where(np.arange(10) % 2 == 0, 1, .46); return plate(np.stack([np.cos(a) * q, np.sin(a) * q], 1), p, n, th=th, col=col, w=w)
def o16(): return top(.52, 'red') + ribbon([(-70, 1.16), (0, 1.12), (70, 1.16)], .014, 'yellow', LIFT, .010, 5) + star3(TOP.at(0, .85, .028), (0, 0, 1), .125) + sleeve(.45, 'red', .128, .142, cuff='yellow', cw=.03) + pants(.32, 'red', .134, .144) + shoes('yellow', 'white', sock='red') + base(.38, (.18, .42))
def o17():
    m = top(.56, 'ink') + ribbon([(0, 1.12), (0, .58)], .022, 'red', LIFT, .010, 5) + sheet(TOP, 20, 1, lambda s, t: (s * 360, .74 + .19 * t), LIFT, .008, P('highland'), 'red', w_torso, close=True, lip=(0, 0, 1, 1), rep=(4, 1)) + sleeve(.66, 'ink', .116, .126, cuff='red', cw=.07) + stand('red', .035, 10)
    m += skirt(.17, .62, 'ink', .055, th=.018, n=18, m=4) + sheet(_flare(.17, .62, .055, 0, 0), 20, 1, lambda s, t: (s * 360, .22 + .16 * t), .018, .007, P('highland'), 'yellow', w_skirt(.62, .17, .85, knee=.35), close=True, lip=(0, 0, 1, 1), rep=(4, 1))
    for i in range(9): m += blob(TOP.at(-52 + i * 13, 1.10 - .055 * np.cos(np.radians((i - 4) * 20)), .036), .017, ('steel', 'red', 'yellow')[i % 3], w_torso, 1, 2, crease=180)
    return m + sandals('ink', 'brown') + base()


# ==== 18-24 the world
def o18():
    m = top(.86, '#f7c9d4', .030, m=4) + band(.875, .045, '#f7c9d4', .024, .026) + cross_collar('white', .026, lo=.90) + sleeve(.68, '#f7c9d4', .118, .158, cuff='white', cw=.04) + sheet(_flare(.12, .90, .20, 0, .014, 1.15), 24, 5, lambda s, t: (s * 360, .12 + .78 * t), 0, .018, 'crimson', 'gold', w_skirt(.80, .15, .75, knee=.35), close=True, lip=(0, 0, 1, 1))
    m += blob(TOP.at(14, .90, .055), (.026, .022, .018), 'crimson', w_torso, 1, 2.5)
    for a, l in ((8, .34), (17, .26)): m += tube([TOP.at(14, .90, .055), TOP.at(a + 2, .90 - l * .5, .070), TOP.at(a + 1, .90 - l, .105)], [.014, .022, .028], .008, (0, 0, 1), 5, 'crimson', w_torso, 3)
    return m + shoes('white', 'pink') + base()
def robe(col, rep=(1, 1), rim=None, lo=.14, rs=.128, r2=.165, fl=.035, collar_='white', under=None): return top(.60, col, rep=rep, rim=rim) + skirt(lo, .64, col, fl, th=.026, n=20, m=5, rep=rep, rim=rim, amount=.8) + sleeve(.64, col if isinstance(col, str) else rim, rs, r2) + ((cross_collar(under, .040, lo=.76) if under else 0) + cross_collar(collar_, .030, lo=.72)) + base(.58)
def o19(): return robe(P('waves'), (4, 2), 'navy') + band(.70, .125, 'red', .030, .020) + band(.70, .030, 'yellow', .050, .010) + blob(TOP.at(180, .72, .075), (.115, .080, .045), 'red', w_torso, 2, 3) + ribbon([(4, .60), (6, .16)], .010, 'white', .034, .008, 5, w_skirt(.64, .14, .8), sf=_flare(.14, .64, .035, 0, 0)) + clogs('wood', 'red')
def frogs(ys, col='gold', off=.034): return sum((ribbon([(-13, y), (0, y), (13, y)], .009, col, off, .010, 5, n=5) + blob(TOP.at(0, y, off + .014), (.017, .017, .014), col, w_torso, 1, 2) for y in ys), 0)
def o20(): return top(.48, P('brocade_blue'), rep=(4, 2), rim='gold') + stand('gold', .055, 6) + frogs((1.08, .95, .82, .69)) + sleeve(.68, '#2b5f9e', .124, .136, cuff='white', cw=.06) + pants(.15, 'ink', .126, .134) + shoes('ink', 'white') + base()
def o21(): return sheet(gown(.28, .66, .045), 20, 8, lambda s, t: (s * 360, .28 + .885 * t), 0, LIFT, 'teal', None, w_skirt(.66, .28, .8), close=True, lip=(0, 0, 1, 1)) + band(.295, .035, 'gold', .026, .010, w=w_skirt(.66, .28, .8), sf=gown(.28, .66, .045)) + stand('gold', .045, 8) + decal(P('kurta'), 0, .94, 9, .36, LIFT, bg='gold') + sleeve(.68, 'teal', .122, .132, cuff='gold', cw=.035) + pants(.13, 'cream', .122, .112) + ribbon([(-60, 1.17), (-40, 1.0), (-34, .80), (-30, .62)], [.050, .056, .060], 'orange', .034, .014, 7) + ribbon([(-60, 1.17), (-110, 1.14), (-150, 1.0), (-160, .78)], [.050, .056, .060], 'orange', .034, .014, 7) + sandals('brown', 'tan', 'cross') + base()
def o22():
    m = front(P('plaid'), 40, .54, 1.16, 0, .028, (2, 2)) + jacket('#a86f43', .60, 30, .022, .026, '#8a5630', taper=10) + collar('#c0392f', .075, 14) + sleeve(.68, '#c4433f', .122, .128, cuff='#a86f43', cw=.06) + blob((0, 1.08, .215), (.085, .055, .040), 'yellow', 'chest', 2, 2.4, crease=180) + belt(.555, 'brown', 'gold', .055, .030) + pants(.22, '#4f74ad', .128, .124) + star3(TOP.at(44, .93, .050), TOP.normal(44, .93), .045, 'gold')
    for i in range(7): u = 34 + i * 48.7; m += tube([TOP.at(u, .61, .045), TOP.at(u, .54, .050)], [.013, .005], .006, (0, 0, 1), 4, '#8a5630', w_torso, 3)
    return m + boots('brown', 'ink', .27, '#a86f43') + base()
def o23(): return top(.58, 'white') + jacket('ink', .56, 20, .024, .026, taper=16) + collar('white', .07, 14) + blob((0, 1.10, .205), (.030, .026, .022), 'crimson', 'chest', 1, 2.5) + sum((blob((s * .050, 1.10, .200), (.036, .034, .018), 'crimson', 'chest', 1, 3) for s in (1, -1)), 0) + buttons((.86, .74), 'steel', .054, .018, 34) + buttons((.86, .74), 'steel', .054, .018, -34) + sleeve(.68, 'ink', .122, .126, cuff='white', cw=.03) + skirt(.30, .62, P('plaid'), .075, 12, rep=(4, 1), rim='#c4343f') + blob((0, .44, .335), (.062, .062, .028), 'brown', w_skirt(.62, .30, .85), 2, 3) + blob((0, .485, .350), (.064, .026, .026), 'white', w_skirt(.62, .30, .85), 1, 3) + shoes('ink', 'ink', sock='cream') + base(None, (.20, .42)) + sock_band()
def sock_band(): return tube([(LEGX, .30, 0), (LEGX, .29, 0), (LEGX, .20, -.004)], [.086, .104, .100], up=(0, 0, 1), n=8, col='cream', w=w_leg, caps=(1, 0)).both()
def o24(): return front('SKIN', 24, .98, 1.16, .004, .004, m=2) + front('white', 24, .54, 1.0, 0, .020, m=3) + jacket(P('hibiscus'), .50, 13, .012, .028, '#28a3ad', rep=(4, 2), taper=8) + collar('#3cb6bf', .080, 22, .75) + sleeve(.45, '#28a3ad', .130, .148, cuff='#3cb6bf', cw=.03) + pants(.32, 'cream', .134, .146) + sandals('orange', 'yellow', 'cross') + base(.38, (.14, .42))


# ==== 25-30 roles
def o25(): return top(.50, 'white', .032) + stand('white', .055, 10) + buttons((1.03, .91, .79), 'ink', .044, .019, 15) + buttons((1.03, .91, .79), 'ink', .044, .019, -15) + blob((0, 1.115, .205), (.060, .034, .034), 'red', 'chest', 2, 2.4, crease=180) + tube([(.0, 1.09, .232), (.035, 1.03, .240), (.05, .97, .244)], [.016, .030, .040], .010, (0, 0, 1), 6, 'red', 'chest', 3) + sleeve(.68, 'white', .128, .134, cuff='white', cw=.08) + skirt(.27, .60, 'cream', .035, th=.014, n=12, u=(-82, 82), off=.034, m=3) + band(.60, .045, 'cream', .032) + pants(.17, P('ran') if 0 else '#6b7086') + shoes('ink', 'ink') + base()
def o26(): return front('sky', 32) + jacket('white', .54, 14, .026, .030, taper=5) + skirt(.27, .58, 'white', .045, th=.026, n=16, u=(17, 343), off=.026, m=3) + collar('white', .09, 22, .72, r=.150) + sleeve(.68, 'white', .128, .134) + pocket(38, .70, .056, .056, 'white', .056) + pocket(-38, .70, .056, .056, 'white', .056) + steth() + pants(.17, 'sky') + shoes('white', 'mint') + base()
def steth():
    p = [TOP.at(u, y, .062) for u, y in ((-20, .86), (-26, 1.0), (-46, 1.12), (-100, 1.18))]; q = [TOP.at(u, y, .062) for u, y in ((20, .92), (26, 1.02), (46, 1.12), (100, 1.18))]; back = [TOP.at(u, 1.175, .062) for u in (150, 210)]
    return tube(spline(p + back[::-1] + q[::-1], 14), .012, None, (0, .3, 1), 5, 'ink', w_torso) + blob(TOP.at(-20, .84, .062), (.034, .034, .016), 'steel', w_torso, 2, 2.4, crease=180)
def o27():
    m = top(.46, 'white', .060, m=6) + band(1.145, .07, 'steel', .036, .040) + sleeve(.70, 'white', .146, .150, cuff='steel', cw=.05) + pants(.20, 'white', .142, .144, cuff='steel') + boots('white', 'steel', .20) + blob(TOP.at(0, .90, .060), (.125, .085, .036), 'steel', w_torso, 2, 4, crease=50) + band(.56, .05, 'orange', .056) + blob((0, .87, -.30), (.205, .235, .095), 'white', 'chest', 2, 4, crease=50) + blob((0, .87, -.40), (.12, .15, .02), 'orange', 'chest', 1, 4)
    for x, c in ((-.066, 'red'), (0, 'yellow'), (.066, 'blue')): m += blob((x, .915, .325), (.022, .022, .016), c, w_torso, 1, 2.4)
    m += blob((0, .862, .322), (.085, .014, .012), 'ink', w_torso, 1, 4); return m + star3(TOP.at(60, 1.0, .060), TOP.normal(60, 1.0), .04, 'blue') + neck() + hands('white')
def o28(): return top(.52, 'blue') + ribbon([(-70, 1.16), (-20, 1.10), (0, 1.04), (20, 1.10), (70, 1.16)], .015, 'yellow', LIFT, .010, 7) + decal(P('ten'), 0, .80, 27, .21, bg='blue') + decal(P('ten'), 180, .86, 32, .26, bg='blue') + sleeve(.45, 'blue', .128, .142, cuff='yellow', cw=.03) + pants(.36, 'white', .134, .146) + socks_long('blue', 'yellow') + shoes('orange', 'white', tongue='white') + blob(TOP.at(34, 1.02, .032), (.030, .034, .008), 'yellow', w_torso, 1, 3) + base(.38, (.28, .42))
def socks_long(col, trim): return tube([(LEGX, .315, 0), (LEGX, .305, 0), (LEGX, .265, 0), (LEGX, .13, -.008)], [.088, .108, .106, .100], up=(0, 0, 1), n=8, col=col, w=w_leg, caps=(1, 0), colf=lambda j, i: trim if j == 0 else col).both()
def o29(): return front('white', 30) + jacket('tan', .54, 12, .026, .030, taper=4, m=5) + skirt(.22, .58, 'tan', .075, th=.026, n=18, u=(13, 347), off=.026, m=3) + collar('#b98a5c', .115, 18, .80, r=.150) + blob((0, 1.09, .205), (.030, .034, .024), 'red', 'chest', 1, 2.4) + tube([(0, 1.07, .222), (0, .95, .240), (0, .84, .246)], [.018, .036, .024], .010, (0, 0, 1), 6, 'red', 'chest', 3) + belt(.60, '#8a5a3c', 'gold', .05, .056) + buttons((.92, .78), '#8a5a3c', .060, .020, 24) + buttons((.92, .78), '#8a5a3c', .060, .020, -24) + sleeve(.68, 'tan', .128, .136, cuff='#b98a5c', cw=.06) + pants(.17, '#6a5548') + shoes('brown', 'ink') + base()
def o30():
    m = front(P('bolt'), 34, .54, 1.15, 0, .028) + jacket('ink', .56, 26, .024, .030, taper=4) + band(.585, .05, '#4a4258', .034) + sleeve(.68, 'ink', .130, .130, cuff='#4a4258') + pants(.17, '#56597a', .120, .110) + boots('ink', 'grey', .22) + zip_side()
    for s in (1, -1): m += ribbon([(s * 72, 1.17), (s * 44, 1.10), (s * 34, .96), (s * 40, .86)], [.030, .056, .046, .012], '#4a4258', .054, .014, 6)
    for u, y in ((62, 1.07), (72, 1.07), (-62, 1.07), (-72, 1.07), (62, 1.02), (-62, 1.02)): m += blob(TOP.at(u, y, .058), .012, 'steel', w_torso, 1, 2)
    return m + base()
def zip_side(): return ribbon([(27, .60), (28, 1.0)], .008, 'steel', .054, .008, 4)


# ==== 31-35 silly
def big(keys, col, n=20, m=7, w=w_torso, rim=None, colf=None, lip=(0, 0, 0, 0)):
    f = rings(keys, 2.2); return f, sheet(f, n, m, lambda s, t: (s * 360, keys[0][0] + (keys[-1][0] - keys[0][0]) * t), 0, 0, col, rim, w, close=True, lip=lip, colf=colf, crease=180)
def o31():
    f, m = big([(.36, .02, .02), (.375, .20, .17), (.45, .315, .27), (.62, .365, .31), (.85, .365, .31), (1.03, .325, .275), (1.14, .24, .20), (1.175, .13, .13)], '#e2a04e', m=8); on = lambda u, y, d=0.: f.at(u, y, d)
    strip = lambda col, w, off, y0, y1, th=.02, wav=0.: sheet(f, 4, 7, lambda s, t: ((s - .5) * 2 * w * np.sin(np.pi * (t * .86 + .07)) + wav * np.sin(t * 25), y0 + (y1 - y0) * t), off, th, col, None, w_torso); m += strip('#f7dfa9', 34, .0, .44, 1.10, .014) + strip('#7fbf5a', 25, .012, .47, 1.07, .030, 5)
    for y, c in ((.58, '#f0a19a'), (.71, '#c9745f'), (.84, '#f0a19a'), (.97, '#c9745f')): m += blob(on(0, y, .040), (.092, .042, .030), c, w_torso, 2, 2.6, crease=180)
    for y, u in ((.645, -9), (.775, 9), (.905, -9)): m += blob(on(u, y, .055), (.048, .048, .014), '#cfe8a4', w_torso, 2, 2.4, crease=60)
    m += tube([on(12, .60, .07), on(6, .66, .085), on(10, .73, .075)], [.016, .017, .005], None, (0, 0, 1), 5, 'red', w_torso) + tube([on(-13, .84, .07), on(-7, .90, .085), on(-10, .97, .075)], [.016, .017, .005], None, (0, 0, 1), 5, 'red', w_torso)
    for y in (.62, .80, .98): m += tube(spline([on(140, y - .05, -.002), on(180, y + .02, .006), on(220, y - .05, -.002)], 6), .024, .014, (0, 0, -1), 5, '#f7dfa9', w_torso, 2, (1, 1), 0, 180)
    return m + sleeve(.55, '#c9843c', .114, .114) + arm_skin(.53) + neck() + hands() + pants(.18, '#c9843c', .112, .104, hips=False) + shoes('red', 'white')
def o32():
    keys = [(.34, .02, .02), (.345, .245, .225), (.40, .262, .242), (1.0, .345, .305), (1.02, .345, .305)]; f, m = big(keys, '#d9a878', m=6, colf=lambda j, i: '#d9a878' if j < 4 else '#ecd0ac'); m += sheet(f, 20, 1, lambda s, t: (s * 360, 1.0 + .05 * t), 0, .022, 'white', None, w_torso, close=True, lip=(0, 0, 1, 1))
    m += sheet(rings([(1.02, .335, .295), (1.08, .30, .265), (1.14, .20, .18), (1.17, .13, .13)]), 18, 3, lambda s, t: (s * 360, 1.02 + .15 * t), 0, .004, '#eaf4f7', None, w_torso, close=True, lip=(0, 0, 0, 0), crease=180) + sheet(f, 6, 3, lambda s, t: ((s - .5) * 96, .62 + .26 * t), .0, .010, P('smile'), 'white', w_torso, tuv=lambda s, t: (np.clip((s - .5) * 1.7 + .5, 0, 1), 1 - t))
    m += sheet(f, 20, 1, lambda s, t: (s * 360, .375 + .20 * t), 0, .006, P('pearls'), '#d9a878', w_torso, close=True, lip=(0, 0, 1, 1), rep=(4, 1))
    m += tube([(-.17, 1.02, -.15), (-.23, 1.40, -.23)], .032, None, (0, 0, 1), 8, 'pink', 'chest', 2, (0, 0)) ; return m + sleeve(.50, 'cream', .108, .106) + arm_skin(.46) + neck() + hands() + pants(.18, 'cream', .110, .104, hips=False) + shoes('brown', 'white')
def onesie(col, belly, dark=None, feet=None): return top(.42, col, .050, m=6, hi=1.17) + front(belly, 38, .50, 1.05, .044, .016) + sleeve(.70, dark or col, .136, .132) + pants(.17, dark if dark else col, .144, .134) + hood(col, belly, .085) + shoes(feet or dark or col, feet or dark or col) + neck()
def o33():
    m = onesie('green', '#d8efb4') + hands('green') + tail([(0, .56, -.22), (0, .44, -.42), (0, .40, -.62), (.04, .46, -.78)], .150, 'green', .12)
    for y, z, r in ((1.10, -.335, .062), (.94, -.290, .062), (.78, -.305, .058), (.63, -.335, .052)): m += plate([(-r, -r), (r, -r), (r * .1, r * 1.5)], (.013, y, z), (1, 0, 0), (0, .25, -1), .026, 'orange', w='chest' if y > .85 else 'spine')
    for z, y, r in ((-.42, .575, .050), (-.56, .50, .042), (-.68, .485, .034)): m += plate([(-r, -r), (r, -r), (r * .1, r * 1.4)], (.013, y, z), (1, 0, 0), (0, 1, -.2), .026, 'orange', w='hips')
    for y in (.62, .76, .90): m += ribbon([(-24, y), (0, y - .012), (24, y)], .010, '#b4d98a', .058, .008, 5, n=4)
    for s in (1, -1): m += blob((s * .085, 1.215, -.235), (.038, .044, .036), 'white', 'chest', 2, 2, crease=180) + blob((s * .088, 1.225, -.268), .018, 'ink', 'chest', 1, 2)
    return m
def o34():
    """panda: black suit, big round white belly, white hood whose black ears stand up beside the neck"""
    belly = lambda s, t: ((s - .5) * 108 * np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1) + .004), .475 + .53 * t); m = top(.42, 'ink', .050, m=6, hi=1.17) + sheet(TOP, 8, 8, belly, .044, .020, 'white', None, w_torso, crease=180) + sleeve(.70, 'ink', .136, .132) + pants(.17, 'ink', .144, .134) + hood('white', 'white', .085) + shoes('ink', 'ink') + neck() + hands('ink')
    return m + blob((.262, 1.205, -.085), (.082, .080, .050), 'ink', 'chest', 2, 2, crease=180).both() + blob((0, .52, -.32), .070, 'white', 'hips', 2, 2, crease=180)
def o35():
    m = top(.58, 'cream') + band(.60, .07, 'gold', LIFT) + buttons((.96, .84, .72), 'gold', .040, .019) + jacket(P('brocade_red'), .56, 26, .030, .030, 'gold', rep=(4, 2), taper=6) + skirt(.10, .62, 'crimson', .15, th=.026, n=18, u=(30, 330), off=.034, m=5, amount=.45, rim='gold') + sleeve(.66, 'crimson', .130, .158, cuff='white', cw=.05)
    m += sheet(Surf(lambda u, v: np.stack([np.sin(np.radians(u)) * (.135 + v * .85), 1.195 - v * .60, np.cos(np.radians(u)) * (.142 + v * .70)], -1)), 18, 3, lambda s, t: (14 + s * 332, t * .185), .030, .026, P('ermine'), 'white', w_torso, rep=(6, 1)); m += tube([TOP.at(-24, 1.07, .10), TOP.at(0, 1.03, .115), TOP.at(24, 1.07, .10)], .012, None, (0, 0, 1), 5, 'gold', w_torso) + blob(TOP.at(0, .985, .105), (.036, .042, .016), 'blue', w_torso, 1, 2.4)
    return m + pants(.20, 'cream', .118, .108) + shoes('crimson', 'gold') + base()


OUTFITS = [globals()[f'o{i}'] for i in range(36)]
def make(i): return OUTFITS[i]()
