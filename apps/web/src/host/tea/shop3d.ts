/**
 * The two shops of the projector's stage, built once under the tree: a doll's house out of plain boxes, and in it the very machines of the phone's
 * rooms, cut out of shop.glb where three/tea/place.ts says they stand. One mesh for all that never moves.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { join, type Kit } from "../../three/tea/kit";
import { LIGHT, solid } from "../../three/tea/look";
import { MACHINE, PUMP, TANK, TANKS } from "../../three/tea/place";
import { ING_COLORS } from "../../three/tea/shape";

/** metres of the stage. x runs from the outer side (−) to the street (+) and is mirrored for the shop on the right */
export const MID = 2.42, HALF = 1.94, FLOOR = 0.65, TOP = 1.05, BACK = -1.5, FRONT = 0.32, WORK_Z = -0.62, HEAD = 2.27;
export const STATION = [-1.3, -0.06, 1.3] as const, SEAT = [-1.06, 0, 1.06] as const, SEAT_Z = 1.45;
/** a cup of the kit in this world, the packing machine around it */
export const CUP = 0.19, BAG = 0.172;
const PUMP_S = 0.3, MACH_S = CUP / MACHINE.s, TANK_S = 0.335;
export const PUMP_AT = [STATION[0], TOP, -0.27] as const;
export const pumpHandle = (k: number) => TOP + PUMP_S * (0.56 - 0.26 * k);
export const TOWER = [-0.45, TOP, -0.3] as const, TRAY = [-0.22, 0, 0.22] as const, LINE_Z = 0.13;
export const BELT = [0.5, 0.72, 0.94, 0.5, 0.72, 0.94] as const, MACH = [0.74, TOP + 0.13, -0.2] as const, BAGS = [1.1, 1.31, 1.52, 1.73] as const;
export const GATE_X = 0.365;
/** four columns of tanks, two on each side of whoever works here */
const COL = [-1.78, -1.58, -1.02, -0.82], ROW = [1.66, 1.19, 0.72];
export const tankAt = (i: number) => [COL[i % 4]!, ROW[i >> 2]!, BACK + 0.16] as const;

type P3 = readonly [number, number, number];
type Matter = { kind?: number; gloss?: number; sss?: number };
type Paint = { color: string | P3 } & Matter;
const hue = (l: number, gloss = 0.35, up = 0): Paint => ({ kind: 3, color: [l, up, 0], gloss });
const CREAM: Paint = { color: "#fbf1e6", gloss: 0.5 }, STEEL: Paint = { color: "#cfd5db", gloss: 0.86 }, DARK: Paint = { color: "#3c3a40", gloss: 0.5 };
const hex = (c: string | P3) => (typeof c === "string" ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) : c);
/** a plain geometry in the kit's words; `ao` by place */
export function matter(g: THREE.BufferGeometry, p: Paint, ao: (x: number, y: number, z: number) => number = () => 1): THREE.BufferGeometry {
  const pos = g.getAttribute("position"), n = pos.count, c = hex(p.color), C = new Uint8Array(n * 4), M = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    C.set([c[0]! * 255, c[1]! * 255, c[2]! * 255, 255], i * 4);
    M.set([(p.kind ?? 0) * 16, (p.gloss ?? 0.5) * 255, (p.sss ?? 0) * 255, 255 * ao(pos.getX(i), pos.getY(i), pos.getZ(i))], i * 4);
  }
  g.deleteAttribute("uv");
  if (!g.getIndex()) g.setIndex([...Array(n).keys()]);
  g.setAttribute("aCol", new THREE.BufferAttribute(C, 4, true));
  g.setAttribute("aMat", new THREE.BufferAttribute(M, 4, true));
  return g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, p: Paint, r = 0.02) => matter(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z), p);
/** the triangles of a shape that lie wholly in a box, moved to the origin */
function cut(g: THREE.BufferGeometry, at: P3, lo: P3, hi: P3): THREE.BufferGeometry {
  const P = g.getAttribute("position"), I = g.getIndex()!.array, map = new Map<number, number>(), idx: number[] = [];
  const inside = (i: number) => [P.getX(i), P.getY(i), P.getZ(i)].every((v, k) => v >= at[k]! + lo[k]! && v <= at[k]! + hi[k]!);
  const to = (i: number) => { let n = map.get(i); if (n === undefined) map.set(i, (n = map.size)); return n; };
  for (let i = 0; i < I.length; i += 3) { const t = [I[i]!, I[i + 1]!, I[i + 2]!]; if (t.every(inside)) idx.push(...t.map(to)); }
  const out = new THREE.BufferGeometry(), from = [...map.keys()];
  for (const [name, size] of [["position", 3], ["normal", 3], ["aCol", 4], ["aMat", 4]] as const) {
    const a = g.getAttribute(name), arr = size === 3 ? new Float32Array(from.length * 3) : new Uint8Array(from.length * 4);
    from.forEach((i, n) => { for (let k = 0; k < size; k++) { const v = a.getComponent(i, k); arr[n * size + k] = size === 3 ? v : Math.round(v * 255); } });
    out.setAttribute(name, new THREE.BufferAttribute(arr, size, size === 4));
  }
  out.setIndex(idx);
  return out.translate(-at[0], -at[1], -at[2]);
}
const put = (g: THREE.BufferGeometry, s: number, x: number, y: number, z: number) => g.clone().scale(s, s, s).translate(x, y, z);
const tiles = (w: number, h: number, x: number, y: number, z: number, ao: (x: number, y: number) => number) => matter(new THREE.PlaneGeometry(w, h, 12, 8).translate(x, y, z), { kind: 6, color: [1, 0, 0], gloss: 0.3 }, ao);
const soft = (d: number, over: number) => { const k = Math.min(1, Math.max(0, d / over)); return 0.5 + 0.5 * k * k * (3 - 2 * k); };

export interface House { still: THREE.BufferGeometry; wall: THREE.BufferGeometry; shutter: THREE.BufferGeometry; sign: THREE.BufferGeometry; content: THREE.BufferGeometry; lamp: THREE.BufferGeometry; spout: THREE.BufferGeometry; nozzle: THREE.BufferGeometry }
/** the tiles of the phone's wall, as large as they look there */
export const TILE_S = 0.42;
/** `m` = 1 for the shop on the left, −1 for its mirror image: places are mirrored, things are not */
export function house(kit: Kit, m: 1 | -1): House {
  const X = (x: number) => x * m, b = (w: number, h: number, d: number, x: number, y: number, z: number, p: Paint, r?: number) => box(w, h, d, X(x), y, z, p, r), g: THREE.BufferGeometry[] = [], W = HALF * 2, deep = FRONT - BACK;
  // the house: floor, sides, roof, counter
  g.push(b(W, FLOOR, deep - 0.1, 0, FLOOR / 2, (FRONT + BACK) / 2 - 0.05, hue(0.35)));
  for (const s of [-1, 1]) g.push(b(0.09, HEAD + 0.62, deep, s * (HALF - 0.045), (HEAD + 0.62) / 2, (FRONT + BACK) / 2, hue(0.45)), b(0.13, HEAD, 0.13, s * (HALF - 0.065), HEAD / 2, FRONT, CREAM));
  g.push(b(W + 0.16, 0.08, 0.7, 0, HEAD + 0.655, FRONT - 0.23, hue(0.72, 0.4), 0.03), b(W - 0.1, 0.06, deep - 0.1, 0, HEAD + 0.05, (FRONT + BACK) / 2, { color: "#8d7a72", gloss: 0.1 }));
  g.push(b(W, 0.075, 0.82, 0, TOP - 0.0375, -0.02, CREAM, 0.03), b(W - 0.06, 0.05, 0.06, 0, TOP - 0.1, FRONT + 0.02, hue(0.15)), b(W, 0.14, 0.1, 0, 0.07, FRONT + 0.05, hue(0.12)));
  // a light under the roof, over those who work
  g.push(b(W - 0.7, 0.05, 0.12, 0, HEAD - 0.02, -0.25, { kind: 5, color: "#ffe9bd" }, 0.02));
  // Kho: boards, tanks, pump
  for (const y of ROW) for (const s of [-1.68, -0.92]) g.push(b(0.44, 0.045, 0.3, s, y - 0.023, BACK + 0.17, CREAM, 0.015));
  const r = TANK.r + 0.05, lidded = TANKS.map((p) => cut(kit.geo.room_kho!, p, [-r, -0.005, -r], [r, TANK.h + 0.24, r]));
  TANKS.forEach((_, i) => { const p = tankAt(i); g.push(put(lidded[i]!, TANK_S, X(p[0]), p[1], p[2])); });
  const pump = cut(kit.geo.room_kho!, PUMP, [-0.34, -0.005, -0.34], [0.34, 0.75, 0.34]);
  g.push(put(pump, PUMP_S, X(PUMP_AT[0]), PUMP_AT[1], PUMP_AT[2]));
  // Pha chế: a tower with the tea of this cup, four plates in the colours of the teas
  const [tx, ty, tz] = TOWER;
  g.push(b(0.07, 0.62, 0.07, tx, ty + 0.31, tz - 0.12, STEEL), b(0.28, 0.05, 0.28, tx, ty + 0.36, tz - 0.02, STEEL), b(0.27, 0.05, 0.27, tx, ty + 0.685, tz - 0.01, STEEL), b(0.26, 0.03, 0.26, tx, ty + 0.015, tz, DARK), b(0.07, 0.09, 0.07, tx, ty + 0.31, tz, DARK));
  for (const i of [0, 1, 2, 3]) g.push(b(0.05, 0.05, 0.03, tx - 0.09 + i * 0.06, ty + 0.36, tz + 0.125, { color: ING_COLORS[i]!, gloss: 0.85 }));
  // … the strip the cups go along, the gate in it, Giao's machine on its foot
  g.push(b(1.62, 0.022, 0.22, 0.42, TOP + 0.011, LINE_Z, DARK, 0.01), b(1.62, 0.03, 0.02, 0.42, TOP + 0.015, LINE_Z + 0.12, STEEL, 0.008));
  for (const z of [-0.13, 0.13]) g.push(b(0.05, 0.44, 0.04, GATE_X, TOP + 0.22, LINE_Z + z, hue(0.2, 0.6)));
  g.push(b(0.06, 0.05, 0.32, GATE_X, TOP + 0.45, LINE_Z, hue(0.2, 0.6)), b(0.56, 0.12, 0.4, MACH[0], TOP + 0.06, MACH[2], hue(0.15)));
  const M = MACHINE, mach = cut(kit.geo.room_giao!, [M.x, M.y, M.z], [-M.w / 2 - 0.02, -0.005, -M.d / 2 - 0.02], [M.w / 2 + 0.02, M.h + 0.06, M.d / 2 + 0.05]);
  g.push(put(mach, MACH_S, X(MACH[0]), MACH[1] - 0.01, MACH[2]));
  // the shelf for the bags
  g.push(b(0.86, 0.03, 0.26, 1.415, TOP + 0.012, LINE_Z - 0.01, hue(0.5, 0.5), 0.012));
  // walls of tiles: behind them all, and the front under the counter
  const s = 1 / TILE_S, corner = (x: number, y: number) => soft((HALF - Math.abs(x) * TILE_S) - 0.05, 0.5) * soft(HEAD - y * TILE_S, 0.5) * soft(y * TILE_S - FLOOR, 0.35);
  const wall = join([tiles(W * s, (HEAD - FLOOR) * s, 0, ((HEAD + FLOOR) / 2) * s, (BACK + 0.02) * s, corner), tiles((W - 0.02) * s, (TOP - 0.05) * s, 0, ((TOP - 0.05) / 2) * s, (FRONT - 0.02) * s, (_, y) => soft(y * TILE_S, 0.5) * soft(TOP - y * TILE_S, 0.35))]);
  // the shutter hangs from the top: its height is a scale
  const H = HEAD - TOP, n = 18, rib = new THREE.PlaneGeometry(W - 0.2, H, 1, n * 4).translate(0, -H / 2, 0), p = rib.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.018 * Math.abs(Math.sin((-p.getY(i) / H) * n * Math.PI)));
  rib.computeVertexNormals();
  return {
    still: join(g), wall, shutter: matter(rib, hue(0.66, 0.55)), sign: box(W - 0.02, 0.56, 0.1, 0, 0, 0, hue(0.05, 0.4), 0.05),
    content: matter(new THREE.CylinderGeometry(1, 1, 1, 18).translate(0, 0.5, 0), { color: "#ffffff", gloss: 0.5, sss: 0.5 }),
    lamp: matter(new THREE.SphereGeometry(0.085, 14, 10), { kind: 5, color: "#ffffff" }), spout: matter(new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0), { color: "#ffffff", gloss: 0.7, sss: 0.5 }),
    nozzle: put(kit.geo.nozzle!, 0.3, 0, 0, 0),
  };
}
export { PUMP_S, TANK_S };

/** the kit's matter with a light of its own: a shop goes dark alone */
export class ShopLight {
  readonly solid = solid(); readonly tiles = solid(true);
  private own = { uKeyC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() } };
  constructor() { for (const m of [this.solid, this.tiles]) Object.assign(m.uniforms, this.own); }
  /** 0 = closed and dark, 1 = open */
  set(k: number) {
    const o = this.own;
    o.uKeyC.value.copy(LIGHT.uKeyC.value).multiplyScalar(0.06 + 0.94 * k); o.uSky.value.copy(LIGHT.uSky.value).multiplyScalar(0.2 + 0.8 * k); o.uGround.value.copy(LIGHT.uGround.value).multiplyScalar(0.16 + 0.84 * k); o.uGlow.value.setRGB(1, 1, 1).multiplyScalar(0.12 + 1.4 * k);
  }
  dispose() { this.solid.dispose(); this.tiles.dispose(); }
}

// ---------- the sign ----------
const SW = 1536, SH = 224;
/** what stands on a sign: the letters, the light around them, and which letter comes when */
export function letters(text: string, font: string): THREE.DataTexture {
  const pen = (blur: number) => {
    const c = Object.assign(document.createElement("canvas"), { width: SW, height: SH }), g = c.getContext("2d", { willReadFrequently: true })!;
    let px = 138;
    for (; px > 60; px -= 4) { g.font = `800 ${px}px ${font}`; if (g.measureText(text).width < SW * 0.92) break; }
    g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
    const m = g.measureText(text), x = (SW - m.width) / 2, y = SH / 2 + px * 0.33;
    if (blur) { g.shadowColor = "#fff"; g.shadowBlur = blur; g.shadowOffsetX = SW * 2; g.fillText(text, x - SW * 2, y); } else g.fillText(text, x, y);
    return { a: g.getImageData(0, 0, SW, SH).data, x, g };
  };
  const sharp = pen(0), wide = pen(34), out = new Uint8Array(SW * SH * 4), ends = [...text].map((_, i, l) => sharp.x + sharp.g.measureText(l.slice(0, i + 1).join("")).width), turn = new Uint8Array(SW);
  for (let x = 0, i = 0; x < SW; x++) { while (i < ends.length - 1 && x > ends[i]!) i++; turn[x] = Math.round((i / Math.max(1, ends.length)) * 250); }
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const from = ((SH - 1 - y) * SW + x) * 4, to = (y * SW + x) * 4; out[to] = sharp.a[from + 3]!; out[to + 1] = turn[x]!; out[to + 2] = wide.a[from + 3]!; out[to + 3] = 255; }
  const t = new THREE.DataTexture(out, SW, SH);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/** letters that are dark enamel until their current comes, then tubes of light; `uLit` runs from 0 to 1 over the word */
export const neon = (col: THREE.Color) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { map: { value: null }, uLit: { value: 0 }, uOn: { value: 1 }, uCol: { value: col } },
  vertexShader: "varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }",
  fragmentShader: `varying vec2 q; uniform sampler2D map; uniform float uLit, uOn; uniform vec3 uCol; void main(){ vec4 t = texture2D(map, q); float l = smoothstep(t.g - .002, t.g + .05, uLit*1.06 - .004)*uOn;
    vec3 off = uCol*.3, on = mix(vec3(1.), uCol, .12); vec3 c = mix(off, on, l); float halo = t.b*l*.5; float a = max(t.r, halo); gl_FragColor = vec4(mix(uCol, c, t.r/max(a, .001)), a);
    #include <colorspace_fragment>
  }`,
});
export const SIGN = { w: 3.72, h: (3.72 * SH) / SW };
