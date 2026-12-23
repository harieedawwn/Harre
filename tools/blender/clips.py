"""Forward kinematics on the KayKit rig, in the kit's own units."""
import numpy as np
from kit import *

SRC = 'src/adv/addons/kaykit_character_pack_adventures/Characters/gltf/Rogue.glb'


class Rig:
    def __init__(s, path):
        s.j, s.acc = read_glb(path); N = s.j['nodes']; ix = {n['name']: i for i, n in enumerate(N)}; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}
        s.nodes = {b: ix[b] for b in BONES}; s.parent = [BI.get(N[par[ix[b]]]['name'], -1) for b in BONES]
        s.t = A([N[ix[b]].get('translation', [0, 0, 0]) for b in BONES]); s.q = A([N[ix[b]].get('rotation', [0, 0, 0, 1]) for b in BONES])
        s.order = sorted(range(NB), key=lambda i: s.depth(i)); s.rest = s.fk(s.t, s.q); s.inv = np.linalg.inv(s.rest)

    def depth(s, i): return 0 if s.parent[i] < 0 else 1 + s.depth(s.parent[i])

    def fk(s, t, q):
        """t, q: (..., NB, 3|4) local -> world matrices (..., NB, 4, 4)"""
        t, q = A(t), A(q); M = np.zeros(t.shape[:-1] + (4, 4)); M[..., :3, :3] = qmat(q); M[..., :3, 3] = t; M[..., 3, 3] = 1; W = np.empty_like(M)
        for i in s.order: W[..., i, :, :] = M[..., i, :, :] if s.parent[i] < 0 else W[..., s.parent[i], :, :] @ M[..., i, :, :]
        return W

    def clip(s, name, times):
        """Sample a source clip -> t, q arrays (len(times), NB, .)"""
        a = next(x for x in s.j['animations'] if x['name'] == name); T = np.tile(s.t, (len(times), 1, 1)); Q = np.tile(s.q, (len(times), 1, 1)); inv = {v: BI[k] for k, v in s.nodes.items()}
        for c in a['channels']:
            b = inv.get(c['target']['node'])
            if b is None or c['target']['path'] == 'scale': continue
            sm = a['samplers'][c['sampler']]; x = s.acc(sm['input'])[:, 0]; y = s.acc(sm['output']); tt = np.clip(times, x[0], x[-1]); i = np.clip(np.searchsorted(x, tt, 'right') - 1, 0, max(len(x) - 2, 0)); k = np.minimum(i + 1, len(x) - 1)
            f = np.where(x[k] > x[i], (tt - x[i]) / np.maximum(x[k] - x[i], 1e-9), 0)
            if c['target']['path'] == 'translation': T[:, b] = y[i] + (y[k] - y[i]) * f[:, None]
            else: Q[:, b] = slerp(y[i], y[k], f)
        return T, Q

    def length(s, name): return max(s.acc(m['input']).max() for m in next(x for x in s.j['animations'] if x['name'] == name)['samplers'])

    def skin(s, t, q): return s.fk(t, q) @ s.inv


def deform(mesh, M):
    """Skin a Mesh with (NB,4,4) matrices -> positions, normals per corner."""
    W = mesh.W.reshape(-1, NB); X = np.einsum('ni,ijk->njk', W, M); P = mesh.P.reshape(-1, 3)
    p = np.einsum('njk,nk->nj', X[:, :3, :3], P) + X[:, :3, 3]; n = norm(np.einsum('njk,nk->nj', X[:, :3, :3], mesh.N.reshape(-1, 3))); return p, n


# ---------------------------------------------------------------- authored motion
def eul(e): return rotm(*e) if e is not None else np.eye(3)


class Poser:
    """Turns a readable pose into KayKit joint rotations. Everything is in the character's own axes and the kit's units.
    hips (x,y,z) offset, hr/sp/ch/hd = (pitch forward, yaw left, roll) degrees; L/R = wrist target (outward, up, forward) as if the
    chest had not moved; Lp/Rp = where the elbow points; lf/rf = foot target (outward, up, forward, toe pitch, toe-out yaw), planted in the world."""
    REST = dict(hips=(0, 0, 0), hr=(0, 0, 0), sp=(0, 0, 0), ch=(0, 0, 0), hd=(0, 0, 0), L=(.46, .70, .06), R=(.46, .70, .06), Lp=(.6, -.2, -1), Rp=(.6, -.2, -1), Lw=(0, 0, 0), Rw=(0, 0, 0), lf=(.171, 0, 0, 0, 4), rf=(.171, 0, 0, 0, 4))

    def __init__(s, rig): s.r = rig; s.Rw = rig.rest[:, :3, :3]; s.P = rig.rest[:, :3, 3]

    def solve(s, pose):
        p = {**s.REST, **pose}; r = s.r; D = {b: np.eye(3) for b in BONES}; D['hips'] = eul(p['hr']); D['spine'] = eul(p['sp']); D['chest'] = eul(p['ch']); D['head'] = eul(p['hd'])
        for side, sg in (('.l', 1), ('.r', -1)):
            t = A(p['L' if sg > 0 else 'R'], ) * [sg, 1, 1]; pole = A(p['Lp' if sg > 0 else 'Rp']) * [sg, 1, 1]; U, W2 = s.limb(s.P[BI['upperarm' + side]], t, pole, .2425, .2595, A([sg, 0, 0]), A([0, -sg, 0]))
            D['upperarm' + side], D['lowerarm' + side] = U, W2; D['wrist' + side] = eul(A(p['Lw' if sg > 0 else 'Rw']) * [1, sg, sg])
        H = D['hips']; h0 = s.P[BI['hips']]; hp = h0 + A(p['hips'])
        for side, sg in (('.l', 1), ('.r', -1)):
            f = p['lf' if sg > 0 else 'rf']; ank = A([sg * f[0], s.P[BI['foot.l']][1] + f[1], s.P[BI['foot.l']][2] + f[2]]); F_ = rotm(0, sg * f[4], 0) @ rotm(f[3], 0, 0); t = H.T @ (ank - hp) + h0
            U, W2 = s.limb(s.P[BI['upperleg' + side]], t, H.T @ (rotm(0, sg * f[4], 0) @ A([0, .1, 1.])), .2275, .1495, A([0, -1, 0]), A([1, 0, 0])); D['upperleg' + side], D['lowerleg' + side] = U, W2; D['foot' + side] = W2.T @ U.T @ H.T @ F_
        q = np.array(r.q); t = np.array(r.t)
        for b in BONES:
            i = BI[b]; k = r.parent[i]
            if k >= 0 and not np.allclose(D[b], np.eye(3)): q[i] = qfrom(s.Rw[k].T @ D[b] @ s.Rw[i])
        k = r.parent[BI['hips']]; t[BI['hips']] = r.t[BI['hips']] + s.Rw[k].T @ A(p['hips']); return t, q

    @staticmethod
    def limb(o, t, pole, l1, l2, d0, n0):
        v = t - o; L = np.linalg.norm(v); d = v / max(L, 1e-6); L = np.clip(L, abs(l1 - l2) + .02, (l1 + l2) * .995); a = np.arccos(np.clip((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1)); b = np.pi - np.arccos(np.clip((l1 * l1 + l2 * l2 - L * L) / (2 * l1 * l2), -1, 1))
        e = pole - (pole @ d) * d; e = e / max(np.linalg.norm(e), 1e-6); u = d * np.cos(a) + e * np.sin(a); n = np.cross(e, d); n = n / np.linalg.norm(n); n = -np.cross(d, e)
        fr = lambda x, y: np.stack([x, y, np.cross(x, y)], 1); U = fr(u, n) @ fr(d0, n0).T; ax = n0; c, s_ = np.cos(b), np.sin(b); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return U, np.eye(3) + s_ * K + (1 - c) * K @ K


def keys(ks, loop=False):
    """[(time, pose dict)] -> f(t) with eased, overlapping interpolation of every channel"""
    full = [(t, {**Poser.REST, **p}) for t, p in ks]
    def f(t):
        out = {}
        for c in Poser.REST: out[c] = tuple(curve([(k[0], *k[1][c]) for k in full], [t])[0])
        return out
    return f


def add(p, **k): return {**p, **{c: tuple(A(p[c]) + A(v)) for c, v in k.items()}}
S_ = lambda t, T, ph=0.: float(np.sin(2 * np.pi * (t / T + ph)))
def held(ks, at, T, extra=None, rate=1.):
    """moves into a pose by `at` seconds, then holds it breathing"""
    f = keys(ks)
    def g(t):
        b = float(sstep(at * .8, at, t)) * S_(t - at, 1.5 / rate); p = add(f(min(t, ks[-1][0])), ch=(-1.2 * b, 0, 0), hips=(0, .006 * b, 0), L=(0, .008 * b, 0), R=(0, .008 * b, 0), hd=(1.0 * b, 0, 0)); return extra(t, p) if extra else p
    return g


FOOT = lambda x=.171, y=0., z=0., p=0., yaw=4.: (x, y, z, p, yaw)
def _clips():
    C = {}; st = dict(L=(.44, .68, .06), R=(.44, .68, .06))
    # idles
    C['Idle_Look'] = (3.2, True, keys([(0, st), (.45, dict(st, hd=(0, 34, 3), ch=(0, 9, 0), hips=(.02, 0, 0))), (1.25, dict(st, hd=(-3, 36, 4), ch=(0, 10, 0), hips=(.02, 0, 0))), (1.8, dict(st, hd=(2, -34, -4), ch=(0, -10, 0), hips=(-.02, 0, 0))), (2.6, dict(st, hd=(-4, -36, -5), ch=(0, -10, 0), hips=(-.02, 0, 0))), (3.2, st)]))
    up = dict(L=(.40, 1.60, -.02), R=(.40, 1.60, -.02), Lp=(1, 0, -.4), Rp=(1, 0, -.4), ch=(-13, 0, 0), sp=(-7, 0, 0), hd=(-9, 0, 0), hips=(0, .012, .01))
    C['Idle_Stretch'] = (3.0, True, keys([(0, st), (.30, dict(st, hips=(0, -.03, 0), ch=(7, 0, 0), hd=(6, 0, 0))), (.95, up), (1.35, dict(up, ch=(-12, 0, 11), hd=(-8, 0, 8))), (1.80, dict(up, ch=(-12, 0, -11), hd=(-8, 0, -8))), (2.30, dict(st, hips=(0, -.025, 0), ch=(6, 0, 0), L=(.52, .75, .05), R=(.52, .75, .05))), (3.0, st)]))
    ph = dict(R=(.10, 1.02, .40), Rp=(1, -.8, -.2), L=(.40, .69, .05), hd=(17, -5, 0), ch=(4, 0, 0), sp=(3, 0, 0)); tap = keys([(0, ph), (1.2, dict(ph, hd=(15, -4, 5))), (2.4, ph)])
    C['Idle_Phone'] = (2.4, True, lambda t: add(tap(t), R=(.010 * S_(t, .3), .010 * S_(t, .4), 0), hips=(.012 * S_(t, 2.4), 0, 0)))
    # locomotion with attitude
    def silly(t):
        T = .8; a = S_(t, T); b = S_(t, T, .25); return dict(L=(.62 + .06 * b, 1.38 + .22 * a, .05 + .12 * b), R=(.62 - .06 * b, 1.38 - .22 * a, .05 - .12 * b), Lp=(1, -.4, -.3), Rp=(1, -.4, -.3), hd=(-9, 6 * a, 10 * a), ch=(-5, 9 * a, -7 * a))
    C['Run_Silly'] = ('Running_A', silly)
    # gestures
    wv = dict(R=(.62, 1.44, .10), Rp=(1, -.7, -.2), ch=(0, 0, 4), hd=(-3, 0, -7), L=(.44, .68, .04), hips=(.02, 0, 0)); k = keys([(0, st), (.28, wv), (1.5, wv), (1.8, st)])
    C['Wave'] = (1.8, True, lambda t: add(k(t), R=(.13 * S_(t - .28, .42) * float(sstep(.1, .35, t) * sstep(1.65, 1.4, t)), 0, 0), hd=(0, 0, 3 * S_(t, .84))))
    C['Clap'] = (.8, True, lambda t: dict(L=(.085 + .13 * (.5 + .5 * S_(t, .4, .25)), .98, .37), R=(.085 + .13 * (.5 + .5 * S_(t, .4, .25)), .98, .37), Lp=(1, -.7, -.2), Rp=(1, -.7, -.2), hips=(0, -.010 + .012 * S_(t, .4), 0), hd=(-3, 0, 6 * S_(t, .8)), ch=(-2, 0, 3 * S_(t, .8))))
    cr = dict(hips=(0, -.135, -.05), hr=(16, 0, 0), sp=(10, 0, 0), ch=(9, 0, 0), hd=(-28, 0, 0), L=(.33, .78, .32), R=(.33, .78, .32), Lp=(1, -.3, -.5), Rp=(1, -.3, -.5), lf=FOOT(.20, 0, .06, 0, 14), rf=FOOT(.20, 0, -.06, 0, 14))
    C['Crouch_Idle'] = (2.0, True, lambda t: add({**Poser.REST, **cr}, hips=(0, .008 * S_(t, 1.), 0), hd=(2 * S_(t, 1.), 13 * S_(t, 2.), 0), ch=(1.5 * S_(t, 1.), 0, 0)))
    hide = dict(cr, hips=(-.05, -.12, -.03), hd=(-22, 0, 0)); out = dict(cr, hips=(.12, -.085, -.02), hr=(12, 0, -9), sp=(8, 0, -8), ch=(6, 0, -10), hd=(-20, 12, -10), L=(.52, .98, .26), R=(.30, .86, .34))
    C['Peek'] = (2.6, True, keys([(0, hide), (.35, dict(hide, hips=(-.07, -.14, -.03))), (.75, out), (1.20, dict(out, hd=(-20, 26, -8))), (1.65, dict(out, hd=(-20, -8, -12))), (1.95, dict(out, hd=(-22, 8, -10))), (2.2, dict(hide, hips=(-.07, -.14, -.03))), (2.6, hide)]))
    ce = dict(L=(.155, 1.44, .50), R=(.155, 1.44, .50), Lp=(1, -.5, -.1), Rp=(1, -.5, -.1), hd=(15, 0, 0), ch=(6, 0, 0), sp=(4, 0, 0), hips=(0, -.02, 0))
    C['Cover_Eyes'] = (1.6, True, lambda t: add({**Poser.REST, **ce}, hd=(1.5 * S_(t, .8), 7 * S_(t, 1.6), 0), ch=(0, 3 * S_(t, 1.6), 0), hips=(.012 * S_(t, 1.6), .006 * S_(t, .8), 0)))
    air = dict(hips=(0, .13, -.03), ch=(-13, 0, 0), sp=(-7, 0, 0), hd=(-10, 0, 0), L=(.66, 1.33, .08), R=(.66, 1.33, .08), Lp=(1, -.6, -.4), Rp=(1, -.6, -.4), lf=FOOT(.23, .11, .02, 22, 14), rf=FOOT(.23, .11, -.02, 22, 14)); land = dict(hips=(0, -.07, -.06), ch=(-5, 0, 0), hd=(-5, 0, 0), L=(.52, 1.10, .22), R=(.52, 1.10, .22), lf=FOOT(.21, 0, .0, 0, 12), rf=FOOT(.21, 0, 0, 0, 12))
    C['Startled'] = (1.0, False, keys([(0, st), (.09, dict(st, hips=(0, -.06, 0), ch=(6, 0, 0))), (.24, air), (.42, land), (.58, dict(land, hips=(0, -.03, -.05), L=(.34, 1.02, .34), R=(.34, 1.02, .34))), (1.0, dict(land, hips=(0, -.025, -.05), L=(.33, 1.0, .34), R=(.33, 1.0, .34), hd=(-3, 0, 4)))]))
    f = dict(L=(.56, 1.42, .06), R=(.56, 1.42, .06), Lp=(1, -.8, -.1), Rp=(1, -.8, -.1)); c0 = dict(f, hips=(0, -.035, 0), ch=(-5, 0, 0), hd=(-6, 0, 0)); shrug = dict(L=(.56, .98, .28), R=(.56, .98, .28), Lp=(.5, -1, -.4), Rp=(.5, -1, -.4), hd=(4, 0, 13), ch=(0, 0, 3), hips=(.015, -.01, 0))
    C['Caught'] = (2.2, False, keys([(0, st), (.10, dict(st, hips=(0, -.05, 0), hd=(8, 0, 0))), (.26, dict(c0, hips=(0, .05, 0), lf=FOOT(.18, .04, 0, 12), rf=FOOT(.18, .04, 0, 12))), (.40, c0), (1.0, dict(c0, hd=(-4, 10, 0))), (1.35, dict(shrug, hips=(.015, -.035, 0))), (1.6, shrug), (2.2, dict(shrug, hd=(5, 0, 11)))]))
    # tug of war: rope along the character's forward axis, held at y .80
    pi = dict(L=(.05, .83, .44), R=(.05, .83, .25), Lp=(1, -.6, -.3), Rp=(1, -.6, -.5), hips=(0, -.055, -.10), hr=(-7, 0, 0), sp=(-5, 0, 0), ch=(-3, 14, 0), hd=(8, -12, 0), lf=FOOT(.18, 0, .24, 0, 6), rf=FOOT(.19, 0, -.15, 0, 26))
    C['Pull_Idle'] = (1.6, True, lambda t: add({**Poser.REST, **pi}, hips=(0, .008 * S_(t, .8), -.012 * S_(t, 1.6)), hd=(1.5 * S_(t, .8), 4 * S_(t, 1.6), 0), L=(0, .008 * S_(t, .8), 0), R=(0, .008 * S_(t, .8), 0)))
    ps = dict(pi, hips=(0, -.13, -.27), hr=(-22, 0, 0), sp=(-9, 0, 0), ch=(-4, 16, 0), hd=(22, -14, 0), L=(.05, .86, .38), R=(.05, .86, .19), lf=FOOT(.19, 0, .22, -14, 6), rf=FOOT(.20, 0, -.05, -8, 24))
    def strain(t): h = max(0., S_(t, .9)); q = .5 + .5 * S_(t, .9, -.12); return add({**Poser.REST, **ps}, hips=(.006 * S_(t, .15), -.030 * h, -.055 * q), hr=(-6 * h, 0, 0), hd=(5 * h, 0, 4 * S_(t, .45)), L=(0, 0, -.05 * h), R=(0, 0, -.05 * h))
    C['Pull_Strain'] = (.9, True, strain)
    # dances
    def dA(t):      # side step bounce with alternating arm pumps
        T = 1.0; a = S_(t, T); b = abs(S_(t, T)); lift = lambda x: max(0., x) * .07; return dict(hips=(.07 * a, -.045 + .045 * b, 0), hr=(0, 6 * a, -4 * a), ch=(0, -8 * a, 9 * a), hd=(0, 8 * a, -9 * a), L=(.40 + .1 * a, 1.05 + .30 * a, .30), R=(.40 - .1 * a, 1.05 - .30 * a, .30), Lp=(1, -.6, -.3), Rp=(1, -.6, -.3), lf=FOOT(.20, lift(-a), 0, 14 * max(0, -a), 12), rf=FOOT(.20, lift(a), 0, 14 * max(0, a), 12))
    def dB(t):      # the wave: both arms sweep overhead, knees in and out
        T = 1.2; a = S_(t, T); d = S_(t, T / 2, .1); return dict(hips=(.05 * a, -.04 + .025 * d, 0), hr=(0, 10 * a, 0), ch=(-5, 0, -14 * a), hd=(-4, 0, 12 * a), L=(.56 - .08 * a, 1.46 + .10 * a, .06), R=(.56 + .08 * a, 1.46 - .10 * a, .06), Lp=(1, -.4, -.3), Rp=(1, -.4, -.3), lf=FOOT(.21, 0, 0, 12 * max(0, -a), 14 + 8 * a), rf=FOOT(.21, 0, 0, 12 * max(0, a), 14 - 8 * a))
    def dC(t):      # shuffle: elbows pumping, twisting hips, little kicks
        T = .8; a = S_(t, T); b = S_(t, T, .25); return dict(hips=(0, -.03 + .03 * abs(b), 0), hr=(4, 20 * a, 0), sp=(3, -14 * a, 0), ch=(2, -16 * a, 0), hd=(-6, 10 * a, 6 * b), L=(.36, .90 + .06 * b, .16 + .20 * a), R=(.36, .90 - .06 * b, .16 - .20 * a), Lp=(1, -.1, -1), Rp=(1, -.1, -1), lf=FOOT(.18, .10 * max(0, a), .17 * max(0, a), -20 * max(0, a), 10), rf=FOOT(.18, .10 * max(0, -a), .17 * max(0, -a), -20 * max(0, -a), 10))
    C['Dance_A'], C['Dance_B'], C['Dance_C'] = (2.0, True, dA), (2.4, True, dB), (1.6, True, dC)
    # poses: anticipation, a snap with a little overshoot, then a held breath
    def pose(name, p, at=.45, ant=None, T=2.0, over=1.10, extra=None, ks=None):
        base = {**Poser.REST, **st}; p = {**Poser.REST, **p}; ant = ant or dict(st, hips=(0, -.05, 0), ch=(7, 0, 0), hd=(5, 0, 0)); ov = {c: tuple(A(base[c]) + (A(p[c]) - A(base[c])) * (over if c not in ('lf', 'rf', 'Lp', 'Rp') else 1)) for c in p}
        C[name] = (T, 'hold', held(ks or [(0, st), (at * .35, ant), (at * .8, ov), (at * 1.15, p), (at * 1.15 + .02, p)], at * 1.2, T, extra))
    wide = dict(lf=FOOT(.25, 0, .02, 0, 16), rf=FOOT(.25, 0, -.02, 0, 16))
    pose('Pose_Hero', dict(wide, L=(.40, .83, .07), R=(.40, .83, .07), Lp=(1, .15, -.35), Rp=(1, .15, -.35), ch=(-12, 0, 0), hd=(-8, 9, 0), hips=(0, -.012, .01)))
    pose('Pose_Peace', dict(R=(.55, 1.36, .22), Rp=(1, -.9, -.1), L=(.34, .72, .03), Lp=(1, 0, -.5), hd=(-3, 0, -13), ch=(0, -6, -5), hips=(-.045, -.012, 0), hr=(0, 0, 4), lf=FOOT(.21, .02, .10, -16, 14)))
    pose('Pose_Shy', dict(L=(.05, .74, .33), R=(.05, .74, .33), Lp=(1, -.2, -.5), Rp=(1, -.2, -.5), hd=(13, 11, 9), ch=(6, 6, 0), hips=(.02, -.022, 0), lf=FOOT(.145, 0, .04, 0, -20), rf=FOOT(.145, 0, 0, 0, -20)), extra=lambda t, p: add(p, hr=(0, 5 * S_(t, 1.4) * float(sstep(.4, .8, t)), 0)))
    pose('Pose_Cool', dict(L=(.10, .92, .34), R=(.14, .98, .30), Lp=(1, -.4, -.2), Rp=(1, -.4, -.2), ch=(-6, 0, 0), hd=(-9, -13, -4), hips=(.04, -.012, -.01), hr=(0, 7, -3), rf=FOOT(.24, 0, .07, 0, 22)))
    pose('Pose_Silly', dict(L=(.60, 1.40, .02), R=(.48, .78, .12), Lp=(1, -.9, 0), Rp=(1, .9, 0), hips=(.055, -.03, 0), hr=(0, 0, -7), ch=(0, 0, -9), hd=(-3, 0, 20), rf=FOOT(.30, .15, .0, 24, 30)))
    pose('Pose_Proud', dict(L=(.40, .84, .04), R=(.40, .84, .04), Lp=(1, .1, -.5), Rp=(1, .1, -.5), ch=(-15, 0, 0), sp=(-5, 0, 0), hd=(-15, 0, 0), hips=(0, .004, .03)))
    pose('Pose_Bow', dict(R=(.16, .86, .32), Rp=(1, -.3, -.3), L=(.60, .92, -.18), Lp=(.3, 1, -.4), hr=(17, 0, 0), sp=(16, 0, 0), ch=(14, 0, 0), hd=(8, 0, 0), hips=(0, -.03, -.09), lf=FOOT(.17, 0, .10, 0, 8), rf=FOOT(.19, 0, -.10, 0, 18)), at=.7, T=2.2, over=1.04)
    pose('Pose_Selfie', dict(R=(.46, 1.42, .40), Rp=(1, -.8, 0), L=(.52, 1.30, .22), Lp=(1, -.9, 0), hd=(-7, -15, 11), ch=(-3, -13, 4), hips=(.03, -.012, 0), lf=FOOT(.17, .05, -.09, 38, 8)))
    pose('Pose_Heart', dict(L=(.175, 1.13, .36), R=(.175, 1.13, .36), Lp=(1, -2.4, -.2), Rp=(1, -2.4, -.2), hd=(-3, 0, 10), ch=(-3, 0, -3), hips=(-.02, -.012, 0), rf=FOOT(.17, .04, -.07, 34, 8)), extra=lambda t, p: add(p, L=(0, 0, .035 * max(0., S_(t, .5))), R=(0, 0, .035 * max(0., S_(t, .5)))))
    pose('Pose_Trophy', dict(R=(.58, 1.50, .16), Rp=(1, -.7, 0), L=(.40, .83, .07), Lp=(1, .15, -.35), ch=(-9, 0, 5), sp=(-4, 0, 0), hd=(-10, -14, 5), hips=(-.02, .004, 0), **wide), at=.6, T=2.2)
    vj = dict(L=(.42, 1.60, .05), R=(.42, 1.60, .05), Lp=(1, 0, -.2), Rp=(1, 0, -.2)); cd = dict(L=(.50, .72, -.22), R=(.50, .72, -.22), hips=(0, -.14, -.03), hr=(10, 0, 0), ch=(10, 0, 0), hd=(-12, 0, 0))
    C['Victory_Jump'] = (1.4, True, keys([(0, cd), (.16, dict(vj, hips=(0, .06, 0), lf=FOOT(.17, .01, 0, 40), rf=FOOT(.17, .01, 0, 40))), (.42, dict(vj, hips=(0, .36, 0), ch=(-9, 0, 0), hd=(-9, 0, 0), lf=FOOT(.23, .40, -.16, 45, 14), rf=FOOT(.21, .30, .06, 20, 14))), (.68, dict(vj, hips=(0, .05, 0), lf=FOOT(.18, .02, 0, 24), rf=FOOT(.18, .02, 0, 24))), (.80, dict(vj, hips=(0, -.11, 0), L=(.52, 1.36, .10), R=(.52, 1.36, .10), hd=(3, 0, 0))), (1.05, dict(vj, hips=(0, -.01, 0), ch=(-6, 0, 0), hd=(-6, 0, 0))), (1.4, cd)]))
    cry = dict(L=(.20, 1.40, .47), R=(.20, 1.40, .47), Lp=(1, -.6, -.1), Rp=(1, -.6, -.1), hd=(9, 0, 0), ch=(7, 0, 0), sp=(4, 0, 0), hips=(0, -.03, 0), lf=FOOT(.155, 0, 0, 0, -12), rf=FOOT(.155, 0, 0, 0, -12))
    pose('Cry_Happy', cry, over=1.03, extra=lambda t, p: add(p, hips=(0, .012 * abs(S_(t, .36)), 0), ch=(2.2 * S_(t, .18), 0, 0), hd=(0, 0, 7 * S_(t, 1.44)), L=(.03 * S_(t, .36), 0, 0), R=(-.03 * S_(t, .36), 0, 0)))
    pose('Good_Sport', dict(R=(.30, 1.10, .42), Rp=(1, -.8, -.2), L=(.42, .69, .04), hd=(3, 0, -8), ch=(0, -6, 0), hips=(-.02, -.01, 0)), extra=lambda t, p: add(p, hd=(6 * max(0., S_(t, .9)) * float(sstep(.5, .7, t)), 0, 0)))
    return C


COPY = dict(Idle='Idle', Walk='Walking_A', Walk_Bouncy='Walking_C', Run='Running_A', Run_Fast='Running_B', Jump_Start='Jump_Start', Jump_Air='Jump_Idle', Jump_Land='Jump_Land', Hop='Jump_Full_Short', Cheer='Cheer', Sit_Floor='Sit_Floor_Idle', Fall_Over='Death_B')
NAMES = 'Idle Idle_Look Idle_Stretch Idle_Phone Walk Walk_Bouncy Run Run_Fast Run_Silly Jump_Start Jump_Air Jump_Land Hop Cheer Wave Clap Sit_Floor Crouch_Idle Peek Cover_Eyes Startled Caught Pull_Idle Pull_Strain Fall_Over Dance_A Dance_B Dance_C Pose_Hero Pose_Peace Pose_Shy Pose_Cool Pose_Silly Pose_Proud Pose_Bow Pose_Selfie Pose_Heart Pose_Trophy Victory_Jump Cry_Happy Good_Sport'.split()
SPEED = dict(Run_Fast=2.3)          # playback speed-up of a source clip
FPS = 30


def bake(rig, only=None):
    """-> {name: dict(times, t, q, loop, speed)}; every clip runs in place"""
    po = Poser(rig); C = _clips(); out = {}
    for n in only or NAMES:
        if n in COPY or isinstance(C[n][0], str):
            src = COPY.get(n) or C[n][0]; L = rig.length(src); k = SPEED.get(n, 1); N_ = max(2, round(L / k * FPS) + 1); tm = np.linspace(0, L / k, N_); t, q = rig.clip(src, tm * k); loop = n not in ('Jump_Start', 'Jump_Land', 'Hop', 'Fall_Over')
            if n not in COPY:
                for i, x in enumerate(tm):
                    _, u = po.solve(C[n][1](x))
                    for b in BONES:
                        if b.split('.')[0] in ('spine', 'chest', 'head', 'upperarm', 'lowerarm', 'wrist'): q[i, BI[b]] = u[BI[b]]
        else:
            L, loop, f = C[n]; N_ = round(L * FPS) + 1; tm = np.linspace(0, L, N_); r = [po.solve(f(x)) for x in tm]; t, q = np.array([a[0] for a in r]), np.array([a[1] for a in r])
        for i in range(1, len(q)): d = (q[i] * q[i - 1]).sum(-1, keepdims=True); q[i] = np.where(d < 0, -q[i], q[i])
        out[n] = dict(times=tm, t=t, q=q, loop=loop is True, hold=loop == 'hold')
    return out


def ground_speed(rig, c):
    """speed (kit units/s) at which the planted foot does not slide"""
    W = rig.fk(c['t'], c['q']); z, h = [], []
    for b in ('toes.l', 'toes.r'): p = W[:, BI[b], :3, 3]; dt = np.diff(c['times']); z.append(-np.diff(p[:, 2]) / dt); h.append((p[1:, 1] + p[:-1, 1]) / 2)
    z, h = np.array(z), np.array(h); low = h <= h.min() + .030; return float(np.median(z[low & (z > 0)])) if (low & (z > 0)).any() else 0.
