/** Shared by the 3D builders: module lookup from apps/web, source packs, GLB writing. */

import { existsSync, readdirSync } from "node:fs";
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
