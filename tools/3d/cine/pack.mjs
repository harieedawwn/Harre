#!/usr/bin/env node
/**
 * What a scene script wrote (winner.json) → one GLB for the player (three/cine/take.ts).
 *   node tools/3d/cine/pack.mjs <scene.json> <id>      → apps/web/public/3d/cine/<id>.glb
 * One node per bone, `cam` (place, turn, scale.x = lens in degrees / 100) and one per lamp (scale.x = how bright). Animations:
 * `<act>` bones, `<edit>.cam.<n>` a set-up, `light.<edit>`. Who plays what where, cuts, steps, faces and blinks are in the extras of the scene.
 */
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gltfIO, load, ROOT, shortTurns, slim } from "../lib.mjs";

const [file, id] = process.argv.slice(2), D = JSON.parse(readFileSync(file, "utf8"));
const { Document } = await load("@gltf-transform/core"), { EXTMeshoptCompression } = await load("@gltf-transform/extensions");
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(id), nodes = new Map();
const node = (n) => nodes.get(n) ?? (nodes.set(n, doc.createNode(n)), scene.addChild(nodes.get(n)), nodes.get(n));
const times = new Map();
const time = (start, n) => {
  const k = `${start}:${n}`;
  if (!times.has(k)) times.set(k, doc.createAccessor().setBuffer(buf).setType("SCALAR").setArray(Float32Array.from({ length: n }, (_, i) => start + i / D.fps)));
  return times.get(k);
};
const put = (anim, n, path, start, rows) => {
  const o = doc.createAccessor().setBuffer(buf).setType(path === "rotation" ? "VEC4" : "VEC3").setArray(Float32Array.from(rows.flat()));
  const s = doc.createAnimationSampler().setInput(time(start, rows.length)).setOutput(o).setInterpolation("LINEAR");
  anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node(n)).setTargetPath(path).setSampler(s));
};
const acts = {}, edits = {};
for (const [n, { turn, way, ...rest }] of Object.entries(D.acts)) {
  const an = doc.createAnimation(n);
  for (const [b, rows] of Object.entries(turn)) put(an, b, "rotation", 0, rows);
  put(an, "hips", "translation", 0, way);
  acts[n] = rest;
}
// scenes with the same lamps share them
const lamps = new Map();
for (const [n, { cams, lights, ...rest }] of Object.entries(D.edits)) {
  cams.forEach((c, i) => {
    const m = doc.createAnimation(`${n}.cam.${i}`);
    put(m, "cam", "translation", c.start, c.rows.map((r) => r.slice(0, 3)));
    put(m, "cam", "rotation", c.start, c.rows.map((r) => r.slice(3, 7)));
    put(m, "cam", "scale", c.start, c.rows.map((r) => [r[7] / 100, 1, 1]));
  });
  const key = JSON.stringify(lights);
  if (!lamps.has(key)) {
    lamps.set(key, `light.${n}`);
    const li = doc.createAnimation(`light.${n}`);
    for (const [k, v] of Object.entries(lights)) put(li, `lamp_${k}`, "scale", 0, v.map((x) => [x, 1, 1]));
  }
  edits[n] = { ...rest, shots: cams.map((c) => [c.id, ...c.t]), light: lamps.get(key) };
}
scene.setExtras({ fps: D.fps, acts, edits });
shortTurns(doc);
// no filters: they round the way of the camera to a millimetre (it trembles) and turn the sign of rotations, which a curve through four poses cannot take
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const dir = join(ROOT, "apps/web/public/3d/cine"), out = join(dir, `${id}.glb`);
mkdirSync(dir, { recursive: true });
await (await gltfIO()).write(out, doc);
slim(out);
const kb = statSync(out).size / 1024;
console.log(`${out}: ${kb.toFixed(0)} KB${kb > 250 ? "  OVER 250" : ""}`);
process.exit(kb > 250 ? 1 : 0);
