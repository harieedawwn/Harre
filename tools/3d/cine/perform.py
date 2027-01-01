"""
Acting for our figures, in Blender: control curves (F-curves on an empty, one channel per idea: a turn of the head, the
weight on a leg, a hand on its way) → a solver with foot and hand IK → the avatar's own bones, 30 poses a second.
Stage axes as in the app: x right of the picture, y up, z toward the audience; metres, seconds, degrees; the mark is 0,0.
A scene script (winner.py) writes the keys. Needs avatar-plain.glb (plain.mjs) and `pip install bpy`.
"""
import json, math, struct
import bpy
import numpy as np
from mathutils import Matrix, Quaternion

FPS = 30
SIM = 120                                   # steps a second of springs and of the curves they read
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # stage → Blender
S = 0.53                                    # scale of the node Rig in avatar.glb
SIDES = (("l", 1), ("r", -1))


def rx(d): a = math.radians(d); c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(d): a = math.radians(d); c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(d): a = math.radians(d); c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def ypr(y, p, r): return ry(y) @ rx(p) @ rz(r)
def unit(v): return v / max(1e-9, np.linalg.norm(v))
def smooth(k): k = min(1, max(0, k)); return k * k * (3 - 2 * k)
def soft(k): k = min(1, max(0, k)); return k * k * k * (k * (6 * k - 15) + 10)


def frame(d, f):
    """orthonormal axes from a direction and the side something bends to"""
    d = unit(d); f = unit(f - d * np.dot(f, d))
    return np.stack([d, f, np.cross(d, f)], 1)


def slerp(a, b, k):
    if k <= 0: return a
    if k >= 1: return b
    q, w = Matrix(a.tolist()).to_quaternion(), Matrix(b.tolist()).to_quaternion()
    if q.dot(w) < 0: w = -w
    return np.array(q.slerp(w, k).to_matrix())


# ---------- the skeleton, read from the file: joints and rest turns in metres ----------
class Rig:
    def __init__(self, glb):
        b = open(glb, "rb").read(); n = struct.unpack("<I", b[12:16])[0]
        nodes = json.loads(b[20:20 + n])["nodes"]
        self.parent, self.rest, self.turn, self.local = {}, {}, {}, {}
        root = next(i for i, x in enumerate(nodes) if x.get("name") == "root")

        def walk(i, up, p, q):
            x = nodes[i]
            if "mesh" in x: return
            t = np.array(x.get("translation") or [0, 0, 0]) * S
            r = x.get("rotation") or [0, 0, 0, 1]
            lq = Quaternion((r[3], r[0], r[1], r[2]))
            w = p + np.array(q.to_matrix()) @ t
            self.parent[x["name"]], self.rest[x["name"]], self.turn[x["name"]], self.local[x["name"]] = up, w, q @ lq, t / S
            for c in x.get("children") or []: walk(c, x["name"], w, q @ lq)
        walk(root, None, np.zeros(3), Quaternion())
        self.bones = [b for b in self.rest if not b.startswith("handslot")]
        r = self.rest
        self.leg = (np.linalg.norm(r["lowerleg.l"] - r["upperleg.l"]), np.linalg.norm(r["foot.l"] - r["lowerleg.l"]))
        self.arm = (np.linalg.norm(r["lowerarm.l"] - r["upperarm.l"]), np.linalg.norm(r["wrist.l"] - r["lowerarm.l"]))


# ---------- control curves ----------
class Curves:
    """Every channel is an F-curve on an empty, so a scene can be opened in Blender and its curves read there."""
    def __init__(self, name):
        self.ob = bpy.data.objects.new(f"ctl_{name}", None)
        bpy.context.scene.collection.objects.link(self.ob)
        self.keys, self.fc = {}, {}

    def key(self, ch, *ks):
        """(second, value[, 'hold' | 'lin']) …; between two keys the curve eases (auto clamped handles)"""
        self.keys.setdefault(ch, []).extend(ks)
        return self

    def build(self):
        ob = self.ob
        for ch, ks in self.keys.items():
            ob[ch] = 0.0
            for k in sorted(ks):
                ob[ch] = float(k[1]); ob.keyframe_insert(f'["{ch}"]', frame=k[0] * FPS)
        act = ob.animation_data.action
        bag = act.layers[0].strips[0].channelbag(ob.animation_data.action_slot)
        for f in bag.fcurves:
            ch = f.data_path[2:-2]; kind = {round(k[0] * FPS, 3): k[2] for k in self.keys[ch] if len(k) > 2}
            for p in f.keyframe_points:
                p.handle_left_type = p.handle_right_type = "AUTO_CLAMPED"
                p.interpolation = {"hold": "CONSTANT", "lin": "LINEAR"}.get(kind.get(round(p.co[0], 3)), "BEZIER")
            f.update(); self.fc[ch] = f

    def at(self, ch, t):
        f = self.fc.get(ch)
        return f.evaluate(t * FPS) if f else 0.0


# ---------- steps ----------
class Plant:
    """One foot on the floor: heel first at `on`, flat, up on the ball, gone at `off`."""
    def __init__(self, side, on, off, x, z, yaw=0.0, heel=16.0, push=34.0, roll=0.09, rise=0.24):
        self.side, self.on, self.off, self.x, self.z, self.yaw = side, on, off, x, z, yaw
        self.heel, self.push, self.roll, self.rise = heel, push, roll, rise


BALL = 0.061            # the ball lies so far in front of the ankle
HEEL = -0.05


class Feet:
    def __init__(self, rig, plants, lift=0.03):
        self.rig, self.lift = rig, lift
        self.by = {s: sorted([p for p in plants if p.side == s], key=lambda p: p.on) for s, _ in SIDES}
        self.ankle = rig.rest["foot.l"][1]
        self.ballh = rig.rest["toes.l"][1]

    def planted(self, p, t):
        """ankle, pitch, pitch of the toes"""
        a = p.heel * (1 - smooth((t - p.on) / p.roll)) if p.roll else 0
        b = p.push * (max(0, min(1, (t - (p.off - p.rise)) / p.rise)) ** 2) if p.push else 0
        base = np.array([p.x, 0, p.z]); Y = ry(p.yaw)
        # toes up: about the heel; heel up: about the ball, whose toes stay flat
        piv, pitch = (np.array([0, 0, HEEL]), -a) if a > 0 else (np.array([0, self.ballh, BALL]), b)
        ank = np.array([0, self.ankle, 0])
        return base + Y @ (piv + rx(pitch) @ (ank - piv)), pitch, (-a if a > 0 else 0)

    def at(self, s, t):
        ps = self.by[s]
        i = max([k for k, p in enumerate(ps) if p.on <= t], default=0)
        p = ps[i]
        if t <= p.off or i + 1 >= len(ps):
            q, a, toe = self.planted(p, t)
            return q, p.yaw, a, toe, True
        n = ps[i + 1]; T = n.on - p.off; u = (t - p.off) / T; h = 0.004
        q0, a0, _ = self.planted(p, p.off); qb, ab, _ = self.planted(p, p.off - h)
        q1, a1, _ = self.planted(n, n.on); qa, aa, _ = self.planted(n, n.on + h)
        v0, v1, w0, w1 = (q0 - qb) / h * T, (qa - q1) / h * T, (a0 - ab) / h * T, (aa - a1) / h * T
        v1[1] = -0.02 * T / 0.3
        h00, h10, h01, h11 = 2 * u**3 - 3 * u**2 + 1, u**3 - 2 * u**2 + u, -2 * u**3 + 3 * u**2, u**3 - u**2
        q = h00 * q0 + h10 * v0 + h01 * q1 + h11 * v1
        a = h00 * a0 + h10 * w0 + h01 * a1 + h11 * w1
        q[1] += self.lift * math.sin(math.pi * u ** 0.72) ** 1.7
        return q, p.yaw + (n.yaw - p.yaw) * smooth(u), a, a * max(0, 1 - u * 3), False


def walk(c, steps, end, *, sway=0.02, bob=0.012, low=-0.018, twist=7, tip=4, swing=26, elbow=(16, 34), lag=0.05, chest=0.8, nod=1.2, arms=True):
    """Keys for the body over a list of plants: the hips pass over each standing foot, shoulders turn against them, arms come late.
    `end` = second at which the body stands still; after it only the hand-made keys act."""
    ps = sorted(steps, key=lambda p: p.on)
    for i, p in enumerate(ps):
        sg = 1 if p.side == "l" else -1
        last = i == len(ps) - 1
        nxt = ps[i + 1].on if not last else p.on + 0.4
        mid = p.on + (nxt - p.on) * 0.62
        k = 1 if p.on < end - 0.45 else 0.5
        if not last:
            c.key("hz", (mid, p.z + 0.004)); c.key("hx", (mid, p.x * 0.1 + sg * sway * k))
            c.key("hy", (mid, bob * 0.3 * k), (p.on + 0.03, low * k))
            c.key("h.roll", (mid, sg * tip * k))
            c.key("h.yaw", (p.on + 0.02, -sg * twist * k)); c.key("c.yaw", (p.on + 0.02 + lag * 0.6, sg * twist * (1 + chest) * k))
            c.key("d.pitch", (p.on + 0.1, nod * k), (mid + 0.05, -nod * k))
            if arms:
                for s, a in SIDES:
                    f = -sg * a                                    # the arm on the other side goes forward
                    c.key(f"a.{s}.swing", (p.on + 0.02 + lag, f * swing * k - 7))
                    c.key(f"a.{s}.elbow", (p.on + 0.05 + lag * 1.6, elbow[1] if f > 0 else elbow[0]))


# ---------- the solver ----------
class Performance:
    def __init__(self, rig, name, curves, feet, secs, z0=0.0, stiff=2.6, loose=0.55, drag=1.6):
        self.rig, self.name, self.c, self.feet, self.secs = rig, name, curves, feet, secs
        curves.build()
        n = int(round(secs * SIM)) + 1
        g = lambda ch: np.array([curves.at(ch, i / SIM) for i in range(n)])
        self.ch = {k: g(k) for k in curves.fc}
        self.ch.setdefault("hx", np.zeros(n)); self.ch.setdefault("hz", np.zeros(n))
        if "jump" in self.ch:                                        # nobody leaves or meets the floor in one frame
            k = np.exp(-0.5 * (np.arange(-16, 17) / (0.034 * SIM)) ** 2); self.ch["jump"] = np.convolve(np.pad(self.ch["jump"], 16, "edge"), k / k.sum(), "valid")
        # arms hang: they follow their curves like a pendulum, are thrown by the body and swing out after a stop
        acc = np.gradient(np.gradient(self.ch["hz"], 1 / SIM), 1 / SIM); side = np.gradient(np.gradient(self.ch["hx"], 1 / SIM), 1 / SIM)
        up = np.gradient(np.gradient(self.ch.get("hy", np.zeros(n)), 1 / SIM), 1 / SIM)
        for s, a in SIDES:
            for part, push in (("swing", -acc * drag), ("out", -side * a * drag + up * 0.7), ("elbow", -acc * drag)):
                k = f"a.{s}.{part}"
                x = self.ch.get(k, np.zeros(n)) + push
                self.ch[k] = spring(x, stiff * (0.8 if part == "elbow" else 1), loose)
        self.stretch, self.late = 0.0, 0.0
        self.sink()
        self.poses = [self.solve(i / FPS) for i in range(int(round(secs * FPS)) + 1)]

    def v(self, ch, t):
        x = self.ch.get(ch)
        if x is None: return 0.0
        i = min(len(x) - 1, max(0, t * SIM)); k = int(i); return float(x[k] + (x[min(k + 1, len(x) - 1)] - x[k]) * (i - k))

    def sink(self):
        """the hips go as low as the legs ask for: wide steps, a heel far behind; eased, so nobody sees it happen"""
        n = len(self.ch["hx"]); need = np.zeros(n); self.ch.setdefault("hy", np.zeros(n)); full = sum(self.rig.leg) - 0.0012
        for i in range(n):
            t = i / SIM; hip = np.array([self.ch["hx"][i], self.rig.rest["hips"][1] + self.ch["hy"][i] + self.v("jump", t), self.ch["hz"][i]])
            H = ypr(self.v("h.yaw", t), self.v("h.pitch", t), self.v("h.roll", t))
            for s, a in SIDES:
                q = self.ankle(s, t)[0]; j = hip + H @ (self.rig.rest[f"upperleg.{s}"] - self.rig.rest["hips"])
                flat = math.hypot(q[0] - j[0], q[2] - j[2]); high = q[1] + math.sqrt(max(0.0001, full * full - flat * flat))
                need[i] = max(need[i], j[1] - high)
        w = int(0.09 * SIM); big = np.array([need[max(0, i - w):i + w + 1].max() for i in range(n)])
        g = np.exp(-0.5 * (np.arange(-w, w + 1) / (w / 2.4)) ** 2); g /= g.sum()
        self.ch["hy"] = self.ch["hy"] - np.convolve(np.pad(big, w, "edge"), g, "valid")
        self.sunk = (round(float(big.max()) * 1000), round(int(big.argmax()) / SIM, 2), round(float(np.median(big[:int(4.5 * SIM)])) * 1000))

    def ankle(self, s, t):
        v = lambda ch: self.v(ch, t)
        q, yaw, pitch, toe, _ = self.feet.at(s, t)
        q = q + np.array([v(f"f.{s}.x"), v(f"f.{s}.y") + v("jump"), v(f"f.{s}.z")]); pitch += v(f"f.{s}.pitch"); yaw += v(f"f.{s}.yaw")
        if f"f.{s}.ball" in self.ch:                                  # up on the balls of the feet, toes flat
            b = v(f"f.{s}.ball"); piv = np.array([0, self.feet.ballh, BALL]); ank = np.array([0, self.feet.ankle, 0])
            q = q + ry(yaw) @ (piv + rx(b) @ (ank - piv) - ank); pitch += b
        return q, yaw, pitch, toe

    def solve(self, t):
        r, v = self.rig.rest, lambda ch: self.v(ch, t)
        R, P = {}, {}
        br = math.sin(2 * math.pi * v("breath.t")) * v("breath") if "breath" in self.ch else 0
        life = v("life")
        n1, n2, n3 = (math.sin(t * 1.13) + math.sin(t * 1.91 + 1)) * 0.5, (math.sin(t * 0.87 + 2) + math.sin(t * 1.57)) * 0.5, (math.sin(t * 1.31 + 4) + math.sin(t * 2.23 + 2)) * 0.5
        R["root"], P["root"] = np.eye(3), np.zeros(3)
        P["hips"] = np.array([v("hx") + life * n1 * 0.004, r["hips"][1] + v("hy") + v("jump") + br * 0.0016, v("hz") + life * n2 * 0.003])
        R["hips"] = ypr(v("h.yaw"), v("h.pitch"), v("h.roll") + life * n1 * 0.8)
        kid = lambda b, up: P[up] + R[up] @ (r[b] - r[up])
        P["spine"] = kid("spine", "hips")
        # the back takes a part of what the hips do away again
        R["spine"] = ypr(v("h.yaw") * 0.6 + v("s.yaw"), v("h.pitch") * 0.5 + v("s.pitch") - br * 0.9, v("h.roll") * 0.25 + v("s.roll"))
        P["chest"] = kid("chest", "spine")
        R["chest"] = R["spine"] @ ypr(v("c.yaw") + life * n3 * 0.8, v("c.pitch") - br * 1.6, v("c.roll") - v("h.roll") * 0.5)
        P["head"] = kid("head", "chest")
        # the head keeps its own mind: it is turned in the room, not on the chest
        R["head"] = ypr(v("d.yaw") + life * n2 * 1.4 + v("c.yaw") * 0.12, v("d.pitch") + life * n3 * 1.1 + br * 0.5, v("d.roll") + life * n1 * 1.2)
        self.eye = P["head"] + R["head"] @ np.array([0, 0.2, 0.2])
        for s, a in SIDES:
            u, l, w, h = f"upperleg.{s}", f"lowerleg.{s}", f"foot.{s}", f"toes.{s}"
            q, yaw, pitch, toe = self.ankle(s, t)
            P[u] = kid(u, "hips")
            d = q - P[u]; L = np.linalg.norm(d); la, lb = self.rig.leg
            if L > la + lb - 0.0004: (self.stretch, self.late) = max((self.stretch, self.late), (L - la - lb + 0.0004, t)); L2 = la + lb - 0.0004
            else: L2 = L
            d = unit(d)
            pole = unit(ry(yaw * 0.7 + v("h.yaw") * 0.3 + (1 if s == "l" else -1) * v("knees")) @ np.array([0, v("knees.up"), 1])); pole = unit(pole - d * np.dot(pole, d))
            cs = min(1, max(-1, (la * la + L2 * L2 - lb * lb) / (2 * la * L2)))
            K = P[u] + d * la * cs + pole * la * math.sqrt(1 - cs * cs)
            F = P[u] + d * L2
            P[l], P[w] = K, F
            # which side is front: the normal of the plane of the leg says it, also when the thigh points right along the knee's way
            n = np.cross(d, pole)
            R[u] = frame(K - P[u], np.cross(n, K - P[u])) @ frame(r[l] - r[u], np.array([0, 0, 1.0])).T
            R[l] = frame(F - K, np.cross(n, F - K)) @ frame(r[w] - r[l], np.array([0, 0, 1.0])).T
            R[w] = ry(yaw) @ rx(pitch); P[h] = P[w] + R[w] @ (r[h] - r[w]); R[h] = ry(yaw) @ rx(toe)
        for s, a in SIDES:
            u, l, w, h = f"upperarm.{s}", f"lowerarm.{s}", f"wrist.{s}", f"hand.{s}"
            P[u] = kid(u, "chest")
            out = 14 + v(f"a.{s}.out") + br * 1.2 + v("shrug") * 7  # joints never leave their place: only turns are written to the file
            Ru = R["chest"] @ rx(-v(f"a.{s}.swing")) @ rz(-a * (90 - out)) @ rx(v(f"a.{s}.twist"))
            Rl = Ru @ ry(-a * max(2, v(f"a.{s}.elbow")))
            k = v(f"i.{s}")
            if k > 0.0001:
                # hand on its way to a place: given in the space of the chest, right hand mirrored
                T = P["chest"] + R["chest"] @ np.array([a * v(f"i.{s}.x"), v(f"i.{s}.y"), v(f"i.{s}.z")])
                g = v(f"g.{s}")                                       # … or to a place in the room (a rope, a knee, the floor), not mirrored
                if g > 0: T = T + (np.array([v(f"g.{s}.x"), v(f"g.{s}.y"), v(f"g.{s}.z")]) - T) * soft(g)
                pl = R["chest"] @ unit(np.array([a * (v(f"i.{s}.px") or 0.9), v(f"i.{s}.py") or -0.55, v(f"i.{s}.pz") or -0.25]))
                d = T - P[u]; la, lb = self.rig.arm; L = min(np.linalg.norm(d), la + lb - 0.002); d = unit(d)
                pl = unit(pl - d * np.dot(pl, d)); cs = min(1, max(-1, (la * la + L * L - lb * lb) / (2 * la * L)))
                E = d * la * cs + pl * la * math.sqrt(1 - cs * cs); H = d * L
                Iu = frame(E, -np.cross(np.cross(d, pl), E)) @ frame(np.array([a, 0, 0.0]), np.array([0, 0, 1.0])).T
                Il = frame(H - E, unit(d * 0.3 - pl)) @ frame(np.array([a, 0, 0.0]), np.array([0, 0, 1.0])).T
                Ru, Rl = slerp(Ru, Iu, soft(k)), slerp(Rl, Il, soft(k))
            R[u], R[l] = Ru, Rl
            P[l] = P[u] + Ru @ (r[l] - r[u]); P[w] = P[l] + Rl @ (r[w] - r[l])
            R[w] = Rl @ ry(-a * (6 + v(f"w.{s}.bend"))) @ rx(v(f"w.{s}.twist")) @ rz(a * v(f"w.{s}.side")); P[h] = P[w] + R[w] @ (r[h] - r[w])
            R[h] = R[w] @ ry(-a * (8 + v(f"w.{s}.curl")))             # the fingers are one piece: `curl` closes them
        return R, P

    # ---------- what leaves this file ----------
    def tracks(self):
        """local turns (x, y, z, w) per bone and the way of the hips, in the units of the rig"""
        out = {b: [] for b in self.rig.bones if b != "root"}; way = []
        for R, P in self.poses:
            W = {b: Matrix(R[b].tolist()).to_quaternion() @ self.rig.turn[b] for b in R}
            for b in out:
                q = W[self.rig.parent[b]].inverted() @ W[b]
                if out[b] and np.dot(out[b][-1], (q.x, q.y, q.z, q.w)) < 0: q = -q
                out[b].append((q.x, q.y, q.z, q.w))
            way.append((P["hips"] / S).tolist())
        return {"turn": out, "way": way}

    def pose(self, arm, f):
        """puts a pose on the armature in Blender"""
        R, P = self.poses[min(f, len(self.poses) - 1)]
        M = {}
        for b in self.rig.bones:
            pb = arm.pose.bones[b]
            D = Matrix(R[b].tolist()).to_4x4(); D.translation = (P[b] - R[b] @ self.rig.rest[b]) / S
            M[b] = C @ D @ C.inverted() @ pb.bone.matrix_local
            up = self.rig.parent[b]
            base = M[up] @ arm.data.bones[up].matrix_local.inverted() @ pb.bone.matrix_local if up else pb.bone.matrix_local
            pb.matrix_basis = base.inverted() @ M[b]


def spring(x, hz, damp):
    """a second-order follower: late, a little too far, then calm"""
    w = 2 * math.pi * hz; y, v = float(x[0]), 0.0; out = np.empty(len(x)); h = 1 / SIM / 4
    for i, a in enumerate(x):
        for _ in range(4): v += (w * w * (a - y) - 2 * damp * w * v) * h; y += v * h
        out[i] = y
    return out


def floor(perf):
    """what goes through the ground: joint → (deepest, cm under where its flesh touches, second)"""
    flesh = {"hips": 0.085, "head": 0.05, "lowerleg.l": 0.045, "lowerleg.r": 0.045, "lowerarm.l": 0.035, "lowerarm.r": 0.035, "hand.l": 0.03, "hand.r": 0.03, "foot.l": 0.03, "foot.r": 0.03, "toes.l": 0.0125, "toes.r": 0.0125}
    res = {}
    for f, (_, P) in enumerate(perf.poses):
        for b, r in flesh.items():
            d = r - P[b][1]
            if d > 0.006 and d > res.get(b, (0,))[0]: res[b] = (d, f / FPS)
    return {b: (round(d * 100, 1), round(t, 2)) for b, (d, t) in res.items()}


def inside(perf):
    """hands in the own body: a ball round chest and hips; cm and second"""
    res = {}
    for f, (R, P) in enumerate(perf.poses):
        mid = (P["chest"] + P["hips"]) / 2
        for s, _ in SIDES:
            q = R["spine"].T @ (P[f"hand.{s}"] - mid)
            if abs(q[1]) > 0.19: continue
            d = 1 - math.hypot(q[0] / 0.15, q[2] / 0.125)
            if d > 0.12 and d > res.get(s, (0,))[0]: res[s] = (d, f / FPS)
    return {s: (round(d, 2), round(t, 2)) for s, (d, t) in res.items()}


def flips(perf):
    """a joint that turns by more than 50 degrees within a thirtieth of a second goes the wrong way round in between: bone → (degrees, second)"""
    res = {}; T = perf.tracks()["turn"]
    for b, q in T.items():
        q = np.array(q); d = np.degrees(2 * np.arccos(np.clip(np.abs((q[1:] * q[:-1]).sum(1)), 0, 1))); k = int(d.argmax())
        if d[k] > 50: res[b] = (round(float(d[k])), round(k / FPS, 2))
    return res


def quick(perf, fast=()):
    """largest change of speed of hips, head, hands and feet from one step of 1/60 s to the next (the limits are in smooth.mjs; `fast` = seconds
    in which somebody runs, jumps or falls): m/s and second"""
    n = len(perf.poses); t = np.arange(0, n - 1, 0.5); res = {}
    for b in ("hips", "head", "hand.l", "hand.r", "foot.l", "foot.r"):
        x = np.array([P[b] for _, P in perf.poses]); i = np.minimum(n - 2, t.astype(int)); u = (t - i)[:, None]
        a, c, d = x[np.maximum(0, i - 1)], x[i + 1], x[np.minimum(n - 1, i + 2)]; q = x[i]
        y = q + 0.5 * ((c - a) * u + (2 * a - 5 * q + 4 * c - d) * u ** 2 + (3 * q - a - 3 * c + d) * u ** 3)
        j = np.linalg.norm(y[2:] - 2 * y[1:-1] + y[:-2], axis=1) * 60; at = t[1:-1] / FPS; hot = np.zeros(len(j), bool)
        for a0, a1 in fast: hot |= (at >= a0) & (at <= a1)
        kind = b.split(".")[0]; over = j / np.where(hot, dict(hips=0.65, head=0.68, hand=1.07, foot=1.37)[kind], dict(hips=0.36, head=0.48, hand=0.6, foot=0.69)[kind]); k = int(over.argmax())
        if over[k] > 1: res[b] = (round(float(j[k]), 2), round(float(at[k]), 2), "fast" if hot[k] else "calm")
    return res


# ---------- arms against the head, whatever sits on it ----------
class Heads:
    """How far hair and hats reach from the axis of the head, by height and direction, one table per piece."""
    DY, TH = 0.03, 24

    def __init__(self, rig):
        self.rig, self.t = rig, {}
        for ob in bpy.data.objects:
            if ob.type != "MESH" or not ob.name.startswith(("hat_", "hair_", "body_0")): continue
            g = ob.vertex_groups["head"].index if "head" in ob.vertex_groups else None
            t = np.full((40, self.TH), -1.0)
            for x in ob.data.vertices:
                if not any(q.group == g and q.weight > 0.6 for q in x.groups): continue
                p = np.array(C.inverted() @ (ob.matrix_world @ x.co)) - rig.rest["head"]
                y, a = int(round(p[1] / self.DY)) + 8, int((math.atan2(p[0], p[2]) / math.pi + 1) / 2 * self.TH) % self.TH
                if 0 <= y < 40:
                    for d in (-1, 0, 1): t[y, (a + d) % self.TH] = max(t[y, (a + d) % self.TH], math.hypot(p[0], p[2]))
            self.t[ob.name] = t

    def worst(self, perf, r=0.036):
        """deepest point of an arm in each piece, cm, and the second"""
        res = {}
        for f, (R, P) in enumerate(perf.poses):
            for s, _ in SIDES:
                tip = P[f"hand.{s}"] + unit(P[f"hand.{s}"] - P[f"wrist.{s}"]) * 0.035
                for p in [P[f"lowerarm.{s}"], (P[f"lowerarm.{s}"] + P[f"wrist.{s}"]) / 2, P[f"wrist.{s}"], P[f"hand.{s}"], tip]:
                    q = R["head"].T @ (p - P["head"]); y = int(round(q[1] / self.DY)) + 8
                    if not 0 <= y < 40: continue
                    a = int((math.atan2(q[0], q[2]) / math.pi + 1) / 2 * self.TH) % self.TH; h = math.hypot(q[0], q[2])
                    for n, t in self.t.items():
                        d = t[y, a] + r - h if t[y, a] > 0 else -1
                        if d > res.get(n, (0,))[0]: res[n] = (d, f / FPS, s)
        return {n: (round(d * 100, 1), round(t, 2), s) for n, (d, t, s) in res.items() if d > 0.012}


# ---------- pictures in clay ----------
def stage(glb, parts):
    """empty file, the avatar with only these parts, a floor, clay"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for pb in arm.pose.bones: pb.rotation_mode = "QUATERNION"
    return arm


def clay(parts, dark=("eyes_", "brows_", "mouth_", "hair_", "scalp")):
    def mat(n, col, rough):
        m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough; return m
    a, b, fl = mat("clay", (0.72, 0.6, 0.5), 0.7), mat("dark", (0.12, 0.1, 0.1), 0.5), mat("floor", (0.32, 0.34, 0.38), 0.8)
    for ob in bpy.data.objects:
        if ob.type != "MESH": continue
        ob.hide_render = ob.name not in parts
        ob.data.materials.clear(); ob.data.materials.append(b if ob.name.startswith(dark) else a)
    bpy.ops.mesh.primitive_plane_add(size=30); bpy.context.object.data.materials.append(fl)
    sc = bpy.context.scene; w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.55, 0.65, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.7
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 3.2; sun.data.angle = 0.2
    sun.rotation_euler = (math.radians(48), 0, math.radians(38)); sc.collection.objects.link(sun)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 6; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2; sc.view_settings.view_transform = "Standard"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.sensor_width = 36; cam.data.sensor_fit = "HORIZONTAL"
    return cam


def aim(cam, eye, at, mm, roll=0):
    cam.matrix_world = C @ look(eye, at, roll); cam.data.lens = mm


def look(eye, at, roll=0):
    z = unit(np.array(eye, float) - np.array(at, float)); x = unit(np.cross([0, 1, 0], z)); y = np.cross(z, x)
    m = Matrix(np.stack([x, y, z], 1).tolist()).to_4x4() @ Matrix.Rotation(math.radians(roll), 4, "Z"); m.translation = eye
    return m


def shoot(path, w, h):
    r = bpy.context.scene.render; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100; r.filepath = path
    bpy.ops.render.render(write_still=True)
