"""Builds the avatar set.   python tools/blender/build.py [--src DIR] [--out DIR]
SRC (default $HARRE_3D) holds a checkout of KayKit Adventurers @672074b in src/adv. Raw GLBs go to <SRC>/raw; pack.mjs simplifies
them to the triangle budgets, quantises, compresses and writes apps/web/public/3d. Everything is deterministic."""
import io, json, os, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from kit import *

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); SCALE = .53      # kit units -> metres
# triangles each part may use; worst case of a dressed avatar = 5000 (checked over all combinations by check-avatar.mjs)
BUDGET = dict(body=700, eyes=300, brows=96, mouth=160, extra=80, hair=1090, hat=540, outfit=1660, face=400, back=420)


def hits(O, D, P, far):
    """which rays O + t D (0 < t < far) meet a triangle of P (m,3,3)"""
    e1, e2 = P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]; h = np.cross(D[:, None], e2[None]); a = (e1[None] * h).sum(2); f = 1 / np.where(np.abs(a) < 1e-12, 1e-12, a); s = O[:, None] - P[None, :, 0]; u = f * (s * h).sum(2)
    q = np.cross(s, e1[None]); v = f * (D[:, None] * q).sum(2); t = f * (e2[None] * q).sum(2); return ((u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0) & (t < far)).any(1)


def undress(m):
    """The mask per outfit: skin that lies under cloth is removed; where it disappears under a hem its last points are tucked in."""
    sk = (m.C[..., 0].mean(1) > .5) & ((m.P[..., 1].mean(1) < 1.15) | (np.abs(m.P[..., 0]).mean(1) > .2)); S, K = (Mesh(*(getattr(m, k)[q] for k in Mesh.__slots__)) for q in (sk, ~sk))
    if not S.tris: return m
    P = S.P.reshape(-1, 3); N = S.N.reshape(-1, 3); _, f, inv = np.unique(np.round(np.c_[P, N] * 1e4).astype(int), axis=0, return_index=True, return_inverse=True); p, n = P[f], N[f]; t = norm(np.cross(n, np.where(np.abs(n[:, :1]) < .7, A([1, 0, 0]), A([0, 1, 0])))); b = np.cross(n, t); c = np.ones(len(p), bool)
    for d in (n, n + t * .6, n - t * .6, n + b * .6, n - b * .6): c[c] = hits(p[c] - n[c] * .004, norm(d)[c], K.P, .12)
    c = c[inv.reshape(-1)].reshape(-1, 3); key = np.unique(np.round(P * 1e4).astype(int), axis=0, return_inverse=True)[1].reshape(-1); any_ = np.zeros(key.max() + 1, bool); np.logical_or.at(any_, key, c.reshape(-1)); tuck = any_[key].reshape(-1, 3)
    nn = np.zeros((key.max() + 1, 3)); np.add.at(nn, key, N); S.P = S.P - norm(nn)[key].reshape(-1, 3, 3) * tuck[..., None] * .045; k = ~c.all(1); return Mesh(*(getattr(S, x)[k] for x in Mesh.__slots__)) + K


def parts():
    import face3d, hair, hats, outfits, extras
    M = {'body_0': face3d.head(), 'eyes': 0}; M.pop('eyes')
    for k in face3d.EYES: M[f'eyes_{k}'] = face3d.eyes(k); M[f'eyes_{k}_f'] = face3d.eyes(k, True)
    for k in face3d.BROWS: M[f'brows_{k}'] = face3d.brows(k)
    for k in face3d.MOUTHS: M[f'mouth_{k}'] = face3d.mouth(k)
    M['extra_tears'] = face3d.tears()
    for i in range(len(hair.STYLES)): lo, up = hats.split(hair.make(i)); M[f'hair_{i:02d}'] = lo; M[f'hair_{i:02d}_top'] = up
    for i in range(36): M[f'outfit_{i:02d}'] = undress(outfits.make(i))
    for i in range(1, 20): M[f'hat_{i:02d}'] = hats.make(i)
    for i in range(1, 10): M[f'face_{i:02d}'] = extras.FACE[i]()
    for i in range(1, 12): M[f'back_{i:02d}'] = extras.BACK[i]()
    return M


def skeleton(g, rig):
    """nodes 0 = Rig, 1.. = bones; returns the node list"""
    N = [dict(name='Rig', scale=[SCALE] * 3, children=[])]
    for i, b in enumerate(BONES): N.append(dict(name=b, translation=rig.t[i].tolist(), rotation=rig.q[i].tolist()))
    for i in range(NB): N[rig.parent[i] + 1].setdefault('children', []).append(i + 1)
    return N


def write_avatar(path, rig):
    import atlas, hats
    M = parts(); g = Glb(); N = skeleton(g, rig); meshes = []; plane = dict(n=hats.HAT_N.tolist(), d=hats.HAT_D - hats.CUT)
    for k, m in M.items():
        p = m.packed(); base = k.split('_')[0]; bud = BUDGET[base]
        if base == 'hair': a, b = M[k[:7]].tris, M[k[:7] + '_top'].tris; bud = min(p['I'].shape[0], round(bud * (a if len(k) == 7 else b) / (a + b)))
        W = np.round(p['W'] * 255); W[np.arange(len(W)), 0] += 255 - W.sum(1)
        at = dict(POSITION=g.acc(p['P'], 'VEC3', minmax=True), NORMAL=g.acc(p['N'], 'VEC3'), TEXCOORD_0=g.acc(p['UV'], 'VEC2'), COLOR_0=g.acc(np.c_[p['C'] * 255, np.zeros(len(p['C'])), np.full(len(p['C']), 255)], 'VEC4', 'B', normalized=True), JOINTS_0=g.acc(p['J'], 'VEC4', 'B'), WEIGHTS_0=g.acc(W, 'VEC4', 'B', normalized=True))
        meshes.append(dict(name=k, primitives=[dict(attributes=at, indices=g.acc(p['I'].reshape(-1), 'SCALAR', 'I'), material=0)], extras=dict(budget=bud, **(dict(seam=plane) if base == 'hair' else {}))))
        node = dict(name=k, mesh=len(meshes) - 1, skin=0)
        if base == 'hat': node['extras'] = dict(hides=hats.hides(int(k[4:])))
        N.append(node); i = len(N) - 1
        if k.endswith('_top'): N[i - 1]['children'] = [i]
        else: N[0]['children'].append(i)
    N.append(dict(name='body_1', mesh=0, skin=0)); N[0]['children'].append(len(N) - 1)
    b = io.BytesIO(); atlas.image().save(b, 'WEBP', quality=92, method=6)
    g.j.update(nodes=N, scenes=[dict(name='avatar', nodes=[0])], scene=0, meshes=meshes, skins=[dict(name='Rig', joints=list(range(1, NB + 1)), skeleton=1, inverseBindMatrices=g.acc(rig.inv.transpose(0, 2, 1).reshape(NB, 16), 'MAT4'))],
               materials=[dict(name='vinyl', pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.5))], textures=[dict(extensions=dict(EXT_texture_webp=dict(source=0)), sampler=0)], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)],
               images=[dict(name='atlas', mimeType='image/webp', bufferView=g.raw(b.getvalue()))], extensionsUsed=['EXT_texture_webp'], extensionsRequired=['EXT_texture_webp'])
    g.save(path); return {k: m.tris for k, m in M.items()}


def write_clips(path, rig):
    import clips
    B = clips.bake(rig); g = Glb(); N = skeleton(g, rig); an = []
    for n, c in B.items():
        s, ch, tm = [], [], g.acc(c['times'], 'SCALAR', minmax=True)
        for b in range(NB):
            for key, v, rest, typ in (('translation', c['t'][:, b], rig.t[b], 'VEC3'), ('rotation', c['q'][:, b], rig.q[b], 'VEC4')):
                d = np.abs(v - rest).max() if key == 'translation' else (1 - np.abs((v * rest).sum(-1))).max()
                if d < 1e-5: continue
                s.append(dict(input=tm, output=g.acc(v, typ), interpolation='LINEAR')); ch.append(dict(sampler=len(s) - 1, target=dict(node=b + 1, path=key)))
        ex = dict(loop=c['loop'])
        if n[:3] in ('Wal', 'Run'): ex['speed'] = round(clips.ground_speed(rig, c) * SCALE, 3)
        an.append(dict(name=n, samplers=s, channels=ch, extras=ex))
    g.j.update(nodes=N, scenes=[dict(name='clips', nodes=[0])], scene=0, animations=an); g.save(path); return {a['name']: a['extras'] for a in an if 'speed' in a['extras']}


def write_yard(path):
    import atlas, yard
    g = Glb(); N, meshes, tr = [], [], {}
    for k, m in yard.build().items():
        p = m.packed(); at = dict(POSITION=g.acc(p['P'], 'VEC3', minmax=True), NORMAL=g.acc(p['N'], 'VEC3'), TEXCOORD_0=g.acc(p['UV'], 'VEC2')); tr[k] = len(p['I'])
        meshes.append(dict(name=k, primitives=[dict(attributes=at, indices=g.acc(p['I'].reshape(-1), 'SCALAR', 'I'), material=0)])); N.append(dict(name=k, mesh=len(meshes) - 1))
    b = io.BytesIO(); atlas.image().save(b, 'WEBP', quality=92, method=6)
    g.j.update(nodes=N, scenes=[dict(name='yard', nodes=list(range(len(N))))], scene=0, meshes=meshes, materials=[dict(name='yard', pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.7))], textures=[dict(extensions=dict(EXT_texture_webp=dict(source=0)), sampler=0)],
               samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], images=[dict(name='atlas', mimeType='image/webp', bufferView=g.raw(b.getvalue()))], extensionsUsed=['EXT_texture_webp'], extensionsRequired=['EXT_texture_webp']); g.save(path); return tr


def job(a):
    kind, raw, src = a
    if kind == 'yard': return kind, write_yard(os.path.join(raw, 'yard.glb'))
    from clips import Rig, SRC
    rig = Rig(os.path.join(src, SRC)); return kind, (write_avatar if kind == 'avatar' else write_clips)(os.path.join(raw, kind + '.glb'), rig)


if __name__ == '__main__':
    arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
    src = arg('--src', os.environ.get('HARRE_3D', '')); out = arg('--out', os.path.join(ROOT, 'apps/web/public/3d')); raw = os.path.join(src, 'raw'); os.makedirs(raw, exist_ok=True)
    with ProcessPoolExecutor(3) as ex:
        for k, r in ex.map(job, [(k, raw, src) for k in ('avatar', 'clips', 'yard')]): print(k, json.dumps(r) if k != 'avatar' else f'{len(r)} meshes, {sum(r.values())} triangles before simplifying')
    import face3d
    os.makedirs(os.path.join(out, 'avatar'), exist_ok=True); json.dump(face3d.meta(), open(os.path.join(out, 'avatar/faces.json'), 'w', encoding='utf8', newline='\n'), indent=1)
    sys.exit(subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), raw, out]).returncode)
