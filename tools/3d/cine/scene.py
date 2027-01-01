"""
One file of scenes: performances (`acts`), who stands where in which of them, and the set-ups of the camera (`edits`), lamps.
  s = Scene(); s.act(name, performance, face=…, blink=…); s.edit(name, secs, cast=[…], cams=[…], lights=…); s.write("tug")
  python3 tools/3d/cine/<scene>.py avatar-plain.glb out/ [--clay act,act] [--at 1,2,3] [--from side|front|low]  [--shots edit --at …]
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from perform import *


def opt(k, d=None): return sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d


def path(first, n, dt, length, width, yaw, stop, last=(0.02, 0.0), end=99, **kw):
    """n steps that end at the mark at `stop`; the last two stand side by side"""
    ps = []
    for i in range(n):                       # backwards from the end
        t = stop - i * dt - (0.06 if i else 0)
        s = first if i % 2 == 0 else ("l" if first == "r" else "r")
        a = 1 if s == "l" else -1
        zz = last[1] if i == 0 else last[0] if i == 1 else last[0] - (i - 1) * length
        off = end if i < 2 else t + dt * 1.15
        ps.append(Plant(s, t, off, a * width, zz, a * yaw, **({**kw, "heel": 5, "roll": 0.12} if i == 0 else kw)))
    return ps[::-1]


def still(width=0.085, yaw=5, z=(0.0, 0.0), end=99):
    """both feet where they are from the start"""
    return [Plant("l", -1, end, width, z[0], yaw, heel=0, push=0), Plant("r", -1, end, -width, z[1], -yaw, heel=0, push=0)]


def step(ps, s, off, on, x, z, yaw=0, until=99, heel=6, push=16, roll=0.09, rise=0.16):
    """the foot `s` leaves at `off` and stands at x, z from `on`"""
    last = max((p for p in ps if p.side == s), key=lambda p: p.on); last.off = off; last.push, last.rise = push, min(rise, max(0.05, off - last.on))
    ps.append(Plant(s, on, until, x, z, yaw, heel=heel, push=0, roll=roll)); return ps


def follow(c, ps, way, t0, t1, dt, first="r", stance=0.62, half=0.09, yaw=3, end=99, last=(0.0, 0.0), push=22, heel=5, stay=True):
    """the hips go `way` = (second, z), the feet hurry after them: one lands every dt from t0 on, under where the hips will be; after t1 both stand (stay=False: go on, something else follows)"""
    tmp = Curves("tmp"); tmp.key("hz", *way); tmp.build(); c.key("hz", *way); at = lambda t: tmp.at("hz", t)
    n = max(2, round((t1 - t0) / dt) + 1); s = first
    for i in range(n):
        t = t0 + i * dt; a = 1 if s == "l" else -1; old = [p for p in ps if p.side == s]; halt = stay and i >= n - 2
        if old: q = max(old, key=lambda p: p.on); q.off = min(q.off, t - max(0.1, 2 * dt * (1 - stance))); q.push, q.rise = push, min(0.14, max(0.05, q.off - q.on))
        z = at(way[-1][0]) + last[i - n + 2] if halt else at(t + dt * stance)
        ps.append(Plant(s, t, end if halt else t + 2 * dt * stance, a * half, z, a * yaw, heel=heel, push=0 if halt else push, roll=0.05 if halt else 0.04, rise=dt * 0.8))
        s = "l" if s == "r" else "r"
    return ps


def drop(ps, s, off, on, x, z, yaw=0):
    """the foot leaves and comes down flat somewhere, however it is turned there (kneeling, sitting, lying)"""
    q = max((p for p in ps if p.side == s), key=lambda p: p.on); q.off = off; q.push, q.rise = 24, min(0.12, max(0.04, off - max(q.on, 0)))
    ps.append(Plant(s, on, 99, x, z, yaw, heel=0, push=0, roll=0)); return ps


def stand(c, t, secs, x=0.0, z=0.0, over=0.014, y=-0.004, arms=True, breath=2.7):
    """the body arrives after the feet: a little too far, back, still"""
    c.key("hz", (t + 0.1, z + over), (t + 0.5, z - 0.004), (t + 0.85, z)); c.key("hx", (t + 0.12, x * 0.5), (t + 0.7, x), (secs, x))
    c.key("hy", (t + 0.05, y - 0.012), (t + 0.42, y + 0.003), (t + 0.8, y)); c.key("h.roll", (t + 0.2, 1), (t + 0.7, 0)); c.key("h.yaw", (t + 0.15, 0)); c.key("c.yaw", (t + 0.2, 0))
    c.key("d.pitch", (t + 0.12, 5))
    if arms:
        for s, _ in SIDES: c.key(f"a.{s}.swing", (t + 0.25, 2)); c.key(f"a.{s}.elbow", (t + 0.3, 16))
    alive(c, t, secs, breath)


def alive(c, t, secs, breath=2.7, deep=1.0, ramp=0.7):
    """breath and the small sway of somebody who stands, from t on"""
    c.key("life", (t, 0), (t + ramp + 0.3, 1), (secs, 1))
    c.key("breath", (t, 0), (t + ramp, deep), (secs, deep)); c.key("breath.t", (0, 0, "lin"), (secs, secs / breath, "lin"))


def run(c, steps, *, lean=9, bob=0.02, swing=46, elbow=78, twist=9, lag=0.03, nod=2):
    """keys of the body over running steps (each foot is gone before the next one lands): low on the foot, high in the air"""
    ps = sorted(steps, key=lambda p: p.on)
    for i, p in enumerate(ps[:-1]):
        sg = 1 if p.side == "l" else -1; n = ps[i + 1].on; mid = (p.on + min(p.off, n)) / 2; air = (min(p.off, n) + n) / 2
        c.key("hz", (mid, p.z)); c.key("hx", (mid, p.x * 0.12)); c.key("hy", (mid, -bob * 0.9), (air, bob))
        c.key("h.yaw", (p.on, -sg * twist)); c.key("c.yaw", (p.on + lag, sg * twist * 1.9)); c.key("h.roll", (mid, sg * 2)); c.key("d.pitch", (mid + 0.03, nod), (air + 0.03, -nod)); c.key("c.pitch", (mid, lean * 0.6), (air, lean * 0.45)); c.key("s.pitch", (mid, lean))
        for s, a in SIDES:
            f = -sg * a; c.key(f"a.{s}.swing", (p.on + lag, f * swing - 6)); c.key(f"a.{s}.elbow", (p.on + lag * 1.5, elbow + 14 * f))


def strides(first, n, dt, length, width, stop, z=0.0, stance=0.6):
    """n running steps, the last one lands at `stop` on z"""
    ps = []
    for i in range(n):
        t = stop - i * dt; s = first if i % 2 == 0 else ("l" if first == "r" else "r"); a = 1 if s == "l" else -1
        ps.append(Plant(s, t, t + dt * stance, a * width, z - i * length, a * 2, heel=7, push=38, roll=0.05, rise=dt * stance * 0.7))
    return ps[::-1]


def hand(c, s, t0, t1, *way, off=None):
    """a hand leaves at t0 and is there at t1; `way` = (second, x, y, z) in the space of the chest; `off` = (lets go, hangs again)"""
    c.key(f"i.{s}", (t0, 0), (t1, 1))
    move(c, s, *way)
    if off: c.key(f"i.{s}", (off[0], 1), (off[1], 0))


def move(c, s, *way):
    for t, x, y, z in way: c.key(f"i.{s}.x", (t, x)); c.key(f"i.{s}.y", (t, y)); c.key(f"i.{s}.z", (t, z))


def hold(c, s, *way):
    """the hand at places in the room (x to the figure's left, height, forward): (second, x, y, z)"""
    for t, x, y, z in way: c.key(f"g.{s}.x", (t, x)); c.key(f"g.{s}.y", (t, y)); c.key(f"g.{s}.z", (t, z))


def pole(c, s, secs, x=0.9, y=-0.55, z=-0.25):
    c.key(f"i.{s}.px", (0, x), (secs, x)).key(f"i.{s}.py", (0, y), (secs, y)).key(f"i.{s}.pz", (0, z), (secs, z))


def keys(c, **chs):
    """d_pitch=[(t, v), …] → c.key("d.pitch", …); both=… for both arms: a_out → a.l.out and a.r.out"""
    for k, v in chs.items():
        k = k.replace("_", ".")
        if k.startswith(("a.", "w.", "i.", "f.", "g.")) and k[2:4] not in ("l.", "r.") and k[2:] not in ("l", "r"):
            for s, _ in SIDES: c.key(f"{k[0]}.{s}.{k[2:]}", *v)
        else: c.key(k, *v)
    return c


def jump(c, a, b, h, secs, first=False):
    """off the floor from a to b seconds, h metres high"""
    for i in range(24): u = i / 23; c.key("jump", (a + (b - a) * u, 4 * h * u * (1 - u), "lin"))
    if first: c.key("jump", (0, 0, "lin"), (secs, 0, "lin"))


def swing_arms(c, end):
    keys(c, a_swing=[(end, 2)], a_elbow=[(end, 16)])


def fists(c, t, secs, hi=0.2, lo=0.07, w=0.34, beats=2, late=0.05, end=None):
    """both arms up on t, a few beats, held"""
    for s, a in SIDES:
        d = late if s == "l" else 0
        move(c, s, (t - 0.32, 0.2, -0.12, 0.17), (t + d, w, hi, 0.06))
        for i in range(beats): move(c, s, (t + 0.3 + i * 0.5 + d, w - 0.02, lo, 0.13), (t + 0.55 + i * 0.5 + d, w, hi, 0.06))
        move(c, s, (secs, w - 0.005, hi - 0.015, 0.07))


CRATE = 0.3                                 # height of the box somebody sits on; its middle lies at z = -0.14 of the act


class Scene:
    def __init__(self):
        self.glb, self.out = sys.argv[1], sys.argv[2]; os.makedirs(self.out, exist_ok=True)
        self.arm = stage(self.glb, None); self.rig = Rig(self.glb); self.heads = Heads(self.rig); self.perf = {}
        self.data = dict(fps=FPS, acts={}, edits={})

    def act(self, name, c, ps, secs, *, face, blink, lift=0.03, marks=None, fast=(), shut=(), quiet=False, **kw):
        """`shut` = (from, to) …: seconds in which the eyes stay shut"""
        p = Performance(self.rig, name, c, Feet(self.rig, ps, lift), secs, **kw); self.perf[name] = p
        steps = sorted([round(q.on, 3), q.side] for s, _ in SIDES for q in p.feet.by[s] if q.on > 0)
        self.data["acts"][name] = dict(**p.tracks(), secs=secs, steps=steps, face=face, blink=blink, marks=marks or {}, **(dict(fast=[list(x) for x in fast]) if fast else {}), **(dict(shut=[list(x) for x in shut]) if shut else {}))
        if not quiet:
            deep = {k: v for k, v in self.heads.worst(p).items() if not k.startswith("hair_1") and k != "hat_17" and v[0] > 2.2}
            bad = {k: v for k, v in dict(short_mm=round(p.stretch * 1000, 1) if p.stretch > 0.004 else 0, floor=floor(p), body=inside(p), flips=flips(p), quick=quick(p, fast), head=dict(sorted(deep.items(), key=lambda x: -x[1][0])[:3])).items() if v}
            print(f"{name}: {secs} s, hips sunk {p.sunk[0]} mm @{p.sunk[1]}", bad or "ok")
        return p

    def edit(self, name, secs, cast, cams, lights, marks=None):
        """cast = [role, act, x, z, heading in degrees, second of the edit at which the act begins]"""
        self.data["edits"][name] = dict(secs=secs, cast=cast, cams=self.cameras(name, cams, secs), lights=self.lamps(name, lights, secs), marks=marks or {})

    def lamps(self, name, L, secs):
        c = Curves(f"light_{name}")
        for k, ks in L.items(): c.key(k, *ks)
        c.build(); n = round(secs * FPS) + 1
        return {k: [round(c.at(k, f / FPS) if "_" in k else max(0, c.at(k, f / FPS)), 5) for f in range(n)] for k in c.fc}

    def cameras(self, name, S, secs):
        """Set-ups along the performance; every cut lies on a movement. Lenses in mm on a 36 × 20.25 frame. `side` = metres the figure stands right of the middle."""
        if not S: return []
        c = Curves(f"cam_{name}")
        for i, s in enumerate(S):
            for k in ("mm", "x", "y", "z", "side"): c.key(f"{i}.{k}", *s.get(k, [(0, 0)]))
        c.build(); out = []
        for i, s in enumerate(S):
            rows, t0 = [], max(0, round(s["t"][0] * FPS) - 2)
            for f in range(t0, min(round(secs * FPS), round(s["t"][1] * FPS) + 2) + 1):
                t = f / FPS; g = lambda k: c.at(f"{i}.{k}", t); q = s.get("shake", 0.8)
                eye = np.array([g("x"), g("y"), g("z")]); at = np.array(s["at"](t) if callable(s["at"]) else s["at"], float)
                # held by somebody who breathes: slow, never the same twice
                eye += q * np.array([0.004 * math.sin(t * 1.7 + i) + 0.002 * math.sin(t * 3.9), 0.003 * math.sin(t * 2.1 + 2 * i) + 0.0016 * math.sin(t * 4.7 + 1), 0])
                right = unit(np.cross(at - eye, [0, 1, 0])); d = np.linalg.norm(at - eye)
                at = at - right * g("side") + d * q * np.array([0.0016 * math.sin(t * 1.31 + i), 0.0013 * math.sin(t * 1.83 + 3), 0])
                m = look(eye, at, q * 0.22 * math.sin(t * 0.9 + i)); w = m.to_quaternion()
                if rows and np.dot(rows[-1][3:7], (w.x, w.y, w.z, w.w)) < 0: w = -w
                rows.append([*eye.tolist(), w.x, w.y, w.z, w.w, math.degrees(2 * math.atan(10.125 / g("mm")))])
            out.append(dict(id=s["id"], t=[round(x, 4) for x in s["t"]], start=t0 / FPS, rows=rows))
        return out

    def hip(self, act):
        """where the hips of an act are at second t of it"""
        p = self.perf[act]
        return lambda t: p.poses[min(len(p.poses) - 1, max(0, round(t * FPS)))][1]["hips"]

    def write(self, name):
        json.dump(self.data, open(f"{self.out}/{name}.json", "w"))
        if opt("--clay"): self.clay(opt("--clay").split(","))
        if "--blend" in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f"{self.out}/{name}.blend"))

    def clay(self, names):
        """acts in grey, evenly spread over their time (or --at), from the front right (or --from side, low)"""
        cam = clay({"body_0", "outfit_00", "hair_00", "scalp", "eyes_open", "brows_soft", "mouth_soft"})
        eye = {"front": (0.95, 0.8, 2.6), "side": (2.9, 0.65, 0.35), "low": (0.4, 0.25, 2.7), "back": (1.6, 1.0, -2.2), "left": (-2.7, 0.75, 0.9)}[opt("--from", "front")]
        for n in [k for k in self.perf if any(k == x or (x.endswith("*") and k.startswith(x[:-1])) for x in names)]:
            p = self.perf[n]; N = int(opt("--n", "8"))
            for t in [float(x) for x in opt("--at").split(",")] if opt("--at") else [p.secs * (i + 0.5) / N for i in range(N)]:
                fr = min(len(p.poses) - 1, round(t * FPS)); p.pose(self.arm, fr); h = p.poses[fr][1]["hips"]
                aim(cam, (h[0] + eye[0], eye[1], h[2] + eye[2]), (h[0], 0.52, h[2]), 58)
                shoot(f"{self.out}/clay-{n}-{t:05.2f}.png", 190, 220)
