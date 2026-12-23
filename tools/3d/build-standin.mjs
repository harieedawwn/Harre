#!/usr/bin/env node
/**
 * Stand-in skeleton and clips until P11 ships avatar.glb / clips.glb: KayKit's rig (deform bones only) and its CC0 clips
 * under the names of docs/spec/art-kit.md, plus the hide-and-seek gestures the pack lacks, posed here with IK.
 * Walks and runs are re-timed so the planted foot moves back at a constant speed: driven by distance, it never slides.
 *   PACKS=<folder> node tools/3d/build-standin.mjs      → apps/web/public/3d/map/standin.glb
 */
import { join } from "node:path";
import { statSync } from "node:fs";
import { gltfIO, load, pack, ROOT } from "./lib.mjs";

const T = await load("three");
const io = await gltfIO();
const src = await io.read(pack("Character/Rogue.glb"));
const SCALE = 0.52; // rig units → metres: the finished avatar is 1.15 m tall
const FPS = 30;
const BONES = ["root", "hips", "spine", "chest", "head", ...["l", "r"].flatMap((s) => ["upperarm", "lowerarm", "wrist", "hand", "handslot", "upperleg", "lowerleg", "foot", "toes"].map((b) => `${b}.${s}`))];

// ---------- skeleton ----------
const nodes = new Map(src.getRoot().listNodes().map((n) => [n.getName(), n]));
const bone = {};
for (const n of BONES) {
  const g = nodes.get(n);
  const b = (bone[n] = new T.Bone());
  b.name = n;
  b.position.fromArray(g.getTranslation());
  b.quaternion.fromArray(g.getRotation());
}
for (const n of BONES) {
  const p = nodes.get(n).getParentNode().getName();
  if (bone[p]) bone[p].add(bone[n]);
}
const rest = Object.fromEntries(BONES.map((n) => [n, { p: bone[n].position.clone(), q: bone[n].quaternion.clone() }]));
const setRest = () => BONES.forEach((n) => (bone[n].position.copy(rest[n].p), bone[n].quaternion.copy(rest[n].q)));
const upd = () => bone.root.updateMatrixWorld(true);
const pos = (n) => new T.Vector3().setFromMatrixPosition(bone[n].matrixWorld);
const grab = () => Object.fromEntries(BONES.map((n) => [n, { p: bone[n].position.clone(), q: bone[n].quaternion.clone() }]));
const put = (f) => (BONES.forEach((n) => (bone[n].position.copy(f[n].p), bone[n].quaternion.copy(f[n].q))), upd());

// ---------- pack clips ----------
const anims = new Map(src.getRoot().listAnimations().map((a) => [a.getName(), a]));
/** n frames of a pack clip; `loop` leaves the closing frame out so frame n equals frame 0. */
function frames(name, { secs, loop = false, from = 0, to = 1 } = {}) {
  const a = anims.get(name);
  const tracks = [];
  let dur = 0;
  for (const c of a.listChannels()) {
    const n = c.getTargetNode().getName();
    if (!bone[n] || c.getTargetPath() === "scale") continue;
    const s = c.getSampler();
    const t = Float32Array.from(s.getInput().getArray());
    dur = Math.max(dur, t[t.length - 1]);
    const v = Float32Array.from(s.getOutput().getArray());
    const K = c.getTargetPath() === "rotation" ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
    const tr = new K("x", t, v);
    tracks.push({ n, rot: c.getTargetPath() === "rotation", f: tr.createInterpolant(), one: t.length === 1 });
  }
  const len = secs ?? dur * (to - from);
  const N = Math.max(2, Math.round(len * FPS));
  const out = [];
  for (let i = 0; i < N; i++) {
    const t = dur * (from + ((to - from) * i) / (loop ? N : N - 1));
    setRest();
    for (const k of tracks) {
      const r = k.f.evaluate(t);
      if (k.rot) bone[k.n].quaternion.fromArray(r).normalize();
      else if (k.n === "hips") bone[k.n].position.fromArray(r);
    }
    upd();
    out.push(grab());
  }
  return out;
}

// ---------- posing helpers (world axes, rig units) ----------
const V = (x, y, z) => new T.Vector3(x, y, z);
const wq = (n) => bone[n].getWorldQuaternion(new T.Quaternion());
/** turn a bone about a world axis through its joint */
function turn(n, axis, a) {
  const q = new T.Quaternion().setFromAxisAngle(axis, a);
  const p = bone[n].parent.getWorldQuaternion(new T.Quaternion());
  bone[n].quaternion.copy(p.clone().invert().multiply(q).multiply(p).multiply(bone[n].quaternion));
  upd();
}
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const pitch = (n, a) => turn(n, X, a); // + = forward
const yaw = (n, a) => turn(n, Y, a); // + = to its left (+X)
const roll = (n, a) => turn(n, Z, a);
function align(n, from, to) {
  const q = new T.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
  const p = bone[n].parent.getWorldQuaternion(new T.Quaternion());
  bone[n].quaternion.copy(p.clone().invert().multiply(q).multiply(p).multiply(bone[n].quaternion));
  upd();
}
/** two-bone IK: joint c of the chain a-b-c goes to target, the middle joint bends toward pole */
function ik(a, b, c, target, pole) {
  const A = pos(a), la = pos(b).distanceTo(A), lb = pos(c).distanceTo(pos(b));
  const d = target.clone().sub(A);
  const L = T.MathUtils.clamp(d.length(), Math.abs(la - lb) + 0.01, la + lb - 0.004);
  const n = d.normalize();
  const p = pole.clone().addScaledVector(n, -pole.dot(n)).normalize();
  const cos = (la * la + L * L - lb * lb) / (2 * la * L);
  const B = A.clone().addScaledVector(n, la * cos).addScaledVector(p, la * Math.sqrt(Math.max(0, 1 - cos * cos)));
  align(a, pos(b).sub(A), B.clone().sub(A));
  align(b, pos(c).sub(pos(b)), A.clone().addScaledVector(n, L).sub(pos(b)));
}
/** hand to a point; side "l" | "r" (l is +X) */
const hand = (s, x, y, z, pole = [s === "l" ? 1 : -1, -0.7, -0.4]) => ik(`upperarm.${s}`, `lowerarm.${s}`, `wrist.${s}`, V(x, y, z), V(...pole));
/** sole stays flat where it was in the rest pose, moved by dx,dy,dz */
const foot = (s, dx = 0, dy = 0, dz = 0, tilt = 0) => {
  const side = s === "l" ? 1 : -1;
  const q0 = footQ[s];
  ik(`upperleg.${s}`, `lowerleg.${s}`, `foot.${s}`, footP[s].clone().add(V(dx * side, dy, dz)), V(side * 0.25, 0, 1));
  const p = bone[`foot.${s}`].parent.getWorldQuaternion(new T.Quaternion());
  const t = new T.Quaternion().setFromAxisAngle(X, tilt);
  bone[`foot.${s}`].quaternion.copy(p.invert().multiply(t).multiply(q0));
  upd();
};
setRest();
upd();
const footP = { l: pos("foot.l"), r: pos("foot.r") };
const footQ = { l: wq("foot.l"), r: wq("foot.r") };

const smooth = (k) => k * k * (3 - 2 * k);
/** keyed values: [[time, ...values], …], eased between keys */
const key = (t, ks) => {
  if (t <= ks[0][0]) return ks[0].slice(1);
  for (let i = 1; i < ks.length; i++)
    if (t <= ks[i][0]) {
      const k = smooth((t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0]));
      return ks[i].slice(1).map((v, j) => ks[i - 1][j + 1] + (v - ks[i - 1][j + 1]) * k);
    }
  return ks[ks.length - 1].slice(1);
};
const idle = frames("Idle", { secs: 2.4, loop: true });
/** authored clip: starts each frame from the breathing idle, then `f(t)` poses it */
function make(secs, f, { base = idle } = {}) {
  const N = Math.round(secs * FPS);
  return Array.from({ length: N }, (_, i) => {
    put(base[i % base.length]);
    f(i / FPS, i / N);
    return grab();
  });
}
const lower = (dy, dz = 0) => {
  bone.hips.position.y += dy;
  bone.hips.position.z += dz;
  upd();
};
const sin = (x) => Math.sin(x * Math.PI * 2);

// ---------- gait: constant stance speed ----------
/** `stride` (metres): longer strides come from more flight, never from sliding feet */
function gait(name, target) {
  const f = frames(name, { loop: true, secs: 4 }); // dense
  const N = f.length;
  const ball = f.map((q) => (put(q), ["l", "r"].map((s) => pos(`toes.${s}`))));
  const low = Math.min(...ball.flat().map((p) => p.y));
  const v = new Array(N).fill(NaN);
  for (let i = 0; i < N; i++) {
    const a = ball[(i + N - 1) % N], b = ball[(i + 1) % N];
    const s = ball[i][0].y < ball[i][1].y ? 0 : 1;
    const back = (a[s].z - b[s].z) / 2; // per frame
    if (ball[i][s].y < low + 0.05 && back > 0) v[i] = back;
  }
  // flight and roll-over frames: carry on at the speed of the neighbours
  for (let i = 0; i < N; i++)
    if (Number.isNaN(v[i])) {
      let a = i, b = i;
      while (!(v[(a + N) % N] > 0) || (a !== i && Number.isNaN(v[(a + N) % N]))) a--;
      while (Number.isNaN(v[b % N])) b++;
      v[i] = -(v[(a + N) % N] + (v[b % N] - v[(a + N) % N]) * ((i - a) / (b - a)));
    }
  if (target) {
    const air = v.reduce((a, x) => a + (x < 0 ? -x : 0), 0), ground = v.reduce((a, x) => a + (x > 0 ? x : 0), 0);
    const k = (target / SCALE - ground) / air;
    for (let i = 0; i < N; i++) if (v[i] < 0) v[i] *= k;
  }
  const w = v.map(Math.abs);
  const cum = [0];
  w.forEach((x) => cum.push(cum[cum.length - 1] + x));
  const stride = cum[N];
  const M = 36;
  const out = [];
  for (let i = 0; i < M; i++) {
    const d = (stride * i) / M;
    let k = 0;
    while (cum[k + 1] < d) k++;
    const u = (d - cum[k]) / (cum[k + 1] - cum[k]);
    const a = f[k], b = f[(k + 1) % N];
    out.push(Object.fromEntries(BONES.map((n) => [n, { p: a[n].p.clone().lerp(b[n].p, u), q: a[n].q.clone().slerp(b[n].q, u) }])));
  }
  // phase 0 = the left foot lands, in every gait, so blends between them keep step
  const L = out.map((q) => (put(q), pos("toes.l").y < pos("toes.r").y));
  const land = L.findIndex((x, i) => x && !L[(i + M - 1) % M]);
  out.push(...out.splice(0, land));
  // drift of the planted ball of the foot over one step, in cm
  let drift = 0;
  for (const s of ["l", "r"]) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 2 * M; i++) {
      put(out[i % M]);
      const q = pos(`toes.${s}`), o = pos(`toes.${s === "l" ? "r" : "l"}`);
      if (q.y < low + 0.03 && q.y < o.y) {
        const z = q.z + (stride * i) / M;
        lo = Math.min(lo, z); hi = Math.max(hi, z);
        drift = Math.max(drift, hi - lo);
      } else (lo = Infinity), (hi = -Infinity);
    }
  }
  return { f: out, stride: stride * SCALE, drift: drift * SCALE * 100 };
}

// ---------- the clips ----------
const clips = {};
const add = (name, f, extra = {}) => (clips[name] = { f, ...extra });
const loco = (name, pk, secs, stride, mod) => {
  const g = gait(pk, stride);
  if (mod) g.f = g.f.map((q, i) => (put(q), mod(i / g.f.length), grab()));
  add(name, g.f, { loop: true, secs, speed: g.stride / secs, stride: g.stride, drift: g.drift });
};
add("Idle", idle, { loop: true });
add("Idle_Look", make(4.8, (t) => {
  const [y] = key(t, [[0, 0], [0.7, 0.75], [1.9, 0.6], [2.6, -0.7], [3.9, -0.55], [4.7, 0]]);
  yaw("chest", y * 0.35); yaw("head", y * 0.75); roll("head", -y * 0.12);
}), { loop: true });
add("Idle_Stretch", make(3.2, (t) => {
  const [k] = key(t, [[0, 0], [0.9, 1], [2, 1], [2.9, 0]]);
  if (k < 0.01) return;
  const w = sin(t * 0.8) * 0.06;
  const a = pos("wrist.l"), b = pos("wrist.r");
  const l = a.lerp(V(0.2, 1.75, 0.12), k), r = b.lerp(V(-0.2, 1.75, 0.12), k);
  roll("spine", w * k); pitch("chest", -0.14 * k); pitch("head", -0.12 * k);
  hand("l", l.x + 0.32 * k * (1 - k) * 4, l.y, l.z, [1, 0, 0.2]); hand("r", r.x - 0.32 * k * (1 - k) * 4, r.y, r.z, [-1, 0, 0.2]);
}), { loop: true });
add("Idle_Phone", make(3, (t) => {
  pitch("head", 0.3); pitch("chest", 0.06);
  hand("r", -0.1, 0.98, 0.42 + 0.01 * sin(t / 1.5), [-1, -1, 0]); hand("l", 0.08, 0.95 + (t % 0.5 < 0.12 ? 0.02 : 0), 0.41, [1, -1, 0]);
}), { loop: true });
loco("Walk", "Walking_A", 0.55);
loco("Walk_Bouncy", "Walking_C", 0.62, 0, (p) => { roll("head", sin(p) * 0.09); });
loco("Run", "Running_A", 0.48, 1.25);
loco("Run_Fast", "Running_A", 0.42, 1.76, () => { pitch("spine", 0.12); });
loco("Run_Silly", "Running_A", 0.48, 1.25, (p) => {
  const w = sin(p) * 0.14;
  hand("l", 0.42 + w, 1.62, 0.1, [1, 0, -0.3]); hand("r", -0.42 + w, 1.62, 0.1, [-1, 0, -0.3]); roll("head", w * 0.8);
});
add("Jump_Start", frames("Jump_Start", { to: 0.75 }));
add("Jump_Air", frames("Jump_Idle", { loop: true }), { loop: true });
add("Jump_Land", frames("Jump_Land"));
add("Hop", frames("Jump_Full_Short", { secs: 0.9 }));
add("Cheer", frames("Cheer"));
add("Wave", make(1.8, (t) => {
  const [k] = key(t, [[0, 0], [0.35, 1], [1.4, 1], [1.75, 0]]);
  const w = Math.sin(t * 15) * 0.13 * k;
  const a = pos("wrist.l").lerp(V(0.56 + w, 1.62, 0.16), k);
  roll("spine", 0.05 * k); roll("head", -0.1 * k);
  hand("l", a.x, a.y, a.z, [1, -0.6 + 0.4 * k, -0.2]);
}));
add("Clap", make(1.6, (t) => {
  const c = Math.abs(Math.sin(t * Math.PI * 2.5));
  const [k] = key(t, [[0, 0], [0.2, 1], [1.4, 1], [1.55, 0]]);
  const l = pos("wrist.l").lerp(V(0.07 + 0.2 * c, 1.05, 0.42), k), r = pos("wrist.r").lerp(V(-0.07 - 0.2 * c, 1.05, 0.42), k);
  hand("l", l.x, l.y, l.z); hand("r", r.x, r.y, r.z);
}));
const crouch = (t, deep = 1) => {
  lower(-0.215 * deep, -0.06);
  pitch("spine", 0.34 * deep); pitch("chest", 0.16 * deep); pitch("head", -0.34 * deep);
  foot("l", 0.05, 0, 0.05); foot("r", 0.05, 0, -0.1, 0.25);
};
add("Crouch_Idle", make(2.4, (t) => {
  crouch(t); const b = sin(t / 2.4) * 0.012;
  lower(b); foot("l", 0.05, 0, 0.05); foot("r", 0.05, 0, -0.1, 0.25);
  hand("l", 0.2, 0.62, 0.36, [1, -0.3, 0]); hand("r", -0.2, 0.62, 0.36, [-1, -0.3, 0]);
}), { loop: true });
add("Peek", make(1.7, (t) => {
  // hand to the brow, long lean to the side, a second look
  const [k, l] = key(t, [[0, 0, 0], [0.32, 1, 0.55], [0.75, 1, 0.5], [1.05, 1, 1], [1.45, 1, 0.95], [1.68, 0, 0]]);
  lower(-0.07 * k, 0.02 * k);
  pitch("spine", 0.3 * k); roll("spine", -0.24 * l); pitch("chest", 0.1 * k); roll("head", 0.12 * l); yaw("head", 0.22 * l); pitch("head", -0.2 * k);
  foot("l", 0.02, 0, 0.12 * k); foot("r", 0.03, 0, -0.08 * k, 0.2 * k);
  const h = pos("head");
  const r = pos("wrist.r").lerp(V(h.x - 0.36, h.y + 0.34, h.z + 0.4), k), q = pos("wrist.l").lerp(V(0.36, 0.72, -0.12), k);
  hand("r", r.x, r.y, r.z, [-1, -0.1, 0]); hand("l", q.x, q.y, q.z, [1, 0, -0.6]);
}));
add("Cover_Eyes", make(2, (t) => {
  // counting: leaning on something, face in the hands, a little nod for every number
  const n = Math.max(0, Math.sin(t * Math.PI * 2)) ** 2;
  pitch("spine", 0.14); pitch("chest", 0.08); pitch("head", 0.2 + 0.09 * n);
  foot("l", 0.02, 0, -0.03); foot("r", 0.02, 0, -0.03);
  const h = pos("head");
  for (const q of [1, -1]) hand(q > 0 ? "l" : "r", h.x + q * 0.12, h.y + 0.3 - 0.03 * n, h.z + 0.62, [q, -0.5, 0.1]);
}), { loop: true });
add("Startled", make(1.1, (t) => {
  // up on the toes, arms out, then a wobble
  const [up, arm] = key(t, [[0, 0, 0], [0.09, -0.09, 0.2], [0.24, 0.24, 1], [0.42, 0, 1], [0.52, -0.05, 0.95], [0.7, 0, 0.9], [1.08, 0, 0.7]]);
  const w = t > 0.4 ? Math.sin(t * 38) * 0.03 * Math.max(0, 1 - (t - 0.4) * 1.6) : 0;
  lower(up);
  pitch("spine", -0.16 * arm); pitch("head", -0.1 * arm); roll("spine", w);
  for (const s of ["l", "r"]) foot(s, 0.06 * arm, Math.max(0, up), 0.02, up > 0.02 ? 0.5 : 0);
  const l = pos("wrist.l").lerp(V(0.6, 1.42, 0.16), arm), r = pos("wrist.r").lerp(V(-0.6, 1.42, 0.16), arm);
  hand("l", l.x + w, l.y, l.z, [0.6, -1, -0.2]); hand("r", r.x + w, r.y, r.z, [-0.6, -1, -0.2]);
}));
add("Caught", make(2.4, (t) => {
  // one hand behind the head, weight on one leg, a sheepish sway
  const w = sin(t / 2.4) * 0.05;
  bone.hips.position.x += 0.05 + w * 0.5; upd();
  roll("spine", 0.1 + w); roll("head", -0.2 - w); pitch("head", 0.06); yaw("head", -0.12);
  foot("l", 0.02); foot("r", 0.03, 0, 0.06);
  const h = pos("head");
  hand("r", h.x - 0.42, h.y + 0.32 + 0.02 * Math.sin(t * 13), h.z - 0.12, [-1, 0.5, 0.3]); hand("l", 0.4, 0.66, 0.02, [1, 0, -0.5]);
}), { loop: true });
add("Pull_Strain", make(1.2, (t) => {
  // reach in with both hands, dig in, haul back
  const [k, b] = key(t, [[0, 0, 0], [0.28, 1, 0], [0.5, 1, 0.1], [0.62, 1, 0], [0.95, 1, 1], [1.18, 0.4, 0.7]]);
  lower(-0.1 * k, 0.1 * k - 0.24 * b);
  pitch("spine", 0.5 * k - 0.85 * b); pitch("chest", 0.12 * k); pitch("head", -0.32 * k + 0.4 * b);
  foot("l", 0.05, 0, 0.18 * k); foot("r", 0.05, 0, -0.16 * k, 0.15);
  const c = pos("chest");
  const l = pos("wrist.l").lerp(V(0.13, c.y - 0.02, c.z + 0.5), k), r = pos("wrist.r").lerp(V(-0.13, c.y - 0.02, c.z + 0.5), k);
  hand("l", l.x, l.y, l.z); hand("r", r.x, r.y, r.z);
}));
add("Pose_Proud", make(1.6, (t) => {
  const b = sin(t / 1.6) * 0.012;
  pitch("spine", -0.09); pitch("head", -0.08 + b); foot("l", 0.07); foot("r", 0.07);
  hand("l", 0.36, 0.72, 0.1, [1, 0.1, -0.4]); hand("r", -0.36, 0.72, 0.1, [-1, 0.1, -0.4]);
}), { loop: true });
add("Pose_Shy", make(2, (t) => {
  const w = sin(t / 2) * 0.04;
  yaw("spine", 0.2 + w); pitch("head", 0.2); roll("head", 0.16); foot("l", -0.03, 0, 0.03); foot("r", -0.03, 0, -0.02);
  hand("l", 0.06, 0.74, 0.32); hand("r", -0.05, 0.72, 0.31);
}), { loop: true });
add("Pose_Silly", make(1.2, (t) => {
  // "huh?": both palms up, shoulders to the ears, head tilted
  const b = sin(t / 1.2) * 0.02;
  roll("head", 0.24 + b); pitch("spine", -0.06); foot("l", 0.05); foot("r", 0.05);
  hand("l", 0.56, 1.14 + b, 0.24, [0.4, -1, 0]); hand("r", -0.56, 1.14 + b, 0.24, [-0.4, -1, 0]);
}), { loop: true });
add("Dance_A", make(1.92, (t) => {
  const b = t * (Math.PI / 0.48), s = Math.sin(b / 1), c = Math.abs(Math.sin(b));
  bone.hips.position.x += Math.sin(b / 2) * 0.09; lower(-0.05 * c);
  roll("spine", Math.sin(b / 2) * 0.14); roll("head", -Math.sin(b / 2) * 0.16);
  foot("l", 0.05); foot("r", 0.05);
  hand("l", 0.44, 1.2 + 0.28 * s, 0.28, [1, -0.6, 0]); hand("r", -0.44, 1.2 - 0.28 * s, 0.28, [-1, -0.6, 0]);
}), { loop: true });

// ---------- write ----------
const { Document } = await load("@gltf-transform/core");
const { meshopt, resample } = await load("@gltf-transform/functions");
const { MeshoptEncoder } = await load("meshoptimizer");
const doc = new Document();
doc.getRoot().getAsset().extras = { source: "KayKit Character Pack: Adventurers 1.0, CC0, plus clips authored in tools/3d/build-standin.mjs" };
const buf = doc.createBuffer();
const rig = doc.createNode("Rig").setScale([SCALE, SCALE, SCALE]);
doc.createScene("standin").addChild(rig);
const gn = {};
for (const n of BONES) gn[n] = doc.createNode(n).setTranslation(rest[n].p.toArray()).setRotation(rest[n].q.toArray());
for (const n of BONES) (bone[n].parent ? gn[bone[n].parent.name] : rig).addChild(gn[n]);
const acc = (type, a) => doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
for (const [name, c] of Object.entries(clips)) {
  const F = c.loop ? [...c.f, c.f[0]] : c.f;
  const secs = c.secs ?? (F.length - 1) / FPS;
  const time = acc("SCALAR", F.map((_, i) => (secs * i) / (F.length - 1)));
  const a = doc.createAnimation(name).setExtras({ loop: !!c.loop, ...(c.speed ? { speed: +c.speed.toFixed(4) } : {}) });
  const ch = (n, path, type, arr) => {
    const s = doc.createAnimationSampler().setInput(time).setOutput(acc(type, arr)).setInterpolation("LINEAR");
    a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(gn[n]).setTargetPath(path).setSampler(s));
  };
  for (const n of BONES) {
    if (n === "root" || n.startsWith("handslot")) continue;
    let prev = null;
    ch(n, "rotation", "VEC4", F.flatMap((f) => {
      const q = f[n].q.clone();
      if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev = q;
      return q.toArray();
    }));
  }
  ch("hips", "translation", "VEC3", F.flatMap((f) => f.hips.p.toArray()));
  console.log(name.padEnd(14), `${secs.toFixed(2)}s`, c.speed ? `speed ${c.speed.toFixed(2)} m/s, stride ${c.stride.toFixed(2)} m, foot drift ${c.drift.toFixed(1)} cm` : "");
}
await doc.transform(resample({ tolerance: 1e-4 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
const out = join(ROOT, "apps/web/public/3d/map/standin.glb");
await io.write(out, doc);
console.log(out, (statSync(out).size / 1024).toFixed(0), "KB");
