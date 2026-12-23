/**
 * Small modelling kit for the toy maps: bevelled boxes, lathes, tubes, blobs and recoloured CC0 pack pieces,
 * all merged into named buckets with an sRGB vertex colour. Metres, Y up.
 */
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { gltfIO, load, pack } from "./lib.mjs";

const T = await load("three");
const io = await gltfIO();
const TAU = Math.PI * 2;
export const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const M4 = () => new T.Matrix4();

/** seeded noise so a rebuild gives the same bytes */
let seed = 7;
export const reseed = (s) => (seed = s);
export const rnd = (a = 1, b) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return b === undefined ? r * a : a + r * (b - a);
};
/** slight hue and lightness change, so repeated pieces don't look stamped */
export const vary = (h, k = 0.05) => {
  const c = new T.Color(h);
  const o = {};
  c.getHSL(o);
  return c.setHSL(o.h + rnd(-k, k) * 0.12, o.s, Math.min(0.97, Math.max(0.03, o.l + rnd(-k, k) * 0.5))).getHex();
};
export const mix = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k).getHex();

export class Kit {
  constructor() {
    this.buckets = new Map();
    this.stack = [M4()];
    this.into = "static";
  }
  get m() { return this.stack[this.stack.length - 1]; }
  bucket(name = this.into) {
    let b = this.buckets.get(name);
    if (!b) this.buckets.set(name, (b = { p: [], n: [], c: [], uv: [], i: [] }));
    return b;
  }
  /** everything inside goes to its own mesh (a prop that can shake, a textured sign) */
  to(name, f) {
    const old = this.into;
    this.into = name;
    f();
    this.into = old;
    return this;
  }
  at(x, y, z, f, { ry = 0, rx = 0, rz = 0, s = 1 } = {}) {
    const S = Array.isArray(s) ? s : [s, s, s];
    this.stack.push(this.m.clone().multiply(M4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, "YXZ")), new T.Vector3(...S))));
    f();
    this.stack.pop();
    return this;
  }
  /** raw geometry; color = hex, or (x, y, z, vertex) → hex in local space */
  add(pos, nor, idx, color, uv) {
    const b = this.bucket();
    const base = b.p.length / 3;
    const v = new T.Vector3();
    const nm = new T.Matrix3().getNormalMatrix(this.m);
    const flip = this.m.determinant() < 0;
    for (let i = 0; i < pos.length; i += 3) {
      const c = hex(typeof color === "function" ? color(pos[i], pos[i + 1], pos[i + 2], i / 3) : color);
      v.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(this.m);
      b.p.push(v.x, v.y, v.z);
      v.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix3(nm).normalize();
      b.n.push(v.x, v.y, v.z);
      b.c.push(...c);
      b.uv.push(uv ? uv[(i / 3) * 2] : 0, uv ? uv[(i / 3) * 2 + 1] : 0);
    }
    for (let i = 0; i < idx.length; i += 3) b.i.push(base + idx[i], base + idx[i + (flip ? 2 : 1)], base + idx[i + (flip ? 1 : 2)]);
    return this;
  }
  geo(g, color) {
    const idx = g.index ? [...g.index.array] : Array.from({ length: g.attributes.position.count }, (_, i) => i);
    return this.add([...g.attributes.position.array], [...g.attributes.normal.array], idx, color);
  }
  /** soft-edged box: centre x, z; y = bottom */
  box(x, y, z, w, h, d, color, r = 0.03) {
    const hx = w / 2, hy = h / 2, hz = d / 2;
    r = Math.min(r, hx * 0.9, hy * 0.9, hz * 0.9);
    const p = [], n = [], idx = [];
    const id = (sx, sy, sz, a) => (((sx > 0) * 4 + (sy > 0) * 2 + (sz > 0)) * 3 + a);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let a = 0; a < 3; a++) {
      p.push(x + sx * (hx - (a === 0 ? 0 : r)), y + hy + sy * (hy - (a === 1 ? 0 : r)), z + sz * (hz - (a === 2 ? 0 : r)));
      n.push(a === 0 ? sx : 0, a === 1 ? sy : 0, a === 2 ? sz : 0);
    }
    const V = (i) => new T.Vector3(p[i * 3] - x, p[i * 3 + 1] - y - hy, p[i * 3 + 2] - z);
    const tri = (a, b, c) => {
      const A = V(a), B = V(b), C = V(c);
      const nn = B.clone().sub(A).cross(C.clone().sub(A));
      idx.push(...(nn.dot(A.add(B).add(C)) >= 0 ? [a, b, c] : [a, c, b]));
    };
    const quad = (a, b, c, d) => (tri(a, b, c), tri(b, d, c));
    for (const s of [-1, 1]) {
      quad(id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, -1, 1, 0), id(s, 1, 1, 0));
      quad(id(-1, s, -1, 1), id(1, s, -1, 1), id(-1, s, 1, 1), id(1, s, 1, 1));
      quad(id(-1, -1, s, 2), id(1, -1, s, 2), id(-1, 1, s, 2), id(1, 1, s, 2));
      for (const t of [-1, 1]) {
        quad(id(-1, s, t, 1), id(1, s, t, 1), id(-1, s, t, 2), id(1, s, t, 2));
        quad(id(s, -1, t, 0), id(s, 1, t, 0), id(s, -1, t, 2), id(s, 1, t, 2));
        quad(id(s, t, -1, 0), id(s, t, 1, 0), id(s, t, -1, 1), id(s, t, 1, 1));
        for (const u of [-1, 1]) tri(id(s, t, u, 0), id(s, t, u, 1), id(s, t, u, 2));
      }
    }
    return this.add(p, n, idx, color);
  }
  /** surface f(u, v); u wraps when closed */
  surf(nu, nv, f, color, { closed = true, double = false } = {}) {
    const p = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(closed && i === nu ? 0 : i / nu, j / nv));
    const g = new T.BufferGeometry();
    const e1 = new T.Vector3(), e2 = new T.Vector3();
    const ok = (a, b, c) => {
      e1.set(p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]);
      e2.set(p[c * 3] - p[a * 3], p[c * 3 + 1] - p[a * 3 + 1], p[c * 3 + 2] - p[a * 3 + 2]);
      return e1.cross(e2).lengthSq() > 1e-12;
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + nu + 1;
      if (ok(a, b, a + 1)) idx.push(a, b, a + 1);
      if (ok(a + 1, b, b + 1)) idx.push(a + 1, b, b + 1);
    }
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n = [...g.attributes.normal.array];
    if (closed) for (let j = 0; j <= nv; j++) {
      const a = j * (nu + 1) * 3, b = a + nu * 3;
      const v = new T.Vector3(n[a] + n[b], n[a + 1] + n[b + 1], n[a + 2] + n[b + 2]).normalize();
      [v.x, v.y, v.z].forEach((q, k) => (n[a + k] = n[b + k] = q));
    }
    this.add(p, n, idx, color);
    if (double) this.add(p, n.map((q) => -q), idx.map((_, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]]), color);
    return this;
  }
  /** body of revolution; profile [r, y] from the top down. Repeat a point to get a hard edge. */
  lathe(x, z, profile, color, n = 16) {
    return this.surf(n, profile.length - 1, (u, v) => {
      const [r, y] = profile[Math.round(v * (profile.length - 1))];
      return [x + Math.sin(u * TAU) * r, y, z + Math.cos(u * TAU) * r];
    }, color);
  }
  cyl(x, y, z, r, h, color, n = 14, r2 = r, b = 0.02) {
    b = Math.min(b, r * 0.6, h * 0.4, r2 * 0.6);
    return this.lathe(x, z, [[0, y + h], [r2 - b, y + h], [r2 - b, y + h], [r2, y + h - b], [r2, y + h - b], [r, y + b], [r, y + b], [r - b, y], [r - b, y], [0, y]], color, n);
  }
  /** round tube through points [x, y, z, r?] */
  tube(pts, r, color, n = 7, seg = 4) {
    const c = new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(q[0], q[1], q[2])));
    const nv = (pts.length - 1) * (pts.length > 2 ? seg : 1);
    const f = c.computeFrenetFrames(nv, false);
    const v = new T.Vector3();
    return this.surf(n, nv + 2, (u, w) => {
      const j = Math.round(w * (nv + 2));
      const k = Math.min(nv, Math.max(0, j - 1));
      const t = k / nv;
      const s = t * (pts.length - 1);
      const i = Math.min(pts.length - 2, Math.floor(s));
      const ra = pts[i][3] ?? r, rb = pts[i + 1][3] ?? r;
      const R = j === 0 || j === nv + 2 ? 0 : ra + (rb - ra) * (s - i);
      c.getPointAt(t, v);
      const a = -u * TAU;
      return [0, 1, 2].map((q) => v.getComponent(q) + (f.normals[k].getComponent(q) * Math.cos(a) + f.binormals[k].getComponent(q) * Math.sin(a)) * R);
    }, color);
  }
  /** ellipsoid with a lumpy, leafy or cloudy outline */
  blob(x, y, z, rx, ry, rz, color, { n = 12, lump = 0, f = 3 } = {}) {
    const o = rnd(9);
    return this.surf(n, Math.max(4, Math.round(n * 0.6)), (u, v) => {
      const a = u * TAU, t = v * Math.PI;
      const d = [Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)];
      const k = 1 + lump * Math.sin(f * a + o) * Math.sin(t) * Math.sin(f * t * 1.3 + o * 2);
      return [x + d[0] * rx * k, y + d[1] * ry * k, z + d[2] * rz * k];
    }, color);
  }
  /** flat ground patch in cells of its own colour; vertices stay apart so colours are crisp */
  tiles(x0, z0, x1, z1, y, sx, sz, color) {
    // a floor casts no shadow worth drawing
    if (!this.into.includes("air_")) return this.to("air_floor", () => this.tiles(x0, z0, x1, z1, y, sx, sz, color));
    const nx = Math.round((x1 - x0) / sx), nz = Math.round((z1 - z0) / sz);
    const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = x0 + i * dx, b = z0 + j * dz;
      const c = typeof color === "function" ? color(i, j, a + dx / 2, b + dz / 2) : color;
      if (c === null) continue;
      this.add([a, y, b, a + dx, y, b, a, y, b + dz, a + dx, y, b + dz], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 2, 1, 1, 2, 3], c);
    }
    return this;
  }
  /** rectangle facing +Z showing a cell of the sign atlas; goes to a "…#signs" mesh with uv */
  sign(cell, x, y, z, w, h, o = {}) {
    const [u0, v0, u1, v1] = cell;
    const name = `${this.into}#signs`;
    return this.to(name, () => this.at(x, y, z, () =>
      this.add([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, -w / 2, h / 2, 0, w / 2, h / 2, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 1, 3, 2], 0xffffff, [u0, v1, u1, v1, u0, v0, u1, v0]), o));
  }
  /** a pack piece, its palette texture baked to vertex colour and passed through `paint(hex, y01)` */
  async piece(file, x, y, z, { s = 1, ry = 0, paint = (c) => c } = {}) {
    const doc = await io.read(pack(file));
    const tex = new Map();
    const texel = (t) => {
      if (tex.has(t)) return tex.get(t);
      const out = execFileSync("python3", ["-c", "import sys,io;from PIL import Image;im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB').resize((256,256));sys.stdout.buffer.write(im.tobytes())"], { input: Buffer.from(t.getImage()), maxBuffer: 1 << 24 });
      tex.set(t, out);
      return out;
    };
    const jobs = [];
    let lo = Infinity, hi = -Infinity;
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      const wm = M4().fromArray(node.getWorldMatrix());
      for (const pr of mesh.listPrimitives()) {
        const g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute([...pr.getAttribute("POSITION").getArray()], 3));
        g.setAttribute("normal", new T.Float32BufferAttribute([...pr.getAttribute("NORMAL").getArray()], 3));
        g.applyMatrix4(wm);
        g.computeBoundingBox();
        lo = Math.min(lo, g.boundingBox.min.y);
        hi = Math.max(hi, g.boundingBox.max.y);
        jobs.push({ g, uv: pr.getAttribute("TEXCOORD_0")?.getArray(), t: pr.getMaterial()?.getBaseColorTexture(), idx: [...pr.getIndices().getArray()] });
      }
    }
    this.at(x, y, z, () => {
      for (const { g, uv, t, idx } of jobs) {
        const px = t ? texel(t) : null;
        this.add([...g.attributes.position.array], [...g.attributes.normal.array], idx, (_x, yy, _z, i) => {
          let c = 0xffffff;
          if (px && uv) {
            const U = ((uv[i * 2] % 1) + 1) % 1, W = ((uv[i * 2 + 1] % 1) + 1) % 1;
            const k = (Math.min(255, Math.floor(W * 256)) * 256 + Math.min(255, Math.floor(U * 256))) * 3;
            c = (px[k] << 16) | (px[k + 1] << 8) | px[k + 2];
          }
          return paint(c, (yy - lo) / Math.max(1e-6, hi - lo));
        });
      }
    }, { ry, s });
    return this;
  }
  tris() {
    let n = 0;
    for (const b of this.buckets.values()) n += b.i.length / 3;
    return n;
  }
}

/** paint helper: replace pack colours by hue family → our palette, keeping the piece's light and dark parts */
export const repaint = (map) => (c) => {
  const k = new T.Color(c);
  const o = {};
  k.getHSL(o);
  const h = o.h * 360;
  const fam = o.s < 0.18 ? (o.l > 0.6 ? "white" : "grey") : h < 14 || h > 345 ? "red" : h < 32 ? (o.l < 0.5 ? "wood" : "orange") : h < 65 ? "yellow" : h < 170 ? "green" : h < 260 ? "blue" : "red";
  const t = map[fam];
  if (t === undefined) return c;
  const q = new T.Color(t);
  const p = {};
  q.getHSL(p);
  // keep relative lightness inside the family
  const mid = { white: 0.85, grey: 0.45, red: 0.5, wood: 0.38, orange: 0.55, yellow: 0.6, green: 0.4, blue: 0.6 }[fam];
  return q.setHSL(p.h, p.s, Math.min(0.97, Math.max(0.05, p.l + (o.l - mid) * 0.55))).getHex();
};
export { T, TAU };
