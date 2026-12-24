#!/usr/bin/env node
/**
 * Dances of real people for the hall: takes of the CMU motion capture database (BVH) carried over to KayKit's rig.
 * World rotations move bone by bone from the source's T-pose to ours, travel and turning drift are taken out, the ends are
 * blended into a loop, planted feet are nailed to the floor with IK, and arms go round the big head, any hat and the belly.
 *   CMU=<clone of github.com/una-dinosauria/cmu-mocap> node tools/3d/build-dances.mjs   → apps/web/public/3d/avatar/dances.glb
 *   node tools/3d/build-dances.mjs --check       only measures the file: loop, foot slide, floor, arms against head and hats
 */
import { statSync } from "node:fs";
import { join } from "node:path";
import { gltfIO, load, ROOT, shortTurns, slim } from "./lib.mjs";
import { readBvh } from "./bvh.mjs";
import { DANCES } from "../../packages/core/src/modes/hall/pace.ts";

const T = await load("three");
const io = await gltfIO();
const AV = join(ROOT, "apps/web/public/3d/avatar");
const OUT = join(AV, "dances.glb");
const FPS = 30, SCALE = 0.52;
/** take, seconds from the start, length (0 = the best loop between 2 and 6 s in `within`), how much bigger than life, and where short arms hold their hands compared with the dancer (out, up, forward); reach = how much wider the hands swing */
const TAKES = {
  twist: { take: "15_05", within: [109.5, 116.8], big: 1.3, reach: 0.4 },
  chicken: { take: "20_01", from: 1.27, secs: 5.37, big: 1.3, reach: 0.5 },
  egypt: { take: "15_05", within: [97.8, 104.5], min: 3.6, big: 1.2, reach: 0.2 },
  cabbage: { take: "15_05", within: [116.8, 123.6], big: 1.3, arms: [0.08, -0.05, 0.2], reach: 0.7 },
  salsa: { take: "60_08", from: 5.73, secs: 4.83, big: 1.05, arms: [0.06, -0.04, 0.05] },
  monkey: { take: "55_25", from: 4.33, secs: 2.4, big: 1.25, reach: 0.45 },
  hippo: { take: "55_20", from: 28.07, secs: 5.13, big: 1.35, reach: 0.4 },
  bear: { take: "55_12", from: 8.6, secs: 4.13, big: 1.3, reach: 0.4 },
};

// ---------- our rig (rest pose of moves.glb, rig units) ----------
const rigDoc = await io.read(join(AV, "moves.glb"));
const BONES = ["root", "hips", "spine", "chest", "head", ...["l", "r"].flatMap((s) => ["upperarm", "lowerarm", "wrist", "hand", "upperleg", "lowerleg", "foot", "toes"].map((b) => `${b}.${s}`))];
const nodes = new Map(rigDoc.getRoot().listNodes().map((n) => [n.getName(), n]));
const bone = {};
for (const n of BONES) {
  const b = (bone[n] = new T.Bone());
  b.position.fromArray(nodes.get(n).getTranslation());
  b.quaternion.fromArray(nodes.get(n).getRotation());
}
for (const n of BONES) bone[nodes.get(n).getParentNode().getName()]?.add(bone[n]);
const rest = Object.fromEntries(BONES.map((n) => [n, { p: bone[n].position.clone(), q: bone[n].quaternion.clone() }]));
const V = (x, y, z) => new T.Vector3(x, y, z);
const Q = () => new T.Quaternion();
const upd = () => bone.root.updateMatrixWorld(true);
const pos = (n) => V().setFromMatrixPosition(bone[n].matrixWorld);
const wq = (n) => bone[n].getWorldQuaternion(Q());
const setW = (n, q) => (bone[n].quaternion.copy(bone[n].parent.getWorldQuaternion(Q()).invert().multiply(q)), upd());
upd();
const R0 = Object.fromEntries(BONES.map((n) => [n, { p: pos(n), q: wq(n) }]));
const LEG = R0["upperleg.l"].p.distanceTo(R0["lowerleg.l"].p) + R0["lowerleg.l"].p.distanceTo(R0["foot.l"].p);
const TOE = Object.fromEntries(["l", "r"].map((s) => [s, R0[`toes.${s}`].p.clone().sub(R0[`foot.${s}`].p)]));

// ---------- the room arms have to leave: head with every hat and hair, in the head's own space ----------
const DY = 0.04, TH = 24;
const shell = new Map(); // "y:theta" → radius
{
  const doc = await io.read(join(AV, "avatar.glb"));
  for (const n of doc.getRoot().listNodes()) {
    if (!n.getMesh() || !/^(hat|hair|body_0)/.test(n.getName())) continue;
    const joints = n.getSkin().listJoints(), k = joints.findIndex((j) => j.getName() === "head");
    const m = new T.Matrix4().fromArray(n.getSkin().getInverseBindMatrices().getElement(k, []));
    for (const p of n.getMesh().listPrimitives()) {
      const P = p.getAttribute("POSITION"), J = p.getAttribute("JOINTS_0"), W = p.getAttribute("WEIGHTS_0"), e = [], j = [], w = [];
      for (let i = 0; i < P.getCount(); i++) {
        P.getElement(i, e); J.getElement(i, j); W.getElement(i, w);
        if (!w.some((x, c) => j[c] === k && x > 0.6)) continue;
        const v = V(...e).applyMatrix4(m);
        if (v.y < 0.02) continue;
        const r = Math.hypot(v.x, v.z), y = Math.round(v.y / DY), a = Math.floor(((Math.atan2(v.x, v.z) / Math.PI + 1) / 2) * TH) % TH;
        for (const da of [-1, 0, 1]) { const key = `${y}:${(a + da + TH) % TH}`; shell.set(key, Math.max(shell.get(key) ?? 0, r)); }
      }
    }
  }
}
const ARM_R = 0.075, HEAD = 0.5;
/** how deep a ball of radius `r` around a point sits in the head or hat (≤ 0 = outside) */
function inHead(p, r) {
  const v = p.clone().applyMatrix4(bone.head.matrixWorld.clone().invert());
  const a = Math.floor(((Math.atan2(v.x, v.z) / Math.PI + 1) / 2) * TH) % TH;
  let d = -1;
  for (let y = Math.round((v.y - r) / DY); y <= Math.round((v.y + r) / DY); y++) d = Math.max(d, (shell.get(`${y}:${a}`) ?? -1) + Math.sqrt(Math.max(0, r * r - (y * DY - v.y) ** 2)) - Math.hypot(v.x, v.z));
  return d;
}
const BELLY = { a: 0.31, b: 0.28 };
function inBelly(p, r) {
  const v = p.clone().applyMatrix4(bone.spine.matrixWorld.clone().invert());
  if (v.y < -0.24 || v.y > 0.5) return -1;
  const k = Math.hypot(v.x / (BELLY.a + r), v.z / (BELLY.b + r));
  return (1 - k) * BELLY.b;
}
/** points down an arm: from below the shoulder to the fingertips */
function armPoints(s) {
  const e = pos(`lowerarm.${s}`), w = pos(`wrist.${s}`), h = pos(`hand.${s}`), out = [];
  for (const k of [0, 0.5, 1]) out.push(e.clone().lerp(w, k));
  out.push(h, h.clone().add(h.clone().sub(w).multiplyScalar(0.9)));
  return out;
}
const armHead = (s) => Math.max(...armPoints(s).map((p) => inHead(p, ARM_R)));
const armBelly = (s) => Math.max(...armPoints(s).map((p) => inBelly(p, 0.04)));

// ---------- helpers ----------
function align(n, from, to) {
  setW(n, Q().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()).multiply(wq(n)));
}
function ik(a, b, c, target, pole) {
  const A = pos(a), la = pos(b).distanceTo(A), lb = pos(c).distanceTo(pos(b));
  const d = target.clone().sub(A), L = T.MathUtils.clamp(d.length(), Math.abs(la - lb) + 0.01, la + lb - 0.002), n = d.normalize();
  const p = pole.clone().addScaledVector(n, -pole.dot(n)).normalize();
  const cos = T.MathUtils.clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1);
  const B = A.clone().addScaledVector(n, la * cos).addScaledVector(p, la * Math.sqrt(1 - cos * cos));
  align(a, pos(b).sub(A), B.clone().sub(A));
  align(b, pos(c).sub(pos(b)), A.clone().addScaledVector(n, L).sub(pos(b)));
}
const smooth = (k) => k * k * (3 - 2 * k);
const near = (a, b) => (a.dot(b) < 0 ? Q().set(-b.x, -b.y, -b.z, -b.w) : b.clone());
/** cyclic gaussian over a list of numbers */
function blur(x, sig) {
  const N = x.length, R = Math.ceil(sig * 3), w = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sig * sig))), sum = w.reduce((a, b) => a + b);
  return x.map((_, i) => w.reduce((a, k, j) => a + k * x[(((i + j - R) % N) + N) % N], 0) / sum);
}
const yawQ = (q) => { const f = V(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z); };
const wrap = (a) => a - 2 * Math.PI * Math.round(a / 2 / Math.PI);

const MAP = { hips: "Hips", spine: "LowerBack", chest: "Spine1", head: "Head" };
const LIMB = { upperarm: "Arm", lowerarm: "ForeArm", wrist: "Hand", upperleg: "UpLeg", lowerleg: "Leg", foot: "Foot" };
for (const s of ["l", "r"]) for (const [k, v] of Object.entries(LIMB)) MAP[`${k}.${s}`] = `${s === "l" ? "Left" : "Right"}${v}`;
const USED = [...new Set(Object.values(MAP))];
const PTS = ["Hips", "LeftHand", "RightHand", "LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase", "LeftLeg", "RightLeg", "LeftForeArm", "RightForeArm", "Head"];
const hipYaw = (f) => { const v = f.p.LeftUpLeg.clone().sub(f.p.RightUpLeg); return Math.atan2(-v.z, v.x); };

const cache = new Map();
const source = (id) => cache.get(id) ?? cache.set(id, readBvh(T, join(process.env.CMU, "data", id.split("_")[0].padStart(3, "0"), `${id}.bvh`), FPS)).get(id);

/** the window whose ends look and move alike, with the least travel */
function findLoop(F, [t0, t1], min = 2) {
  const X = F.map((f) => { const y = -hipYaw(f), c = Math.cos(y), s = Math.sin(y); return PTS.flatMap((j) => { const x = f.p[j].x - f.p.Hips.x, z = f.p[j].z - f.p.Hips.z; return [c * x + s * z, f.p[j].y, c * z - s * x]; }); });
  let best = null;
  for (let a = Math.round(t0 * FPS); a < t1 * FPS - min * FPS; a++) for (let L = Math.round(min * FPS); L <= 6 * FPS && a + L < t1 * FPS; L++) {
    let d = 0, v = 0;
    const e = a + L;
    for (let k = 0; k < X[a].length; k++) { d += (X[a][k] - X[e][k]) ** 2; v += ((X[a + 1][k] - X[a - 1][k] - X[e + 1][k] + X[e - 1][k]) * 15) ** 2; }
    const turn = Math.abs(wrap(hipYaw(F[e]) - hipYaw(F[a])));
    const c = Math.sqrt(d / PTS.length) * 6 + Math.sqrt(v / PTS.length) * 0.5 + F[a].p.Hips.distanceTo(F[e].p.Hips) + turn * 0.5 - (L / FPS) * 0.06;
    if (!best || c < best.c) best = { c, a, L, d: Math.sqrt(d / PTS.length) };
  }
  return best;
}

function dance(name, { take, from, secs, within, min, big, arms = [0, 0, 0], reach = 0 }) {
  const src = source(take), F = src.frames;
  let a, N;
  if (within) { const l = findLoop(F, within, min); a = l.a; N = l.L; } else { a = Math.round(from * FPS); N = Math.round(secs * FPS); }
  // --- turn and travel drift out; the dancer faces us on average
  const Y = []; // continuous heading, some frames before the start too (for the blend)
  const PRE = Math.min(12, a);
  for (let i = -PRE; i <= N; i++) { const y = hipYaw(F[a + i]); Y.push(Y.length ? Y.at(-1) + wrap(y - Y.at(-1)) : y); }
  const at = (arr, i) => arr[i + PRE];
  const full = 2 * Math.PI * Math.round((at(Y, N) - at(Y, 0)) / 2 / Math.PI);
  const dy = (at(Y, N) - at(Y, 0) - full) / N;
  const mean = full ? at(Y, 0) : Array.from({ length: N }, (_, i) => at(Y, i) - dy * i).reduce((x, y) => x + y, 0) / N;
  const P0 = F[a].p.Hips, P1 = F[a + N].p.Hips, vx = (P1.x - P0.x) / N, vz = (P1.z - P0.z) / N;
  const floor = Math.min(...F.slice(a, a + N).flatMap((f) => [f.p.LeftToeBase.y, f.p.RightToeBase.y]));
  const get = (i) => {
    const f = F[a + i], r = Q().setFromAxisAngle(V(0, 1, 0), -(mean + dy * i));
    const cx = P0.x + vx * i, cz = P0.z + vz * i;
    const at = (n) => V(f.p[n].x - cx, f.p[n].y - floor, f.p[n].z - cz).applyQuaternion(r);
    return { q: Object.fromEntries(USED.map((n) => [n, r.clone().multiply(f.q[n]).multiply(src.rest.q[n].clone().invert())])), hips: at("Hips"), l: at("LeftToeBase"), r: at("RightToeBase") };
  };
  // --- close the loop: the last frames glide into what came before the first
  const S = Array.from({ length: N }, (_, i) => {
    const x = get(i), left = N - i;
    if (left > PRE) return x;
    const k = smooth(1 - left / (PRE + 1)), b = get(i - N);
    for (const n of USED) x.q[n].slerp(near(x.q[n], b.q[n]), k);
    for (const n of ["hips", "l", "r"]) x[n].lerp(b[n], k);
    return x;
  });
  // --- softer and a little bigger
  // (measured against the way the hips face, so that a whole turn stays a whole turn)
  const face = [];
  S.forEach((x, i) => { const y = yawQ(x.q.Hips); face.push(i ? face[i - 1] + wrap(y - face[i - 1]) : wrap(y)); });
  const round = wrap(yawQ(S[0].q.Hips) - face[N - 1]) + face[N - 1] - face[0]; // 0 or a full circle
  const soft = blur(face.map((y, i) => y - (round * i) / N), 1.1).map((y, i) => y * (round ? 1 : big) + (round * i) / N);
  const H = (y) => Q().setFromAxisAngle(V(0, 1, 0), y);
  for (const n of USED) {
    const raw = S.map((x, i) => H(-face[i]).multiply(x.q[n]));
    const m = raw.reduce((o, x) => { const q = near(raw[0], x); return o.set(o.x + q.x, o.y + q.y, o.z + q.z, o.w + q.w); }, new T.Quaternion(0, 0, 0, 0)).normalize();
    const rot = raw.map((x) => m.clone().invert().multiply(near(m, x)));
    const c = ["x", "y", "z", "w"].map((k) => blur(rot.map((q) => q[k]), 1.1)), g = /Leg|Foot|Head/.test(n) ? 1 : big;
    S.forEach((x, i) => {
      const q = new T.Quaternion(c[0][i], c[1][i], c[2][i], c[3][i]).normalize();
      const ang = 2 * Math.acos(Math.min(1, Math.abs(q.w))), ax = V(q.x, q.y, q.z).multiplyScalar(Math.sign(q.w) || 1);
      x.q[n] = H(soft[i]).multiply(m).multiply(ax.length() < 1e-5 ? Q() : Q().setFromAxisAngle(ax.normalize(), Math.min(ang * g, 2.8)));
    });
  }
  // --- feet: where they stand, they stand
  const legS = src.rest.p.LeftUpLeg.distanceTo(src.rest.p.LeftLeg) + src.rest.p.LeftLeg.distanceTo(src.rest.p.LeftFoot);
  const k = LEG / legS, stand = src.rest.p.LeftUpLeg.y - src.rest.p.LeftToeBase.y;
  const hipOff = src.rest.p.Hips.y - src.rest.p.LeftUpLeg.y;
  const hc = S.reduce((x, y) => x.add(y.hips), V(0, 0, 0)).multiplyScalar(1 / N);
  const hx = blur(S.map((x) => (x.hips.x - hc.x) * k * big * 1.35), 1.2), hz = blur(S.map((x) => (x.hips.z - hc.z) * k * big * 1.35), 1.2);
  const hy = blur(S.map((x) => (x.hips.y - stand - hipOff) * k * 1.45), 1.2);
  const feet = {};
  for (const s of ["l", "r"]) {
    const side = s === "l" ? 1 : -1;
    const p = S.map((x) => { const o = V(side * 0.1, 0, 0).applyAxisAngle(V(0, 1, 0), yawQ(x.q.Hips)); return V((x[s].x - hc.x) * k * 1.1 + o.x, x[s].y * k * 1.25, (x[s].z - hc.z) * k * 1.1 + o.z); });
    const speed = p.map((v, i) => Math.hypot(p[(i + 1) % N].x - p[(i + N - 1) % N].x, p[(i + 1) % N].z - p[(i + N - 1) % N].z) * 15);
    let on = p.map((v, i) => v.y < 0.045 && speed[i] < 0.24);
    on = on.map((v, i) => v || (on[(i + N - 1) % N] && on[(i + 1) % N])); // a single frame off is noise
    on = on.map((v, i) => v && (on[(i + 1) % N] || on[(i + N - 1) % N]));
    if (!on.some(Boolean)) on[p.reduce((b, v, i) => (v.y < p[b].y ? i : b), 0)] = true;
    // stretches of standing, cyclic
    const runs = [];
    if (on.every(Boolean)) runs.push([0, N]);
    else for (let i = 0; i < N; i++) if (on[i] && !on[(i + N - 1) % N]) { let e = i; while (on[(e + 1) % N]) e++; runs.push([i, e + 1]); }
    const spot = runs.map(([b, e]) => { const c = V(0, 0, 0); for (let i = b; i < e; i++) c.add(p[i % N]); return c.multiplyScalar(1 / (e - b)); });
    const out = p.map((v) => v.clone());
    runs.forEach(([b, e], r) => {
      for (let i = b; i < e; i++) out[i % N].set(spot[r].x, 0, spot[r].z);
      const nb = runs[(r + 1) % runs.length], gap = (((nb[0] - e) % N) + N) % N;
      const d0 = spot[r].clone().sub(p[(e - 1) % N]), n = (r + 1) % runs.length, d1 = spot[n].clone().sub(p[nb[0] % N]);
      const far = spot[r].distanceTo(spot[n]);
      for (let j = 0; j < gap; j++) {
        const u = (j + 1) / (gap + 1), i = (e + j) % N, d = d0.clone().lerp(d1, smooth(u));
        const arc = Math.sin(Math.PI * u) * Math.min(0.12, 0.05 + far * 0.25);
        out[i].set(p[i].x + d.x, Math.max(p[i].y * Math.min(1, 4 * u, 4 * (1 - u)), arc), p[i].z + d.z);
      }
    });
    // turned out like the dancer's, the heel up when the dancer's is
    let yaw = S.map((x) => yawQ(x.q[MAP[`foot.${s}`]]));
    for (let i = 1; i < N; i++) yaw[i] = yaw[i - 1] + wrap(yaw[i] - yaw[i - 1]);
    const spin = 2 * Math.PI * Math.round((yaw[N - 1] - yaw[0]) / 2 / Math.PI);
    yaw = blur(yaw.map((y, i) => y - (spin * i) / N), 1.5).map((y, i) => y + (spin * i) / N);
    const heel = blur(S.map((x) => { const f = V(0, 0, 1).applyQuaternion(x.q[MAP[`foot.${s}`]]); return T.MathUtils.clamp(-Math.asin(f.y) - 0.12, 0, 0.75); }), 1.5);
    feet[s] = { p: out, on, yaw, heel };
  }
  // the hips come down as far as the shorter legs need
  const ankle = (s, i) => { const r = Q().setFromAxisAngle(V(0, 1, 0), feet[s].yaw[i]).multiply(Q().setFromAxisAngle(V(1, 0, 0), feet[s].heel[i])); return { r, p: feet[s].p[i].clone().add(V(0, R0[`toes.${s}`].p.y, 0)).sub(TOE[s].clone().applyQuaternion(r)) }; };
  const hipAt = (i, y) => {
    for (const n of BONES) (bone[n].position.copy(rest[n].p), bone[n].quaternion.copy(rest[n].q));
    bone.hips.position.set(hx[i], rest.hips.p.y + y, hz[i]);
    upd();
    for (const n of ["hips", "spine", "chest"]) setW(n, S[i].q[MAP[n]].clone().multiply(R0[n].q));
    // a big head under a wide hat: it nods and tips less than the dancer's, or the brim takes the shoulders in
    const h = S[i].q.Head, up = Q().set(0, h.y, 0, h.w).normalize();
    setW("head", up.slerp(near(up, h), HEAD).multiply(R0.head.q));
  };
  let down = hy.map((y, i) => {
    let t = Math.min(0.12, y);
    for (let j = 0; j < 40; j++) {
      hipAt(i, t);
      if (["l", "r"].every((s) => pos(`upperleg.${s}`).distanceTo(ankle(s, i).p) < LEG * 0.985 || (!feet[s].on[i] && j > 25))) break;
      t -= 0.012;
    }
    return t;
  });
  for (let j = 0; j < 3; j++) down = blur(down.map((y, i) => Math.min(y, down[(i + 1) % N], down[(i + N - 1) % N])), 1);
  const push = Object.fromEntries([["l", 1], ["r", -1]].map(([s, k]) => [s, S.map((_, i) => V(arms[0] * k, arms[1], arms[2]).applyQuaternion(H(soft[i])))]));
  /** which way the elbows point: the dancer's, a little out and down, and never jumping */
  const elbow = { l: [], r: [] };
  const pose = (i) => {
    hipAt(i, down[i]);
    for (const s of ["l", "r"]) {
      const a = ankle(s, i), knee = V(0, 0, 2).applyAxisAngle(V(0, 1, 0), feet[s].yaw[i]).add(V(0, 0, 1).applyAxisAngle(V(0, 1, 0), yawQ(S[i].q.Hips))).add(V((s === "l" ? 1 : -1) * 0.25, 0, 0).applyAxisAngle(V(0, 1, 0), yawQ(S[i].q.Hips)));
      ik(`upperleg.${s}`, `lowerleg.${s}`, `foot.${s}`, a.p, knee);
      setW(`foot.${s}`, a.r.clone().multiply(R0[`foot.${s}`].q));
      // ball of the foot flat while the heel is up
      setW(`toes.${s}`, Q().setFromAxisAngle(V(0, 1, 0), feet[s].yaw[i]).multiply(R0[`toes.${s}`].q));
      for (const b of ["upperarm", "lowerarm", "wrist"]) setW(`${b}.${s}`, S[i].q[MAP[`${b}.${s}`]].clone().multiply(TPOSE[`${b}.${s}`]));
      if (!elbow[s][i]) {
        elbow[s][i] = pos(`lowerarm.${s}`).sub(pos(`upperarm.${s}`)).normalize().addScaledVector(V(s === "l" ? 1 : -1, 0, 0).applyQuaternion(S[i].q.Spine1), 0.7).add(V(0, -0.35, 0));
        continue;
      }
      const w = pos(`wrist.${s}`).add(push[s][i]), hold = wq(`wrist.${s}`);
      ik(`upperarm.${s}`, `lowerarm.${s}`, `wrist.${s}`, w, elbow[s][i]);
      setW(`wrist.${s}`, hold);
    }
  };
  // arms round head, hats and belly: the nearest clear place for the wrist, then smoothed, until nothing touches
  for (let i = 0; i < N; i++) pose(i);
  for (const s of ["l", "r"]) for (const c of ["x", "y", "z"]) blur(elbow[s].map((v) => v[c]), 2.5).forEach((v, i) => (elbow[s][i][c] = v));
  if (reach) for (const s of ["l", "r"]) {
    const rel = S.map((_, i) => (pose(i), pos(`wrist.${s}`).sub(pos("chest")).applyQuaternion(H(-soft[i])))), m = rel.reduce((a, v) => a.add(v), V(0, 0, 0)).multiplyScalar(1 / N);
    rel.forEach((v, i) => push[s][i].add(v.sub(m).multiplyScalar(reach).applyQuaternion(H(soft[i]))));
  }
  const DIRS = []; for (let i = 0; i < 60; i++) { const y = 1 - (2 * i + 1) / 60, r = Math.sqrt(1 - y * y), p = i * 2.39996; DIRS.push(V(Math.cos(p) * r, y, Math.sin(p) * r)); }
  for (let round = 0; round < 10; round++) {
    let bad = 0;
    for (const s of ["l", "r"]) {
      const m = 0.015 + round * 0.012, need = push[s].map(() => V(0, 0, 0));
      for (let i = 0; i < N; i++) {
        pose(i);
        const deep = () => Math.max(armHead(s) + m, armBelly(s) + m);
        if (deep() <= (round ? m - 0.004 : 0)) continue;
        bad++;
        const base = push[s][i].clone();
        let done = false;
        for (let r = 0.04; r < 0.75 && !done; r += 0.04) {
          let bd = 0;
          for (const d of DIRS) { push[s][i].copy(base).addScaledVector(d, r); pose(i); const x = deep(); if (x < bd || (x <= 0 && !done)) { bd = x; need[i].copy(d).multiplyScalar(r); done = true; } }
        }
        push[s][i].copy(base);
      }
      // keep what was found, spread to the neighbours
      const grow = need.map((v, i) => { let b = v; for (let j = -2; j <= 2; j++) { const q = need[(i + j + N) % N]; if (q.length() > b.length()) b = q; } return b; });
      for (const c of ["x", "y", "z"]) blur(grow.map((v) => v[c]), 1.6).forEach((v, i) => (push[s][i][c] += v));
    }
    if (process.env.DEBUG) console.log(name, "round", round, "touching", bad);
    if (!bad) break;
  }
  const f = Array.from({ length: N }, (_, i) => (pose(i), Object.fromEntries(BONES.map((n) => [n, { p: bone[n].position.clone(), q: bone[n].quaternion.clone() }]))));
  // arm bones: a last soft pass, so that going round the belly never twitches; not where it would touch something
  const show = (x) => { for (const n of BONES) (bone[n].position.copy(x[n].p), bone[n].quaternion.copy(x[n].q)); upd(); };
  for (const s of ["l", "r"]) {
    const names = ["upperarm", "lowerarm", "wrist"].map((b) => `${b}.${s}`), was = names.map((n) => f.map((x) => x[n].q)), calm = names.map((n, k) => {
      const q = was[k];
      for (let i = 1; i < N; i++) q[i] = near(q[i - 1], q[i]);
      const flip = q[N - 1].dot(q[0]) < 0 ? -1 : 1, at = (i, c) => (i < 0 ? flip * q[i + N][c] : i >= N ? flip * q[i - N][c] : q[i][c]);
      return f.map((_, i) => { const o = [0, 0, 0, 0]; for (let j = -4; j <= 4; j++) { const w = Math.exp(-(j * j) / 4.5); ["x", "y", "z", "w"].forEach((c, k) => (o[k] += w * at(i + j, c))); } return Q().set(...o).normalize(); });
    });
    let keep = new Array(N).fill(0);
    for (let round = 0; round < 6; round++) {
      let bad = 0;
      f.forEach((x, i) => names.forEach((n, k) => (x[n].q = calm[k][i].clone().slerp(near(calm[k][i], was[k][i]), keep[i]))));
      const hit = f.map((x) => (show(x), armHead(s) > -0.006 || armBelly(s) > 0.004));
      const more = hit.map((h, i) => (h || hit[(i + 1) % N] || hit[(i + N - 1) % N] ? (bad++, 1) : 0));
      if (!bad) break;
      keep = blur(more, 1).map((v, i) => Math.min(1, Math.max(keep[i], v * 1.4)));
    }
  }
  return { f, a: a / FPS, take };
}

/** our rest pose with the arms where the source's T-pose holds them */
const TPOSE = {};
for (const s of ["l", "r"]) for (const b of ["upperarm", "lowerarm", "wrist"]) TPOSE[`${b}.${s}`] = R0[`${b}.${s}`].q;

// ---------- write ----------
if (!process.argv.includes("--check")) {
  const { Document } = await load("@gltf-transform/core");
  const { meshopt } = await load("@gltf-transform/functions");
  const { MeshoptEncoder } = await load("meshoptimizer");
  const doc = new Document();
  doc.getRoot().getAsset().extras = { source: "Motion capture from mocap.cs.cmu.edu (created with funding from NSF EIA-0196217), retargeted by tools/3d/build-dances.mjs" };
  const buf = doc.createBuffer(), rig = doc.createNode("Rig").setScale([SCALE, SCALE, SCALE]);
  doc.createScene("dances").addChild(rig);
  const gn = {};
  for (const n of BONES) gn[n] = doc.createNode(n).setTranslation(rest[n].p.toArray()).setRotation(rest[n].q.toArray());
  for (const n of BONES) (gn[nodes.get(n).getParentNode().getName()] ?? rig).addChild(gn[n]);
  const acc = (type, a) => doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
  const only = process.argv[2]?.split(",");
  for (const id of DANCES.filter((d) => !only || only.includes(d))) {
    const { f, a, take } = dance(id, TAKES[id]), K = [...f, f[0]];
    const time = acc("SCALAR", K.map((_, i) => i / FPS));
    const an = doc.createAnimation(`Dance_${id}`).setExtras({ loop: true });
    const ch = (n, path, type, arr) => { const s = doc.createAnimationSampler().setInput(time).setOutput(acc(type, arr)).setInterpolation("LINEAR"); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(gn[n]).setTargetPath(path).setSampler(s)); };
    for (const n of BONES) {
      if (n === "root" || n.startsWith("hand.")) continue;
      let prev = null;
      ch(n, "rotation", "VEC4", K.flatMap((x) => { const q = prev ? near(prev, x[n].q) : x[n].q.clone(); prev = q; return q.toArray(); }));
    }
    ch("hips", "translation", "VEC3", K.flatMap((x) => x.hips.p.toArray()));
    console.log(id.padEnd(8), `${take} from ${a.toFixed(2)} s, ${(f.length / FPS).toFixed(2)} s`);
  }
  shortTurns(doc);
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(OUT, doc);
  slim(OUT);
}

// ---------- measure the file that ships ----------
const got = await io.read(OUT), problems = [];
const kb = statSync(OUT).size / 1024;
if (kb > 350) problems.push(`${kb.toFixed(0)} KB`);
for (const an of got.getRoot().listAnimations()) {
  const tr = an.listChannels().map((c) => {
    const s = c.getSampler(), rot = c.getTargetPath() === "rotation", out = s.getOutput(), v = [], e = [];
    for (let i = 0; i < out.getCount(); i++) v.push(...out.getElement(i, e));
    const t = Float32Array.from(s.getInput().getArray());
    return { n: c.getTargetNode().getName(), rot, end: t.at(-1), f: new (rot ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack)("x", t, v).createInterpolant() };
  });
  const dur = Math.max(...tr.map((x) => x.end)), n = Math.round(dur * FPS);
  const pose = (t) => { for (const b of BONES) (bone[b].position.copy(rest[b].p), bone[b].quaternion.copy(rest[b].q)); for (const x of tr) { const r = x.f.evaluate(Math.min(t, x.end)); if (x.rot) bone[x.n].quaternion.fromArray(r).normalize(); else bone[x.n].position.fromArray(r); } upd(); };
  const deg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 57.3;
  pose(0); const q0 = BONES.map(wq); pose(dur); const loop = Math.max(...BONES.map((b, i) => deg(q0[i], wq(b))));
  let at = "", slide = 0, low = 1, head = -1, belly = -1, jerk = 0, reach = 0;
  const mark = { l: null, r: null };
  let prev = null, dPrev = null;
  for (let i = 0; i <= 2 * n; i++) {
    pose((i % n) / FPS);
    for (const s of ["l", "r"]) {
      const t = pos(`toes.${s}`), y = t.y - R0[`toes.${s}`].p.y;
      low = Math.min(low, y * SCALE);
      if (y < 0.006) { mark[s] ??= t.clone(); slide = Math.max(slide, Math.hypot(t.x - mark[s].x, t.z - mark[s].z) * SCALE); } else mark[s] = null;
      head = Math.max(head, armHead(s) - 0); belly = Math.max(belly, armBelly(s));
    }
    reach = Math.max(reach, Math.hypot(pos("hips").x, pos("hips").z) * SCALE);
    const q = BONES.map(wq), d = prev ? q.map((x, j) => deg(x, prev[j])) : null;
    if (d && dPrev) d.forEach((x, j) => { const v = Math.abs(x - dPrev[j]); if (v > jerk) (jerk = v), (at = `${BONES[j]}@${i % n}`); });
    prev = q; dPrev = d;
  }
  const line = `${an.getName().padEnd(14)} ${dur.toFixed(2)}s  loop ${loop.toFixed(2)}°  slide ${(slide * 100).toFixed(1)} cm  floor ${(low * 100).toFixed(1)} cm  arm in head/hat ${(head * SCALE * 100).toFixed(1)} cm, belly ${(belly * SCALE * 100).toFixed(1)} cm  jerk ${jerk.toFixed(0)}°/frame² ${at}  sway ${(reach * 100).toFixed(0)} cm`;
  console.log(line);
  if (dur < 1.95 || dur > 6.05 || loop > 2 || slide > 0.02 || low < -0.005 || head > 0 || jerk > 30) problems.push(line);
}
console.log(`${kb.toFixed(0)} KB, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
