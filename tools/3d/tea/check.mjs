#!/usr/bin/env node
/**
 * Proves from the numbers, without pictures: in every recipe and at every stage the liquid reaches the wall, nothing lies outside the
 * cup and nothing goes through another thing. Reads the built shop.glb and does to its vertices what the shader does.
 */
import { join } from "node:path";
import { gltfIO, load, ROOT } from "../lib.mjs";
import { S } from "./geo.mjs";
import { CELLS } from "./wall.mjs";
import * as C from "../../../apps/web/src/three/tea/shape.ts";
const T = await load("three"), { MeshBVH } = await load("three-mesh-bvh");
const doc = await (await gltfIO()).read(join(ROOT, "apps/web/public/3d/tea/shop.glb")), parts = {};
for (const n of doc.getRoot().listNodes()) {
  const p = n.getMesh()?.listPrimitives()[0]; if (!p) continue;
  const M = new T.Matrix4().fromArray(n.getWorldMatrix()), a = p.getAttribute("POSITION"), m = p.getAttribute("_MAT"), v = new T.Vector3(), pos = [], kind = [];
  for (let i = 0; i < a.getCount(); i++) { v.fromArray(a.getElement(i, [])).applyMatrix4(M); pos.push([v.x, v.y, v.z]); kind.push(Math.round(m.getElement(i, [])[0] * 15.94)); }
  parts[n.getName()] = { pos, kind, idx: [...p.getIndices().getArray()] };
}
const bad = []; const say = (ok, text) => { if (!ok && bad.length < 20) bad.push(text); return ok; };
const geo = (p, keep) => { const g = new T.BufferGeometry(), idx = []; for (let i = 0; i < p.idx.length; i += 3) if (keep(p.kind[p.idx[i]], p.pos[p.idx[i]])) idx.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]); g.setAttribute("position", new T.Float32BufferAttribute(p.pos.flat(), 3)); g.setIndex(idx); return g; };
const meets = (a, b) => new MeshBVH(a).intersectsGeometry(b, new T.Matrix4());

// 1. the liquid stands at the wall at every height
for (let y = C.FLOOR; y <= C.CREAM; y += 0.01) { const gap = C.outer(y) - C.inner(y); say(gap > 0.005 && gap < 0.02, `gap ${gap} at ${y}`); }
// 2. the cream in every stage of growing
let stages = 0;
for (let c = 0; c < C.COVS; c++) for (let k = 0.05; k <= 1.0001; k += 0.05) for (const level of [0.8, 0.9, 1]) {
  stages++;
  const lv = C.FLOOR + (C.TEA - C.FLOOR) * level, top = lv + (C.CREAM - C.TEA) * k, g = k * k * (3 - 2 * k), q = (k - 0.45) / 0.55, pop = q <= 0 ? 0 : q >= 1 ? 1 : 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2, p = parts[`cover_${c}`];
  p.pos.forEach((v, i) => {
    let [x, y, z] = v;
    if (p.kind[i] === 4) { const b = C.CREAM + 0.12; x *= pop; z *= pop; y = b + (y - b) * pop - (1 - g) * 0.18; } else y = C.CREAM + (y - C.CREAM) * g;
    const s = C.inner(top) / C.inner(C.CREAM), r = Math.hypot(x, z) * s; y += top - C.CREAM;
    if (y < C.H) say(r <= C.inner(y) + 1e-3, `cover ${c} leaves the cup at ${k.toFixed(2)}: r ${r.toFixed(3)} at y ${y.toFixed(3)}`);
    else if (y < C.H + 0.052) say(r <= C.OPEN + 0.003, `cover ${c} touches the lid at ${k.toFixed(2)}: r ${r.toFixed(3)} at y ${y.toFixed(3)}`);
  });
}
// 3. finished: what lies on the cream against straw and lid (the straw and the topping stand in the cream, that is meant)
for (let c = 0; c < C.COVS; c++) {
  const d = parts[`done_${c}`], on = geo(d, (k) => k === 4), straw = geo(d, (k) => k === 3), crumbs = geo(parts[`cover_${c}`], (k) => k === 4);
  say(!meets(on, straw), `cover ${c}: the straw goes through what lies on the cream`);
  say(!meets(crumbs, geo(parts.lid, (k) => k === 0)), `cover ${c}: the lid cuts what lies on the cream`);
}
// 4. the toppings behind the wall: none in front of it, none inside another one
CELLS.forEach((make, s) => {
  const all = make(); let deepest = 0;
  for (const o of all) {
    for (let i = 0; i < 260; i++) {
      // points on the piece: a ray from outside to its middle
      const y = 1 - (2 * (i + 0.5)) / 260, r = Math.sqrt(1 - y * y), a = i * 2.399963, d = [Math.cos(a) * r, y, Math.sin(a) * r]; let t = o.rad * 1.6;
      for (let n = 0; n < 50; n++) { const v = o.f(d.map((x) => x * t)); if (v < 1e-4) break; t -= v; if (t < 0) break; }
      if (t <= 0) continue;
      const p = d.map((x, q) => x * t + o.c[q]);
      say(p[2] > 0.0005, `topping ${s} in front of the wall: ${p[2].toFixed(4)}`);
      for (const b of all) { if (b === o) continue; let dx = p[0] - b.c[0], dy = p[1] - b.c[1]; dx -= Math.round(dx / C.SPAN) * C.SPAN; dy -= Math.round(dy / C.REP) * C.REP; if (Math.abs(dx) > b.rad || Math.abs(dy) > b.rad || p[2] > 0.06) continue; deepest = Math.max(deepest, -b.f([dx, dy, p[2] - b.c[2]])); }
    }
  }
  console.log(`topping ${s}: ${all.length} pieces, deepest overlap where one can see it ${(deepest * 1000).toFixed(1)} mm of ${(C.REP * 1000)}`);
  say(deepest < 0.006, `topping ${s}: pieces lie ${(deepest * 1000).toFixed(1)} mm inside each other`);
});
console.log(bad.length ? bad.join("\n") : `ok: 48 recipes, ${stages} stages of cream`);
process.exit(bad.length ? 1 : 0);
