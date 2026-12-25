/** For close-ups: every triangle becomes four, and the new corners are lifted onto the curve the normals describe (Phong tessellation). Edges of hair and cheeks turn round; skinning, mask and picture stay. */
import * as THREE from "three";

const LIFT = 0.7;
/** the first corner in the same place, for every corner */
function welded(pos: ArrayLike<number>): Uint32Array {
  const by = new Map<number, number>(), out = new Uint32Array(pos.length / 3);
  for (let i = 0; i < out.length; i++) {
    // three whole numbers of at most 17 bits in one that is still exact
    const k = ((Math.round(pos[i * 3]! * 2e4) + 65536) * 131072 + Math.round(pos[i * 3 + 1]! * 2e4) + 65536) * 131072 + Math.round(pos[i * 3 + 2]! * 2e4) + 65536, o = by.get(k);
    if (o === undefined) by.set(k, i);
    out[i] = o ?? i;
  }
  return out;
}
/** Marks what hangs round both legs (skirts, long tunics, robes, capes) with the way out from the body; everything else gets zero. What hangs behind only (a cape) is 0.6 long. Rig units. */
export function drapes(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute("position").array, idx = g.index!.array, K = welded(p), n = K.length, up = Uint32Array.from(K), out = new Float32Array(n * 3);
  const root = (a: number) => { while (up[a] !== a) a = up[a] = up[up[a]!]!; return a; };
  for (let i = 0; i < idx.length; i += 3) for (const k of [1, 2]) up[root(up[idx[i + k]!]!)] = root(up[idx[i]!]!);
  const box = new Map<number, [number, number, number, number, number]>(); // left, right, low, high, front
  for (let i = 0; i < n; i++) { const r = root(i), b = box.get(r) ?? [9, -9, 9, -9, -9], x = p[i * 3]!, y = p[i * 3 + 1]!; box.set(r, [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], y), Math.max(b[3], y), Math.max(b[4], p[i * 3 + 2]!)]); }
  for (let i = 0; i < n; i++) {
    const [l, r, low, high, front] = box.get(root(i))!, x = p[i * 3]!, z = p[i * 3 + 2]!, d = Math.hypot(x, z);
    if (l < -0.2 && r > 0.2 && low < 0.41 && high - low > 0.12 && p[i * 3 + 1]! < 0.72 && d > 0.05) { const k = front < 0.05 ? 0.6 : 1; out.set([(k * x) / d, 0, (k * z) / d], i * 3); }
  }
  // what is sewn on (zips, sashes, buttons, prints) goes with the cloth, a little in front of it: its way out is 1.5 long
  const cloth: number[] = [], NEAR = 0.05;
  for (let i = 0; i < n; i++) if (K[i] === i && (out[i * 3] || out[i * 3 + 2])) cloth.push(i);
  // cloth by cubes of that size: only the ones around a point can be near it
  const cube = (x: number, y: number, z: number) => ((Math.floor(x / NEAR) + 512) * 1024 + Math.floor(y / NEAR) + 512) * 1024 + Math.floor(z / NEAR) + 512, grid = new Map<number, number[]>();
  for (const c of cloth) { const k = cube(p[c * 3]!, p[c * 3 + 1]!, p[c * 3 + 2]!), l = grid.get(k); if (l) l.push(c); else grid.set(k, [c]); }
  const near = (x: number, y: number, z: number) => {
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) for (const c of grid.get(cube(x + a * NEAR, y + b * NEAR, z + d * NEAR)) ?? []) if (Math.hypot(p[c * 3]! - x, p[c * 3 + 1]! - y, p[c * 3 + 2]! - z) < NEAR) return true;
    return false;
  };
  const loose = new Map<number, boolean>();
  if (cloth.length) for (let i = 0; i < n; i++) {
    const r = root(i), b = box.get(r)!;
    if (out[i * 3] || out[i * 3 + 2] || loose.get(r) === false) continue;
    if (b[2] < 0.2 || b[3] > 1.25 || b[1] - b[0] > 0.7) { loose.set(r, false); continue; }
    if (K[i] !== i) continue;
    loose.set(r, p[i * 3 + 1]! > 0.72 || near(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!));
  }
  for (let i = 0; i < n; i++) {
    const x = p[i * 3]!, z = p[i * 3 + 2]!, d = Math.hypot(x, z);
    if (loose.get(root(i)) && p[i * 3 + 1]! < 0.72 && d > 0.2) out.set([(1.5 * x) / d, 0, (1.5 * z) / d], i * 3);
  }
  g.setAttribute("out3", new THREE.BufferAttribute(out, 3));
  return g;
}
export function refine(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.getAttribute("position").array, nor = g.getAttribute("normal").array, uv = g.getAttribute("uv").array, mask = g.getAttribute("mask").array;
  const si = g.getAttribute("skinIndex").array, sw = g.getAttribute("skinWeight").array, idx = g.index!.array, n = pos.length / 3;
  const P = Array.from(pos), N = Array.from(nor), U = Array.from(uv), M = Array.from(mask), I = Array.from(si), W = Array.from(sw), out: number[] = [];
  // the curve follows one normal per place, whatever sharp edges and seams meet there: no edge opens
  const K = welded(pos), S = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) S[K[i]! * 3 + k]! += nor[i * 3 + k]!;
  const L = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const o = K[i]! * 3, l = Math.hypot(S[o]!, S[o + 1]!, S[o + 2]!) || 1; for (let k = 0; k < 3; k++) L[i * 3 + k] = S[o + k]! / l; }
  const mid = new Map<number, number>();
  const edge = (a: number, b: number): number => {
    const key = a < b ? a * n + b : b * n + a, old = mid.get(key);
    if (old !== undefined) return old;
    const id = P.length / 3;
    mid.set(key, id);
    let da = 0, db = 0;
    const m = [0, 1, 2].map((k) => (P[a * 3 + k]! + P[b * 3 + k]!) / 2);
    for (let k = 0; k < 3; k++) (da += (m[k]! - P[a * 3 + k]!) * L[a * 3 + k]!), (db += (m[k]! - P[b * 3 + k]!) * L[b * 3 + k]!);
    const v = [0, 1, 2].map((k) => N[a * 3 + k]! + N[b * 3 + k]!), l = Math.hypot(...v) || 1;
    // two sides of a sharp fold keep their straight edge
    const same = L[a * 3]! * L[b * 3]! + L[a * 3 + 1]! * L[b * 3 + 1]! + L[a * 3 + 2]! * L[b * 3 + 2]! > 0.2 ? LIFT : 0;
    for (let k = 0; k < 3; k++) P.push(m[k]! - (same * (da * L[a * 3 + k]! + db * L[b * 3 + k]!)) / 2), N.push(v[k]! / l);
    for (let k = 0; k < 2; k++) U.push((U[a * 2 + k]! + U[b * 2 + k]!) / 2);
    for (let k = 0; k < 3; k++) M.push((M[a * 3 + k]! + M[b * 3 + k]!) / 2);
    const w = new Map<number, number>();
    for (const c of [a, b]) for (let k = 0; k < 4; k++) if (W[c * 4 + k]! > 0) w.set(I[c * 4 + k]!, (w.get(I[c * 4 + k]!) ?? 0) + W[c * 4 + k]! / 2);
    const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1;
    for (let k = 0; k < 4; k++) I.push(top[k]?.[0] ?? 0), W.push((top[k]?.[1] ?? 0) / sum);
    return id;
  };
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i]!, idx[i + 1]!, idx[i + 2]!], x = edge(a, b), y = edge(b, c), z = edge(c, a);
    out.push(a, x, z, x, b, y, z, y, c, x, y, z);
  }
  const f = new THREE.BufferGeometry();
  const put = (name: string, v: number[], size: number) => f.setAttribute(name, new THREE.BufferAttribute(new Float32Array(v), size));
  put("position", P, 3), put("normal", N, 3), put("uv", U, 2), put("mask", M, 3), put("skinWeight", W, 4);
  f.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(I), 4));
  f.setIndex(out);
  return f;
}
