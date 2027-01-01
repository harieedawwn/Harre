/** Loads public/3d/tea once per page: every shape by name, and the pictures of the cup's wall. */
import * as THREE from "three";
import { loadIfPresent } from "../avatars";
import { clear, filled, solid, type Pictures } from "./look";

export interface Kit {
  geo: Record<string, THREE.BufferGeometry>;
  pics: Pictures;
  /** shared by everything solid */
  solid: THREE.ShaderMaterial;
  /** the same with tiles on the wall */
  room: THREE.ShaderMaterial;
  clear: THREE.ShaderMaterial;
  filled: () => ReturnType<typeof filled>;
  dispose: () => void;
}
const texture = async (url: string, srgb = false) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`no ${url}`);
  // alpha is a number here, not a cover: it must not be multiplied in
  const im = await createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none", imageOrientation: "flipY" });
  const t = new THREE.Texture(im);
  t.flipY = false; t.premultiplyAlpha = false; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; t.needsUpdate = true;
  return t;
};
/** plain numbers again, and the names the shader uses */
function open(m: THREE.Mesh): THREE.BufferGeometry {
  m.updateWorldMatrix(true, false);
  const s = m.geometry, g = new THREE.BufferGeometry(), p = s.getAttribute("position"), v = new THREE.Vector3(), out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(out, i * 3);
  g.setAttribute("position", new THREE.BufferAttribute(out, 3));
  g.setAttribute("normal", s.getAttribute("normal"));
  g.setAttribute("aCol", s.getAttribute("color"));
  g.setAttribute("aMat", s.getAttribute("_mat"));
  g.setIndex(s.getIndex());
  return g;
}
/** one geometry out of several, so that they are one draw call */
export function join(list: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = list.reduce((a, x) => a + x.getAttribute("position").count, 0), idx: number[] = [];
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint8Array(n * 4), M = new Uint8Array(n * 4);
  let at = 0;
  for (const x of list) {
    const a = (k: string) => x.getAttribute(k), c = a("position").count, v = new THREE.Vector3(), w = new THREE.Vector4();
    for (let i = 0; i < c; i++) {
      v.fromBufferAttribute(a("position") as THREE.BufferAttribute, i).toArray(P, (at + i) * 3); v.fromBufferAttribute(a("normal") as THREE.BufferAttribute, i).toArray(N, (at + i) * 3);
      for (const [k, to] of [["aCol", C], ["aMat", M]] as const) { w.fromBufferAttribute(a(k) as THREE.BufferAttribute, i); to.set([w.x * 255, w.y * 255, w.z * 255, w.w * 255].map(Math.round), (at + i) * 4); }
    }
    for (const i of x.getIndex()!.array) idx.push(at + i);
    at += c;
  }
  g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  g.setAttribute("aCol", new THREE.BufferAttribute(C, 4, true)); g.setAttribute("aMat", new THREE.BufferAttribute(M, 4, true)); g.setIndex(idx);
  return g;
}
let coming: Promise<Kit> | null = null;
export const loadKit = (base = "/3d/tea"): Promise<Kit> => (coming ??= (async () => {
  const [shop, wall, relief, edge] = await Promise.all([loadIfPresent(`${base}/shop.glb`), texture(`${base}/wall.webp`), texture(`${base}/relief.webp`), texture(`${base}/edge.webp`)]);
  if (!shop) throw new Error("no shop.glb");
  const geo: Kit["geo"] = {}, pics = { wall, relief, edge };
  shop.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) geo[o.name] = open(o as THREE.Mesh); });
  for (const i of [0, 1, 2]) geo[`whole_${i}`] = join([geo.body!, geo[`done_${i}`]!]);
  const kit: Kit = { geo, pics, solid: solid(), room: solid(true), clear: clear(), filled: () => filled(pics), dispose: () => { coming = null; Object.values(geo).forEach((g) => g.dispose()); [wall, relief, edge].forEach((t) => t.dispose()); kit.solid.dispose(); kit.room.dispose(); kit.clear.dispose(); } };
  return kit;
})().catch((e: unknown) => { coming = null; throw e; }));
