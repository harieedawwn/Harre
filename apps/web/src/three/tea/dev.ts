/** Dev page of the tea shop (vite only): ?view=cups&from=0&n=48&cols=12 · ?view=big&r=0,0,0 · window.pic(kind, …) for tools/3d/tea/pics.mjs */
import * as THREE from "three";
import { Cup, WHOLE, type CupLook } from "./cup";
import { loadKit } from "./kit";
import { LIGHT, paint } from "./look";

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const W = innerWidth, HH = innerHeight, re = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
re.setPixelRatio(num("dpr", 1)); re.setSize(W, HH); document.body.append(re.domElement);
paint(num("h", 8), num("c", 0.105));
const scene = new THREE.Scene(), kit = await loadKit();
if (!q.has("clear")) scene.background = LIGHT.uT1.value.clone().multiplyScalar(0.55);
const RECIPES = Array.from({ length: 48 }, (_, i) => ({ cov: i % 3, top: Math.floor(i / 3) % 4, tea: Math.floor(i / 12) }));
const view = q.get("view") ?? "cups", list: CupLook[] = [];
if (view === "cups") for (let i = 0; i < num("n", 48); i++) list.push(WHOLE(RECIPES[num("from", 0) + i]!));
if (view === "big") for (const r of (q.get("r") ?? "0,0,0").split(";")) { const [tea, top, cov] = r.split(",").map(Number) as [number, number, number]; list.push(WHOLE({ tea, top, cov })); }
if (view === "stages") for (const [tea, top, cov] of [[0, 0, 0], [1, 3, 1], [2, 2, 2]] as const) {
  const b = { tea, top: null, cov: null, covered: 0, done: false };
  list.push({ ...b, tea: null, level: 0 }, { ...b, level: 0.2 }, { ...b, level: 0.6 }, { ...b, level: 1 }, { ...b, level: 1, top, sunk: 0.45 }, { ...b, level: 1, top, sunk: 1 }, { ...b, level: 1, top, cov, covered: 0.25 }, { ...b, level: 1, top, cov, covered: 0.6 }, { ...b, level: 1, top, cov, covered: 1 }, WHOLE({ tea, top, cov }));
}
const cols = num("cols", Math.min(list.length, 12)), rows = Math.ceil(list.length / cols), dx = 1.15, dy = 2.05;
const cam = new THREE.PerspectiveCamera(20, W / HH, 0.1, 200);
const hgt = Math.max(rows * dy, (cols * dx) / (W / HH)), dist = hgt / 2 / Math.tan((10 * Math.PI) / 180);
cam.position.set(0, dist * 0.1, dist); cam.lookAt(0, 0, 0);
list.forEach((l, i) => { const c = new Cup(kit, true); c.line.value = l.done || l.cov !== null || l.level > 0.95 ? 0 : 0.84; c.set(l); c.root.position.set(((i % cols) - (cols - 1) / 2) * dx, ((rows - 1) / 2 - Math.floor(i / cols)) * dy - 0.88, 0); c.root.rotation.y = num("turn", 0); scene.add(c.root); });
if (view === "sheet" || view === "stagesheet" || view === "things") {
  // one cell after the other, each seen straight on: W and H of the page are the whole sheet
  const nx = { sheet: 12, stagesheet: 5, things: 11 }[view], ny = { sheet: 4, stagesheet: 5, things: 1 }[view], w = W / nx, h = HH / ny, c = new THREE.PerspectiveCamera(12, w / h, 1, 60), one = new THREE.Scene(), cup = new Cup(kit, true);
  re.setScissorTest(true); re.setClearColor(0, 0);
  const shoot = (i: number, j: number, tall: number, mid: number) => { const d = tall / 2 / Math.tan((6 * Math.PI) / 180); c.position.set(0, mid + d * 0.13, d); c.lookAt(0, mid, 0); re.setViewport(i * w, (ny - 1 - j) * h, w, h); re.setScissor(i * w, (ny - 1 - j) * h, w, h); re.render(one, c); };
  one.add(cup.root);
  const base = { level: 1, sunk: 1, cov: null, covered: 0, done: false };
  if (view === "sheet") RECIPES.forEach((r, i) => { cup.set(WHOLE(r)); shoot(i % 12, Math.floor(i / 12), 1.95, 0.9); });
  else if (view === "stagesheet") for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { if (j === 4 && i) continue; cup.set(j === 4 ? { ...base, tea: null, level: 0, top: null } : { ...base, tea: j, top: i ? i - 1 : null }); shoot(i, j, 1.95, 0.9); }
  else for (let i = 0; i < 11; i++) {
    cup.root.visible = i < 4; if (i < 4) { cup.set({ ...base, tea: i, top: null }); shoot(i, 0, 1.36, 0.6); continue; }
    const m = new THREE.Mesh(kit.geo[i < 8 ? `held_${i - 4}` : `topper_${i - 8}`], kit.solid), b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3()), o = b.getCenter(new THREE.Vector3());
    m.position.copy(o).negate(); const g = new THREE.Group(); g.add(m); g.rotation.x = i < 8 ? 0.35 : 0.1; one.add(g); shoot(i, 0, Math.max(s.x, s.y) * 1.12, 0); one.remove(g);
  }
} else if (view === "layer") {
  // the drink screen's layers, each alone and all seen from the same place: ?of=cup|lid|cover&i= | ?of=in&tea=&top=
  const c = new THREE.PerspectiveCamera(12, W / HH, 1, 60), one = new THREE.Scene(), cup = new Cup(kit, true), of = q.get("of"), m = cup as unknown as Record<"body" | "cover" | "lid" | "glass", THREE.Mesh>, d = 1.95 / 2 / Math.tan((6 * Math.PI) / 180);
  cup.set({ tea: num("tea", 0), level: 1, top: of === "in" ? num("top", 0) : null, sunk: 1, cov: of === "cover" ? num("i", 0) : null, covered: 1, done: false }, of === "lid" ? 1 : 0);
  for (const [k, on] of [["body", of === "in" || of === "cover"], ["cover", of === "cover"], ["lid", of === "lid"], ["glass", of === "cup"]] as const) m[k].visible = on;
  // the cream on the wall is painted by the liquid's shader: seen once on black and once on white tea it can be cut out
  if (of === "cover") (m.body.material as unknown as { u: { uTea: { value: THREE.Color[] } } }).u.uTea.value.forEach((x) => x.set(q.has("white") ? "#fff" : "#000"));
  one.add(cup.root); c.position.set(0, 0.9 + d * 0.13, d); c.lookAt(0, 0.9, 0); re.setClearColor(0, 0); re.render(one, c);
  const at = (x: number, y: number, z = 0) => { const v = new THREE.Vector3(x, y, z).project(c); return [(v.x + 1) / 2, (1 - v.y) / 2].map((n) => +n.toFixed(4)); };
  Object.assign(window, { marks: { floor: at(0, 0.03), tea: at(0, 0.84), rFloor: at(0.321, 0.03)[0], rTea: at(0.4, 0.84)[0], front: at(0, 0.84, 0.4)[1] } });
} else re.render(scene, cam);
Object.assign(window, { ready: true, info: re.info.render });
