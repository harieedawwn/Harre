#!/usr/bin/env node
/**
 * Builds public/3d/tea/: shop.glb (every shape of the tea shop, occlusion baked into the vertices) and the pictures of the cup's wall.
 *   node tools/3d/tea/build.mjs [shop] [wall]        both without an argument
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gltfIO, load, ROOT, slim } from "../lib.mjs";
import { bake, Kit } from "./geo.mjs";
import * as cup from "./cup.mjs";
import { edges, strips } from "./wall.mjs";

const OUT = join(ROOT, "apps/web/public/3d/tea"), want = process.argv.slice(2), all = !want.length;
mkdirSync(OUT, { recursive: true });
const PY = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
/** raw pixels → WebP through Pillow, like the other tools */
function webp(name, buf, w, h, n, how) {
  const raw = join(OUT, `${name}.raw`);
  writeFileSync(raw, buf);
  execFileSync(PY, ["-c", `import sys,os;from PIL import Image;f,o,w,h,m=sys.argv[1:6];Image.frombytes(m,(int(w),int(h)),open(f,'rb').read()).save(o,${how},method=6,exact=True);os.remove(f)`, raw, join(OUT, `${name}.webp`), String(w), String(h), n === 4 ? "RGBA" : "RGB"]);
  console.log(name, statSync(join(OUT, `${name}.webp`)).size);
}
if (all || want.includes("wall")) {
  const s = strips(), e = edges();
  webp("wall", s.color, s.w, s.h, 4, "quality=90,alpha_quality=90");
  webp("relief", s.relief, s.w, s.h, 3, "quality=90");
  webp("edge", e.edge, e.w, e.h, 4, "lossless=True");
}
if (all || want.includes("shop")) {
  /** name → kit */
  const parts = {};
  const lid = new Kit().add(cup.lid()), straw = cup.straw(), covers = cup.covers();
  parts.body = cup.body();
  parts.glass = cup.glass();
  covers.forEach((c, i) => {
    parts[`cover_${i}`] = bake(new Kit().add(c), { others: [lid], reach: 0.25 });
    parts[`done_${i}`] = bake(new Kit().add(c).add(lid).add(straw), { reach: 0.25 });
  });
  parts.lid = bake(new Kit().add(lid).add(straw), { others: [covers[1]], reach: 0.25 });
  try { const room = await import("./room.mjs"); Object.assign(parts, await room.parts(parts)); } catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }

  const { Document } = await load("@gltf-transform/core"), { quantize, meshopt } = await load("@gltf-transform/functions"), { MeshoptEncoder } = await load("meshoptimizer");
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), mat = doc.createMaterial("m");
  for (const [name, k] of Object.entries(parts)) {
    // every triangle faces the way its normals say
    for (let j = 0; j < k.i.length; j += 3) {
      const [a, b, c] = [0, 1, 2].map((q) => k.i[j + q] * 3), P = k.p, N = k.n, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
      const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (f[0] * (N[a] + N[b] + N[c]) + f[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + f[2] * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) [k.i[j + 1], k.i[j + 2]] = [k.i[j + 2], k.i[j + 1]];
    }
    const acc = (arr, type, normalized = false) => doc.createAccessor().setArray(arr).setType(type).setNormalized(normalized).setBuffer(buf), u8 = (x) => Math.round(Math.min(1, Math.max(0, x)) * 255);
    const prim = doc.createPrimitive().setMaterial(mat)
      .setAttribute("POSITION", acc(new Float32Array(k.p), "VEC3")).setAttribute("NORMAL", acc(new Float32Array(k.n), "VEC3"))
      .setAttribute("COLOR_0", acc(Uint8Array.from({ length: (k.p.length / 3) * 4 }, (_, i) => (i % 4 === 3 ? 255 : u8(k.c[((i / 4) | 0) * 3 + (i % 4)]))), "VEC4", true))
      .setAttribute("_MAT", acc(Uint8Array.from(k.m, (x, i) => (i % 4 ? u8(x) : x * 16)), "VEC4", true))
      .setIndices(acc(k.p.length / 3 > 65535 ? new Uint32Array(k.i) : new Uint16Array(k.i), "SCALAR"));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  }
  const q = { quantizePosition: 14, quantizeNormal: 10, quantizeColor: 8, quantizeGeneric: 8 };
  await doc.transform(quantize({ ...q, pattern: /^(POSITION|NORMAL)$/ }), meshopt({ encoder: MeshoptEncoder, level: "medium", ...q }));
  const f = join(OUT, "shop.glb");
  await (await gltfIO()).write(f, doc);
  slim(f);
  console.log("shop.glb", statSync(f).size);
  const cups = [0, 1, 2].map((i) => parts.body.tris + parts.glass.tris + parts[`done_${i}`].tris);
  console.log(Object.entries(parts).map(([n, k]) => `${n} ${k.tris}`).join(" · "), "| a whole cup:", cups.join(" "));
  if (Math.max(...cups) > 2500) throw new Error("a cup has more than 2,500 triangles");
}
