"""The figure itself: head shape, neck, hands and the skin parts outfits leave bare."""
import numpy as np
from kit import *

# Head: half width, half height, half depth, centre height, squareness, cheek fullness
HEAD = dict(a=.500, b=.425, c=.455, y=1.655, n=2.45, cheek=.05, jaw=.02)


def head_point(d):
    h = HEAD; d = A(d); q = np.abs(d) / [h['a'], h['b'], h['c']]
    p = d * (q ** h['n']).sum(-1, keepdims=True) ** (-1 / h['n']); y = p[..., 1] / h['b']
    k = 1 + h['cheek'] * np.exp(-((y + .38) / .42) ** 2) - h['jaw'] * sstep(-.25, -1, y) - .035 * sstep(.35, 1, y)
    return p * np.stack([k, np.ones_like(k), 1 + (k - 1) * .5], -1) + [0, h['y'], .012]


def _dir(u, v):
    a, e = np.radians(u), np.radians(v); return np.stack([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)], -1)


HEADS_SURF = Surf(lambda u, v: head_point(_dir(u, v)), .4)      # u azimuth, v elevation, degrees


TORSO_KEYS = [(.40, .17, .17), (.45, .235, .20), (.55, .262, .222), (.68, .252, .215), (.84, .236, .198), (.98, .236, .188), (1.07, .228, .176), (1.13, .196, .160), (1.18, .145, .138), (1.225, .112, .118), (1.32, .108, .110)]
TORSO = rings(TORSO_KEYS)
LEGX = .165


def neck(): return sheet(TORSO, 10, 1, lambda s, t: (s * 360, 1.15 + t * .16), col='SKIN', w=lambda p: _neckw(p), close=True, lip=(0, 0, 0, 0), th=0)


def _neckw(p):
    W = np.zeros((len(p), NB)); a = sstep(1.20, 1.30, p[:, 1]); W[:, BI['chest']] = 1 - a; W[:, BI['head']] = a; return W


def chest_skin(lo=.95): return sheet(TORSO, 14, 3, lambda s, t: (s * 360, lo + t * (1.16 - lo)), col='SKIN', w=w_torso, close=True, lip=(0, 0, 0, 0), th=0)


def arm_skin(x0=.45):
    """Bare forearm from x0 outwards, joined to the hand."""
    xs = np.linspace(x0, .74, max(3, int((.74 - x0) / .10) + 2)); r = curve([(.2, .092), (.45, .084), (.62, .078), (.74, .070)], xs)[:, 0]
    return tube(np.stack([xs, np.full_like(xs, 1.107), np.zeros_like(xs)], 1), r, r, n=8, col='SKIN', w=w_arm, caps=(0, 0)).both()


def hands(col='SKIN'):
    """Mittens: a soft palm and a thumb."""
    xs = A([.72, .765, .82, .88, .93]); ry = A([.062, .074, .079, .073, .047]); rz = A([.066, .088, .098, .090, .056])
    palm = tube(np.stack([xs, 1.107 - A([0, 0, .003, .009, .017]), A([0, .002, .004, .002, -.002])], 1), rz, ry, n=8, col=col, w=w_arm, k=2.2, caps=(0, 1))
    th = tube(spline([(.765, 1.098, .055), (.805, 1.090, .108), (.850, 1.086, .128)], 3), [.036, .041, .031], n=6, col=col, w=w_arm, caps=(0, 1))
    return (palm + th).both()


def leg_skin(y0=.16, y1=.42):
    ys = np.linspace(y1, y0, max(3, int((y1 - y0) / .08) + 1)); r = curve([(.05, .082), (.16, .084), (.30, .092), (.42, .104), (.56, .116)], ys)[:, 0]
    return tube(np.stack([np.full_like(ys, LEGX), ys, curve([(.1, -.012), (.3, .006), (.55, 0)], ys)[:, 0]], 1), r, r, up=(0, 0, 1), n=8, col='SKIN', w=w_leg, caps=(0, 0)).both()


# The plane every hat sits on: tilted up at the forehead
TILT = 11.; O = A([0, HEAD['y'] + .11, 0.]); RT = rotm(-TILT, 0, 0); HAT_N = RT @ A([0, 1, 0]); HAT_D = float(HAT_N @ O)
