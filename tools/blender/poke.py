"""blender -b --factory-startup -P tools/blender/poke.py : nothing may come through cloth or hats by more than 3 mm.
Skin: every outfit in 8 extreme frames. A skin point counts as covered when, at rest, cloth lies over it in every direction of a
narrow cone; posed, it must not stand outside the nearest cloth. Hair: every hairstyle under every hat, in the same 8 frames
(a hat's own hair dome may overlap the hair, both have the hair colour). COVER: hats whose cloth must hide the scalp and the
dome (hat 7 shows hair in its strap opening on purpose, so only its scalp counts)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from kit import *
import clips, final
from body import HAT_N, HAT_D

COVER = (1, 2, 3, 4, 6, 7, 8, 9, 10, 13, 14, 16); LIMIT = .003 / .53; FR = [('Run', .2), ('Run_Fast', .6), ('Crouch_Idle', .25), ('Pull_Strain', .25), ('Cover_Eyes', .5), ('Idle_Stretch', .4), ('Sit_Floor', .5), ('Pose_Bow', .9)]
rig = clips.Rig(os.path.join(os.environ['HARRE_3D'], clips.SRC)); B = clips.bake(rig, [f[0] for f in FR]); M, hides = final.load(); SK = []
for n, k in FR: c = B[n]; i = int((len(c['times']) - 1) * k); SK.append(rig.skin(c['t'][i], c['q'][i]))
tree = lambda P: BVHTree.FromPolygons([Vector(p) for p in P.reshape(-1, 3)], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(P.size // 9)])
sub = lambda m, k: Mesh(m.P[k], m.N[k], m.UV[k], m.C[k], m.W[k]); bad = 0
for i in range(36):
    m = M[f'outfit_{i:02d}']; sk = m.C[..., 0].mean(1) > .5; S, K = sub(m, sk), sub(m, ~sk)
    if not S.tris: continue
    P, N = S.P.reshape(-1, 3), S.N.reshape(-1, 3); T = tree(K.P); cov = np.ones(len(P), bool)
    for v in range(len(P)):
        n = Vector(N[v]); t = n.orthogonal().normalized(); b = n.cross(t)
        for d in (n, (n + t * .6).normalized(), (n - t * .6).normalized(), (n + b * .6).normalized(), (n - b * .6).normalized()):
            if T.ray_cast(Vector(P[v]) - n * .004, d, .12)[0] is None: cov[v] = False; break
    worst, cnt = 0, 0
    for (name, _), X in zip(FR, SK):
        p, n = clips.deform(S, X); q, _n = clips.deform(K, X); T = tree(q); out = np.zeros(len(p))
        for v in np.where(cov)[0]:
            # outside = the way out along the skin normal is free, and cloth lies just beneath
            o = Vector(p[v]); d = Vector(n[v])
            if T.ray_cast(o + d * .0005, d, .25)[0] is None:
                h = T.ray_cast(o, -d, .08)
                if h[0] is not None: out[v] = h[3]
        f = (out.reshape(-1, 3).max(1) > LIMIT).sum(); cnt += f
        if f: print(f'  outfit_{i:02d} {name}: {f} skin triangles, {out.max() * 530:.1f} mm at', np.round(P[out.argmax()], 2))
    bad += cnt
print('skin through cloth:', bad); hb = 0
up = HAT_N
for i in range(1, 20):
    if hides[f'hat_{i:02d}'] == 'all': continue
    H = M[f'hat_{i:02d}']; hc = H.C[..., 1].mean(1) > .5; dome, H = sub(H, hc), sub(H, ~hc)
    if i in COVER:
        b = M['body_0']; w = b.C[..., 1].mean(1) > .5; T = tree(H.P); cnt = 0
        for q in [sub(b, w)] + ([dome] if dome.tris and i != 7 else []):
            for p, n in zip(q.P.mean(1), norm(q.N.mean(1))):      # cloth just beneath and nothing outside = it came through
                p, n = Vector(p), Vector(n); cnt += T.ray_cast(p + n * .0005, n, .5)[0] is None and T.ray_cast(p - n * LIMIT, -n, .06)[0] is not None
        hb += cnt
        if cnt: print(f'  hat_{i:02d}: {cnt} scalp or dome triangles')
    for h in range(20):
        L = M[f'hair_{h:02d}']; near = (L.P @ up).max(1) > HAT_D - .35; S = sub(L, near)
        for (name, _), X in zip(FR, SK):
            R = X[BI['head']]; u = Vector(R[:3, :3] @ up); p, _n = clips.deform(S, X); q, _n = clips.deform(H, X); T = tree(q); out = np.zeros(len(p))
            for v, o in enumerate(p):
                o = Vector(o)
                if T.ray_cast(o + u * .0005, u, 2.)[0] is None:
                    g = T.ray_cast(o, -u, .12)
                    if g[0] is not None: out[v] = g[3]
            f = (out.reshape(-1, 3).max(1) > LIMIT).sum(); hb += f
            if f and name == FR[0][0]: print(f'  hat_{i:02d} hair_{h:02d}: {f} hair triangles, {out.max() * 530:.1f} mm')
            if h < 10 and name == FR[0][0]: break      # short hair is rigid with the head: one frame says it all
print('hair through hat:', hb); print('POKE', 'OK' if bad + hb == 0 else 'FAILED')
