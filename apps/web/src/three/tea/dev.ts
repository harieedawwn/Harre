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
re.render(scene, cam);
Object.assign(window, { ready: true, info: re.info.render });
