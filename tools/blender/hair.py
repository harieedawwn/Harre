"""20 hairstyles. Each is a fan of thick petals that flow from a crown (whorl or parting) to their own tips on a
surface that follows the skull and, below the ears, hangs straight down. Tails, buns and quiffs are free locks."""
import numpy as np
from kit import *
import body


def _drape(u, v):
    """v >= 0: elevation on the head; v < 0: hanging, 1 unit of v = 1/100 down, easing in towards the neck."""
    u, v = np.broadcast_arrays(A(u), A(v)); p = body.HEADS_SURF.f(u, np.maximum(v, 0)); d = np.maximum(-v, 0) / 100
    k = 1 + .10 * sstep(0, .22, d) - .30 * sstep(.22, .75, d); c = p.copy()
    c[..., 0] = p[..., 0] * k; c[..., 2] = p[..., 2] * k - .03 * sstep(.3, .8, d); c[..., 1] = p[..., 1] - d; return c


S = Surf(_drape, .4)
_d = lambda az, el: norm(np.stack([np.sin(np.radians(az)) * np.cos(np.radians(el)), np.sin(np.radians(el)), np.cos(np.radians(az)) * np.cos(np.radians(el))], -1))


def flow(az, v, crown, n, start=0., ease=1.):
    """(n,2) surface path from a tip (az, v) up to the crown."""
    a, c = _d(az, max(v, 0)), _d(*crown); w = np.arccos(np.clip(a @ c, -1, 1)); hang = max(-v, 0) / 100; arc = w * .47 * (1 - start); tot = hang + arc
    x = np.linspace(0, 1, n) ** ease * tot; out = []
    for q in x:
        if q < hang: out.append((az, v + q * 100))
        else:
            k = (q - hang) / .47 / max(w, 1e-6); p = (np.sin((1 - k) * w) * a + np.sin(k * w) * c) / max(np.sin(w), 1e-6)
            out.append((np.degrees(np.arctan2(p[0], p[2])), np.degrees(np.arcsin(np.clip(p[1], -1, 1)))))
    return A(out)


ARCH = {5: ([0, .2, .5, .8, 1], [0, .74, 1, .74, 0]), 4: ([0, .33, .67, 1], [0, .95, .95, 0]), 3: ([0, .5, 1], [0, 1, 0]), 6: ([0, .14, .37, .63, .86, 1], [0, .62, .97, .97, .62, 0])}


def petal(a0, a1, tip, lean=0., h=.05, base=.045, crown=(12, 74), rise=8., off=0., vol=0., m=6, n=5, col='HAIR', start=0., tipth=.55, edge=None, peak=.38, e0=None, e1=None):
    """One clump between azimuths a0..a1 (at its tip row). rise: how much shorter its edges are than its tip."""
    s, ar = map(A, ARCH[n]); rows = m; g = []
    for si, k in zip(s, ar):
        ed = (e0 if si < .5 else e1); ed = tip + rise if ed is None else ed
        g.append(flow(lerp(a0, a1, si) + lean * k, ed + (tip - ed) * k ** .8, crown, rows, start))
    g = A(g).transpose(1, 0, 2); t = np.linspace(0, 1, rows); T = np.broadcast_to(t[:, None], (rows, n)); AR = np.broadcast_to(ar, (rows, n))
    prof = curve([(0, tipth), (peak, 1), (.8, .55), (1, .12)], t)[:, 0][:, None]; H = base * curve([(0, .55), (.25, 1), (1, 1)], t)[:, 0][:, None] + h * AR * prof + vol * np.sin(np.pi * np.clip(t * .5 + .5, 0, 1) * .5)[:, None] ** 2 * 1.
    return sheet(S, A(s), t, lambda a, b: (g[..., 0], g[..., 1]), off, lambda a, b: np.broadcast_to(H, (rows, n)) * 1., col, None, 'head', lip=(0, 0, 1, 0), round_=.55, crease=80, tuck=.012)


def fan(spec, crown=(12, 74), smooth=False, under=True, **k):
    """spec: [(border azimuth, tip, lean, extra dict)...]; each petal runs to the next border, the last one closes the ring.
    smooth: neighbouring edges meet half way (cropped hair). A thin cap underneath closes every crease."""
    m = 0; n = len(spec); edges = []; crown0 = crown; off = k.get('off', 0.)
    for i, x in enumerate(spec):
        a0, nx, pv = x[0], spec[(i + 1) % n], spec[i - 1]; a1 = nx[0]; a1 += 360 if a1 <= a0 else 0; kw = dict(k); kw.update(x[3] if len(x) > 3 else {})
        if x[1] is None: continue
        if smooth:
            if pv[1] is not None: kw.setdefault('e0', (pv[1] + x[1]) / 2)
            if nx[1] is not None: kw.setdefault('e1', (nx[1] + x[1]) / 2)
        r = kw.get('rise', 8.); edges.append((a0, a1, kw.get('e0') if kw.get('e0') is not None else x[1] + r, kw.get('e1') if kw.get('e1') is not None else x[1] + r, x[1]))
        m = m + petal(a0, a1, x[1], x[2], crown=kw.pop('crown', crown), **kw)
    if under and edges:
        lo, hi = edges[0][0], edges[-1][1]; ring = abs(hi - lo - 360) < 1; cols = max(5, int(round((hi - lo) / 20))); g = []
        for c in np.linspace(lo, hi, cols + 1):
            e = next((x for x in edges if x[0] <= c <= x[1] + 1e-6), edges[-1]); f = np.clip((c - e[0]) / (e[1] - e[0]), 0, 1); g.append(flow(c, lerp(e[2], e[3], f) + 2.5, crown0, 5))
        g = A(g).transpose(1, 0, 2); m += sheet(S, np.linspace(0, 1, cols + 1), 4, lambda a, b: (g[..., 0], g[..., 1]), off, min(.016, k.get('base', .045) * .5), 'HAIR#c9c5cc', None, 'head', lip=(0, 0, 0, 0), crease=180)
    return m


def lock(p, w, h=None, up=(0, 0, 1), n=7, m=8, col='HAIR', tip=.15, root=.6, full=.4, k=2.3, twist=0., flat=0., caps=(1, 1)):
    """A free lock along xyz points."""
    p = spline(p, m); t = np.linspace(0, 1, m); prof = curve([(0, root), (full, 1), (.78, .62 + .38 * tip), (1, tip)], t)[:, 0]; up = np.broadcast_to(A(up), p.shape)
    if twist: _, N, B = frames(p, up); a = np.radians(twist) * t; up = N * np.cos(a)[:, None] + B * np.sin(a)[:, None]
    return tube(p, w * prof, (h or w) * np.clip(prof, .3, 1), up, n, col, 'head', k, caps, flat, 55)


at = lambda az, v, d=0.: S.at(az, v, d)
HY = lambda: body.HEAD['y']


def side_part():
    c = (30, 64)
    return fan([(-64, 17, -10, dict(h=.07, e0=10)), (-38, 24, -14, dict(h=.10)), (-8, 31, -14, dict(h=.10)), (26, 33, 12, dict(h=.06)), (48, 14, 6, dict(h=.05, e0=26, e1=4)), (68, 0, 0, dict(e0=4)), (92, 9, 0), (122, -14, 0), (152, -20, 0), (180, -20, 0), (208, -14, 0), (238, 9, 0), (268, 0, 0, dict(e1=4))], c, base=.06, rise=7, vol=.02)

def two_block():
    c = (18, 70); m = fan([(46, 19, 0, dict(e0=23)), (76, 6, 0), (100, -12, 0), (135, -14, 0), (180, -14, 0), (225, -12, 0), (260, 6, 0), (284, 19, 0, dict(e1=23)), (314, None, 0)], (0, 84), True, base=.030, h=.006, rise=0, m=5, n=4)
    return m + fan([(-80, 24, 0, dict(h=.07)), (-52, 14, -8, dict(h=.095)), (-24, 20, -10, dict(h=.10)), (4, 23, -10, dict(h=.095)), (30, 19, 12, dict(h=.09)), (56, 22, 4, dict(h=.07)), (84, 22, 0), (132, 16, 0), (180, 16, 0), (228, 22, 0)], c, base=.085, rise=9)


def curly():
    m = fan([(-60, 18, 0), (60, 4, 0), (100, 0, 0), (180, 0, 0), (260, 4, 0)], (0, 80), base=.05, h=.02, rise=1, m=4, n=4); r = np.random.RandomState(4)
    for az, el, w in ((-50, 27, .125), (-24, 31, .14), (4, 29, .13), (31, 31, .14), (56, 26, .12), (86, 34, .13), (-84, 34, .13), (-28, 60, .165), (28, 62, .165), (85, 64, .15), (-90, 64, .15), (0, 86, .17), (150, 58, .17), (-150, 58, .17), (112, 24, .13), (-112, 24, .13), (145, 14, .145), (-145, 14, .145), (180, 24, .15)):
        m += blob(at(az, el, .05), (w, w * .92, w), 'HAIR', 'head', 2, 2.0, rotm(*r.uniform(-40, 40, 3)), crease=180)
    return m

def undercut():
    """shaved sides, a pompadour of four fat rolls swept back"""
    m = fan([(-62, 22, 0), (-24, 34, 0), (24, 34, 0), (60, 10, 0), (88, 6, 0), (128, -10, 0), (180, -10, 0), (232, 6, 0), (272, 10, 0)], (0, 84), True, base=.030, h=.003, rise=0, m=5, n=4, col='HAIR#a9a4ad'); y = HY()
    for x, w, k in ((-.235, .105, .8), (-.08, .115, 1.), (.085, .12, 1.05), (.25, .105, .85)):
        m += lock([(x, y + .235, .40), (x * 1.08 + .02, y + .40, .44), (x * 1.05 + .02, y + .40 + .17 * k, .26), (x, y + .36 + .15 * k, .0), (x * .8, y + .32, -.28), (x * .6, y + .16, -.43)], w, .115, (0, 1, .4), 8, 9, tip=.35, root=.62, full=.3, flat=.3)
    return m

def messy():
    c = (-30, 78); m = fan([(-66, 14, -10, dict(e0=8)), (-42, 20, 12), (-14, 17, -12), (12, 23, 14), (38, 18, 10), (64, 2, 6), (92, 8, 8), (124, -10, 8), (154, -22, -8), (184, -14, 10), (214, -22, -8), (244, 8, -10), (270, 2, -6)], c, base=.065, h=.09, rise=13)
    for a, e, dx, l in ((-24, 76, -.10, .15), (70, 70, .13, .13), (150, 62, .08, .12), (-110, 64, -.13, .12)): b = at(a, e, .02); m += lock([b, b + [dx * .4, l * .75, 0], b + [dx * 1.3, l, .02]], .095, .06, (0, 0, 1), 6, 5, tip=.1, root=1, full=.2)
    return m

def buzz(): return fan([(-62, 22, 0), (-24, 34, 0), (24, 34, 0), (60, 10, 0), (88, 6, 0), (128, -10, 0), (180, -10, 0), (232, 6, 0), (272, 10, 0)], (0, 86), True, base=.034, h=.004, rise=0, m=6, n=4)

def mohawk():
    m = fan([(-62, 22, 0), (-24, 34, 0), (24, 34, 0), (60, 10, 0), (88, 6, 0), (128, -10, 0), (180, -10, 0), (232, 6, 0), (272, 10, 0)], (0, 84), True, base=.030, h=.003, rise=0, m=5, n=4, col='HAIR#a9a4ad')
    for e, l, lean in ((38, .17, .05), (58, .25, .02), (78, .29, -.02), (99, .29, -.05), (121, .25, -.06), (143, .19, -.05)):
        az, el = (0, e) if e < 90 else (180, 180 - e); b, n = at(az, el, .0), S.normal(az, el); m += lock([b - n * .05, b + n * l * .35, b + n * l * .75 + A([0, .01, lean * .4]), b + n * l * 1.15 + A([0, .03, lean])], .125, .088, (0, .3, 1), 7, 6, tip=.05, root=1.0, full=.25)
    return m


def fringe():
    c = (40, 68); return fan([(-74, 0, 0), (-50, 6, 8, dict(h=.08)), (-26, 9, 12, dict(h=.09)), (0, 13, 12, dict(h=.095)), (26, 17, 12, dict(h=.085)), (50, 10, 8), (74, 0, 0), (98, 6, 0), (128, -20, 0), (160, -26, 0), (200, -20, 0), (232, 6, 0), (262, 0, 0)], c, base=.07, rise=8)


def bowl():
    b = [(a, 21, 0) for a in range(-60, 60, 24)]; return fan(b + [(60, 14, 0, dict(e0=21)), (86, 10, 0), (112, 5, 0), (140, 0, 0), (168, -2, 0), (196, 0, 0), (222, 5, 0), (248, 10, 0), (274, 14, 0, dict(e1=21))], (0, 84), base=.105, h=.03, rise=1.5, tipth=.9)


def perm():
    m = fan([(-64, 14, 0, dict(e0=6)), (-40, 21, 6), (-14, 19, -6), (12, 22, 6), (38, 19, -6), (62, 0, 0), (92, 4, 0), (122, -12, 0), (152, -16, 0), (182, -12, 0), (212, -16, 0), (242, 4, 0), (270, 0, 0)], (10, 78), base=.09, h=.08, rise=7, vol=.05, m=10, tipth=.95)
    def wave(p):
        q = p - [0, body.HEAD['y'], 0]; d = norm(q); el = np.arcsin(np.clip(d[:, 1], -1, 1)); az = np.arctan2(d[:, 0], d[:, 2]); k = sstep(.36, .52, np.linalg.norm(q * [1, 1.15, 1.08], axis=1))
        return p + d * (np.sin(el * 13 + 1.1 * np.sin(az * 4)) * .026 * k)[:, None]
    return m.map(wave)

BANGS = lambda tip=17, h=.05: [(-56, tip - 1, 0, dict(h=h, e0=tip)), (-34, tip, 0, dict(h=h)), (-11, tip + 1, 0, dict(h=h)), (12, tip, 0, dict(h=h)), (34, tip - 1, 0, dict(h=h, e1=tip))]
SIDES = lambda v, back, r=5: [(56, v, 0, dict(e0=v + 3, e1=v + 2)), (80, v - 1, 0), (106, back, 0), (134, back - 1, 0), (162, back - 1, 0), (198, back, 0), (226, back, 0), (254, v - 1, 0), (280, v, 0, dict(e1=v + 3))]


def bob(): return fan(BANGS(16) + SIDES(-36, -38), (0, 80), base=.075, h=.045, rise=4, m=8, tipth=.9)
def tied(tip=17, base=.045):
    c = (0, 82); m = fan([(-82, 0, 0, dict(e0=14, e1=12, h=.05))] + BANGS(tip) + [(56, 0, 0, dict(e0=12, e1=14, h=.05)), (82, None, 0)], c, base=base + .02, h=.04, rise=2)
    return m + fan([(62, 6, 0, dict(e0=20)), (88, 10, 0), (112, -2, 0), (140, -10, 0), (180, -10, 0), (220, -2, 0), (248, 10, 0), (272, 6, 0, dict(e1=20)), (298, None, 0)], (180, 60), True, base=base, h=.024, rise=0, m=6)

def band(p, r, up, col='red'): return tube([A(p) - A(up) * .022, A(p) + A(up) * .022], r, r, (1, 0, .01), 8, col, 'head', 2, (1, 1))


def ponytail():
    b = at(180, 58, .02); n = norm(A([0, .8, -1])); m = tied()
    return m + band(b + n * .05, .085, n) + lock([b + n * .05, b + n * .16 + [0, .03, 0], b + [0, .02, -.29], b + [.01, -.22, -.38], b + [.02, -.48, -.33], b + [.05, -.70, -.20]], .175, .115, (0, .3, -1), 8, 9, tip=.10, root=.45, full=.45)

def twin_tails():
    m = tied()
    for s in (1, -1): b = at(s * 104, 34, .02); n = norm(A([s, .35, -.1])); m += band(b + n * .045, .072, n, 'pink') + lock([b + n * .05, b + n * .17, b + [s * .24, -.20, 0], b + [s * .21, -.47, .02], b + [s * .28, -.64, .05]], .15, .125, (0, 0, 1), 7, 8, tip=.10, root=.5, full=.42)
    return m

def long_straight(): return fan([(-54, 10, -8, dict(e0=-10, h=.07)), (-22, 24, -16, dict(h=.07)), (4, 24, 16, dict(h=.07)), (30, 10, 10, dict(e1=-10, h=.07))] + SIDES(-62, -80), (0, 72), base=.065, h=.04, rise=4, m=9, tipth=.8)


def bun():
    m = tied(24); c = at(180, 78, .13) + [0, .015, .02]; m += blob(c, (.185, .155, .185), 'HAIR', 'head', 3, 2.0, crease=180)
    a = np.linspace(-.3, 3.6, 7); m += tube([c + np.array([np.cos(q) * .15 * (1 - i * .10), .055 + i * .022, np.sin(q) * .15 * (1 - i * .10)]) for i, q in enumerate(a)], .055, .05, (0, 1, 0), 6, 'HAIR', 'head', 2, (1, 1), 0, 180)
    return m + tube([c + [np.cos(q) * .165, -.115, np.sin(q) * .165] for q in np.linspace(0, 6.28, 11)], .032, .028, (0, 1, 0), 5, 'pink', 'head', 2, (0, 0), 0, 180)


def _ring(n, q):
    a = norm(np.cross(n, [0, .3, 1])); return a * np.cos(q) + np.cross(n, a) * np.sin(q)


def two_buns():
    m = tied(17)
    for s in (1, -1): c = at(s * 62, 58, .11); m += blob(c, (.155, .145, .155), 'HAIR', 'head', 3, 2.0, crease=180) + tube([at(s * 62, 58, .035) + _ring(S.normal(s * 62, 58), q) * .12 for q in np.linspace(0, 6.28, 9)], .032, .028, S.normal(s * 62, 58), 5, 'red', 'head', 2, (0, 0), 0, 180)
    return m

def braid():
    m = tied(20); b = at(128, -6, .02); pts = spline([b, b + [.02, -.13, .04], [.41, 1.22, .05], [.40, 1.05, .20], [.36, .87, .27]], 9)
    for i, (p, q) in enumerate(zip(pts[:-1], pts[1:])): w = .098 - .004 * i; m += blob((p + q) / 2, (w, w * .86, w * .80), 'HAIR', 'head', 2, 2.0, rotm(0, 0, 32 * (-1) ** i), crease=180)
    e = pts[-1]; return m + band(e, .052, norm(pts[-1] - pts[-2]), 'red') + lock([e, e + [-.005, -.06, .01], e + [-.02, -.14, .0]], .066, .055, (0, 0, 1), 6, 4, tip=.2, root=.7)

def wavy():
    m = fan([(-54, -8, -6, dict(e0=-20, h=.08)), (-24, 25, -20, dict(h=.08)), (6, 27, 18, dict(h=.07)), (30, -8, 6, dict(e1=-20, h=.08)), (56, None, 0)], (8, 72), base=.07, rise=5, m=8)
    m += fan(SIDES(-56, -68) + [(304, None, 0)], (8, 72), base=.08, h=.055, rise=10, m=9, tipth=.8); w = lambda p: p + np.stack([np.sin(p[:, 1] * 19 + p[:, 2] * 4) * .022 * sstep(1.75, 1.45, p[:, 1]) * np.sign(p[:, 0]) * sstep(.05, .25, np.abs(p[:, 0])), 0 * p[:, 0], np.sin(p[:, 1] * 19 + 1.) * .018 * sstep(1.75, 1.45, p[:, 1])], 1)
    return m.map(w)


def pixie(): return fan([(-70, 2, 4), (-46, 14, 12, dict(h=.07)), (-18, 18, 16, dict(h=.08)), (12, 23, 16, dict(h=.075)), (42, 16, 8), (66, -4, 2), (92, 3, 8), (122, -16, 6), (152, -24, 4), (182, -24, -4), (212, -16, -6), (242, 3, -8), (268, -4, -2)], (-34, 70), base=.055, h=.05, rise=9)


def half_up():
    m = fan(BANGS(18) + SIDES(-58, -72), (180, 60), base=.055, h=.04, rise=4, m=8, tipth=.8); b = at(180, 50, .075); n = S.normal(180, 50)
    for s in (1, -1): m += lock([b, b + [s * .10, .055, -.02], b + [s * .19, .01, 0], b + [s * .11, -.045, -.01], b + [s * .01, 0, 0]], .055, .035, n, 6, 7, 'pink', tip=.6, root=.5) + lock([b, b + [s * .05, -.13, -.03], b + [s * .09, -.26, -.03]], .042, .02, n, 5, 4, 'pink', tip=.9, root=.6)
    return m + blob(b + n * .02, (.045, .045, .04), 'pink', 'head', 2) + lock([at(180, 46, .05), at(180, 24, .09), at(180, -10, .10), at(180, -40, .08)], .15, .06, (0, 0, -1), 6, 6, tip=.3, root=.5)


def whair(p):
    """Hair moves with the head; what hangs below the shoulders eases onto the chest."""
    W = np.zeros((len(p), NB)); a = sstep(1.32, .92, p[:, 1]) * .55; W[:, BI['head']] = 1 - a; W[:, BI['chest']] = a; return W


STYLES = [side_part, two_block, curly, undercut, messy, buzz, mohawk, fringe, bowl, perm, bob, ponytail, twin_tails, long_straight, bun, two_buns, braid, wavy, pixie, half_up]


def make(i): return STYLES[i]().weigh(whair)
