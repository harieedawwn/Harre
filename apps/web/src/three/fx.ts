/** Small solid effects: contact shadows, dust puffs, leaves, confetti, the hen that fools the seeker, the sack. No sorting, no flashes. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mapMaterial } from "./look";

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const S = new THREE.Vector3();
const C = new THREE.Color();

/** Soft discs under feet, one draw call for the whole crowd. */
export class ContactShadows {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(max = 100) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: "varying vec2 q; void main(){ q = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }",
      fragmentShader: "varying vec2 q; void main(){ float d = 1.0 - smoothstep( 0.1, 1.0, length( q ) ); gl_FragColor = vec4( 0.26, 0.20, 0.42, 0.42 * d * d ); }",
    });
    this.mesh = new THREE.InstancedMesh(g, m, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  begin() {
    this.n = 0;
  }
  /** `up` = height above the ground: the disc shrinks as the feet leave it */
  put(x: number, ground: number, z: number, size = 0.62, up = 0) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    const s = size * Math.max(0, 1 - up * 0.8);
    this.mesh.setMatrixAt(this.n++, M.makeScale(s, 1, s).setPosition(x, ground + 0.014, z));
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  r: THREE.Euler;
  w: THREE.Vector3;
  t: number;
  life: number;
  s: number;
  g: number;
  drag: number;
  floor: number;
}
/** A pool of solid particles that grow and shrink instead of fading. */
class Pool {
  readonly mesh: THREE.InstancedMesh;
  bits: Bit[] = [];
  private cols: THREE.Color[] = [];
  constructor(geo: THREE.BufferGeometry, readonly max: number) {
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshToonMaterial({ side: THREE.DoubleSide }), max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, C.set(1, 1, 1));
  }
  add(b: Bit, col: number) {
    if (this.bits.length >= this.max) return;
    this.bits.push(b);
    this.cols.push(new THREE.Color(col));
  }
  update(dt: number) {
    let n = 0;
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i]!;
      b.t += dt;
      if (b.t >= b.life) continue;
      b.v.y -= b.g * dt;
      b.v.multiplyScalar(Math.exp(-b.drag * dt));
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < b.floor) {
        b.p.y = b.floor;
        b.v.set(0, 0, 0);
        b.w.set(0, 0, 0);
      }
      b.r.x += b.w.x * dt;
      b.r.y += b.w.y * dt;
      b.r.z += b.w.z * dt;
      const k = b.t / b.life;
      const s = b.s * Math.min(1, k / 0.12) * (k > 0.6 ? (1 - k) / 0.4 : 1);
      this.bits[n] = b;
      this.cols[n] = this.cols[i]!;
      this.mesh.setMatrixAt(n, M.compose(b.p, Q.setFromEuler(b.r), S.setScalar(Math.max(0.0001, s))));
      this.mesh.setColorAt(n, this.cols[n]!);
      n++;
    }
    this.bits.length = this.cols.length = n;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
    }
  }
}

const PARTY = [0xe25a4c, 0x4f8fd8, 0xf7b93e, 0x5bb36a, 0xf39ab0, 0xfffaf0];
const LEAVES = [0x6cbf62, 0x3f8f5c, 0xa8d86a, 0xf39ab0];
const r = (a: number, b: number) => a + Math.random() * (b - a);

export class Fx {
  readonly group = new THREE.Group();
  private puffs = new Pool(new THREE.IcosahedronGeometry(1, 1), 120);
  private bits = new Pool(new THREE.PlaneGeometry(1, 0.6), 260);
  constructor() {
    this.group.add(this.puffs.mesh, this.bits.mesh);
  }
  update(dt: number) {
    this.puffs.update(dt);
    this.bits.update(dt);
  }
  dust(x: number, y: number, z: number, n = 3, s = 0.09, col = 0xfff3dc) {
    for (let i = 0; i < n; i++) {
      const a = r(0, 6.3);
      this.puffs.add({ p: new THREE.Vector3(x, y + s * 0.6, z), v: new THREE.Vector3(Math.cos(a) * r(0.3, 1), r(0.3, 0.8), Math.sin(a) * r(0.3, 1)), r: new THREE.Euler(r(0, 6), r(0, 6), 0), w: new THREE.Vector3(), t: 0, life: r(0.35, 0.6), s: s * r(0.7, 1.3), g: 0, drag: 4, floor: y }, col);
    }
  }
  leaves(x: number, y: number, z: number, floor: number, n = 14, cols = LEAVES) {
    for (let i = 0; i < n; i++) {
      const a = r(0, 6.3);
      const v = r(0.6, 2);
      this.bits.add({ p: new THREE.Vector3(x + r(-0.4, 0.4), y, z + r(-0.2, 0.3)), v: new THREE.Vector3(Math.cos(a) * v, r(1.2, 3), Math.sin(a) * v), r: new THREE.Euler(r(0, 6), r(0, 6), 0), w: new THREE.Vector3(r(-9, 9), r(-6, 6), r(-9, 9)), t: 0, life: r(0.9, 1.6), s: r(0.07, 0.13), g: 5, drag: 1.6, floor: floor + 0.02 }, cols[i % cols.length]!);
    }
  }
  confetti(x: number, y: number, z: number, floor: number, n = 90) {
    for (let i = 0; i < n; i++) {
      const a = r(0, 6.3);
      const v = r(0.4, 2.6);
      this.bits.add({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(Math.cos(a) * v, r(2.4, 5.4), Math.sin(a) * v), r: new THREE.Euler(r(0, 6), r(0, 6), 0), w: new THREE.Vector3(r(-10, 10), r(-6, 6), r(-10, 10)), t: 0, life: r(1.8, 3.2), s: r(0.07, 0.12), g: 4.2, drag: 1.5, floor: floor + 0.02 }, PARTY[i % PARTY.length]!);
    }
  }
}

/** Coloured solid for mapMaterial, from plain geometries. */
function solid(parts: [THREE.BufferGeometry, number][]): THREE.Mesh {
  const gs = parts.map(([g, col]) => {
    const q = g.index ? g.toNonIndexed() : g;
    q.deleteAttribute("uv");
    const n = q.getAttribute("position").count;
    const t = new Float32Array(n * 4);
    const c = [(col >> 16) / 255, ((col >> 8) & 255) / 255, (col & 255) / 255, 1];
    for (let i = 0; i < n; i++) t.set(c, i * 4);
    q.setAttribute("tint", new THREE.BufferAttribute(t, 4));
    return q;
  });
  const m = new THREE.Mesh(mergeGeometries(gs)!, mapMaterial(0.3));
  m.castShadow = true;
  return m;
}
const ball = (x: number, y: number, z: number, a: number, b: number, c: number, n = 14) => new THREE.SphereGeometry(1, n, Math.round(n * 0.7)).scale(a, b, c).translate(x, y, z);

/** The near-miss: not a person but the neighbour's hen. Bursts out, flaps, runs off and is gone. */
export class Hen {
  readonly group = new THREE.Group();
  private body: THREE.Mesh;
  private wings: THREE.Mesh[] = [];
  private t = -1;
  private from = new THREE.Vector3();
  private dir = 0;
  private floor: (x: number, z: number) => number = () => 0;
  constructor() {
    const red = 0xe25a4c;
    this.body = solid([
      [ball(0, 0.2, 0, 0.15, 0.15, 0.2), 0xfff6e6],
      [ball(0, 0.36, 0.15, 0.085, 0.1, 0.085), 0xfff6e6],
      [ball(0, 0.28, 0.1, 0.09, 0.13, 0.09), 0xfff6e6],
      [new THREE.ConeGeometry(0.032, 0.08, 6).rotateX(Math.PI / 2).translate(0, 0.355, 0.25), 0xf7a93e],
      [ball(0, 0.46, 0.14, 0.02, 0.045, 0.04, 8), red],
      [ball(0, 0.45, 0.1, 0.02, 0.035, 0.03, 8), red],
      [ball(0, 0.3, 0.235, 0.02, 0.035, 0.018, 8), red],
      [ball(-0.07, 0.385, 0.19, 0.014, 0.018, 0.014, 8), 0x2c2140],
      [ball(0.07, 0.385, 0.19, 0.014, 0.018, 0.014, 8), 0x2c2140],
      [ball(0, 0.32, -0.2, 0.06, 0.13, 0.05, 10), 0xe9a24b],
      [ball(0, 0.27, -0.21, 0.09, 0.09, 0.05, 10), 0xd9793a],
      [new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5).translate(-0.05, 0.05, 0), 0xf7a93e],
      [new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5).translate(0.05, 0.05, 0), 0xf7a93e],
    ]);
    this.group.add(this.body);
    for (const s of [-1, 1]) {
      const w = solid([[ball(s * 0.09, 0, -0.03, 0.1, 0.025, 0.12, 10), 0xf3d9b0]]);
      w.position.set(s * 0.12, 0.24, 0);
      this.body.add(w);
      this.wings.push(w);
    }
    this.group.visible = false;
  }
  burst(p: { x: number; z: number }, to: { x: number; z: number }, floor: (x: number, z: number) => number) {
    this.t = 0;
    this.floor = floor;
    this.from.set(p.x, floor(p.x, p.z), p.z);
    this.dir = Math.atan2(to.x - p.x, to.z - p.z);
    this.group.visible = true;
  }
  get pos() {
    return this.group.position;
  }
  get on() {
    return this.t >= 0;
  }
  update(dt: number) {
    if (this.t < 0) return;
    this.t += dt;
    const t = this.t;
    const L = 1.9;
    if (t > L) {
      this.t = -1;
      this.group.visible = false;
      return;
    }
    const d = t < 0.55 ? t * 1.7 : 0.94 + (t - 0.55) * 2.1;
    const x = this.from.x + Math.sin(this.dir) * d;
    const z = this.from.z + Math.cos(this.dir) * d;
    const air = t < 0.55 ? Math.sin((t / 0.55) * Math.PI) * 0.95 + 0.25 * (1 - t / 0.55) : 0;
    const f = this.floor(x, z);
    this.group.position.set(x, f + air + (air ? 0 : Math.abs(Math.sin(t * 26)) * 0.05), z);
    this.group.rotation.set(air ? -0.25 : 0.1, this.dir + (air ? 0 : Math.sin(t * 9) * 0.35), Math.sin(t * 26) * (air ? 0.1 : 0.14));
    this.group.scale.setScalar(1.15 * Math.min(1, t / 0.08) * (t > L - 0.22 ? (L - t) / 0.22 : 1));
    this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (air ? Math.sin(t * 60) * 1.1 : 0.15 + 0.2 * Math.sin(t * 26))));
  }
}

/** Cloth sack for the manual seeker: carried on the back, then popped over a shadow. */
export class Sack {
  readonly mesh: THREE.Mesh;
  private s = 0;
  private to = 0;
  private wob = 0;
  constructor() {
    const pts = [[0, 1.3], [0.05, 1.34], [0.16, 1.36], [0.12, 1.26], [0.09, 1.2], [0.2, 1.08], [0.36, 0.85], [0.43, 0.5], [0.4, 0.15], [0.34, 0.0], [0, 0]].map(([a, b]) => new THREE.Vector2(a, b));
    const g = new THREE.LatheGeometry(pts, 20);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const k = 1 + 0.05 * Math.sin(a * 5 + p.getY(i) * 3);
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    g.computeVertexNormals();
    this.mesh = solid([[g, 0xd9a868], [new THREE.TorusGeometry(0.1, 0.03, 6, 14).rotateX(Math.PI / 2).translate(0, 1.21, 0), 0xe25a4c]]);
    this.mesh.visible = false;
  }
  cover(x: number, y: number, z: number, now = false) {
    this.mesh.position.set(x, y, z);
    this.mesh.visible = true;
    this.to = 1;
    this.s = now ? 1 : 0;
    this.wob = now ? 0 : 1;
  }
  off(now = false) {
    this.to = 0;
    if (now) this.s = 0;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    this.s += (this.to - this.s) * (1 - Math.exp(-(this.to ? 16 : 20) * dt));
    this.wob = Math.max(0, this.wob - dt * 0.8);
    if (!this.to && this.s < 0.03) this.mesh.visible = false;
    const w = Math.sin(performance.now() / 28) * 0.05 * this.wob;
    this.mesh.scale.set(this.s * (1 + w), Math.max(0.01, this.s * (1 - w)), this.s * (1 + w));
    this.mesh.rotation.z = w * 1.4;
  }
}
