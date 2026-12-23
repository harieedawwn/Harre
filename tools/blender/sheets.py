"""Contact sheets from the packed avatar.   python tools/blender/sheets.py A|B|C|D|E|Y <out.png>
A outfits, B hats on three hairstyles, C clips and poses, D expressions, E face and back items, Y yard props."""
import os, sys
import numpy as np
import look, final, clips, face3d
from kit import *

which, out = sys.argv[1], sys.argv[2]; wd = final.Wardrobe(); s = look.Sheet(); s.tex = final.atlas_png(os.path.join(s.tmp, 'final.png'))
look.face = wd.head; EX = list(face3d.EXPR); W, H = 1568, None


def go(cols, cell, rows, step, cy, tall=None): w = cols * cell * 1.01; h = tall or rows * step; s.render(out, W, int(W * h / w), (0, cy + 3, 54), (0, cy, 0), lens=36 * 54 / w, floor=False)


if which == 'A':
    for i in range(36):
        r, c = divmod(i, 9); g = i % 2
        for v in (0, 1): s.avatar(wd.dress((i * 7) % 20, i), ((c - 4) * 2.62 + (v - .5) * 1.22, -r * 2.42, 0), (0, 40)[v] if r % 2 == 0 or v == 0 else -140, EX[(i * 5) % 16], bool(g), [1, 0, 2, 1, 3, 0, 4][i % 7], [0, 1, 2, 3, 0, 5, 6, 7][i % 8])
    go(9, 2.62, 4, 2.42, 1.09 - 1.5 * 2.42)
if which == 'B':
    hs = [0, 6, 2, 7, 10, 12, 13, 14, 15, 17, 19, 5]
    for i in range(1, 20):
        r, c = divmod(i - 1, 10)
        for v in range(3): s.avatar(wd.dress(hs[(i * 5 + v * 5) % 12], (i * 3) % 36, i), ((c - 4.5) * 1.66, -(r * 3 + v) * 2.45, 0), (12, -55, 165)[v], 'smile', v != 1, [1, 0, 2][v], [0, 1, 3][v])
    go(10, 1.66, 6, 2.45, 1.12 - 2.5 * 2.45)
if which == 'C':
    B = clips.bake(look.rig()); it = []; F = dict(Pose_Silly='wink', Pose_Shy='shy', Pose_Cool='smug', Pose_Proud='proud', Cry_Happy='cry_happy', Caught='surprised', Pull_Strain='determined', Pose_Heart='kiss', Victory_Jump='laugh', Pose_Hero='determined', Good_Sport='worried')
    for n in ('Run', 'Hop', 'Peek', 'Pull_Strain', 'Caught', 'Dance_A'): T = len(B[n]['times']); q = dict(Run=(.0, .13, .27, .40), Dance_A=(.04, .13, .29, .42)).get(n, (.12, .37, .62, .87)); it += [(n, int(T * k)) for k in q]
    it += [(n, int(len(B[n]['times']) * (.30 if n == 'Victory_Jump' else .85))) for n in clips.NAMES[28:]]
    for k, (n, i) in enumerate(it): r, c = divmod(k, 12); g = (k // 4 if k < 24 else k) % 2; s.avatar(wd.dress((1, 16)[g], (2, 11)[g]), ((c - 5.5) * 1.75, -r * 2.62, 0), 62 if n == 'Run' else 30, F.get(n, 'smile'), bool(g), 1, 0, pose=(B[n]['t'][i:i + 1], B[n]['q'][i:i + 1]))
    go(12, 1.75, 4, 2.62, 1.15 - 1.5 * 2.62)
if which == 'D':
    for k, e in enumerate(EX):
        for g in (0, 1): r, c = divmod(k, 8); s.avatar(wd.dress((0, 11)[g], (0, 1)[g]), ((c - 3.5) * 1.36, -(r * 2 + g) * 1.36, 0), 12, e, bool(g), [1, 0, 2, 3][k % 4], [0, 1][g])
    go(8, 1.36, 4, 1.36, 1.72 - 1.5 * 1.36)
if which == 'E':
    for k in range(20):
        r, c = divmod(k, 10); f, b = (k + 1, 0) if k < 9 else (0, k - 8)
        for v in (0, 1): s.avatar(wd.dress((1, 11)[k % 2], (3, 1)[k % 2], 0, f, b), ((c - 4.5) * 1.6, -(r * 2 + v) * 2.35, 0), (12, 50 if f else 160)[v], 'smile', bool(k % 2), 1 - k % 2, k % 2)
    go(10, 1.6, 4, 2.35, 1.09 - 1.5 * 2.35)
