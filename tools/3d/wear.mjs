#!/usr/bin/env node
/**
 * node tools/3d/wear.mjs: the wardrobe's own small files (public/3d/wear), cut from avatar.glb, clips.glb and moves.glb: base.glb (skeleton, bodies,
 * scalp, the faces it makes, atlas), clips.glb (standing about and a few poses) and one file per garment, fetched when somebody tries it on.
 * Rerun after fix-avatar.mjs. The sizes go into three/dressing.ts by hand only if the list of faces or clips changes.
 */
import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { ROOT, gltfIO, load, slim } from "./lib.mjs";
const SRC = join(ROOT, "apps/web/public/3d/avatar"), OUT = join(ROOT, "apps/web/public/3d/wear");
const { prune, meshopt, mergeDocuments, simplify, weld } = await load("@gltf-transform/functions"), { MeshoptEncoder, MeshoptSimplifier } = await load("meshoptimizer");
await MeshoptSimplifier.ready;
const io = await gltfIO();
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const pack = (doc) => doc.transform(prune({ keepLeaves: true, keepAttributes: true }));
const FACES = /^(eyes_(open|happy|closed|wink|wide)(_f)?|brows_(soft|up|high)|mouth_(soft|smile|laugh|grin|wow|proud))$/;

const names = (await io.read(join(SRC, "avatar.glb"))).getRoot().listNodes().filter((n) => n.getMesh()).map((n) => n.getName());
const cut = async (file, keep, bare) => {
  const doc = await io.read(join(SRC, "avatar.glb")), root = doc.getRoot();
  for (const n of root.listNodes()) if (n.getMesh() ? !keep(n.getName()) : false) { n.getMesh().dispose(); n.dispose(); }
  if (bare) {
    // geometry only: the skeleton and the picture are in base.glb
    const n = root.listNodes().find((x) => x.getMesh());
    n.setSkin(null).getMesh().listPrimitives()[0].setMaterial(null);
    for (const s of root.listScenes()) { for (const c of s.listChildren()) s.removeChild(c); s.addChild(n); }
    for (const x of [...root.listSkins(), ...root.listNodes().filter((q) => q !== n), ...root.listMaterials(), ...root.listTextures()]) x.dispose();
  }
  if (/^outfit/.test(file)) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.68, error: 0.012 }));
  await pack(doc);
  await io.write(join(OUT, file), doc);
  slim(join(OUT, file));
};
await cut("base.glb", (n) => /^body_|^scalp$/.test(n) || FACES.test(n), false);
for (const n of names) if (/^(hair|hat|outfit|face|back)_\d/.test(n)) await cut(`${n}.glb`, (x) => x === n, true);

// clips: moves.glb wins, as in avatars.ts
const CLIPS = { moves: ["Idle", "Idle_Look", "Idle_Stretch", "Wave", "Hop"], clips: ["Pose_Peace", "Pose_Proud", "Pose_Cool", "Pose_Shy", "Pose_Heart"] };
/** with its curves, or they stay in the file */
const drop = (a) => { for (const x of [...a.listSamplers(), ...a.listChannels()]) x.dispose(); a.dispose(); };
const all = await io.read(join(SRC, "moves.glb"));
for (const a of all.getRoot().listAnimations()) if (!CLIPS.moves.includes(a.getName())) drop(a);
const more = await io.read(join(SRC, "clips.glb"));
for (const a of more.getRoot().listAnimations()) if (!CLIPS.clips.includes(a.getName())) drop(a);
const bones = new Map(all.getRoot().listNodes().map((n) => [n.getName(), n])), first = all.getRoot().listBuffers()[0];
mergeDocuments(all, more);
for (const a of all.getRoot().listAnimations()) for (const c of a.listChannels()) { const n = bones.get(c.getTargetNode().getName()); if (!n) throw new Error(`no bone ${c.getTargetNode().getName()}`); c.setTargetNode(n); }
const keep = new Set(bones.values());
for (const n of all.getRoot().listNodes()) if (!keep.has(n)) n.dispose();
for (const s of all.getRoot().listScenes().slice(1)) s.dispose();
for (const a of all.getRoot().listAccessors()) a.setBuffer(first);
for (const b of all.getRoot().listBuffers()) if (b !== first) b.dispose();
await all.transform(prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(join(OUT, "clips.glb"), all);
slim(join(OUT, "clips.glb"));

const kb = (re) => readdirSync(OUT).filter((f) => re.test(f)).map((f) => statSync(join(OUT, f)).size / 1024), sum = (a) => a.reduce((x, y) => x + y, 0);
for (const k of ["base", "clips", "outfit", "hair", "hat", "face", "back"]) { const a = kb(new RegExp(`^${k}`)); console.log(`${k}: ${a.length} files, ${sum(a).toFixed(0)} KB, largest ${Math.max(...a).toFixed(1)}`); }
