/** Shared by the 3D builders: module lookup from apps/web, source packs, GLB writing. */

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

/** npm workspaces hoist to the root, so a plain import finds what apps/web installs */
export const load = (id) => import(id);

/**
 * Source packs (CC0, KayKit). Not committed: clone them next to each other and pass the folder as PACKS.
 *   git clone https://github.com/KayKit-Game-Assets/<name>, commits in docs/spec/art-kit.md
 */
let index;
export function pack(file) {
  const dir = process.env.PACKS;
  if (!dir || !existsSync(dir)) throw new Error("set PACKS to the folder with the KayKit clones (docs/spec/art-kit.md)");
  index ??= new Map(readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.(gltf|glb)$/.test(f)).map((f) => [`${f.match(/KayKit-(\w+)/)[1]}/${basename(f)}`, join(dir, f)]));
  const p = index.get(file);
  if (!p) throw new Error(`not in packs: ${file}`);
  return p;
}

export async function gltfIO() {
  const { NodeIO } = await load("@gltf-transform/core");
  const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
  const { MeshoptDecoder, MeshoptEncoder } = await load("meshoptimizer");
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
}

/** Leaves out what a GLB says although it is the default: these files hold a hundred small meshes, a quarter of their size was table of contents. */
export function slim(file) {
  const b = readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), rest = b.subarray(20 + n);
  delete j.asset.generator;
  const zero = (o) => { if (o.byteOffset === 0) delete o.byteOffset; };
  for (const a of j.accessors ?? []) { zero(a); if (!a.normalized) delete a.normalized; }
  for (const v of j.bufferViews ?? []) { zero(v); delete v.target; for (const x of Object.values(v.extensions ?? {})) zero(x); }
  for (const m of j.meshes ?? []) for (const p of m.primitives) if (p.mode === 4) delete p.mode;
  // nine digits hold every 32-bit number exactly
  let s = JSON.stringify(j, (_k, v) => (typeof v === "number" && !Number.isInteger(v) ? Number(v.toPrecision(9)) : v));
  s += " ".repeat((4 - (Buffer.byteLength(s) % 4)) % 4);
  const head = Buffer.alloc(20), text = Buffer.from(s);
  b.copy(head, 0, 0, 20);
  head.writeUInt32LE(20 + text.length + rest.length, 8);
  head.writeUInt32LE(text.length, 12);
  writeFileSync(file, Buffer.concat([head, text, rest]));
}

/** rotations as 16-bit numbers (0.003°) instead of floats: half the file of every set of clips */
export function shortTurns(doc) {
  for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) {
    const o = c.getSampler().getOutput();
    if (c.getTargetPath() !== "rotation" || !(o.getArray() instanceof Float32Array)) continue;
    o.setArray(Int16Array.from(o.getArray(), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767))).setNormalized(true);
  }
}
