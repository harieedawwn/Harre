/** The squads and poses of the trees (three/photos.ts), measured and drawn. Driven by tools/3d/photos.mjs. */
import * as THREE from "three";
import { AvatarFactory } from "../avatars";
import { PRIDE } from "../habits";
import { lens, photo, SQUADS, strike, type Place } from "../photos";

const f = await AvatarFactory.load(), d = (n: number) => n.toString(36), V = new THREE.Vector3();
/** everything anybody can wear, one thing at a time */
const WEAR = [...Array.from({ length: 36 }, (_, i) => `0${i % 5}00${d(i)}000`), ...Array.from({ length: 19 }, (_, i) => `1${i % 5}a00${d(i + 1)}00`), ...Array.from({ length: 20 }, (_, i) => `1${i % 5}${d(i)}00000`), ...Array.from({ length: 9 }, (_, i) => `02000${0}${d(i + 1)}0`), ...Array.from({ length: 11 }, (_, i) => `0200000${d(i + 1)}`)];
/** its surface, a point every 2 cm */
const points = (m: THREE.SkinnedMesh) => {
  const n = m.geometry.getAttribute("position").count, v = new Float32Array(n * 3), I = m.geometry.index!.array, out: number[] = []; m.skeleton.update(); for (let i = 0; i < n; i++) m.getVertexPosition(i, V).applyMatrix4(m.matrixWorld).toArray(v, i * 3);
  const far = (a: number, b: number) => Math.hypot(v[a]! - v[b]!, v[a + 1]! - v[b + 1]!, v[a + 2]! - v[b + 2]!);
  for (let t = 0; t < I.length; t += 3) { const a = I[t]! * 3, b = I[t + 1]! * 3, c = I[t + 2]! * 3, k = Math.max(1, Math.ceil(Math.max(far(a, b), far(b, c), far(c, a)) / 0.02)); for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) for (let q = 0; q < 3; q++) out.push(v[a + q]! + ((v[b + q]! - v[a + q]!) * i + (v[c + q]! - v[a + q]!) * j) / k); }
  return Float32Array.from(out);
};
interface Body { code: string; at: Float32Array; face: Float32Array }
const made = new Map<string, Body[]>();
/** everybody in this pose, at the origin */
const bodies = (clip: string) => {
  let l = made.get(clip); if (l) return l;
  l = WEAR.map((code) => { const a = f.spawn(code, "", { id: code }); strike(a, { x: 0, y: 0, z: 0, h: 0, clip, face: "smile" }); const b = { code, at: points(a.mesh), face: points((a as unknown as { faceMesh: THREE.SkinnedMesh }).faceMesh) }; a.dispose(); return b; });
  made.set(clip, l); return l;
};
const put = (b: Float32Array, q: Place, each: (x: number, y: number, z: number) => void) => { const c = Math.cos(q.h), s = Math.sin(q.h); for (let i = 0; i < b.length; i += 3) each(b[i]! * c + b[i + 2]! * s + q.x, b[i + 1]! + q.y, -b[i]! * s + b[i + 2]! * c + q.z); };
const CELL = 0.03, key = (x: number, y: number, z: number) => (Math.round(x / CELL) + 200) * 1e6 + (Math.round(y / CELL) + 200) * 1e3 + Math.round(z / CELL) + 200;
/** for a squad: what of whom is inside whom, and how much of a face behind is covered by what the one in front wears */
const check = (i: number, squeeze = 1) => {
  const squad = SQUADS[i]!.map((q) => ({ ...q, x: q.x * squeeze })) as unknown as readonly [Place, Place, Place], cam = lens(true), cells = squad.map((q) => { const m = new Map<number, string>(); for (const b of bodies(q.clip)) put(b.at, q, (x, y, z) => { const k = key(x, y, z); if (!m.has(k)) m.set(k, b.code); }); return m; }), inside: string[] = [];
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) { let n = 0; const who = new Set<string>(); for (const [k, c] of cells[a]!) { const e = cells[b]!.get(k); if (e) { n++; who.add(`${c}/${e}`); } } if (n) inside.push(`${a}-${b}: ${n} cells, ${[...who].slice(0, 4).join(" ")}`); }
  const G = 96, covered: string[] = [], edge = { x: 0, top: -1, face: 0 };
  const cell = (x: number, y: number, z: number): [number, number] => { V.set(x, y, z).project(cam); return [Math.floor((V.x + 1) * G / 2), Math.floor((V.y + 1) * G / 2)]; };
  squad.forEach((q) => { for (const b of bodies(q.clip)) put(b.at, q, (x, y, z) => { V.set(x, y, z).project(cam); if (V.y > -0.2) edge.x = Math.max(edge.x, Math.abs(V.x)); edge.top = Math.max(edge.top, V.y); }); });
  squad.forEach((q) => { for (const b of bodies(q.clip)) put(b.face, q, (x, y, z) => { V.set(x, y, z).project(cam); edge.face = Math.max(edge.face, Math.abs(V.x), Math.abs(V.y)); }); });
  const masks = bodies(squad[0].clip).map((b) => { const m = new Uint8Array(G * G); put(b.at, squad[0], (x, y, z) => { const [u, v] = cell(x, y, z); if (u >= 0 && v >= 0 && u < G && v < G) m[v * G + u] = 1; }); return { code: b.code, m }; });
  let worst = 0;
  for (const k of [1, 2] as const) { const bare = bodies(squad[k].clip).find((b) => b.code[5] === "0" && b.code[6] === "0")!, lo = [G, G], hi = [0, 0]; put(bare.face, squad[k], (x, y, z) => { const c = cell(x, y, z); for (const j of [0, 1]) { lo[j] = Math.min(lo[j]!, c[j]!); hi[j] = Math.max(hi[j]!, c[j]!); } });
    for (const { code, m } of masks) { let n = 0, all = 0; for (let v = lo[1]!; v <= hi[1]!; v++) for (let u = lo[0]!; u <= hi[0]!; u++) { all++; n += m[v * G + u]!; } worst = Math.max(worst, n / all); if (n / all > 0.06) covered.push(`${k} by ${code} ${Math.round((n / all) * 100)}%`); } }
  return { inside, covered: covered.slice(0, 6), worst: Math.round(worst * 100), edge };
};
/** all squads and all lone poses with these people, as the trees get them */
const sheet = async (codes: string[]) => {
  const c = Object.assign(document.createElement("canvas"), { width: 1600, height: 1210 }), g = c.getContext("2d")!; g.fillStyle = "#6b3328"; g.fillRect(0, 0, 1600, 1210);
  const ids = Object.fromEntries(Object.values(PRIDE).map((clip) => { let i = 0; for (;; i++) { const a = f.spawn("00000000", "", { id: `p${i}` }), ok = PRIDE[a.personality] === clip; a.dispose(); if (ok) break; } return [clip, `p${i}`]; }));
  const t = performance.now();
  for (let i = 0; i < 8; i++) g.drawImage(await photo({ key: `s${i}`, pick: i, people: [0, 1, 2].map((k) => ({ id: `q${i}${k}`, code: codes[(i * 3 + k) % codes.length]! })) }), (i % 4) * 400 + 4, Math.floor(i / 4) * 400 + 4, 392, 392);
  let n = 0; for (const id of Object.values(ids)) { g.drawImage(await photo({ key: `l${n}`, pick: n, people: [{ id, code: codes[n * 2 + 1]! }] }), n * 200 + 2, 804, 196, 196); n++; }
  n = 0; for (const k of [0, 3]) { g.drawImage(await photo({ key: `d${k}`, pick: k, people: [0, 1].map((j) => ({ id: `w${k}${j}`, code: codes[20 + k + j]! })) }), 1400, 804 + n++ * 200, 196, 196); }
  // small, as with eight teams
  for (let i = 0; i < 8; i++) g.drawImage(await photo({ key: `s${i}`, pick: i, people: [] }), i * 120 + 4, 1050, 112, 112);
  return { url: c.toDataURL("image/png"), ms: performance.now() - t };
};
Object.assign(window, { check, sheet, squads: SQUADS.length, ready: true });
