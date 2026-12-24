/** Renders avatar.glb part by part for the phone and the lists (ui/look.ts puts them together). Driven by tools/3d/sprites.mjs. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { AvatarFactory } from "../avatars";
import { cleanAvatar } from "@harre/core";
import { figure } from "../../ui/look";
import { codeFor } from "./code";
import { lights, vinylMaterial, type ToyMaterial } from "../look";

/** picture of one part: 480 × 720, camera and pose fixed for every part */
export const W = 480, H = 720;
const SS = 3;
const POSE = { clip: "Idle", t: 0.6, h: 0.2 };
const REF = 0.6; // tint of skin and hair in the pictures: bright skin would clip
const NEAR = 4.2, FAR = 5.75; // depth range along the lens axis, metres

const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setClearColor(0, 0);
r.setSize(W * SS, H * SS, false);
const f = await AvatarFactory.load();
const w = f.wardrobe;
const cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 50);
cam.position.set(0, 0.98, 5);
cam.lookAt(0, 0.71, 0);
const scene = new THREE.Scene();
const { sun, fill } = lights(4, 0, 0);
sun.castShadow = false;
scene.add(sun, sun.target, fill);
const grey = new THREE.Color(REF, REF, REF);
const color = vinylMaterial(w.atlas, 0, 0);
(color.u.uSkin!.value as THREE.Color).copy(grey);
(color.u.uHair!.value as THREE.Color).copy(grey);
/** r = depth, g = skin, b = hair */
const data = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: `#include <common>
#include <skinning_pars_vertex>
attribute vec3 mask; varying vec3 vMask; varying float vZ;
void main(){ vMask = mask;
#include <skinbase_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 p = modelViewMatrix * vec4( transformed, 1.0 ); vZ = -p.z; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec3 vMask; varying float vZ; void main(){ gl_FragColor = vec4( ( vZ - ${NEAR.toFixed(2)} ) / ${(FAR - NEAR).toFixed(3)}, vMask.rg, 1.0 ); }`,
});
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });

const pose = (code: string) => {
  const a = f.spawn(code, "x", { id: "x" });
  a.place(0, 0, POSE.h);
  a.play(POSE.clip, { fade: 0 });
  for (let i = 0; i < 30; i++) a.update(0);
  a.update(POSE.t);
  a.setExpr("smile");
  return a;
};
const canvas = (cw: number, ch: number) => Object.assign(document.createElement("canvas"), { width: cw, height: ch });
const kid = pose("00000000");
kid.root.traverse((n) => { if ((n as THREE.Mesh).isMesh) n.visible = false; });
const rigMesh = kid.mesh;
scene.add(kid.root);

function shoot(geo: THREE.BufferGeometry) {
  const old = rigMesh.geometry;
  rigMesh.geometry = geo;
  rigMesh.visible = true;
  rigMesh.material = color;
  r.setRenderTarget(null);
  r.render(scene, cam);
  const c = canvas(W, H);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  g.drawImage(r.domElement, 0, 0, W, H);
  const img = g.getImageData(0, 0, W, H);
  rigMesh.material = data as unknown as ToyMaterial;
  r.setRenderTarget(rt);
  r.clear();
  r.render(scene, cam);
  const px = new Float32Array(W * H * 4);
  r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  r.setRenderTarget(null);
  rigMesh.material = color;
  rigMesh.geometry = old;
  rigMesh.visible = false;
  return { img, px };
}

/** values spread past the outline, so the coded picture has no cliff there and edges blend with the right depth */
function spread(v: Float32Array, has: Uint8Array, cw: number, ch: number) {
  let left = 0;
  for (let i = 0; i < has.length; i++) left += has[i]! ? 0 : 1;
  for (let it = 0; it < 900 && left > 0; it++) {
    const add: [number, number][] = [];
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const i = y * cw + x;
      if (has[i]) continue;
      let s = 0, n = 0;
      if (x > 0 && has[i - 1]) (s += v[i - 1]!), n++;
      if (x < cw - 1 && has[i + 1]) (s += v[i + 1]!), n++;
      if (y > 0 && has[i - cw]) (s += v[i - cw]!), n++;
      if (y < ch - 1 && has[i + cw]) (s += v[i + cw]!), n++;
      if (n) add.push([i, s / n]);
    }
    if (!add.length) break;
    for (const [i, x] of add) (v[i] = x), (has[i] = 1);
    left -= add.length;
  }
}

/** One part → its sheet (colour on top, half-size depth and masks below) and its place in the picture. */
function part(names: string[] | [hair: number, hat: number]): { url: string; m: number[] } | null {
  const geo = typeof names[0] === "number" ? mergeGeometries(w.hair(names[0], names[1] as number)) : w.pick(names as string[]);
  if (!geo) return null;
  const { img, px } = shoot(geo);
  if (typeof names[0] === "number") {
    // what the hat and the head hide is not drawn either way: leave it out of the file
    const front = shoot(w.pick([...(names[1] ? [`hat_${String(names[1]).padStart(2, "0")}`] : []), "body_0"])!).px, hid = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) hid[i] = front[i * 4 + 3]! > 0 && (px[i * 4 + 3] === 0 || front[i * 4]! < px[i * 4]! - 0.008) ? 1 : 0;
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      let all = 1;
      for (let b = -2; b <= 2 && all; b++) for (let a = -2; a <= 2; a++) all &= hid[(y + b) * W + x + a]!;
      if (all) (img.data[((H - 1 - y) * W + x) * 4 + 3] = 0), (px[(y * W + x) * 4 + 3] = 0);
    }
  }
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (img.data[(y * W + x) * 4 + 3]! > 2) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  if (x1 < x0) return typeof names[0] === "number" ? { url: canvas(2, 4).toDataURL("image/png"), m: [W / 2, H / 2, 2, 2, 0, 1, NEAR * 1000, NEAR * 1000 + 1] } : null;
  // even boxes: the half-size panels line up
  x0 &= ~1; y0 &= ~1;
  const cw = Math.min(W - x0, (x1 - x0 + 2) & ~1), ch = Math.min(H - y0, (y1 - y0 + 2) & ~1), hw = cw / 2, hh = ch / 2;
  const at = (x: number, y: number, k: number) => px[((H - 1 - y) * W + x) * 4 + k]!;
  const panel = (k: number) => {
    const v = new Float32Array(hw * hh), has = new Uint8Array(hw * hh);
    let lo = 1, hi = 0;
    for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
      let s = 0, n = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) if (at(x0 + x * 2 + dx, y0 + y * 2 + dy, 3) > 0) (s += at(x0 + x * 2 + dx, y0 + y * 2 + dy, k)), n++;
      if (n) (v[y * hw + x] = s / n), (has[y * hw + x] = 1), (lo = Math.min(lo, s / n)), (hi = Math.max(hi, s / n));
    }
    spread(v, has, hw, hh);
    return { v, lo, hi };
  };
  const d = panel(0), skin = panel(1), hair = panel(2);
  if (d.lo <= 0 || d.hi >= 1) console.log("depth out of range", names, d.lo, d.hi);
  const flag = (p: { lo: number; hi: number }) => (p.hi < 0.02 ? 0 : p.lo > 0.98 ? 1 : 2); // none, all of it, a panel
  const panels = [d, ...(flag(skin) === 2 ? [skin] : []), ...(flag(hair) === 2 ? [hair] : [])];
  // panels side by side, two per row
  const rows = Math.ceil(panels.length / 2);
  const c = canvas(cw, ch + rows * hh);
  const g = c.getContext("2d")!;
  g.putImageData(img, -x0, -y0, x0, y0, cw, ch);
  panels.forEach((p, i) => {
    const o = g.createImageData(hw, hh);
    for (let k = 0; k < p.v.length; k++) {
      const v = (i ? p.v[k]! : (p.v[k]! - d.lo) / (d.hi - d.lo + 1e-6)) * 255; // the depth of a part fills the whole range
      o.data.set([v, v, v, 255], k * 4);
    }
    g.putImageData(o, (i % 2) * hw, ch + Math.floor(i / 2) * hh);
  });
  return { url: c.toDataURL("image/png"), m: [x0, y0, cw, ch, flag(skin), flag(hair), ...[d.lo, d.hi].map((x) => Math.round((NEAR + x * (FAR - NEAR)) * 1000))] };
}

/** Hats of one kind leave the same hair to see. small[style] = the hats whose pictures exist; returns one that can stand in for `hat`, or -1. */
const smallW = 240, smallH = 360, small = new THREE.WebGLRenderTarget(smallW, smallH, { samples: 4 }), kept = new Map<number, number[]>();
function tiny(geo: THREE.BufferGeometry): Uint8Array {
  const old = rigMesh.geometry, px = new Uint8Array(smallW * smallH * 4);
  rigMesh.geometry = geo;
  rigMesh.visible = true;
  rigMesh.material = color;
  r.setRenderTarget(small);
  r.clear();
  r.render(scene, cam);
  r.readRenderTargetPixels(small, 0, 0, smallW, smallH, px);
  r.setRenderTarget(null);
  rigMesh.geometry = old;
  rigMesh.visible = false;
  geo.dispose();
  return px;
}
function twin(style: number, hat: number): number {
  const list = kept.get(style) ?? [0], on = w.pick([`hat_${String(hat).padStart(2, "0")}`, "body_0"])!;
  if (!kept.has(style)) kept.set(style, list);
  const at = (h: number) => tiny(mergeGeometries([...w.hair(style, h), on]));
  const want = at(hat);
  let best = -1, least = 31; // at most thirty pixels of half size
  for (const h of list) {
    const got = at(h);
    let n = 0;
    for (let i = 0; i < want.length && n < least; i += 4) if (Math.abs(want[i]! - got[i]!) + Math.abs(want[i + 1]! - got[i + 1]!) + Math.abs(want[i + 2]! - got[i + 2]!) + Math.abs(want[i + 3]! - got[i + 3]!) > 70) n++;
    if (n < least) (least = n), (best = h);
  }
  if (best < 0) list.push(hat);
  return best;
}

/** the real thing, for comparison */
function whole(code: string) {
  const a = pose(code);
  scene.add(a.root);
  r.setRenderTarget(null);
  r.render(scene, cam);
  const c = canvas(W, H), g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(r.domElement, 0, 0, W, H);
  a.dispose();
  return c.toDataURL("image/png");
}

/** what the wardrobe shows on a button: the part on a plain figure, framed around it */
const FRAMES: Record<string, [y: number, h: number]> = { body: [0.93, 0.74], hair: [0.93, 0.74], hat: [0.98, 0.8], face: [0.86, 0.5], outfit: [0.42, 0.95], back: [0.62, 1.05] };
function thumb(slot: string, code: string, size: number) {
  const a = pose(cleanAvatar(code));
  scene.add(a.root);
  const [y, h] = FRAMES[slot]!;
  const c2 = new THREE.PerspectiveCamera(11, 1, 0.1, 60);
  const d = h / 2 / Math.tan((5.5 * Math.PI) / 180);
  a.h = slot === "back" ? Math.PI - 0.5 : POSE.h;
  a.update(0);
  c2.position.set(0, y + d * 0.05, d);
  c2.lookAt(0, y, 0);
  r.setRenderTarget(null);
  r.setSize(size * SS, size * SS, false);
  r.render(scene, c2);
  const c = canvas(size, size), g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(r.domElement, 0, 0, size, size);
  r.setSize(W * SS, H * SS, false);
  a.dispose();
  return c.toDataURL("image/png");
}
Object.assign(window, { part, twin, whole, codeFor, flat: async (code: string) => (await figure(code)).toDataURL("image/png"), thumb, info: { W, H, REF }, ready: true });
