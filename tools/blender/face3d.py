"""The sculpted face (style 3, picked by the user 2026-12-23): small wide-set bead eyes, chunky brows, a button nose and a
real little mouth on a modelled head. No drawn textures, no blush. Expressions swap whole parts: eyes, brows, mouth, extra."""
import numpy as np
from kit import *
import body

LASH, LINE, BEAD = '#33222c', 'SKIN#9c5550', '#2c2028'
EX, EY, ER, SINK = .185, -.095, A([.050, .065, .038]), .010      # eye centre, radii, how deep it sits
NW, NH, ND, NY = .046, .036, .042, -.130                         # nose
MY, MW = -.215, .076


def g(x, y, cx, cy, rx, ry): return np.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))


def sculpt(d):
    p = body.head_point(d); x, y = p[..., 0], p[..., 1] - body.HEAD['y']; ax = np.abs(x)
    dz = -.012 * g(ax, y, EX, EY + .02, .085, .095) + .034 * g(ax, y, .255, -.225, .13, .10) + ND * g(x, y, 0, NY, NW, NH) + ND * .20 * g(x, y, 0, NY + .07, NW * .7, .08) + .012 * g(x, y, 0, MY - .085, .09, .035) - .008 * g(x, y, 0, MY, MW * 1.4, .03)
    return p + norm(d) * (dz * sstep(0, .25, p[..., 2]))[..., None]


def _normal(d):
    """smooth surface normal from the function itself, so a light mesh still shades like the sculpt"""
    d = norm(d); a = norm(np.cross(d, np.where(np.abs(d[..., 1:2]) < .9, A([0, 1, 0]), A([1, 0, 0])))); b = np.cross(d, a); e = .012
    return norm(np.cross(sculpt(norm(d + a * e)) - sculpt(norm(d - a * e)), sculpt(norm(d + b * e)) - sculpt(norm(d - b * e))))


def head(n=7):
    """front face twice as dense as the rest; its border points sit on the coarse edges, so the skin stays closed"""
    out = 0
    for i in (0, 1, 2, 3, 5):      # the top is the scalp cap below
        d = cube_sphere(2 * n if i == 0 else n)[i]; P = sculpt(d)
        if i == 0:
            for sl in ((0, slice(None)), (-1, slice(None)), (slice(None), 0), (slice(None), -1)): e = P[sl].copy(); e[1::2] = (e[:-2:2] + e[2::2]) / 2; P[sl] = e
        m = grid(P, 'SKIN', 'head', out=d, crease=180); q = m.P.reshape(-1, 3); m.N = _normal(_dir_of(q)).reshape(m.N.shape); m.N *= np.sign((m.N * norm(m.P - [0, body.HEAD['y'], 0])).sum(-1, keepdims=True)); out = out + m
    q = out.P - [0, body.HEAD['y'], 0]; d = norm(q); el, az = np.degrees(np.arcsin(d[..., 1])), np.abs(np.degrees(np.arctan2(d[..., 0], d[..., 2]))); k = ((el > 38) | ((az > 110) & (el > 4))).all(1); hc = paint('HAIR')
    out.UV[k] = hc[1]; out.C[k] = hc[2]      # the scalp wears the hair colour: a gap between clumps never shows skin
    out += sheet(body.HEADS_SURF, 12, 3, lambda s, t: (s * 360, 34 + 55.9 * t), -.040, 0, 'HAIR', None, 'head', close=True, lip=(0, 0, 0, 0), crease=180)
    c = body.HEADS_SURF.at(91, -7); R = rotm(0, 18, -6); return out + blob(c + [-.012, 0, 0], (.052, .092, .070), 'SKIN', 'head', 2, 2.1, R, crease=180, skip=(3,)).both()


def _dir_of(p): return norm((p - [0, body.HEAD['y'], .012]) / 1.)


class Front:
    """places things on the face by picture coordinates (x, y from the head centre)"""
    def __call__(s, x, y, off=0.):
        x, y = np.broadcast_arrays(A(x), A(y)); z = np.full(x.shape, .42)
        for _ in range(14): p = sculpt(norm(np.stack([x, y, z], -1))) - [0, body.HEAD['y'], 0]; z = p[..., 2] * .7 + z * .3 if _ < 13 else p[..., 2]
        P = np.stack([x, y + body.HEAD['y'], z], -1); return P + s.n(P) * np.broadcast_to(A(off), x.shape)[..., None]
    def n(s, P): q = P - [0, body.HEAD['y'], 0]; return norm(q / np.square([body.HEAD['a'], body.HEAD['b'], body.HEAD['c']]))


F = Front()


def _frame(s, k=1.):
    P = F(s * EX, EY); n = norm(F.n(P) * [1, .55, 1]); X = norm(np.cross([0, 1, 0], n)); return P - n * SINK, np.stack([X, np.cross(n, X), n], 1), ER * [k, k, 1]


def dome(c, r, R, col, at_=(0, 0), ang=.995, off=0., n=12, m=3, sq=1.):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); rr = np.sin(np.linspace(1e-3, 1, m + 1) * np.pi / 2)[:, None] * ang; x, y = at_[0] + rr * np.cos(a), at_[1] + rr * np.sin(a) * sq
    d = np.stack([x, y, np.sqrt(np.clip(1 - x * x - y * y, 0, 1))], -1); return grid((d * (A(r) + off)) @ A(R).T + c, col, 'head', True, None, np.broadcast_to(d @ A(R).T, d.shape), 180)


def arc(s, pts, w=.0125, taper=.5, col=LASH, sides=5, lift=.010):
    """a line of the eye itself, a soft raised bead of dark vinyl. pts in units of the eye radius, x outwards"""
    q = spline(A(pts), 8); t = np.linspace(-1, 1, 8); P = F(s * (EX + q[:, 0] * ER[0]), EY + q[:, 1] * ER[1], np.full(8, lift)); k = 1 - taper * t * t; return tube(P, w * k, w * .8 * k, F.n(P), sides, col, 'head', 2, (1, 1), 0, 180)


def bead(s, k=1., girl=False, lid=None, tilt=0., low=None):
    c, R, r = _frame(s, k); m = dome(c, r, R, BEAD) + dome(c, r, R, '#ffffff', (.27, .36), .25, .004, 8, 1)
    if lid is not None:      # a soft eyelid: skin that comes down over the bead, edge drawn by a dark lash line
        for cut, side in ((lid, 1), (low, -1)):
            if cut is None: continue
            lr = r * 1.10 + [.006, .006, .007]; bow = .5 * side * lr[1] / lr[2]; n = A([(tilt * s if side > 0 else 0) * lr[1] / lr[0], 1, -bow]); cut0 = cut - .5 * side * np.sqrt(max(1 - cut * cut, 0))
            m = m + blob((0, 0, 0), lr, 'SKIN', 'head', 3, 2, crease=180, skip=(1,)).clip(norm(n), cut0 * lr[1] / np.linalg.norm(n))[1 if side > 0 else 0].map(lambda p: p @ R.T + c)
            a = n * lr; h = np.linalg.norm(a); u = a / h; d = cut0 * lr[1] / h; e1 = norm(A([1, 0, 0]) - u[0] * u); e2 = np.cross(u, e1); e2 = e2 * np.sign(e2[2]); th = np.pi / 2 - np.linspace(-1, 1, 7) * np.pi / 2 * .97; rad = np.sqrt(max(1 - d * d, 0))
            P = (u * d + rad * (np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2)) * lr @ R.T + c; w = (.0085 if side > 0 else .005) * (1 - .5 * np.linspace(-1, 1, 7) ** 2); m += tube(P, w, w, R[:, 2], 4, LASH if side > 0 else 'SKIN#e6b8a8', 'head', 2, (1, 1), 0, 180)
    if girl:
        y = .62 if lid is None else min(.62, lid * .9 + .05); m += arc(s, [(.62, y), (1.05, y + .10), (1.50, y + .42)], .0095, .55, sides=4, lift=.008)
    return m


def eyes(kind, girl=False):
    m = 0
    for s in (1, -1):
        k = kind
        if kind == 'wink': k = 'open' if s > 0 else 'happy'
        if k == 'open': e = bead(s, 1, girl)
        elif k == 'wide': e = bead(s, 1.20, girl)
        elif k == 'half': e = bead(s, 1.06, girl, .18, -.06)
        elif k == 'droopy': e = bead(s, 1.04, girl, -.22, .05)
        elif k == 'sad': e = bead(s, 1.10, girl, .52, .30)
        elif k == 'angry': e = bead(s, 1.06, girl, .36, -.40)
        elif k == 'happy': e = arc(s, [(-1.25, -.34), (-.62, .34), (0, .52), (.62, .34), (1.25, -.34)], .0145)
        elif k == 'closed': e = arc(s, [(-1.2, .12), (-.6, -.30), (0, -.42), (.6, -.30), (1.2, .12)], .0135)
        elif k == 'tight': e = arc(s, [(1.15, .75), (.1, .30), (-1.0, .02)], .0135, .35) + arc(s, [(1.15, -.70), (.1, -.27), (-1.0, .02)], .0135, .35)
        elif k == 'dizzy':
            a = np.linspace(.6, 11.5, 19); q = np.stack([np.cos(a), np.sin(a)], 1) * (a / 11.5 * 1.25)[:, None]; P = F(s * EX + q[:, 0] * ER[0] * 1.15, EY + q[:, 1] * ER[1] * .95, np.full(19, .008)); e = tube(P, .0082, .0075, F.n(P), 4, LASH, 'head', 2, (1, 1), 0, 180)
        if girl and k in ('happy', 'closed'): y = -.34 if k == 'happy' else .10; e += arc(s, [(1.05, y + .06), (1.45, y + .10), (1.85, y + .30)], .0095, .55, sides=4)
        m = m + e
    return m


BROWS = dict(soft=(.000, .02, .016), up=(.022, .03, .024), sad=(.006, .42, .002), angry=(-.022, -.42, .002), flat=(-.010, -.05, .003), smug=((-.018, -.18, .004), (.030, .06, .026)), high=(.042, .06, .030))


def brows(kind):
    m = 0; b = BROWS[kind]
    for i, s in enumerate((1, -1)):
        h, slope, ar = b[i] if isinstance(b[0], tuple) else b; t = np.linspace(-1, 1, 6); x = EX + t * .049; y = EY + .118 + h - slope * t * .049 + ar * (1 - t * t); P = F(s * x, y, np.full(6, .010)); k = curve([(-1, .70), (-.3, 1), (.5, .74), (1, .26)], t)[:, 0]
        m = m + tube(P, .0175 * k, .0165 * k, F.n(P), 6, 'HAIR#8d8488', 'head', 2.4, (1, 1), 0, 180)
    return m


def _line(x, y, r=.0088, taper=.45):
    t = np.linspace(-1, 1, len(x)); P = F(x, MY + A(y), np.full(len(x), .001)); k = 1 - taper * np.abs(t) ** 3; return tube(P, r * k, r * k, F.n(P), 5, LINE, 'head', 2, (1, 1), 0, 180)


def _open(W, lo, hi, tongue=True, teeth=True, n=9):
    a = np.sin(np.linspace(-1, 1, n) * np.pi / 2); L, H = lo(a), hi(a); v = np.linspace(0, 1, 5)[:, None]; up = [0, 0, 1]
    m = grid(F(np.broadcast_to(a * W, (5, n)), MY + L + (H - L) * v, .004), 'SKIN#7c2f3a', 'head', out=up, crease=180)
    if tongue: k = np.linspace(0, 1, 4)[:, None]; m += grid(F(np.broadcast_to(a * W * .76, (4, n)), MY + L * .97 + (H - L) * .44 * k * np.sqrt(np.clip(1 - (a / 1.05) ** 2, 0, 1)), .008 + .008 * np.sin(np.pi * k) * np.ones((1, n))), '#ec7f80', 'head', out=up, crease=180)
    if teeth: k = np.linspace(0, 1, 3)[:, None]; b = a * .84; m += grid(F(np.broadcast_to(b * W, (3, n)), MY + hi(b) - .002 - k * .024 * np.sqrt(np.clip(1 - b ** 4, 0, 1)), .008 + .004 * np.sin(np.pi * k) * np.ones((1, n))), '#fffaf0', 'head', out=up, crease=180)
    P = F(np.r_[a * W, a[-2:0:-1] * W], MY + np.r_[L, H[-2:0:-1]], .003); P = np.vstack([P, P[:1]]); return m + tube(P, .0078, .0078, F.n(P), 5, LINE, 'head', 2, (0, 0), 0, 180)


def mouth(kind):
    t = np.linspace(-1, 1, 9); w = MW; bowl = lambda top, dep, p=2.3: (lambda a: top - dep * np.sqrt(np.clip(1 - np.abs(a) ** p, 0, 1)))
    if kind == 'soft': return _line(t * w * .72, .016 * t * t - .006)
    if kind == 'smile': return _line(t * w, .028 * t * t - .012)
    if kind == 'proud': return _line(t * w * 1.05, .030 * t * t - .014, .0098)
    if kind == 'smirk': return _line(t * w * .95 + .012, .014 * t + .022 * np.maximum(t, 0) ** 2 - .006)
    if kind == 'frown': return _line(t * w * .78, -.024 * t * t + .010)
    if kind == 'line': return _line(t * w * .72, -.004 * t * t, .0098)
    if kind == 'pout': return _line(t * w * .55, -.022 * t * t + .012, .0105) + blob(F(0, MY - .026, .002), (.024, .009, .010), 'SKIN#eeb3a4', 'head', 1, 2, crease=180)
    if kind == 'wobble': u = np.linspace(-1, 1, 13); return _line(u * w * .95, .010 * np.sin(u * 7.5))
    if kind == 'shy': u = np.linspace(-1, 1, 11); return _line(u * w * .50, .010 - .016 * np.abs(np.sin(u * np.pi)), .0082)
    if kind == 'kiss': return blob(F(0, MY + .008, .004), (.028, .019, .020), 'SKIN#dd6f6c', 'head', 2, 2, crease=180) + blob(F(0, MY - .018, .004), (.025, .018, .020), 'SKIN#dd6f6c', 'head', 2, 2, crease=180)
    if kind == 'yawn': return _open(w * .40, lambda a: -.036 * np.sqrt(1 - a * a + 1e-9), lambda a: .026 * np.sqrt(1 - a * a + 1e-9), True, False)
    if kind == 'wow': return _open(w * .44, lambda a: -.054 * np.sqrt(1 - a * a + 1e-9), lambda a: .036 * np.sqrt(1 - a * a + 1e-9), True, False)
    if kind == 'grin': return _open(w * 1.02, bowl(.020, .066), lambda a: .020 - .012 * (1 - a * a))
    if kind == 'laugh': return _open(w * 1.16, bowl(.030, .108), lambda a: .030 - .012 * (1 - a * a))
    if kind == 'dazed': return _open(w * .85, lambda a: .004 + .012 * a - .046 * np.sqrt(np.clip(1 - a ** 4, 0, 1)), lambda a: .004 + .012 * a + .010 * np.sin(a * 5) * (1 - a * a), True, False)
    raise KeyError(kind)


def tears():
    """two fat glassy drops at the outer corners"""
    m = 0
    for s in (1, -1): m = m + blob(F(s * (EX + .062), EY - .062, .006), (.019, .027, .014), '#8fd0f7', 'head', 2, 2, f=lambda p: np.stack([p[..., 0] * (1 - .62 * sstep(-.1, 1, p[..., 1])), p[..., 1] * (1 + .35 * (p[..., 1] > 0)), p[..., 2]], -1), crease=180) + blob(F(s * (EX + .062) - .006, EY - .070, .019), (.005, .007, .003), '#ffffff', 'head', 1, 2, crease=180)
    return m


EYES = ['open', 'wide', 'half', 'droopy', 'sad', 'angry', 'happy', 'closed', 'tight', 'dizzy', 'wink']
MOUTHS = ['soft', 'smile', 'grin', 'laugh', 'smirk', 'proud', 'wow', 'wobble', 'frown', 'line', 'yawn', 'shy', 'pout', 'kiss', 'dazed']
_e = lambda e, b, m, x=None: dict(eyes=e, brows=b, mouth=m, extra=x)
EXPR = dict(neutral=_e('open', 'soft', 'soft'), smile=_e('open', 'up', 'smile'), laugh=_e('happy', 'up', 'laugh'), proud=_e('closed', 'up', 'proud'), smug=_e('half', 'smug', 'smirk'), wink=_e('wink', 'up', 'grin'), surprised=_e('wide', 'high', 'wow'), worried=_e('open', 'sad', 'wobble'),
            sad=_e('sad', 'sad', 'frown'), cry_happy=_e('happy', 'sad', 'laugh', 'tears'), determined=_e('angry', 'angry', 'line'), sleepy=_e('droopy', 'soft', 'yawn'), shy=_e('closed', 'sad', 'shy'), angry_cute=_e('angry', 'angry', 'pout'), kiss=_e('wink', 'up', 'kiss'), dizzy=_e('dizzy', 'sad', 'dazed'))
BLINKS = ['open', 'wide', 'half', 'droopy', 'sad', 'angry']


def make(expr='smile', girl=False):
    e = EXPR[expr]; return head() + eyes(e['eyes'], girl) + brows(e['brows']) + mouth(e['mouth']) + (tears() if e['extra'] else 0)


def meta(): return dict(expressions=EXPR, blink='closed', blinks=BLINKS, femaleSuffix='_f', nodes=dict(eyes='eyes_<name>[_f]', brows='brows_<name>', mouth='mouth_<name>', extra='extra_<name>'))
