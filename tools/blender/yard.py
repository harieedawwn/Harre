"""props/yard.glb: the Vietnamese school yard the packs lack. Metres, Y up, fronts face +Z, origin on the ground at the centre.
Hard shapes are bevelled boxes whose large faces keep flat normals, so light rolls over the edges like on painted wood toys."""
import os
import numpy as np
from PIL import ImageDraw, ImageFont
import kit
from kit import *
import atlas
from atlas import add_print, NAMES, hexrgb

W = 'root'; C = lambda c: NAMES.get(c, c)
CREAM, WALL, TILE, LEAF, LEAF2, BARK = '#fff3d6', '#f8cf6b', '#d9603f', '#58b368', '#7cc96c', '#9a6b4a'


def sign(name, w, h, bg, fg, txt, size, star=False, rim=None):
    def f(d, W_, H_, im):
        d.rectangle([0, 0, W_, H_], fill=C(bg))
        if rim: d.rectangle([H_ * .05, H_ * .05, W_ - H_ * .05, H_ * .95], outline=C(rim), width=int(H_ * .05))
        d.text((W_ / 2, H_ / 2), txt, font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', int(H_ * size)), fill=C(fg), anchor='mm')
    add_print(name, w, h, f)


sign('s_school', 512, 64, '#2f6fb0', 'white', 'TRƯỜNG HARRE', .62); sign('s_gate', 512, 72, 'red', '#fff3d6', 'CỔNG TRƯỜNG VUI', .60); sign('s_banner', 512, 96, 'red', 'yellow', 'CHÀO CÁC BẠN!', .62, rim='yellow')
sign('s_food', 320, 72, 'yellow', 'crimson', 'BÁNH MÌ NÓNG', .56); sign('n1', 72, 72, 'yellow', 'white', '1', .8); sign('n2', 72, 72, '#c9ccd8', 'white', '2', .8); sign('n3', 72, 72, '#e09a5a', 'white', '3', .8); sign('s_num', 72, 72, 'white', 'ink', '12', .5)


def box(c, s, col, b=.03, R=None, faces=None):
    """bevelled box, 44 triangles; s = full size; faces = {'+z': print} to put a print on one side"""
    h = A(s) / 2; b = min(b, h.min() * .8); sg = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float); V, Nn, id_ = [], [], {}
    for i, q in enumerate(sg):
        for a in range(3): v = q * (h - b); v[a] = q[a] * h[a]; n = np.zeros(3); n[a] = q[a]; id_[i, a] = len(V); V.append(v); Nn.append(n)
    ix = lambda x, y, z: (x > 0) * 4 + (y > 0) * 2 + (z > 0); T, TU = [], []; pr = {}
    for a in range(3):
        u, w = (a + 1) % 3, (a + 2) % 3
        for s_ in (-1, 1):
            k = []
            for du, dw in ((-1, -1), (1, -1), (1, 1), (-1, 1)): q = [0, 0, 0]; q[a], q[u], q[w] = s_, du, dw; k.append(id_[ix(*q), a])
            key = '+-'[s_ < 0] + 'xyz'[a]; pr[len(T)] = pr[len(T) + 1] = key; T += [(k[0], k[1], k[2]), (k[0], k[2], k[3])]
        for su in (-1, 1):
            for sw in (-1, 1): q = [0, 0, 0]; q[u], q[w] = su, sw; q0, q1 = list(q), list(q); q0[a], q1[a] = -1, 1; i, j = ix(*q0), ix(*q1); T += [(id_[i, u], id_[j, u], id_[j, w]), (id_[i, u], id_[j, w], id_[i, w])]
    T += [(id_[i, 0], id_[i, 1], id_[i, 2]) for i in range(8)]; V, Nn, T = A(V), A(Nn), np.array(T); P = V[T]; N = Nn[T]
    bad = (np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]) * N.sum(1)).sum(1) < 0; P[bad] = P[bad][:, ::-1]; N[bad] = N[bad][:, ::-1]
    uv = np.broadcast_to(kit.paint(col)[1], (len(T), 3, 2)).copy()
    for i, key in pr.items():
        if faces and key in faces: r = kit.Paint.uv_of((faces[key],)); q = P[i]; sx = 1 if key[0] == '+' else -1; a = (q[:, 0] * sx if key[1] == 'z' else -q[:, 2] * sx) / (2 * (h[0 if key[1] == 'z' else 2] - b)) + .5; e = .5 - q[:, 1] / (2 * (h[1] - b)); uv[i] = np.stack([r[0] + np.clip(a, 0, 1) * (r[2] - r[0]), r[1] + np.clip(e, 0, 1) * (r[3] - r[1])], 1)
    if R is not None: P, N = P @ R.T, N @ R.T
    return Mesh(P + A(c), N, uv, np.zeros((len(T), 3, 2)), np.tile(np.eye(NB)[0], (len(T), 3, 1)))


def slab(c, s, col, back=False):
    """plain box without bevel or back face, for the many small slats"""
    m = box(c, s, col, 1e-4); f = m.N.mean(1); k = (np.abs(m.N - f[:, None]).max((1, 2)) < 1e-6) & ((f[:, 2] > -.5) | back); return Mesh(m.P[k], m.N[k], m.UV[k], m.C[k], m.W[k])


def rod(a, b, r, col, n=8, r2=None): return tube([a, b], [r, r2 or r], None, (0, 0, 1) if abs(A(b)[1] - A(a)[1]) > abs(A(b)[2] - A(a)[2]) else (0, 1, 0), n, col, W, 2, (1, 1), 0, 70)
def disc(c, r, h, col, n=20, b=.02, r2=None): r2 = r2 or r; c = A(c); return tube([c, c + [0, b, 0], c + [0, h - b, 0], c + [0, h, 0]], [r - b * .6, r, r2, r2 - b * .6], None, (0, 0, 1), n, col, W, 2, (.01, .01), 0, 50)
def ball(c, r, col, n=4, k=2., f=None, R=None): return blob(c, r, col, W, n, k, R, f, 180)
def path(p, r, col, n=8, m=16): return tube(spline(p, m), r, None, (0, 0, 1) if np.ptp(A(p)[:, 2]) < 1e-6 else (0, 1, .01), n, col, W, 2, (1, 1), 0, 180)
def lumpy(seed, k=.10): r = np.random.RandomState(seed); D = norm(r.normal(size=(9, 3))); return lambda p: p * (1 + k * np.exp(-((1 - norm(p) @ D.T) / .16)).max(-1, keepdims=True))
def seat(f): return f


def star_plate(c, r, col, n=(0, 0, 1), th=.02): a = np.radians(np.arange(10) * 36 + 90); q = r * np.where(np.arange(10) % 2 == 0, 1, .42); return plate(np.stack([np.cos(a) * q, np.sin(a) * q], 1), c, n, th=th, col=col, w=W)


def roof(cx, y, z, w, d, h, col=TILE):
    """gable roof along x with rounded tile rolls"""
    m = 0; L = np.hypot(d / 2, h); a = np.degrees(np.arctan2(h, d / 2))
    for s in (1, -1):
        R = rotm(s * a, 0, 0); mid = A([cx, y + h / 2, z + s * d / 4]); m = m + box(mid, (w, .10, L + .12), col, .03, R); n = int(w / .48)
        for i in range(n): x = cx - w / 2 + (i + .5) * w / n; o = R @ A([0, .07, 0]); e = R @ A([0, 0, (L + .06) / 2]); m += tube([A([x, mid[1], mid[2]]) + o - e, A([x, mid[1], mid[2]]) + o + e], .11, .060, R @ A([0, 1, 0]), 5, col, W, 2, (0, 1), 0, 180)
    m += tube([(cx - w / 2 - .02, y + h + .08, z), (cx + w / 2 + .02, y + h + .08, z)], .13, .10, (0, 1, 0), 8, '#b94a30', W, 2, (1, 1), 0, 180)
    for s in (1, -1): m += grid(A([[(cx + s * (w / 2 - .12), y, z - d / 2 + .1), (cx + s * (w / 2 - .12), y, z + d / 2 - .1)], [(cx + s * (w / 2 - .12), y + h - .06, z), (cx + s * (w / 2 - .12), y + h - .06, z)]]), CREAM, W, out=[s, 0, 0], crease=10)
    return m


def window(x, y, z, w=.8, h=.95):
    m = box((x, y, z), (w + .16, h + .16, .10), 'white', .03) + box((x, y, z + .045), (w, h, .06), '#8fd0ee', .02) + slab((x, y, z + .075), (.05, h, .05), 'white') + box((x, y - h / 2 - .10, z + .07), (w + .30, .08, .22), 'white', .025)
    for s in (1, -1): m += box((x + s * (w * .5 + .27), y, z + .05), (.34, h + .10, .07), '#3f9d78', .02) + sum((slab((x + s * (w * .5 + .27), y - h * .36 + i * h * .18, z + .09), (.25, .05, .04), '#57b48e') for i in range(5)), 0)
    return m


def door(x, y, z, w=1.0, h=1.75): return box((x, y + h / 2, z), (w + .18, h + .10, .10), 'white', .03) + sum((box((x + s * w * .255, y + h / 2, z + .05), (w * .48, h - .04, .07), '#3f9d78', .02) + box((x + s * w * .255, y + h * .68, z + .085), (w * .32, h * .36, .05), '#8fd0ee', .015) + box((x + s * w * .255, y + h * .24, z + .085), (w * .32, h * .28, .04), '#57b48e', .015) + ball((x + s * .07, y + h * .47, z + .11), .035, 'gold', 1) for s in (1, -1)), 0)


def school_front():
    """two floors, open corridors with arches, a clock gable: 14.4 x 6.9 x 4.2 m, stairs reach z = 2.9"""
    F1, F2 = .30, 2.75; m = box((0, .15, 0), (14.4, .30, 4.0), '#d8cbb4', .05); back = -.55
    m += box((0, 2.65, back - .7), (13.8, 4.8, 1.4), WALL, .05)
    for y in (F2 - .10, 5.05): m += box((0, y, .55), (14.1, .20, 2.6), 'white', .05)
    for i in range(9):
        x = -6.6 + i * 1.65
        for y0, y1 in ((F1, F2 - .2), (F2, 4.95)): m += box((x, (y0 + y1) / 2, 1.55), (.26, y1 - y0, .26), 'white', .05) + box((x, y0 + .12, 1.55), (.38, .24, .38), '#eadfc8', .04) + box((x, y1 - .09, 1.55), (.40, .18, .36), '#eadfc8', .04)
        if i < 8:
            c = x + .825; t = np.linspace(0, np.pi, 9)
            for y1 in (F2 - .2, 4.95): q = np.stack([c + np.cos(t) * .70, y1 - .52 + np.sin(t) * .44, 0 * t + 1.55], 1); up = np.stack([c + np.cos(t) * .83, 0 * t + y1, 0 * t + 1.55], 1); m += sum((grid(np.stack([q + [0, 0, s * .09], up + [0, 0, s * .09]]), 'white', W, out=[0, 0, s], crease=30) for s in (1, -1)), 0) + grid(np.stack([q + [0, 0, .09], q - [0, 0, .09]]), 'white', W, out=np.stack([-np.cos(t), -np.sin(t), 0 * t], 1)[None], crease=180)
            m += box((c, F2 + .72, 1.55), (1.42, .09, .12), '#3f9d78', .03) + sum((slab((c - .56 + k * .28, F2 + .36, 1.55), (.06, .68, .06), '#57b48e', True) for k in range(5)), 0)
            for y in (F1, F2): m += door(c, y, back + .03) if (i % 3 == 0 and i not in (3,)) or (i in (3, 4) and y == F1) else window(c, y + 1.28, back + .03)
    m += roof(0, 5.12, .0, 14.9, 4.3, 1.15)
    m += box((0, 5.55, 1.72), (4.1, 1.10, .34), WALL, .05) + box((0, 5.02, 1.76), (4.5, .16, .50), 'white', .04) + grid(np.stack([A([(-2.05, 6.08, 1.88), (2.05, 6.08, 1.88)]), A([(-.02, 7.05, 1.88), (.02, 7.05, 1.88)])]), WALL, W, out=[0, 0, 1], crease=10) + grid(np.stack([A([(-2.05, 6.08, 1.56), (2.05, 6.08, 1.56)]), A([(-.02, 7.05, 1.56), (.02, 7.05, 1.56)])]), WALL, W, out=[0, 0, -1], crease=10)
    for s in (1, -1): a = np.degrees(np.arctan2(.97, 2.03)); m += box((s * 1.06, 6.62, 1.72), (2.42, .14, .56), TILE, .04, rotm(0, 0, -s * a))
    m += tube([(0, 6.32, 1.86), (0, 6.32, 1.96)], .36, None, (0, 1, 0), 20, 'white', W, 2, (.02, .02), 0, 50) + tube([(0, 6.32, 1.95), (0, 6.32, 1.985)], .29, None, (0, 1, 0), 20, '#eaf6fb', W, 2, (.02, .02), 0, 50) + box((0, 6.41, 2.02), (.045, .22, .03), 'ink', .01) + box((.07, 6.32, 2.02), (.17, .045, .03), 'ink', .01)
    m += box((0, 5.56, 1.95), (3.7, .52, .10), '#2f6fb0', .02, faces={'+z': 's_school'})
    for i in range(3): m += box((0, .05 + i * .10, 2.70 - i * .28), (3.6, .10, .50), '#eadfc8', .03)
    for s in (1, -1): m += box((s * 2.05, .32, 2.35), (.36, .64, .90), WALL, .05) + box((s * 2.05, .67, 2.35), (.46, .10, 1.0), 'white', .03) + ball((s * 2.05, .98, 2.35), (.34, .32, .34), LEAF, 3, 2, lumpy(3 + s))
    return m


def school_gate():
    """opening 3.2 m wide; sliding bars stand half open on the left"""
    m = 0
    for s in (1, -1):
        m = m + box((s * 2.0, 1.25, 0), (.70, 2.5, .70), WALL, .06) + box((s * 2.0, .16, 0), (.88, .32, .88), '#eadfc8', .05) + box((s * 2.0, 2.58, 0), (.92, .18, .92), 'white', .05) + ball((s * 2.0, 2.86, 0), .20, 'white', 3) + box((s * 2.0, 1.45, .36), (.42, 1.2, .05), CREAM, .02)
        m += box((s * 3.6, .45, 0), (2.5, .90, .28), WALL, .05) + box((s * 3.6, .94, 0), (2.6, .12, .40), 'white', .04) + sum((rod((s * 3.6 - .96 + i * .32, .98, 0), (s * 3.6 - .96 + i * .32, 1.62, 0), .035, '#3f9d78', 6) for i in range(7)), 0) + box((s * 3.6, 1.50, 0), (2.3, .07, .08), '#3f9d78', .02)
    t = np.linspace(0, np.pi, 13); m += tube(np.stack([-np.cos(t) * 2.0, 2.95 + np.sin(t) * .62, 0 * t], 1), .10, None, (0, 0, 1), 8, 'white', W, 2, (1, 1), 0, 180) + box((0, 3.02, 0), (3.7, .56, .16), 'red', .03, faces={'+z': 's_gate', '-z': 's_gate'}) + star_plate((0, 3.60, .14), .24, 'yellow')
    x0, x1 = -1.62, -.25; m += box(((x0 + x1) / 2, .16, 0), (x1 - x0, .10, .08), '#3f78d0', .02) + box(((x0 + x1) / 2, 1.50, 0), (x1 - x0, .10, .08), '#3f78d0', .02) + sum((rod((x, .16, 0), (x, 1.72, 0), .032, '#5f97e0', 6) + ball((x, 1.78, 0), (.05, .08, .05), 'yellow', 1) for x in np.linspace(x0 + .05, x1 - .05, 7)), 0)
    return m + sum((tube([(x, .06, -.035), (x, .06, .035)], .06, None, (0, 1, 0), 10, 'ink', W, 2, (.1, .1)) for x in (x0 + .2, x1 - .2)), 0)


def flag_pole():
    m = disc((0, 0, 0), .85, .16, '#eadfc8', 8) + disc((0, .16, 0), .60, .16, WALL, 8) + disc((0, .32, 0), .34, .22, 'white', 12) + rod((0, .5, 0), (0, 5.9, 0), .045, 'white', 10, .032) + ball((0, 5.97, 0), .085, 'gold', 2)
    f = lambda u, v: np.stack([.05 + u * 1.65, 5.72 - v * 1.10 - .05 * u, .10 * np.sin(u * 7) * u ** .6], -1); u, v = np.meshgrid(np.linspace(0, 1, 13), np.linspace(0, 1, 5)); P_ = f(u, v)
    for s in (1, -1): m += grid(P_ + [0, 0, s * .012], 'red', W, out=[0, 0, s], crease=180)
    ed = np.concatenate([P_[0], P_[1:, -1], P_[-1, -2::-1], P_[-2::-1, 0]]); m += tube(ed, .014, .014, (0, 0, 1), 4, 'red', W, 2, (0, 0), 0, 180)
    a = np.radians(np.arange(10) * 36 + 90); q = np.where(np.arange(10) % 2 == 0, .33, .126)      # the star follows the cloth, ratio as on the real flag
    for s in (1, -1): R = np.stack([f((.825 + np.cos(a) * q * k - .05 + .05) / 1.65, (.55 - np.sin(a) * q * k) / 1.10) for k in (.02, .5, 1)]); m += grid(R + [0, 0, s * .022], 'yellow', W, True, None, [0, 0, s], 180)
    return m + path([(.06, .9, .03), (.075, 3, .03), (.06, 5.75, .03)], .010, 'cream', 4, 6)


def crown(cs, seed, cols, n=5):
    r = np.random.RandomState(seed); m = 0
    for i, (c, s) in enumerate(cs): m = m + blob(c, s, cols[i % len(cols)], W, n, 2, rotm(0, r.uniform(0, 90), 0), lumpy(seed + i, .12), 180)
    return m


def tree_round():
    """phượng: the flame tree of every school yard"""
    m = tube([(0, 0, 0), (.02, .5, 0), (-.03, 1.15, .02), (0, 1.75, 0)], [.24, .17, .15, .13], None, (0, 0, 1), 9, BARK, W, 2, (1, 0), 0, 180)
    for a, l in ((20, .85), (150, .8), (265, .75)): d = A([np.cos(np.radians(a)), 0, np.sin(np.radians(a))]); m += tube([(0, 1.35, 0), d * l * .5 + [0, 1.75, 0], d * l + [0, 2.1, 0]], [.10, .08, .06], None, (0, 1, .1), 7, BARK, W, 2, (0, 0), 0, 180)
    cs = [((0, 2.75, 0), (1.05, .72, 1.05)), ((.85, 2.35, .15), (.78, .52, .74)), ((-.80, 2.40, .25), (.76, .52, .74)), ((.10, 2.30, -.85), (.80, .50, .70)), ((-.05, 2.22, .80), (.74, .46, .62))]; m += crown(cs, 5, (LEAF, LEAF2)); r = np.random.RandomState(4)
    for i in range(34): c, s = cs[i % 5]; d = norm(r.normal(size=3) * [1, .7, 1] + [0, .55, 0]); m += blob(A(c) + d * s * 1.04, r.uniform(.10, .19) * A([1, .62, 1]), ('#f0563f', '#ff7a4d')[i % 2], W, 1, 2, None, None, 180)
    return m


def tree_tall():
    """bàng: flat shady tiers up a straight trunk"""
    m = tube([(0, 0, 0), (.03, 1.2, 0), (-.03, 2.8, .02), (0, 4.6, 0)], [.26, .17, .13, .06], None, (0, 0, 1), 9, BARK, W, 2, (1, 1), 0, 180)
    for k, (y, r) in enumerate(((2.05, 1.45), (3.05, 1.15), (3.95, .80))):
        n = 5
        for i in range(n): a = i * 2 * np.pi / n + k * .6; m += blob((np.cos(a) * r * .55, y + .05 * (i % 2), np.sin(a) * r * .55), (r * .56, r * .24, r * .52), (LEAF, LEAF2, '#4aa35c')[(i + k) % 3], W, 4, 2, rotm(0, -np.degrees(a), 0), lumpy(k * 7 + i, .14), 180) + tube([(0, y - .30, 0), (np.cos(a) * r * .5, y - .08, np.sin(a) * r * .5)], [.06, .04], None, (0, 1, .1), 5, BARK, W, 2, (0, 0), 0, 180)
    return m + blob((0, 4.62, 0), (.48, .34, .48), LEAF2, W, 4, 2, None, lumpy(40, .14), 180)


def bush_big(): return crown([((0, .42, 0), (.72, .52, .56)), ((.62, .30, .10), (.50, .38, .46)), ((-.60, .32, .05), (.52, .40, .48)), ((.15, .26, .40), (.50, .32, .34))], 11, (LEAF, LEAF2, '#4aa35c')) + sum((blob(p, (.075, .05, .075), c, W, 1, 2, None, None, 180) for p, c in (((.35, .80, .33), 'pink'), ((-.30, .85, .30), 'white'), ((.80, .55, .40), 'white'), ((-.75, .62, .38), 'pink'), ((.05, .55, .72), 'pink'), ((-.42, .50, .52), 'white'), ((.02, .96, .05), 'pink')) ), 0)


def slide():
    """ladder at the back (-z), chute runs out to +z; platform 1.25 m high"""
    m = box((0, 1.25, -.65), (.92, .10, .80), 'yellow', .03)
    for x in (-.42, .42):
        for z in (-1.0, -.30): m += rod((x, 0, z), (x, 2.0 if z < -.5 else 1.95, z), .045, 'red', 8)
        m += path([(x, 1.98, -1.0), (x, 2.02, -.65), (x, 1.93, -.30)], .038, 'red', 8, 6) + rod((x, 1.62, -1.0), (x, 1.62, -.30), .028, 'red', 6) + rod((x * .8, .05, -1.55), (x * .8, 1.30, -1.03), .040, 'blue', 8)
    for i in range(4): t = (i + .7) / 4.4; m += rod((-.34, .05 + 1.25 * t, -1.55 + .52 * t), (.34, .05 + 1.25 * t, -1.55 + .52 * t), .034, 'yellow', 7)
    c = spline([(0, 1.30, -.25), (0, 1.12, .10), (0, .62, .85), (0, .26, 1.45), (0, .22, 1.95)], 12); xs = A([-.42, -.40, -.34, 0, .34, .40, .42]); ys = A([.17, .06, .0, -.02, .0, .06, .17]); t, n, _ = frames(c, (0, 1, 0))
    for o, col in ((0., '#5fb0ee'), (-.045, 'blue')): m += grid(np.stack([[c[i] + [x, 0, 0] + n[i] * (y + o) for x, y in zip(xs, ys)] for i in range(12)]), col, W, out=np.repeat((n if o == 0 else -n)[:, None], 7, 1), crease=180)
    for s in (1, -1): m += tube([c[i] + [s * .42, 0, 0] + n[i] * .16 for i in range(12)], .035, None, (0, 1, 0), 7, 'blue', W, 2, (1, 1), 0, 180)
    return m + rod((-.30, 0, 1.75), (-.30, .20, 1.75), .04, 'red', 7) + rod((.30, 0, 1.75), (.30, .20, 1.75), .04, 'red', 7)


def swing():
    m = rod((-1.45, 2.05, 0), (1.45, 2.05, 0), .06, 'yellow', 9)
    for s in (1, -1): m += rod((s * 1.55, 0, .75), (s * 1.38, 2.10, 0), .055, 'red', 8) + rod((s * 1.55, 0, -.75), (s * 1.38, 2.10, 0), .055, 'red', 8) + rod((s * 1.50, .62, .52), (s * 1.50, .62, -.52), .035, 'red', 7) + ball((s * 1.40, 2.10, 0), .10, 'yellow', 2)
    for x, a, col in ((-.62, 10, 'blue'), (.62, -14, 'green')):
        R = rotm(a, 0, 0); T = lambda p: A([x, 2.0, 0]) + R @ A(p); m += box(T((0, -1.55, 0)), (.56, .07, .28), col, .025, R)
        for s in (1, -1): m += rod(T((s * .22, -.02, 0)), T((s * .22, -1.52, 0)), .014, 'steel', 5)
    return m


def sandbox():
    m = 0; q = 1.05
    for i in range(4): R = rotm(0, i * 90, 0); m = m + box(R @ A([0, .14, q]), (2 * q + .24, .28, .20), ('red', 'yellow', 'blue', 'green')[i], .05, R) + box(R @ A([q, .30, q]), (.36, .07, .36), 'wood', .025, R)
    g = np.linspace(-1, 1, 11); x, z = np.meshgrid(g, g); m += grid(np.stack([x * .98, .15 + .05 * np.sin(x * 4) * np.cos(z * 3) + .20 * np.exp(-((x - .3) ** 2 + (z + .3) ** 2) / .06), -z * .98], -1), '#f4d9a0', W, out=[0, 1, 0], crease=180)
    m += tube([(-.42, .16, .35), (-.42, .42, .35)], [.13, .17], None, (0, 0, 1), 12, 'red', W, 2, (.1, 0)) + tube([(-.42, .42, .35), (-.42, .43, .35)], .17, None, (0, 0, 1), 12, '#f4d9a0', W, 2, (0, .2)) + path([(-.58, .42, .35), (-.42, .64, .35), (-.26, .42, .35)], .014, 'white', 5, 8)
    return m + rod((.25, .24, .45), (.52, .42, .60), .025, 'yellow', 6) + box((.16, .20, .40), (.18, .035, .15), 'blue', .014, rotm(0, -30, 25)) + disc((.62, .16, .10), .14, .12, 'pink', 12, .02, .10)


def bike(x, col, a=0):
    m = 0; y, r = .30, .28; R = rotm(0, 0, 0); f = lambda p: A(p) + [x, 0, 0]; t = np.linspace(0, 2 * np.pi, 17)
    for z in (-.46, .46): m = m + tube(f(np.stack([0 * t, y + np.sin(t) * r, z + np.cos(t) * r], 1)), .030, None, (1, 0, 0), 6, 'ink', W, 2, (0, 0), 0, 180) + tube([f((-.03, y, z)), f((.03, y, z))], .035, None, (0, 1, 0), 7, 'steel', W) + sum((tube([f((0, y - np.sin(q) * r, z - np.cos(q) * r)), f((0, y + np.sin(q) * r, z + np.cos(q) * r))], .006, None, (1, 0, 0), 3, 'steel', W, 2, (0, 0)) for q in (0, .785, 1.571, 2.356)), 0) + tube(f(np.stack([0 * t[:7], y + np.sin(t[1:8]) * (r + .06), z + np.cos(t[1:8]) * (r + .06)], 1)), .035, .010, np.stack([0 * t[:7], np.sin(t[1:8]), np.cos(t[1:8])], 1), 5, col, W)
    P_ = dict(bb=(0, .30, -.02), st=(0, .68, -.14), hd=(0, .66, .32), fr=(0, y, .46), re=(0, y, -.46), hb=(0, .84, .27))
    for p, q in (('bb', 'st'), ('bb', 'hd'), ('st', 'hd'), ('hd', 'fr'), ('bb', 're'), ('st', 're'), ('hd', 'hb')): m += tube([f(P_[p]), f(P_[q])], .022, None, (1, 0, 0), 6, col, W)
    m += box(f((0, .74, -.16)), (.12, .06, .24), 'brown', .025) + path([f((-.20, .82, .16)), f((-.14, .86, .26)), f((.14, .86, .26)), f((.20, .82, .16))], .016, 'steel', 6, 8) + box(f((0, .62, .62)), (.28, .20, .22), 'tan', .02); return m + tube([f((-.09, .30, -.02)), f((.09, .30, -.02))], .012, None, (0, 1, 0), 5, 'steel', W) + tube([f((.025, .30, -.02)), f((.045, .30, -.02))], .075, None, (0, 1, 0), 10, 'steel', W, 2, (.1, .1))


def bike_rack():
    m = 0
    for z in (-.30, .30): m = m + rod((-1.5, .05, z), (1.5, .05, z), .035, 'steel', 7)
    for i in range(6): x = -1.35 + i * .54; m += path([(x, .05, .30), (x, .42, .24), (x, .52, 0), (x, .42, -.24), (x, .05, -.30)], .025, 'steel', 7, 9)
    return m + bike(-1.08, 'red') + bike(0, 'mint') + bike(1.08, 'yellow')


def planter_box():
    m = box((0, .24, 0), (1.9, .44, .60), 'white', .05) + box((0, .47, 0), (2.02, .09, .72), TILE, .03) + box((0, .50, 0), (1.80, .06, .50), '#7a5238', .02); r = np.random.RandomState(8)
    for i in range(6): x = -.75 + i * .30; c = ('red', 'yellow', 'pink')[i % 3]; m += blob((x, .60, r.uniform(-.06, .06)), (.20, .16, .22), (LEAF, LEAF2)[i % 2], W, 3, 2, None, lumpy(i), 180) + sum((blob((x + r.uniform(-.09, .09), .74 + r.uniform(-.02, .05), r.uniform(-.14, .16)), (.062, .048, .062), c, W, 1, 2, None, None, 180) for _ in range(3)), 0)
    return m


def parasol_table():
    """low plastic stools and an ice-tea parasol"""
    m = disc((0, 0, 0), .28, .10, 'grey', 14) + rod((0, .1, 0), (0, 2.35, 0), .032, 'white', 8) + disc((0, .60, 0), .58, .06, 'white', 20); n = 16; a = np.linspace(0, 2 * np.pi, n, endpoint=False); rr = A([.02, .45, .90, 1.28]); yy = A([2.36, 2.24, 2.02, 1.74])
    P_ = np.stack([np.stack([np.cos(a) * r, y + 0 * a - (.03 * (np.arange(n) % 2 == 1) if r > 1 else 0), np.sin(a) * r], 1) for r, y in zip(rr, yy)]); cf = lambda j, i: ('red', '#fff7e6')[(i // 2) % 2]
    m += grid(P_, 'red', W, True, None, [0, 1, 0], 40, cf) + grid(P_ - [0, .03, 0], '#f3c9b8', W, True, None, [0, -1, 0], 40) + grid(np.stack([P_[-1], P_[-1] - [0, .16, 0]]), 'red', W, True, None, None, 30, cf) + grid(np.stack([P_[-1] * [.985, 1, .985], P_[-1] * [.985, 1, .985] - [0, .16, 0]]), '#f3c9b8', W, True, None, np.stack([[-np.cos(a), 0 * a, -np.sin(a)]], 0).transpose(0, 2, 1), 30) + ball((0, 2.40, 0), .05, 'yellow', 2)
    for i, (q, c) in enumerate(((35, 'blue'), (150, 'red'), (265, 'green'))): x, z = np.cos(np.radians(q)) * .92, np.sin(np.radians(q)) * .92; m += disc((x, .30, z), .19, .05, c, 12) + sum((rod((x + np.cos(b) * .17, 0, z + np.sin(b) * .17), (x + np.cos(b) * .13, .31, z + np.sin(b) * .13), .025, c, 6) for b in np.arange(4) * np.pi / 2 + .78), 0)
    for x, z, c in ((.24, .12, '#c9763a'), (-.20, .20, '#e8a75c')): m += tube([(x, .66, z), (x, .82, z)], [.045, .06], None, (0, 0, 1), 9, c, W, 2, (.1, .1)) + rod((x + .01, .78, z), (x + .05, .94, z), .009, 'pink', 5)
    return m


def food_cart():
    """bánh mì cart"""
    m = box((0, .72, 0), (1.70, .62, .78), 'red', .05) + box((0, 1.06, 0), (1.84, .08, .90), 'steel', .03) + box((0, .72, .40), (1.50, .40, .04), 'yellow', .015, faces={'+z': 's_food'})
    for x in (-.55, .55):
        for z in (-.42, .42): t = np.linspace(0, 2 * np.pi, 17); m += tube(np.stack([x + np.cos(t) * .24, .28 + np.sin(t) * .24, 0 * t + z], 1), .035, None, (0, 0, 1), 6, 'ink', W, 2, (0, 0), 0, 180) + tube([(x, .28, z - .03), (x, .28, z + .03)], .05, None, (0, 1, 0), 8, 'steel', W) + sum((tube([(x - np.cos(q) * .22, .28 - np.sin(q) * .22, z), (x + np.cos(q) * .22, .28 + np.sin(q) * .22, z)], .010, None, (0, 0, 1), 4, 'steel', W, 2, (0, 0)) for q in (.4, 1.45, 2.5)), 0)
    for x in (-.80, .80):
        for z in (-.36, .36): m += rod((x, 1.08, z), (x, 2.05, z), .025, 'white', 7)
    n = 12; X = np.linspace(-1.02, 1.02, n + 1)
    for i in range(n): m += box(((X[i] + X[i + 1]) / 2, 2.12, 0), ((X[1] - X[0]) - .004, .09, 1.10), ('red', '#fff7e6')[i % 2], .025) + tube([((X[i] + X[i + 1]) / 2, 2.14, .53), ((X[i] + X[i + 1]) / 2, 2.0, .60), ((X[i] + X[i + 1]) / 2, 1.93, .61)], .080, .018, (0, 0, 1), 6, ('red', '#fff7e6')[i % 2], W, 3)
    m += box((-.30, 1.30, -.05), (.96, .06, .56), 'wood', .02) + sum((box((-.30 + s * .46, 1.20, -.05), (.05, .20, .56), 'wood', .015) for s in (1, -1)), 0) + sum((blob((-.62 + (i % 4) * .21, 1.38 + .10 * (i // 4), -.05 + .02 * (i % 2)), (.085, .068, .23), ('#e2a04e', '#d18c3c')[i % 2], W, 2, 2.3, None, None, 180) for i in range(7)), 0)
    m += sum((tube([(.32 + i * .19, 1.10, .22), (.32 + i * .19, 1.28, .22)], .065, None, (0, 0, 1), 10, c, W, 2, (.1, .3)) for i, c in enumerate(('#c0392f', '#f2b63c', '#7fbf5a'))), 0) + tube([(.55, 1.10, -.15), (.55, 1.36, -.15)], .19, None, (0, 0, 1), 14, 'steel', W, 2, (.1, .4)) + ball((.55, 1.47, -.15), .04, 'ink', 1)
    return m + path([(-.85, .95, .28), (-1.15, .98, .28), (-1.15, .98, -.28), (-.85, .95, -.28)], .025, 'steel', 7, 14)


def water_tank():
    """the shiny tank on every Vietnamese roof, on its own stand"""
    m = 0
    for x in (-.62, .62):
        for z in (-.42, .42): m = m + rod((x * 1.08, 0, z * 1.08), (x, 1.55, z), .045, '#3f78d0', 7)
        m += rod((x, .62, -.45), (x, .62, .45), .03, '#3f78d0', 6)
    for z in (-.42, .42): m += rod((-.65, .62, z), (.65, .62, z), .03, '#3f78d0', 6) + box((0, 1.56, z), (1.50, .08, .10), '#3f78d0', .02)
    x = A([-.98, -.90, -.80, -.42, -.40, -.36, -.34, .34, .36, .40, .42, .80, .90, .98]); r = A([.05, .40, .52, .52, .55, .55, .52, .52, .55, .55, .52, .52, .40, .05]); m += tube(np.stack([x, 0 * x + 2.10, 0 * x], 1), r, None, (0, 1, 0), 20, '#d5dbe6', W, 2, (0, 0), 0, 40)
    return m + disc((0, 2.58, 0), .20, .12, '#b8c0d0', 14) + sum((box((s * .38, 1.68, 0), (.10, .20, .84), '#3f78d0', .02) for s in (1, -1)), 0) + path([(.70, 1.72, .20), (.95, 1.60, .20), (.98, .9, .20), (.98, 0, .20)], .035, '#6fb1e4', 7, 12)


def banner():
    """cloth banner between two bamboo poles, 4.4 m wide"""
    m = 0
    for s in (1, -1): m = m + rod((s * 2.2, 0, 0), (s * 2.2, 3.05, 0), .055, '#c9b25a', 8, .045) + sum((tube([(s * 2.2, y, 0), (s * 2.2, y + .03, 0)], .068, None, (0, 0, 1), 8, '#a8923f', W, 2, (.1, .1)) for y in (.6, 1.2, 1.8, 2.4)), 0) + disc((s * 2.2, 0, 0), .30, .14, 'grey', 12)
    u, v = np.meshgrid(np.linspace(0, 1, 17), np.linspace(0, 1, 4)); P_ = np.stack([-2.1 + 4.2 * u, 2.85 - .78 * v - .10 * np.sin(u * np.pi) * 1., .05 * np.sin(u * 9 + v)], -1); uv = np.stack([u, v], -1)
    m += grid(P_ + [0, 0, .012], ('s_banner',), W, uv=uv, out=[0, 0, 1], crease=180) + grid(P_ - [0, 0, .012], 'red', W, out=[0, 0, -1], crease=180)
    for e in (P_[0], P_[-1]): m += tube(e, .016, None, (0, 0, 1), 5, 'yellow', W, 2, (1, 1), 0, 180)
    return m + sum((rod(p, (np.sign(p[0]) * 2.2, p[1] + .04, 0), .010, 'cream', 4) for p in (P_[0, 0], P_[0, -1], P_[-1, 0], P_[-1, -1])), 0)


def podium():
    """steps 1-2-3 seen from +z: 2 left, 1 centre, 3 right; tops at .75, .50, .35 m"""
    m = 0
    for x, h, c, t, n in ((0, .75, 'yellow', '#fbe08a', 'n1'), (-1.02, .50, '#c9ccd8', '#e4e7ef', 'n2'), (1.02, .35, '#e09a5a', '#f0ba85', 'n3')): m = m + box((x, h / 2, 0), (1.0, h, 1.0), c, .05) + box((x, h + .02, 0), (1.06, .08, 1.06), t, .035) + box((x, h * .52, .505), (min(.46, h * .8), min(.46, h * .8), .04), c, .012, faces={'+z': n})
    return m + box((0, .03, 0), (3.3, .06, 1.3), 'red', .025)


def trophy():
    """held overhead or on a stand: .56 m tall"""
    m = box((0, .045, 0), (.24, .09, .24), '#6a3f2c', .02) + box((0, .045, .121), (.13, .045, .012), 'gold', .004); y = A([.09, .10, .13, .17, .22, .25, .30, .38, .46, .53, .545, .53, .44, .32]); r = A([.09, .085, .045, .030, .034, .075, .125, .150, .160, .170, .160, .150, .135, .02]); m += tube(np.stack([0 * y, y, 0 * y], 1), r, None, (0, 0, 1), 18, 'gold', W, 2, (0, 0), 0, 45)
    for s in (1, -1): m += path([(s * .150, .47, 0), (s * .245, .485, 0), (s * .255, .38, 0), (s * .175, .305, 0), (s * .115, .295, 0)], .018, 'gold', 7, 14)
    return m + star_plate((0, .405, .150), .075, '#fff3d6', (0, .12, 1), .018)


def rope():
    """6 m along z, centred at the origin; raise it to y = .44 for the Pull_* clips"""
    n = 41; z = np.linspace(-3, 3, n); m = 0
    for k in range(3): a = z * 13 + k * 2 * np.pi / 3; m = m + tube(np.stack([np.cos(a) * .014, np.sin(a) * .014, z], 1), .021, None, (0, 1, 0), 5, ('#e3c083', '#d9b06c', '#ecd09a')[k], W, 2, (1, 1), 0, 180)
    m += tube([(0, 0, -.05), (0, 0, .05)], .043, None, (0, 1, 0), 9, 'red', W) + tube([(0, -.03, 0), (.01, -.16, 0), (0, -.30, .02)], [.03, .065, .085], .008, (0, 0, 1), 5, 'red', W, 3)
    for s in (1, -1): m += ball((0, 0, s * 2.97), .05, '#c99a55', 2) + tube([(0, 0, s * 1.0 - .03), (0, 0, s * 1.0 + .03)], .040, None, (0, 1, 0), 8, 'white', W)
    return m


NAMES18 = 'school_front school_gate flag_pole tree_round tree_tall slide swing sandbox bike_rack planter_box parasol_table food_cart water_tank banner bush_big podium trophy rope'.split()
def build(): return {n: globals()[n]() for n in NAMES18}
