#!/usr/bin/env node
/**
 * Builds the picker maps from code: apps/web/public/3d/map/{yard,home,hall}.glb and the shared sign texture signs.webp.
 * One vertex-coloured mesh for the set, one per hiding spot (so it can shake), baked ambient occlusion in the colour's alpha.
 *   PACKS=<KayKit clones> node tools/3d/build-maps.mjs [yard|home|hall] [--signs] [--fast]
 */
import { statSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gltfIO, load, ROOT } from "./lib.mjs";
import { Kit, T } from "./kit.mjs";

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const fast = args.includes("--fast");
const OUT = join(ROOT, "apps/web/public/3d/map");
const { MeshBVH } = await load("three-mesh-bvh");
const { PICKER_MAPS, heightAt } = await import(join(ROOT, "packages/core/src/modes/picker/maps.ts"));

if (args.includes("--signs")) {
  const { createRequire } = await import("node:module");
  const http = await import("node:http");
  const { readFileSync } = await import("node:fs");
  const { chromium } = createRequire(join(ROOT, "apps/web/package.json"))("@playwright/test");
  const srv = http.createServer((q, r) => { try { r.end(readFileSync(join(ROOT, q.url === "/" ? "tools/3d/signs.html" : q.url))); } catch { r.statusCode = 404; r.end(); } }).listen(0);
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.evaluate(() => document.fonts.ready);
  const png = join(mkdtempSync(join(tmpdir(), "signs-")), "s.png");
  await p.screenshot({ path: png });
  await b.close();
  srv.close();
  execFileSync("python3", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],quality=88,method=6)", png, join(OUT, "signs.webp")]);
  console.log("signs.webp", (statSync(join(OUT, "signs.webp")).size / 1024).toFixed(0), "KB");
}

/** cosine-weighted rays against everything; soft falloff to 1.5 m */
function bakeAO(k) {
  const all = [...k.buckets.values()];
  const pos = Float32Array.from(all.flatMap((b) => b.p));
  let base = 0;
  const idx = [];
  for (const b of all) {
    for (const i of b.i) idx.push(i + base);
    base += b.p.length / 3;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(pos, 3));
  g.setIndex(idx);
  const bvh = new MeshBVH(g);
  const R = fast ? 10 : 36;
  const MAX = 1.5;
  const ray = new T.Ray();
  const dirs = Array.from({ length: R }, (_, i) => {
    const u = (i + 0.5) / R, a = i * 2.399963;
    return [Math.sqrt(u) * Math.cos(a), Math.sqrt(1 - u), Math.sqrt(u) * Math.sin(a)];
  });
  const n = new T.Vector3(), t = new T.Vector3(), b2 = new T.Vector3();
  const memo = new Map();
  for (const b of all) {
    b.ao = new Uint8Array(b.p.length / 3);
    for (let i = 0; i < b.ao.length; i++) {
      n.set(b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2]);
      const key = [b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2], n.x, n.y, n.z].map((x) => Math.round(x * 100)).join();
      let v = memo.get(key);
      if (v === undefined) {
        t.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize();
        b2.crossVectors(n, t);
        let occ = 0;
        for (const d of dirs) {
          ray.origin.set(b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]).addScaledVector(n, 0.015);
          ray.direction.set(0, 0, 0).addScaledVector(t, d[0]).addScaledVector(n, d[1]).addScaledVector(b2, d[2]).normalize();
          const h = bvh.raycastFirst(ray, T.DoubleSide, 0, MAX);
          if (h) occ += 1 - (h.distance / MAX) ** 0.7;
        }
        memo.set(key, (v = Math.round(255 * Math.max(0.12, 1 - 1.15 * (occ / R)))));
      }
      b.ao[i] = v;
    }
  }
  return bvh;
}

/** For every spot: is a crouching hider covered from the audience's camera, and from where does the catch look best? */
function survey(id, bvh, m) {
  const ray = new T.Ray();
  const blocked = (from, to) => {
    const d = to.clone().sub(from);
    const L = d.length();
    ray.origin.copy(from);
    ray.direction.copy(d.normalize());
    const h = bvh.raycastFirst(ray, T.DoubleSide, 0.05, L - 0.02);
    return !!h;
  };
  // the audience's lens: apps/web/src/host/picker frames the whole map from the front at 33°
  const cam = new T.Vector3(0.3, 15.2, 23.4);
  const floor = (p) => heightAt(m, p.x, p.z);
  return m.spots.map((s) => {
    // body points of a crouching avatar: 0.62 m tall, 0.46 m wide
    let seen = 0, n = 0;
    const holes = [];
    for (const y of [0.12, 0.35, 0.58]) for (const dx of [-0.2, 0, 0.2]) { n++; if (!blocked(cam, new T.Vector3(s.hide.x + dx, y + floor(s.hide), s.hide.z))) { seen++; holes.push(`${dx},${y}`); } }
    let best = null;
    for (const az of [0.35, -0.35, 0.7, -0.7, 0.1, 1.0, -1.0]) for (const el of [0.3, 0.42, 0.55]) {
      const D = 3.5;
      const mid = new T.Vector3((s.out.x * 2 + s.stand.x) / 3, 0.75 + floor(s.out), (s.out.z * 2 + s.stand.z) / 3);
      const from = mid.clone().add(new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(D));
      let clear = 0, tot = 0;
      for (const p of [s.out, s.stand]) for (const y of [0.15, 0.55, 0.95]) { tot++; if (!blocked(from, new T.Vector3(p.x, y + floor(p), p.z))) clear++; }
      const score = clear / tot - Math.abs(az) * 0.06 - Math.abs(el - 0.35) * 0.2;
      if (!best || score > best.score) best = { score, az, el, clear: clear / tot };
    }
    return { id: s.id, hidden: 1 - seen / n, az: best.az, el: best.el, clear: best.clear, holes };
  });
}

async function write(id, k, shots) {
  const { Document } = await load("@gltf-transform/core");
  const { weld, dedup, prune, meshopt } = await load("@gltf-transform/functions");
  const { MeshoptEncoder } = await load("meshoptimizer");
  const io = await gltfIO();
  const doc = new Document();
  doc.getRoot().getAsset().extras = { source: "tools/3d (own modelling); car and furniture from KayKit City Builder, Furniture and Restaurant Bits, CC0" };
  const buf = doc.createBuffer();
  const scene = doc.createScene(id).setExtras({ shots: shots.map(({ id, az, el }) => ({ id, az, el })) });
  const set = doc.createMaterial("set");
  const sign = doc.createMaterial("signs");
  for (const [name, b] of k.buckets) {
    if (!b.i.length) continue;
    const signs = name.endsWith("#signs");
    const c = new Uint8Array((b.c.length / 3) * 4);
    for (let i = 0; i < b.ao.length; i++) c.set([b.c[i * 3], b.c[i * 3 + 1], b.c[i * 3 + 2], b.ao[i]], i * 4);
    // a spot's origin sits on the floor at its centre, so it can rock
    const spot = PICKER_MAPS[id]?.spots.find((s) => name.startsWith(`spot_${s.id}`));
    const o = spot ? [spot.x, 0.08, spot.z] : [0, 0, 0];
    const acc = (t, a, norm = false) => doc.createAccessor().setType(t).setArray(a).setNormalized(norm).setBuffer(buf);
    const pr = doc.createPrimitive().setMaterial(signs ? sign : set).setIndices(acc("SCALAR", new Uint32Array(b.i)))
      .setAttribute("POSITION", acc("VEC3", Float32Array.from(b.p, (v, i) => v - o[i % 3]))).setAttribute("NORMAL", acc("VEC3", new Float32Array(b.n))).setAttribute("COLOR_0", acc("VEC4", c, true));
    if (signs) pr.setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(b.uv)));
    scene.addChild(doc.createNode(name.replace("#", "_")).setTranslation(o).setMesh(doc.createMesh(name).addPrimitive(pr)));
  }
  await doc.transform(weld(), dedup(), prune({ keepAttributes: true, keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 14, quantizeNormal: 8 }));
  const out = join(OUT, `${id}.glb`);
  await io.write(out, doc);
  return statSync(out).size;
}

for (const id of ["yard", "home", "hall"]) {
  if (only.length && !only.includes(id)) continue;
  const t0 = Date.now();
  const k = new Kit();
  await (await import(`./${id}.mjs`)).build(k);
  const bvh = bakeAO(k);
  const shots = PICKER_MAPS[id] ? survey(id, bvh, PICKER_MAPS[id]) : [];
  const size = await write(id, k, shots);
  console.log(`${id}: ${Math.round(k.tris())} triangles, ${k.buckets.size} meshes, ${(size / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const s of shots) if (s.hidden < 1 || s.clear < 1) console.log(`  ${s.id}: hider covered ${Math.round(s.hidden * 100)}%, catch in view ${Math.round(s.clear * 100)}% (az ${s.az}, el ${s.el}) seen at ${s.holes.join(" ")}`);
}
