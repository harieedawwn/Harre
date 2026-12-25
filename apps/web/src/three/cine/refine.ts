/** For close-ups: every triangle becomes four, and the new corners are lifted onto the curve the normals describe (Phong tessellation). Edges of hair and cheeks turn round; skinning, mask and picture stay. */
import * as THREE from "three";

const LIFT = 0.7;
export function refine(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.getAttribute("position").array, nor = g.getAttribute("normal").array, uv = g.getAttribute("uv").array, mask = g.getAttribute("mask").array;
  const si = g.getAttribute("skinIndex").array, sw = g.getAttribute("skinWeight").array, idx = g.index!.array, n = pos.length / 3;
  const P = Array.from(pos), N = Array.from(nor), U = Array.from(uv), M = Array.from(mask), I = Array.from(si), W = Array.from(sw), out: number[] = [];
  // two corners in one place with one normal give the same middle: seams of the picture stay closed
  const mid = new Map<number, number>();
  const edge = (a: number, b: number): number => {
    const key = a < b ? a * n + b : b * n + a, old = mid.get(key);
    if (old !== undefined) return old;
    const id = P.length / 3;
    mid.set(key, id);
    let da = 0, db = 0;
    const m = [0, 1, 2].map((k) => (P[a * 3 + k]! + P[b * 3 + k]!) / 2);
    for (let k = 0; k < 3; k++) (da += (m[k]! - P[a * 3 + k]!) * N[a * 3 + k]!), (db += (m[k]! - P[b * 3 + k]!) * N[b * 3 + k]!);
    const v = [0, 1, 2].map((k) => N[a * 3 + k]! + N[b * 3 + k]!), l = Math.hypot(...v) || 1;
    // two sides of a sharp fold keep their straight edge
    const same = N[a * 3]! * N[b * 3]! + N[a * 3 + 1]! * N[b * 3 + 1]! + N[a * 3 + 2]! * N[b * 3 + 2]! > 0.2 ? LIFT : 0;
    for (let k = 0; k < 3; k++) P.push(m[k]! - (same * (da * N[a * 3 + k]! + db * N[b * 3 + k]!)) / 2), N.push(v[k]! / l);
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
