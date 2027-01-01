/** A bag from open to packed: `shut` brings front and back together at the top, `fold` lays the top over, `seal` puts the sticker on. In cup measures. */
import * as THREE from "three";
import { LIGHT } from "./look";
import { BAG } from "./place";

const N = 28, ROWS = [0, 0.02, 0.5, 1.1, 1.5, BAG.pinch, 1.87, 1.98, BAG.fold, BAG.fold + 0.03, BAG.fold + 0.09, BAG.fold + 0.2, BAG.fold + BAG.flap], DISC = 22, SEAL = { y: 1.02, r: 0.33 };
const ease = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q); };
/** round the bag once: corners are soft, the middle of each side can fall in */
const LOOP = Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2 + Math.PI / N, s = Math.sin(a), c = Math.cos(a), p = 7, l = (Math.abs(s) ** p + Math.abs(c) ** p) ** (-1 / p); return { x: s * l, z: c * l, side: ease((Math.abs(s * l) - 0.9) * 10) * ease(1 - Math.abs(c * l) * 1.3) }; });

/** the four upright folds: a shade darker, so that it is a bag and not a board */
const edge = (j: number) => Math.abs(LOOP[j]!.x) > 0.82 && Math.abs(LOOP[j]!.z) > 0.82;
export interface BagShape { shut: number; fold: number; seal: number }
export class BagGeometry extends THREE.BufferGeometry {
  constructor(shape: BagShape, clear: boolean) {
    super();
    const bag = N * ROWS.length + 1, n = bag + (DISC + 1) * 2, col = new Uint8Array(n * 4), mat = new Uint8Array(n * 4), idx: number[] = [], head: number[] = [];
    this.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / N), y = ROWS[Math.min(row, ROWS.length - 1)]!, top = y >= BAG.fold, seal = i >= bag, ring = i >= bag + DISC + 1;
      if (seal) { col.set(ring ? [0, 0, 0, 255] : [255, 250, 242, 255], i * 4); mat.set([ring ? 3 * 16 : 0, 120, 0, 255], i * 4); }
      else { col.set(clear ? [255, 255, 255, 255] : top ? [178, 122, 70, 255] : edge(i % N) ? [190, 138, 86, 255] : [217, 166, 110, 255], i * 4); mat.set([0, 50, 60, Math.round(255 * (0.62 + 0.38 * Math.min(1, y / 0.5)))], i * 4); }
    }
    for (let r = 0; r < ROWS.length - 1; r++) for (let j = 0; j < N; j++) { const a = r * N + j, b = r * N + ((j + 1) % N), c = a + N, d = b + N; (ROWS[r]! >= BAG.fold - 0.01 ? head : idx).push(a, b, c, b, d, c); }
    for (let j = 0; j < N; j++) idx.push(j, bag - 1, (j + 1) % N);
    for (const s of [0, 1]) { const m = bag + s * (DISC + 1); for (let j = 0; j < DISC; j++) head.push(m, m + 1 + j, m + 1 + ((j + 1) % DISC)); }
    this.setIndex([...idx, ...head]);
    this.addGroup(0, idx.length, 0); this.addGroup(idx.length, head.length, 1);
    this.setAttribute("aCol", new THREE.BufferAttribute(col, 4, true)); this.setAttribute("aMat", new THREE.BufferAttribute(mat, 4, true));
    this.shape(shape);
  }
  shape({ shut, fold, seal }: BagShape) {
    const p = this.getAttribute("position") as THREE.BufferAttribute, n = this.getAttribute("normal") as THREE.BufferAttribute, k = ease(shut), a = ease(fold) * Math.PI * 0.965;
    ROWS.forEach((h, r) => {
      const t = ease((h - BAG.pinch) / (BAG.fold - BAG.pinch)) * k, open = 1 + 0.05 * (1 - k) * ease((h - 1.5) / 0.9), W = (BAG.w + 0.035 * t) * open, D = (BAG.d * (1 - t) + 0.014 * t) * open, u = Math.max(0, h - BAG.fold), R = 0.035;
      // the part above the line goes round a small bend and then lies flat on the front
      const bend = Math.min(a, u / R), rest = Math.max(0, u - bend * R), cy = Math.sin(bend) * R + Math.cos(bend) * rest, cz = (1 - Math.cos(bend)) * R + Math.sin(bend) * rest;
      LOOP.forEach((q, j) => { const z = q.z * D; p.setXYZ(r * N + j, q.x * W - Math.sign(q.x) * q.side * 0.2 * t * (1 - ease(u * 9)), Math.min(h, BAG.fold) + cy - Math.sin(bend) * z + (1 - k) * ease((h - 1.9) / 0.5) * (0.16 * ease(-q.z * 1.2) - /* the front hangs lower, in teeth: one looks into it */ ease(q.z * 1.4) * (0.4 + 0.05 * (j % 2 ? 1 : -1))), cz + Math.cos(bend) * z); });
    });
    const bag = N * ROWS.length; p.setXYZ(bag, 0, 0.01, 0);
    for (const s of [0, 1]) { const m = bag + 1 + s * (DISC + 1), R = SEAL.r * (s ? 0.72 : 1) * seal, z = BAG.d + 0.008 + s * 0.007; p.setXYZ(m, 0, SEAL.y, z); for (let j = 0; j < DISC; j++) { const w = (j / DISC) * Math.PI * 2; p.setXYZ(m + 1 + j, Math.cos(w) * R, SEAL.y + Math.sin(w) * R, z); } }
    this.computeVertexNormals();
    for (let i = bag + 1; i < n.count; i++) n.setXYZ(i, 0, 0, 1);
    p.needsUpdate = n.needsUpdate = true;
  }
}
/** the film of a clear bag: bright where it turns away, two soft creases, drawn over the cup */
export const film = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { ...LIGHT },
  vertexShader: "varying vec3 vN, vV, vO; void main(){ vO = position; vec4 p = modelViewMatrix*vec4(position, 1.); vN = normalMatrix*normal; vV = -p.xyz; gl_Position = projectionMatrix*p; }",
  fragmentShader: `varying vec3 vN, vV, vO; void main(){ vec3 N = normalize(vN), V = normalize(vV); float e = 1. - abs(dot(N, V));
    float shine = smoothstep(.05, .0, abs(vO.x + .34 - vO.y*.05))*smoothstep(.15, .4, vO.y)*smoothstep(1.7, 1.3, vO.y)*.5 + smoothstep(.025, .0, abs(vO.x - .4))*smoothstep(.5, .8, vO.y)*smoothstep(1.5, 1.2, vO.y)*.35;
    gl_FragColor = vec4(1., 1., 1., clamp(.07 + .75*e*e + shine, 0., .9));
    #include <colorspace_fragment>
  }`,
});
export const SEAL_AT = SEAL;
