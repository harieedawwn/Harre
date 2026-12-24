#!/usr/bin/env node
/** Packs props/yard.glb (from Blender, plain floats) in place: 14-bit positions, 10-bit normals, 12-bit uv, meshopt. A tenth of a millimetre, a third of the size. */
import { join } from "node:path";
import { statSync } from "node:fs";
import { gltfIO, load, ROOT, slim } from "./lib.mjs";
const f = join(ROOT, "apps/web/public/3d/props/yard.glb"), io = await gltfIO(), was = statSync(f).size;
const { quantize, meshopt } = await load("@gltf-transform/functions"), { MeshoptEncoder } = await load("meshoptimizer");
const doc = await io.read(f);
await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
await io.write(f, doc);
slim(f);
console.log(`${was} → ${statSync(f).size} bytes`);
