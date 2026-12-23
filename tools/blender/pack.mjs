// node pack.mjs <raw dir> <out dir>: simplify to each mesh's budget, quantise, meshopt-compress.
// Also writes <raw>/avatar.sim.glb (simplified, plain floats) for the contact sheets and the poke test.
import { NodeIO, Accessor } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [raw, out] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const VOLUME = 2.7; // kit units covered by the 16-bit positions; undone by the inverse bind matrices
const SEM = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'];

function rebuild(doc, prim, index) {
  // keep only used vertices, in cache order
  const [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true);
  for (const s of prim.listSemantics()) {
    const a = prim.getAttribute(s), n = a.getElementSize(), src = a.getArray(), dst = new src.constructor(unique * n);
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < n; k++) dst[remap[i] * n + k] = src[i * n + k];
    a.setArray(dst);
  }
  prim.getIndices().setArray(unique < 65536 ? new Uint16Array(index) : index);
}

function simplify(doc, mesh, rest, stats) {
  const { budget, seam } = mesh.getExtras();
  mesh.setExtras({});
  for (const prim of mesh.listPrimitives()) {
    const get = (s) => prim.getAttribute(s), P = get('POSITION').getArray(), N = get('NORMAL').getArray(), U = get('TEXCOORD_0').getArray();
    const C = get('COLOR_0').getArray(), J = get('JOINTS_0').getArray(), W = get('WEIGHTS_0').getArray(), n = P.length / 3;
    let index = new Uint32Array(prim.getIndices().getArray());
    const before = index.length / 3;
    if (before > budget) {
      const A = new Float32Array(n * 10), lock = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) A[i * 10 + k] = N[i * 3 + k];
        A[i * 10 + 3] = U[i * 2]; A[i * 10 + 4] = U[i * 2 + 1]; A[i * 10 + 5] = C[i * 4] / 255; A[i * 10 + 6] = C[i * 4 + 1] / 255;
        for (let k = 0; k < 4; k++) for (let c = 0; c < 3; c++) A[i * 10 + 7 + c] += (W[i * 4 + k] / 255) * rest[J[i * 4 + k]][c];
        if (seam && Math.abs(P[i * 3] * seam.n[0] + P[i * 3 + 1] * seam.n[1] + P[i * 3 + 2] * seam.n[2] - seam.d) < 1e-4) lock[i] = 1;
      }
      const w = [0.35, 0.35, 0.35, 3, 3, 1, 1, 0.5, 0.5, 0.5];
      const [res, err] = MeshoptSimplifier.simplifyWithAttributes(index, P, 3, A, 10, w, lock, budget * 3, 0.06, []);
      stats.push([mesh.getName(), before, res.length / 3, +err.toFixed(4)]);
      index = res;
    }
    rebuild(doc, prim, index);
  }
}

const short = (x) => Math.max(-32767, Math.min(32767, Math.round(x * 32767)));
function quantise(doc, volume) {
  const done = new Set(), buf = doc.getRoot().listBuffers()[0];
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    for (const s of prim.listSemantics()) {
      const a = prim.getAttribute(s); if (done.has(a)) continue; done.add(a);
      const v = a.getArray();
      if (s === 'POSITION') { const q = new Int16Array(v.length), g = 4; for (let i = 0; i < v.length; i++) q[i] = Math.round(short(v[i] / volume) / g) * g; a.setArray(q).setNormalized(true); }
      if (s === 'NORMAL') { const q = new Int8Array(v.length); for (let i = 0; i < v.length; i++) q[i] = Math.round(v[i] * 127); a.setArray(q).setNormalized(true); }
      if (s === 'TEXCOORD_0') { const q = new Uint16Array(v.length); for (let i = 0; i < v.length; i++) q[i] = Math.round(Math.min(1, Math.max(0, v[i])) * 4095) * 16; a.setArray(q).setNormalized(true); }
    }
  }
  for (const skin of doc.getRoot().listSkins()) { const m = skin.getInverseBindMatrices(), a = m.getArray().slice(); for (let i = 0; i < a.length; i += 16) for (let c = 0; c < 12; c++) a[i + c] *= volume; m.setArray(a); }
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  return buf;
}
const compress = (doc) => doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const size = (f) => (statSync(f).size / 1024).toFixed(0) + ' KB';
mkdirSync(join(out, 'avatar'), { recursive: true }); mkdirSync(join(out, 'props'), { recursive: true });

await Promise.all([
  (async () => {
    const doc = await io.read(join(raw, 'avatar.glb')), root = doc.getRoot(), joints = root.listSkins()[0].listJoints(), stats = [];
    const ibm = root.listSkins()[0].getInverseBindMatrices(), rest = joints.map((_, i) => { const m = ibm.getElement(i, []); return [0, 1, 2].map((r) => -(m[12] * m[r * 4] + m[13] * m[r * 4 + 1] + m[14] * m[r * 4 + 2])); });
    for (const mesh of root.listMeshes()) simplify(doc, mesh, rest, stats);
    await io.write(join(raw, 'avatar.sim.glb'), doc);
    quantise(doc, VOLUME); compress(doc);
    const f = join(out, 'avatar/avatar.glb'); await io.write(f, doc);
    console.log('avatar.glb', size(f), '| worst simplify error:', stats.sort((a, b) => b[3] - a[3]).slice(0, 8).map((s) => s.join(' ')).join(', '));
    const over = stats.filter((s) => s[2] > s[1]); if (over.length) console.log('over', over);
  })(),
  (async () => {
    const doc = await io.read(join(raw, 'clips.glb'));
    for (const an of doc.getRoot().listAnimations()) for (const s of an.listSamplers()) {
      const o = s.getOutput(); if (o.getType() !== 'VEC4') continue;
      const v = o.getArray(), q = new Int16Array(v.length); for (let i = 0; i < v.length; i++) q[i] = short(v[i]); o.setArray(q).setNormalized(true);
    }
    compress(doc); const f = join(out, 'avatar/clips.glb'); await io.write(f, doc); console.log('clips.glb', size(f));
  })(),
  (async () => {
    const doc = await io.read(join(raw, 'yard.glb'));
    for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) rebuild(doc, p, new Uint32Array(p.getIndices().getArray()));
    compress(doc); const f = join(out, 'props/yard.glb'); await io.write(f, doc); console.log('yard.glb', size(f));
  })(),
]);
