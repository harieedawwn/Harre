"""Reads the simplified avatar back as Meshes, so sheets and tests judge what ships, not the source."""
import io, os
import numpy as np
from kit import *

RAW = os.path.join(os.environ.get('HARRE_3D', '.'), 'raw')


def load(path=None):
    j, acc = read_glb(path or os.path.join(RAW, 'avatar.sim.glb')); out = {}; joints = [BI[j['nodes'][i]['name']] for i in j['skins'][0]['joints']]; hides = {}
    for n in j['nodes']:
        if 'mesh' not in n: continue
        p = j['meshes'][n['mesh']]['primitives'][0]; a = {k: acc(i) for k, i in p['attributes'].items()}; I = acc(p['indices']).reshape(-1).astype(int); W = np.zeros((len(a['POSITION']), NB))
        for k in range(4): np.add.at(W, (np.arange(len(W)), A(joints)[a['JOINTS_0'][:, k].astype(int)].astype(int)), a['WEIGHTS_0'][:, k] / 255.)
        g = lambda x: x[I].reshape(-1, 3, x.shape[1]); out[n['name']] = Mesh(g(a['POSITION']), g(a['NORMAL']), g(a['TEXCOORD_0']), g(a['COLOR_0'][:, :2] / 255.), g(W)); hides[n['name']] = n.get('extras', {}).get('hides')
    return out, hides


def atlas_png(path):
    from PIL import Image
    f = os.path.join(RAW, 'avatar.glb'); j, _ = read_glb(f); d = open(f, 'rb').read(); n = int.from_bytes(d[12:16], 'little'); v = j['bufferViews'][j['images'][0]['bufferView']]; o = 28 + n + v['byteOffset']; Image.open(io.BytesIO(d[o:o + v['byteLength']])).convert('RGB').save(path); return path


class Wardrobe:
    def __init__(s): s.m, s.hides = load()

    def dress(s, hair=0, outfit=0, hat=0, face=0, back=0):
        h = s.hides.get(f'hat_{hat:02d}') if hat else 'none'; p = [s.m[f'outfit_{outfit:02d}']]
        if h != 'all': p.append(s.m[f'hair_{hair:02d}'])
        if h == 'none': p.append(s.m[f'hair_{hair:02d}_top'])
        return p + [s.m[f'{k}_{i:02d}'] for k, i in (('hat', hat), ('face', face), ('back', back)) if i]

    def head(s, expr, girl):
        import face3d
        e = face3d.EXPR[expr]; return s.m['body_0'] + s.m[f"eyes_{e['eyes']}" + ('_f' if girl else '')] + s.m[f"brows_{e['brows']}"] + s.m[f"mouth_{e['mouth']}"] + (s.m['extra_tears'] if e['extra'] else 0)
