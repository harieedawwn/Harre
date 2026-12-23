"""Geometry kit for the Harre avatars: surfaces, sheets, tubes, blobs, weights, GLB writing.

Plain Python + numpy (no bpy), so a full rebuild takes seconds. Coordinates are glTF's: Y up, +Z front,
+X the character's left. Units are KayKit's (avatar about 2.1 tall); the `Rig` node carries the scale to metres.
Every primitive returns a Mesh; meshes add up with `+`.
"""
import json, math, struct
import numpy as np

BONES = ['root', 'hips', 'spine', 'chest', 'upperarm.l', 'lowerarm.l', 'wrist.l', 'hand.l', 'handslot.l',
         'upperarm.r', 'lowerarm.r', 'wrist.r', 'hand.r', 'handslot.r', 'head',
         'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l', 'upperleg.r', 'lowerleg.r', 'foot.r', 'toes.r']
BI = {b: i for i, b in enumerate(BONES)}
NB = len(BONES)
A = lambda x: np.asarray(x, float)


def sstep(a, b, x):
    t = np.clip((A(x) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t): return a + (b - a) * t


def norm(v, axis=-1):
    n = np.linalg.norm(v, axis=axis, keepdims=True)
    return v / np.where(n < 1e-9, 1, n)


def curve(keys, x):
    """Smooth monotone interpolation through keys [(x, a, b, ...)] -> (len(x), k)."""
    k = A(sorted(keys)); x = np.clip(A(x), k[0, 0], k[-1, 0])
    X, Y = k[:, 0], k[:, 1:]
    h = np.diff(X)[:, None]; d = np.diff(Y, axis=0) / h
    m = np.zeros_like(Y); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1):
        s = d[i - 1] * d[i]
        m[i] = np.where(s > 0, 2 * s / np.where(np.abs(d[i - 1] + d[i]) < 1e-12, 1, d[i - 1] + d[i]), 0)
    i = np.clip(np.searchsorted(X, x, 'right') - 1, 0, len(X) - 2)
    t = ((x - X[i]) / h[i, 0])[..., None]; H = h[i]
    return ((1 + 2 * t) * (1 - t) ** 2 * Y[i] + t * (1 - t) ** 2 * H * m[i]
            + t * t * (3 - 2 * t) * Y[i + 1] + t * t * (t - 1) * H * m[i + 1])


def spline(pts, n):
    """Catmull-Rom through pts (any dimension), n samples, roughly even in arc length."""
    p = A(pts)
    if len(p) == 2: return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for i in range(1, len(q) - 2):
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        a, b, c, d = q[i - 1], q[i], q[i + 1], q[i + 2]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.vstack(out + [p[-1:]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]
    return np.stack([np.interp(np.linspace(0, s[-1], n), s, out[:, k]) for k in range(out.shape[1])], 1)


# ---------------------------------------------------------------- colour: swatches and prints live in atlas.py
class Paint:
    """Resolves a colour name to uv + tint. atlas.py fills `uv_of`."""
    uv_of = None


def paint(col):
    """-> (kind, data, tint) ; kind 'flat' uv point or 'print' region"""
    t = (0, 0)
    if isinstance(col, tuple): return ('print', col, t)
    if col.startswith('SKIN'): t = (1, 0)
    if col.startswith('HAIR'): t = (0, 1)
    return ('flat', Paint.uv_of(col), t)


# ---------------------------------------------------------------- mesh
class Mesh:
    __slots__ = 'P', 'N', 'UV', 'C', 'W'      # per triangle corner: (m,3,k)

    def __init__(s, P, N, UV, C, W): s.P, s.N, s.UV, s.C, s.W = P, N, UV, C, W

    def __add__(s, o):
        if o is None or o == 0: return s
        return Mesh(*(np.concatenate([getattr(s, k), getattr(o, k)]) for k in s.__slots__))
    __radd__ = lambda s, o: s if o in (0, None) else o + s

    @property
    def tris(s): return len(s.P)

    def map(s, f, wf=None):
        """Move points with f(points Nx3); normals are recomputed from the linearised change."""
        P = s.P.reshape(-1, 3); e = 1e-4; Q = f(P)
        J = np.stack([(f(P + e * np.eye(3)[k]) - Q) / e for k in range(3)], 2)
        inv = np.linalg.pinv(J).transpose(0, 2, 1)
        N = norm(np.einsum('nij,nj->ni', inv, s.N.reshape(-1, 3)))
        flip = np.linalg.det(J).mean() < 0
        m = Mesh(Q.reshape(s.P.shape), N.reshape(s.N.shape), s.UV, s.C, s.W)
        if flip: m = Mesh(*(getattr(m, k)[:, ::-1] for k in s.__slots__))
        return m if wf is None else m.weigh(wf)

    def mirror(s):
        m = s.map(lambda p: p * [-1, 1, 1])
        idx = [BI[b[:-2] + ('.r' if b.endswith('.l') else '.l')] if b[-2:] in ('.l', '.r') else BI[b] for b in BONES]
        m.W = m.W[..., idx]
        return m

    def both(s): return s + s.mirror()

    def weigh(s, wf):
        s.W = wf(s.P.reshape(-1, 3)).reshape(s.P.shape[:2] + (NB,)); return s

    def tint(s, r=None, g=None):
        s.C = s.C.copy()
        if r is not None: s.C[..., 0] = r
        if g is not None: s.C[..., 1] = g
        return s

    def clip(s, n, d):
        """Split by the plane n.p = d. -> (below, above); attributes interpolated, so the seam never shows."""
        n = A(n); D = s.P @ n - d; out = []
        X = np.concatenate([s.P, s.N, s.UV, s.C, s.W], 2)
        for sign in (-1, 1):
            keep = []
            inside = D * sign > 0
            full = inside.all(1); keep.append(X[full])
            for t in np.where(inside.any(1) & ~full)[0]:
                poly = []
                for i in range(3):
                    j = (i + 1) % 3; a, b = D[t, i], D[t, j]
                    if a * sign > 0: poly.append(X[t, i])
                    if a * b < 0: poly.append(X[t, i] + (X[t, j] - X[t, i]) * (a / (a - b)))
                for k in range(1, len(poly) - 1): keep.append(np.stack([poly[0], poly[k], poly[k + 1]])[None])
            Y = np.concatenate(keep) if keep else X[:0]
            ar = np.linalg.norm(np.cross(Y[:, 1, :3] - Y[:, 0, :3], Y[:, 2, :3] - Y[:, 0, :3]), axis=1)
            Y = Y[ar > 1e-8]
            out.append(Mesh(Y[..., :3], norm(Y[..., 3:6]), Y[..., 6:8], Y[..., 8:10], Y[..., 10:]))
        return out

    def packed(s):
        """Indexed vertex buffers, at most 4 influences."""
        P, N, UV, C = (getattr(s, k).reshape(-1, getattr(s, k).shape[2]) for k in ('P', 'N', 'UV', 'C'))
        W = s.W.reshape(-1, NB)
        J = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, J, 1); w[w < .02] = 0
        tot = w.sum(1, keepdims=True)
        if (tot < 1e-6).any(): raise ValueError('unweighted vertices')
        w = w / tot; J = np.where(w > 0, J, 0)
        key = np.round(np.concatenate([P * 2e4, N * 60, UV * 8192, C * 255, w * 255, J], 1)).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); f = first[order]
        I = rank[inv.reshape(-1)].reshape(-1, 3)
        I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
        return dict(P=P[f], N=norm(N[f]), UV=UV[f], C=C[f], J=J[f], W=w[f], I=I)


def finish(P, T, UV, C, w, crease=62):
    """Points P(n,3), triangles T(m,3), corner uv (m,3,2), corner tint (m,3,2) -> Mesh with smooth normals."""
    Q = P[T]; fn = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); ar = np.linalg.norm(fn, axis=1)
    ok = ar > 1e-9; T, UV, C, Q, fn, ar = T[ok], UV[ok], C[ok], Q[ok], fn[ok], ar[ok]
    u = fn / ar[:, None]
    _, ids = np.unique(np.round(P * 5e4).astype(np.int64), axis=0, return_inverse=True); ids = ids.reshape(-1)[T]
    e1 = norm(np.roll(Q, -1, 1) - Q); e2 = norm(np.roll(Q, 1, 1) - Q)
    ang = np.arccos(np.clip((e1 * e2).sum(2), -1, 1))
    corner = ids.reshape(-1); face = np.repeat(np.arange(len(T)), 3); order = np.argsort(corner, kind='stable')
    cs = corner[order]; starts = np.r_[0, np.where(np.diff(cs))[0] + 1, len(cs)]
    N = np.zeros((len(corner), 3)); cc = math.cos(math.radians(crease)); an = ang.reshape(-1)
    for a, b in zip(starts[:-1], starts[1:]):
        k = order[a:b]; U = u[face[k]]; M = (U @ U.T) > cc
        N[k] = (M * an[k]) @ U
    W = w(P) if callable(w) else np.tile(np.eye(NB)[BI[w]], (len(P), 1))
    return Mesh(Q, norm(N).reshape(-1, 3, 3), UV, C, W[T])


def grid(P, col, w, close=False, uv=None, out=None, crease=62, colf=None, rep=(1, 1)):
    """P (nv,nu,3) -> quads. uv (nv,nu',2) in 0..1 for prints (nu'=nu+1 when closed).
    out: approximate outward direction per point (or None = away from each row's centre).
    colf(j,i) -> colour name overrides per quad."""
    P = A(P); nv, nu = P.shape[:2]; mu = nu if close else nu - 1
    j, i = np.meshgrid(np.arange(nv - 1), np.arange(mu), indexing='ij'); j, i = j.ravel(), i.ravel(); i2 = (i + 1) % nu
    q = np.stack([j * nu + i, j * nu + i2, (j + 1) * nu + i2, (j + 1) * nu + i], 1)
    qi = np.stack([np.stack([j, i], 1), np.stack([j, i + 1], 1), np.stack([j + 1, i + 1], 1), np.stack([j + 1, i], 1)], 1)
    n = len(q); UVq = np.zeros((n, 4, 2)); Cq = np.zeros((n, 4, 2))
    names = [colf(a, b) for a, b in zip(j, i)] if colf else [col] * n
    if uv is None:
        uu, vv = np.meshgrid(np.linspace(0, 1, mu + 1), np.linspace(0, 1, nv)); uv = np.stack([uu, vv], 2)
    uv = A(uv); cache = {}
    for k in range(n):
        c = names[k]
        if c not in cache: cache[c] = paint(c)
        kind, d, t = cache[c]
        if kind == 'flat': UVq[k] = d
        else:
            r = Paint.uv_of(d); a = uv[qi[k, :, 0], qi[k, :, 1]].copy()
            a[:, 0] *= rep[0]; a[:, 1] *= rep[1]
            if rep[0] != 1: a[:, 0] -= math.floor(a[:, 0].min() + 1e-6)
            if rep[1] != 1: a[:, 1] -= math.floor(a[:, 1].min() + 1e-6)
            a = np.clip(a, 0, 1)
            UVq[k] = [r[0], r[1]] + a * [r[2] - r[0], r[3] - r[1]]
        Cq[k] = t
    pts = P.reshape(-1, 3)
    if out is None: o = (P - P.mean(1, keepdims=True)).reshape(-1, 3)
    else: o = np.broadcast_to(A(out), P.shape).reshape(-1, 3)
    T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    # shorter diagonal on each quad
    d1 = np.linalg.norm(pts[q[:, 0]] - pts[q[:, 2]], axis=1); d2 = np.linalg.norm(pts[q[:, 1]] - pts[q[:, 3]], axis=1)
    alt = d2 < d1 - 1e-6
    sel = np.where(alt[:, None, None], [[[0, 1, 3], [1, 2, 3]]], [[[0, 1, 2], [0, 2, 3]]])
    r = np.arange(n)[:, None]
    T = np.concatenate([np.take_along_axis(q, sel[:, 0], 1), np.take_along_axis(q, sel[:, 1], 1)])
    U = np.concatenate([UVq[r, sel[:, 0]], UVq[r, sel[:, 1]]]); C = np.concatenate([Cq[r, sel[:, 0]], Cq[r, sel[:, 1]]])
    fn = np.cross(pts[T[:, 1]] - pts[T[:, 0]], pts[T[:, 2]] - pts[T[:, 0]])
    if (fn * o[T].mean(1)).sum() < 0: T, U, C = T[:, ::-1], U[:, ::-1], C[:, ::-1]
    return finish(pts, T, U, C, w, crease)


# ---------------------------------------------------------------- surfaces
class Surf:
    """A parametric surface p(u, v); u in degrees around the vertical (0 = front, + = character's left)."""
    def __init__(s, f, ev=.004): s.f, s.ev = f, ev

    def at(s, u, v, d=0.):
        u, v, d = np.broadcast_arrays(A(u), A(v), A(d)); e, ev = .4, s.ev
        p = s.f(u, v); du = s.f(u + e, v) - s.f(u - e, v); dv = s.f(u, v + ev) - s.f(u, v - ev)
        n = norm(np.cross(du, dv))
        return p + n * d[..., None]

    def normal(s, u, v): return norm(s.at(u, v, 1e-3) - s.at(u, v))


def rings(keys, n=2.35):
    """Surface from stacked superellipse rings: keys (y, rx, rz[, zc])."""
    ks = [k if len(k) == 4 else (*k, 0.) for k in keys]

    def f(u, v):
        u, v = np.broadcast_arrays(A(u), A(v)); c = curve(ks, v.reshape(-1)).reshape(v.shape + (3,)); a = np.radians(u)
        s, k = np.sin(a), np.cos(a); r = (np.abs(s) ** n + np.abs(k) ** n) ** (-1 / n)
        return np.stack([c[..., 0] * s * r, v, c[..., 2] + c[..., 1] * k * r], -1)
    return Surf(f)


def sheet(sf, S, T, uv=lambda s, t: (s, t), off=0., th=.02, col='white', rim=None, w='hips', close=False, lip=(1, 1, 1, 1),
          rep=(1, 1), colf=None, tuv=None, crease=62, round_=.4, tuck=.006):
    """A slab of cloth lying on a surface: outer face at off+th with rounded rims on its open edges.
    S, T: sample positions 0..1 (int = that many even steps); uv(s,t) -> surface coordinates.
    lip: which edges get a rim (s0, s1, t0, t1). tuv(s,t) -> print coordinates."""
    S = np.linspace(0, 1, S + 1) if isinstance(S, int) else A(S); T = np.linspace(0, 1, T + 1) if isinstance(T, int) else A(T)
    if close: S = S[:-1]
    s, t = np.meshgrid(S, T); u, v = uv(s, t); u, v = np.broadcast_arrays(A(u), A(v), s)[:2]
    ev = lambda x: x(s, t) if callable(x) else np.full(s.shape, float(x))
    O, H = ev(off), ev(th)
    mid = sf.at(u, v, O + H); half = sf.at(u, v, O + H * .45); low = sf.at(u, v, O - tuck)
    s0, s1, t0, t1 = lip
    if close: s0 = s1 = 0
    P, K = mid, 0

    def pad(P, half, low, H, axis, start, on):
        if not on: return P, half, low, H
        sl = [slice(None)] * 3; nb = [slice(None)] * 3; sl[axis] = slice(0, 1) if start else slice(-1, None)
        nb[axis] = slice(1, 2) if start else slice(-2, -1); hs = tuple(sl[:2])
        dirn = norm(P[tuple(sl)] - P[tuple(nb)]) * (H[hs] * round_)[..., None]
        a, b = half[tuple(sl)] + dirn, low[tuple(sl)]
        cat = lambda X, x, y: np.concatenate([y, x, X] if start else [X, x, y], axis)
        ex = lambda X: np.concatenate([X[tuple(sl)]] * 2 + [X] if start else [X] + [X[tuple(sl)]] * 2, axis)
        h2 = H[hs]; H = np.concatenate([h2, h2, H] if start else [H, h2, h2], axis)
        return cat(P, a, b), ex(half), ex(low), H
    x = (P, half, low, H)
    x = pad(*x, 1, True, s0); x = pad(*x, 1, False, s1); x = pad(*x, 0, True, t0); x = pad(*x, 0, False, t1)
    P = x[0]; ja, ia = 2 * t0, 2 * s0; NV, NU = s.shape
    f = tuv or (lambda a, b: (a, b))
    SS = np.r_[S, 1.] if close else S; tu, tv = f(*np.meshgrid(SS, T))
    TU = np.stack(np.broadcast_arrays(A(tu), A(tv)), 2)
    TU = np.pad(TU, ((2 * t0, 2 * t1), (2 * s0, 2 * s1), (0, 0)), mode='edge')
    rimc = rim or (col if not isinstance(col, tuple) else None)
    top_nu = NU if close else NU - 1

    def cf(j, i):
        inside = ja <= j < ja + NV - 1 and ia <= i < ia + top_nu
        if inside: return colf(j - ja, i - ia) if colf else col
        return rimc or col
    o = sf.normal(u, v); o = np.pad(o, ((2 * t0, 2 * t1), (2 * s0, 2 * s1), (0, 0)), mode='edge')
    return grid(P, col, w, close, TU, o, crease, cf, rep)


# ---------------------------------------------------------------- free-form parts
def frames(path, up):
    t = norm(np.gradient(A(path), axis=0)); up = np.broadcast_to(A(up), t.shape)
    n = norm(up - (up * t).sum(1, keepdims=True) * t); return t, n, np.cross(t, n)


def tube(path, rw, rh=None, up=(0, 1, 0), n=10, col='white', w='head', k=2., caps=(1, 1), flat=0., crease=62, colf=None, uv=None):
    """Loft along a path. rw = half width (sideways), rh = half height (along up); arrays or scalars.
    k = superellipse power, flat>0 squashes the underside, caps: rounded ends (0 = open)."""
    path = A(path); m = len(path); rw = np.broadcast_to(A(rw), m); rh = np.broadcast_to(A(rh if rh is not None else rw), m)
    t, N, B = frames(path, up); a = np.linspace(0, 2 * np.pi, n, endpoint=False) + np.pi / n * (n % 4 != 0)
    ca, sa = np.cos(a), np.sin(a); r = (np.abs(ca) ** k + np.abs(sa) ** k) ** (-1 / k); X, Y = ca * r, sa * r
    Y = np.where(Y < 0, Y * (1 - flat), Y)
    ring = lambda i, s, off: path[i] + t[i] * off + (B[i] * (X * rw[i] * s)[:, None] + N[i] * (Y * rh[i] * s)[:, None])
    rows = []
    e0, e1 = min(rw[0], rh[0]), min(rw[-1], rh[-1])
    if caps[0]: rows += [ring(0, 1e-4, -e0 * .55 * caps[0]), ring(0, .62, -e0 * .42 * caps[0])]
    rows += [ring(i, 1, 0) for i in range(m)]
    if caps[1]: rows += [ring(m - 1, .62, e1 * .42 * caps[1]), ring(m - 1, 1e-4, e1 * .55 * caps[1])]
    P = np.array(rows); c0 = 2 if caps[0] else 0
    c = np.vstack([path[:1]] * c0 + [path] + [path[-1:]] * (2 if caps[1] else 0))
    cf = (lambda j, i: colf(min(max(j - c0, 0), m - 2), i)) if colf else None
    return grid(P, col, w, True, uv, P - c[:, None], crease, cf)


def cube_sphere(n):
    """6 faces of an n x n grid on the unit sphere; order +z -z +x -x +y -y."""
    g = np.tan(np.linspace(-1, 1, n + 1) * np.pi / 4); a, b = np.meshgrid(g, g); o = np.ones_like(a)
    return [norm(np.stack(f, 2)) for f in ((a, b, o), (-a, b, -o), (o, b, -a), (-o, b, a), (a, o, -b), (a, -o, b))]


def blob(c, r, col='white', w='head', n=3, k=2., rot=None, f=None, crease=75, skip=()):
    """Rounded solid: k=2 ellipsoid, larger k = softer to harder box. rot 3x3, f = extra deform on local unit points."""
    c, r = A(c), np.broadcast_to(A(r), 3); P, D = [], []
    for i, d in enumerate(cube_sphere(n)):
        if i in skip: continue
        p = d * (np.abs(d) ** k).sum(2, keepdims=True) ** (-1 / k)
        if f: p = f(p)
        q = p * r
        if rot is not None: q, d = q @ A(rot).T, d @ A(rot).T
        P.append(q + c); D.append(d)
    m = P[0].shape[0]; pts = np.concatenate([p.reshape(-1, 3) for p in P]); o = np.concatenate([p.reshape(-1, 3) for p in D])
    tris = []
    for b in range(len(P)):
        j, i = np.meshgrid(np.arange(m - 1), np.arange(m - 1), indexing='ij'); q = b * m * m + j * m + i; q = q.ravel()
        tris += [np.stack([q, q + 1, q + m + 1], 1), np.stack([q, q + m + 1, q + m], 1)]
    T = np.concatenate(tris); fn = np.cross(pts[T[:, 1]] - pts[T[:, 0]], pts[T[:, 2]] - pts[T[:, 0]])
    bad = (fn * o[T].mean(1)).sum(1) < 0; T = np.where(bad[:, None], T[:, ::-1], T)
    kind, d, t = paint(col)
    return finish(pts, T, np.broadcast_to(A(d), (len(T), 3, 2)).copy(), np.broadcast_to(A(t), (len(T), 3, 2)).astype(float).copy(), w, crease)


def rotm(x=0, y=0, z=0):
    x, y, z = map(math.radians, (x, y, z)); cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return A([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ A([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ A([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


def plate(poly, c, n, up=(0, 1, 0), th=.02, col='white', rim=None, w='chest', bevel=.25):
    """Flat shape from a 2D outline (counter-clockwise, star-shaped about its centre) facing n."""
    p = A(poly); n = norm(A(n)); up = norm(A(up) - (A(up) @ n) * n); r = np.cross(up, n); m = p.mean(0)
    at = lambda q, h: A(c) + q[:, :1] * r + q[:, 1:] * up + n * h
    ins = m + (p - m) * (1 - bevel * .35)
    P = np.array([at(np.repeat(m[None], len(p), 0), th), at(ins, th), at(p, th * .45), at(p, -th * .3)])
    return grid(P, col, w, True, None, np.stack([np.broadcast_to(n, (len(p), 3))] * 2 + [at(p, 0) - at(np.repeat(m[None], len(p), 0), 0)] * 2),
                50, (lambda j, i: (rim or col) if j else col))


# ---------------------------------------------------------------- weights
def _w(n): return np.zeros((n, NB))


def rigid(b): return lambda p: np.tile(np.eye(NB)[BI[b]], (len(p), 1))


def w_torso(p):
    W = _w(len(p)); y = p[:, 1]; a = sstep(.50, .70, y); b = sstep(.86, 1.06, y)
    W[:, BI['hips']] = 1 - a; W[:, BI['spine']] = a * (1 - b); W[:, BI['chest']] = a * b; return W


def w_arm(p):
    W = _w(len(p)); x = np.abs(p[:, 0])
    a, b, c, d = sstep(.15, .30, x), sstep(.39, .52, x), sstep(.67, .74, x), sstep(.75, .80, x)
    for side, m in (('.l', p[:, 0] >= 0), ('.r', p[:, 0] < 0)):
        W[m, BI['chest']] = (1 - a)[m]; W[m, BI['upperarm' + side]] = (a * (1 - b))[m]
        W[m, BI['lowerarm' + side]] = (a * b * (1 - c))[m]; W[m, BI['wrist' + side]] = (a * b * c * (1 - d))[m]
        W[m, BI['hand' + side]] = (a * b * c * d)[m]
    return W


def w_leg(p):
    W = _w(len(p)); y = p[:, 1]; a, b, c = sstep(.60, .44, y), sstep(.36, .23, y), sstep(.19, .11, y); t = sstep(.06, .14, p[:, 2]) * sstep(.2, .13, y)
    for side, m in (('.l', p[:, 0] >= 0), ('.r', p[:, 0] < 0)):
        W[m, BI['hips']] = (1 - a)[m]; W[m, BI['upperleg' + side]] = (a * (1 - b))[m]
        W[m, BI['lowerleg' + side]] = (a * b * (1 - c))[m]; W[m, BI['foot' + side]] = (a * b * c * (1 - t))[m]
        W[m, BI['toes' + side]] = (a * b * c * t)[m]
    return W


def w_foot(p):
    W = _w(len(p)); t = sstep(.06, .14, p[:, 2])
    for side, m in (('.l', p[:, 0] >= 0), ('.r', p[:, 0] < 0)):
        W[m, BI['foot' + side]] = (1 - t)[m]; W[m, BI['toes' + side]] = t[m]
    return W


def w_skirt(top=.62, low=.30, amount=.9, split=.16, knee=0.):
    """Cloth hanging from the hips: follows the thigh on its side more and more towards the hem."""
    def f(p):
        W = w_torso(p); y = p[:, 1]; a = sstep(top, low, y) * amount; L = sstep(-split, split, p[:, 0])
        W *= (1 - a)[:, None]; k = sstep(.32, .08, y) * knee
        for s, m in (('.l', L), ('.r', 1 - L)):
            W[:, BI['upperleg' + s]] += a * m * (1 - k); W[:, BI['lowerleg' + s]] += a * m * k
        return W
    return f


# ---------------------------------------------------------------- GLB
class Glb:
    def __init__(s): s.j = dict(asset=dict(version='2.0', generator='harre tools/blender'), buffers=[], bufferViews=[], accessors=[]); s.b = bytearray()

    def raw(s, data):
        while len(s.b) % 4: s.b.append(0)
        s.j['bufferViews'].append(dict(buffer=0, byteOffset=len(s.b), byteLength=len(data))); s.b += data
        return len(s.j['bufferViews']) - 1

    def acc(s, a, typ, comp='f', minmax=False, normalized=False):
        dt, ct = dict(f=('<f4', 5126), H=('<u2', 5123), B=('u1', 5121), I=('<u4', 5125), b=('i1', 5120), h=('<i2', 5122))[comp]
        a = np.asarray(a).astype(dt); d = dict(bufferView=s.raw(a.tobytes()), componentType=ct, count=len(a), type=typ)
        if minmax: d['min'] = np.atleast_1d(a.min(0)).tolist(); d['max'] = np.atleast_1d(a.max(0)).tolist()
        if normalized: d['normalized'] = True
        s.j['accessors'].append(d); return len(s.j['accessors']) - 1

    def save(s, path):
        while len(s.b) % 4: s.b.append(0)
        s.j['buffers'] = [dict(byteLength=len(s.b))]; js = json.dumps(s.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(s.b)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(s.b), b'BIN\0') + s.b)


def read_glb(path):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]
    comp = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; cnt = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)

    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = cnt[a['type']]; dt = np.dtype(comp[a['componentType']])
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0) or dt.itemsize * c
        if st == dt.itemsize * c: x = np.frombuffer(B, dt, a['count'] * c, o).reshape(a['count'], c)
        else: x = np.stack([np.frombuffer(B, dt, c, o + k * st) for k in range(a['count'])])
        return x.astype(float) if a['componentType'] == 5126 else x
    return j, acc


# ---------------------------------------------------------------- quaternions (x, y, z, w), broadcasting
def qmul(a, b):
    a, b = A(a), A(b); ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def qinv(q): return A(q) * [-1, -1, -1, 1]


def qaxis(ax, deg):
    a = np.radians(A(deg)) / 2; ax = norm(A(ax)); return np.concatenate([np.broadcast_to(ax, a.shape + (3,)) * np.sin(a)[..., None], np.cos(a)[..., None]], -1)


def qmat(q):
    x, y, z, w = np.moveaxis(A(q), -1, 0)
    return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1),
                     np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1),
                     np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


def qfrom(m):
    m = A(m); t = np.trace(m)
    if t > 0: s = math.sqrt(t + 1) * 2; q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; s = math.sqrt(1 + m[i, i] - m[j, j] - m[k, k]) * 2; q = [0] * 4
        q[i] = s / 4; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s; q[3] = (m[k, j] - m[j, k]) / s
    return norm(A(q))


def slerp(a, b, t):
    a, b = A(a), A(b); d = (a * b).sum(-1, keepdims=True); b = np.where(d < 0, -b, b); d = np.clip(np.abs(d), 0, 1)
    th = np.arccos(d); s = np.sin(th); t = A(t)[..., None] if np.ndim(t) else t
    return norm(np.where(s < 1e-5, a + (b - a) * t, (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / np.where(s < 1e-5, 1, s)))
