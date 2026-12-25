#!/usr/bin/env node
/** avatar.glb without compression, quantisation and WebP, for Blender (its Python module cannot read them).   node tools/3d/cine/plain.mjs <out.glb> */
import { join } from "node:path";
import { gltfIO, ROOT } from "../lib.mjs";

const { dequantize, prune } = await import("@gltf-transform/functions");
const io = await gltfIO(), doc = await io.read(join(ROOT, "apps/web/public/3d/avatar/avatar.glb"));
await doc.transform(dequantize());
for (const x of doc.getRoot().listExtensionsUsed()) x.dispose();
// clay needs no pictures
for (const m of doc.getRoot().listMaterials()) m.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null);
await doc.transform(prune({ keepLeaves: true, keepAttributes: true }));
await io.write(process.argv[2], doc);
