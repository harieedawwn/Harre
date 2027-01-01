#!/usr/bin/env node
/**
 * The street behind and between the two shops of the projector (apps/web/src/host/tea/street.ts): houses and tree of the school yard's map,
 * two rows of plain houses behind them, a pole with its wires, a scooter, two stools. Two meshes, `twice` (houses) and `once` → public/3d/tea/street.glb, at most 150 KB.
 *   node tools/3d/tea/street.mjs
 * COLOR_0: a = how much of its own colour a thing keeps; the rest is the tone of the quiz.
 */
import { statSync } from "node:fs";
import { join } from "node:path";
import { Kit, rnd, reseed } from "../kit.mjs";
import { gltfIO, load, ROOT, slim } from "../lib.mjs";

const io = await gltfIO(), yard = await io.read(join(ROOT, "apps/web/public/3d/map/yard.glb")), k = new Kit(), own = [];
/** the triangles of a mesh of the yard that lie in `keep`, moved by `to` */
function take(name, keep, to) {
  const node = yard.getRoot().listNodes().find((n) => n.getName() === name), p = node.getMesh().listPrimitives()[0], P = p.getAttribute("POSITION"), N = p.getAttribute("NORMAL"), C = p.getAttribute("COLOR_0"), I = p.getIndices(), m = node.getWorldMatrix();
  const at = (i) => { const e = P.getElement(i, []); return [0, 1, 2].map((r) => m[r] * e[0] + m[4 + r] * e[1] + m[8 + r] * e[2] + m[12 + r]); }, map = new Map(), pos = [], nor = [], col = [], idx = [];
  const put = (i, v) => { let n = map.get(i); if (n === undefined) { map.set(i, (n = map.size)); pos.push(...v); nor.push(...N.getElement(i, [])); const c = C.getElement(i, []).map((x) => Math.round(x * 255)); col.push((c[0] << 16) | (c[1] << 8) | c[2]); } return n; };
  for (let i = 0; i < I.getCount(); i += 3) { const t = [0, 1, 2].map((q) => I.getScalar(i + q)), v = t.map(at); // nobody ever sees the back of anything
    const nz = t.reduce((s, q) => s + N.getElement(q, [])[2], 0); if (v.every(keep) && (name !== "static" || nz > -0.9)) idx.push(...t.map((q, j) => put(q, v[j]))); }
  to(() => k.add(pos, nor, idx, (_x, _y, _z, i) => col[i]));
  return idx.length / 3;
}
/** what is built in here keeps so much of its own colour */
const keeps = (a, f) => { const b = k.bucket("static"), from = b.p.length / 3; f(); for (let i = from; i < b.p.length / 3; i++) own[i] = a; };
reseed(12);
// three houses of the yard; the page draws them a second time in a mirror
const S = [1.32, 0.76, 1];
keeps(0.3, () => { console.log("houses", take("static", (v) => v[0] > 4.95 && v[0] < 9.85 && v[2] < -1.75 && v[1] > 0 && v[2] > -4, (f) => k.at(3.18, 0, -0.55, () => k.at(-7.4, 0, 0, f), { s: S }))); });
const HALF = k.bucket("static").i.length, HALF_N = k.bucket("static").p.length / 3;
// what is behind them, flat and with nothing on it but a few windows, a tank, an aerial
keeps(0.12, () => {
  for (const [z, lo, hi, c, wide] of [[-5.4, 3.35, 4.1, 0xcfc4bb, 1.15], [-7.6, 3.9, 4.9, 0xe2dcd6, 1.5]]) for (let x = -8.6; x < 8.6; ) {
    const w = wide * rnd(0.75, 1.3), h = rnd(lo, hi); k.box(x + w / 2, 0, z, w - 0.05, h, 0.5, c, 0.02); k.box(x + w / 2, h, z, w + 0.02, 0.07, 0.56, 0xb9aca2, 0.02);
    if (z > -6) { for (const q of [-0.22, 0.22]) k.box(x + w / 2 + q * w, h - 0.62, z + 0.25, 0.2, 0.34, 0.03, 0x8d8078, 0.01); if (rnd() > 0.45) { k.cyl(x + w * 0.7, h + 0.16, z, 0.15, 0.3, 0xdedede, 10); k.box(x + w * 0.7, h + 0.05, z, 0.3, 0.1, 0.3, 0x9a8f88, 0.01); } else k.tube([[x + w * 0.3, h, z], [x + w * 0.3, h + 0.5, z]], 0.014, 0x8d8078, 4); }
    x += w;
  }
});
keeps(0.72, () => console.log("tree", take("spot_tree", () => true, (f) => k.at(0.5, 0, -2.35, () => k.at(5.32, 0, 1.77, f), { s: [1.05, 1.2, 1.05], ry: 0.6 }))));
// the pole, its box and the wires that hang from house to house
keeps(0.25, () => {
  const X = -0.46, Z = -1.75, c = 0x4a4546; k.tube([[X, 0, Z, 0.075], [X, 4.3, Z, 0.055]], 0.06, 0xa79f97, 8); for (const y of [3.28, 3.62]) k.box(X, y, Z, 0.8, 0.06, 0.07, 0x8d8078, 0.01); k.box(X + 0.02, 2.5, Z + 0.1, 0.26, 0.36, 0.16, 0x9a948e, 0.02);
  for (const s of [-1, 1]) for (const [i, y] of [3.36, 3.38, 3.7, 3.72, 3.2].entries()) { const x0 = X + s * (0.16 + 0.1 * (i % 3)), x1 = s * 7.4, sag = 0.16 + 0.07 * i; k.tube([0, 0.25, 0.5, 0.75, 1].map((u) => [x0 + (x1 - x0) * u, y + (i % 2 ? 0.14 : 0) * u - sag * 4 * u * (1 - u), Z - 0.5 * u * (i % 2)]), 0.011, c, 3, 5); }
  k.tube(Array.from({ length: 9 }, (_, i) => [X + 0.16 * Math.sin(i * 0.8), 3.1 + 0.17 * Math.cos(i * 0.8), Z + 0.1]), 0.014, c, 4, 3);
});
// a scooter on its stand, its front to the right
keeps(0.62, () => k.at(0, 0, 0.8, () => {
  const body = 0xd8503f, dark = 0x3a3639, steel = 0xc9ccd0;
  for (const x of [-0.43, 0.45]) k.at(x, 0.155, 0, () => { k.lathe(0, 0, [[0.07, 0.05], [0.14, 0.045], [0.155, 0.02], [0.155, -0.02], [0.14, -0.045], [0.07, -0.05]], dark, 18); k.lathe(0, 0, [[0, 0.04], [0.075, 0.035], [0.075, -0.035], [0, -0.04]], steel, 12); }, { rx: Math.PI / 2 });
  k.box(0.02, 0.17, 0, 0.5, 0.06, 0.24, dark, 0.025); k.blob(-0.36, 0.42, 0, 0.3, 0.16, 0.14, body, { n: 14 }); k.box(-0.3, 0.26, 0, 0.36, 0.2, 0.2, body, 0.06); k.box(-0.27, 0.55, 0, 0.56, 0.075, 0.22, dark, 0.035);
  k.at(0.3, 0.2, 0, () => { k.box(0, 0, 0, 0.07, 0.54, 0.3, body, 0.03); k.box(-0.035, 0.06, 0, 0.03, 0.42, 0.22, 0xeeeae4, 0.012); }, { rz: 0.24 });
  k.blob(0.47, 0.29, 0, 0.19, 0.07, 0.085, body, { n: 12 }); k.tube([[0.44, 0.16, 0], [0.27, 0.74, 0]], 0.026, steel, 7); k.blob(0.23, 0.79, 0, 0.1, 0.085, 0.12, body, { n: 12 }); k.blob(0.31, 0.79, 0, 0.035, 0.05, 0.06, 0xfff4cf, { n: 10 });
  for (const q of [-1, 1]) { k.tube([[0.2, 0.83, q * 0.06], [0.16, 0.86, q * 0.2], [0.13, 0.85, q * 0.29]], 0.018, dark, 6); k.tube([[0.18, 0.86, q * 0.16], [0.19, 1.0, q * 0.21]], 0.009, steel, 4); k.blob(0.19, 1.02, q * 0.22, 0.014, 0.04, 0.055, dark, { n: 9 }); }
  k.blob(-0.66, 0.44, 0, 0.03, 0.035, 0.07, 0xe2392b, { n: 8 }); k.tube([[-0.2, 0.2, 0.13], [-0.58, 0.2, 0.14]], 0.035, steel, 8); k.tube([[-0.05, 0.18, 0.08], [0.0, 0.01, 0.17]], 0.014, steel, 5);
}, { ry: -0.5, s: 1.02 }));
const stool = (x, z, c, ry) => k.at(x, 0, z, () => { k.box(0, 0.27, 0, 0.26, 0.045, 0.26, c, 0.02); for (const a of [-1, 1]) for (const b of [-1, 1]) k.tube([[a * 0.1, 0.28, b * 0.1, 0.018], [a * 0.125, 0.012, b * 0.125, 0.022]], 0.02, c, 5); for (const a of [-1, 1]) { k.box(a * 0.114, 0.12, 0, 0.018, 0.03, 0.22, c, 0.005); k.box(0, 0.12, a * 0.114, 0.22, 0.03, 0.018, c, 0.005); } }, { ry });
keeps(0.75, () => { stool(-0.3, 1.36, 0xd9483b, 0.3); stool(0.16, 1.5, 0x3f7fc4, -0.5); });

const { Document } = await load("@gltf-transform/core"), { quantize, meshopt, weld } = await load("@gltf-transform/functions"), { MeshoptEncoder } = await load("meshoptimizer");
const b = k.bucket("static"), doc = new Document(), buf = doc.createBuffer(), acc = (a, t, n = false) => doc.createAccessor().setArray(a).setType(t).setNormalized(n).setBuffer(buf), n = b.p.length / 3;
const part = (name, v0, v1, i0, i1) => { const at = (x, w) => x.slice(v0 * w, v1 * w); return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(doc.createPrimitive().setMaterial(mat).setAttribute("POSITION", acc(new Float32Array(at(b.p, 3)), "VEC3")).setAttribute("NORMAL", acc(new Float32Array(at(b.n, 3)), "VEC3"))
  .setAttribute("COLOR_0", acc(Uint8Array.from({ length: (v1 - v0) * 4 }, (_, i) => (i % 4 === 3 ? own[v0 + (i >> 2)] * 255 : b.c[(v0 + (i >> 2)) * 3 + (i % 4)])), "VEC4", true)).setIndices(acc(new Uint32Array(b.i.slice(i0, i1).map((i) => i - v0)), "SCALAR")))); }, mat = doc.createMaterial("m"), scene = doc.createScene();
scene.addChild(part("twice", 0, HALF_N, 0, HALF)); scene.addChild(part("once", HALF_N, n, HALF, b.i.length));
const q = { quantizePosition: 12, quantizeNormal: 8, quantizeColor: 8 };
await doc.transform(weld(), quantize({ ...q, pattern: /^(POSITION|NORMAL)$/ }), meshopt({ encoder: MeshoptEncoder, level: "high", ...q }));
const f = join(ROOT, "apps/web/public/3d/tea/street.glb"); await io.write(f, doc); slim(f);
console.log("street.glb", statSync(f).size, "bytes,", b.i.length / 3, "triangles");
if (statSync(f).size > 150_000) throw new Error("more than 150 KB");
