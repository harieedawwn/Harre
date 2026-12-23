"""Contact sheets: dress avatars, pose them, lay them out in a grid and render once in Blender."""
import json, os, shutil, subprocess, tempfile
import numpy as np
from kit import *
import atlas, face3d
from clips import Rig, deform, SRC

SCRATCH = os.environ.get('HARRE_3D', tempfile.gettempdir()); BLENDER = os.environ.get('BLENDER', r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe')
SKIN = [(255, 224, 199), (247, 203, 168), (226, 170, 128), (178, 118, 80), (146, 96, 70)]
HAIR = [(52, 43, 58), (92, 60, 48), (140, 82, 50), (222, 168, 92), (158, 156, 172), (146, 46, 66), (56, 74, 128), (246, 168, 188)]
_rig = None


def rig():
    global _rig
    if _rig is None: _rig = Rig(os.path.join(SCRATCH, SRC))
    return _rig


def relaxed():
    """arms down, a little apart"""
    r = rig(); return r.clip('Idle', [0.])


_faces = {}


def face(e, g):
    if (e, g) not in _faces: _faces[e, g] = face3d.make(e, g)
    return _faces[e, g]


lin = lambda c: (A(c) / 255) ** 2.2


class Sheet:
    def __init__(s): s.items = []; s.data = {}; s.tex = None; s.tmp = tempfile.mkdtemp(dir=SCRATCH)

    def put(s, mesh, tex, M, pos, yaw, skin=0, hc=0, scale=1., white=False):
        P, N = deform(mesh, M) if M is not None else (mesh.P.reshape(-1, 3), mesh.N.reshape(-1, 3)); R = rotm(0, yaw, 0); C = mesh.C.reshape(-1, 2); k = len(s.items)
        col = np.ones((len(C), 3)) if white else 1 + C[:, :1] * (lin(SKIN[skin]) - 1) + C[:, 1:] * (lin(HAIR[hc]) - 1)
        s.data.update({f'P{k}': P @ R.T * scale + pos, f'N{k}': N @ R.T, f'U{k}': mesh.UV.reshape(-1, 2), f'C{k}': col}); s.items.append(dict(tex=tex))

    def avatar(s, parts, pos=(0, 0, 0), yaw=0, expr='smile', girl=False, skin=0, hc=0, pose=None, scale=1.):
        T, Q = pose or relaxed(); s.put(sum(parts, face(expr, girl)), 'ATLAS', rig().skin(T[0], Q[0]), A(pos), yaw, skin, hc, scale)

    def render(s, out, w, h, eye, at, lens=85, ground=(236, 230, 216), floor=True, soft=True):
        a = s.tex or os.path.join(s.tmp, 'atlas.png')
        if not s.tex: atlas.image().save(a)
        for i in s.items: i['tex'] = a if i['tex'] == 'ATLAS' else i['tex']
        n = os.path.join(s.tmp, 'scene.npz'); np.savez(n, meta=json.dumps(dict(items=s.items, ground=ground, floor=floor, soft=soft, camera=dict(eye=eye, at=at, lens=lens))), **s.data)
        out = os.path.abspath(out)
        r = subprocess.run([BLENDER, '-b', '--factory-startup', '-P', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'render.py'), '--', n, out, str(w), str(h)], capture_output=True, text=True, encoding='utf8', errors='replace')
        if 'Traceback' in r.stdout + r.stderr or not os.path.exists(out): raise RuntimeError((r.stdout + r.stderr)[-600:])
        shutil.rmtree(s.tmp, ignore_errors=True)
