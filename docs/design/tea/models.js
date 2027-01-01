// Ly trà sữa, túi, bình, bàn tay: everything is built from code, no model files.
import * as THREE from "./three.module.js";
export { THREE };

export const ING = [
  { n: "Truyền thống", c: "#c68a55" }, { n: "Matcha", c: "#86b04a" }, { n: "Khoai môn", c: "#a98ad0" }, { n: "Socola", c: "#5d3423" },
  { n: "Trân châu", c: "#1d1514" }, { n: "Pudding", c: "#ffc93c" }, { n: "Thạch", c: "#ff7fa0" }, { n: "Dâu tươi", c: "#e5343f" },
  { n: "Phô mai", c: "#ffdf7a" }, { n: "Bánh quy", c: "#33211c" }, { n: "Kem tươi", c: "#ffffff" },
];
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.32, metalness: 0, ...o });
const M = {
  tea: ING.slice(0, 4).map((i) => mat(i.c, { vertexColors: true, roughness: 0.25 })), thin: ING.slice(0, 4).map((i) => mat(i.c, { roughness: 0.1, transparent: true, opacity: 0.46, depthWrite: false })),
  boba: mat("#1b1210", { roughness: 0.12 }), pud: mat("#ffcb45", { roughness: 0.2 }), caramel: mat("#a4551b", { roughness: 0.15 }),
  jelly: ["#ff6f97", "#7bd66a", "#ffa63d"].map((c) => mat(c, { roughness: 0.08, transparent: true, opacity: 0.88 })),
  berry: mat("#e0303c", { roughness: 0.25 }), heart: mat("#ffd9d6"), leaf: mat("#4d9a3a"),
  cheese: mat("#ffdf7a", { roughness: 0.4 }), egg: mat("#f6b437", { roughness: 0.28 }), wedge: mat("#ffb81f", { roughness: 0.3 }), hole: mat("#d98a06"), cookie: mat("#33211c", { roughness: 0.6 }), crumb: mat("#4d352d"), whip: mat("#ffffff", { roughness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }),
  rim: mat("#ffffff", { transparent: true, opacity: 0.75, roughness: 0.15 }), straw: mat("#ef5b6c", { roughness: 0.25 }),
  kraft: mat("#d9a870", { roughness: 0.8 }), kraft2: mat("#c08e57", { roughness: 0.85 }), stick: mat("#ffffff", { roughness: 0.5 }), mark: mat("#e2574c"),
  clear: new THREE.MeshStandardMaterial({ color: "#eaf6ff", transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false }),
  skin: mat("#f2b892", { roughness: 0.55 }), sleeve: mat("#2b2d34", { roughness: 0.7 }),
  steel: mat("#e9ecef", { roughness: 0.22, metalness: 0.35 }), dark: mat("#33353d", { roughness: 0.4 }),
};
export const MATS = M;
export const make = mat;

export const H = 1.25, TOP = 0.8; // height of the cup, how far tea goes
const r = (y) => 0.33 + 0.12 * (y / H);
const G = {};
const once = (k, f) => (G[k] ??= f());
const V = (x, y) => new THREE.Vector2(x, y);
export function rbox(w, h, d, e = 0.06) {
  return once(`b${w},${h},${d},${e}`, () => {
    const s = new THREE.Shape(), x = w / 2 - e, y = h / 2 - e, q = Math.min(e * 1.6, x, y);
    s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.quadraticCurveTo(x, -y, x, -y + q); s.lineTo(x, y - q); s.quadraticCurveTo(x, y, x - q, y); s.lineTo(-x + q, y); s.quadraticCurveTo(-x, y, -x, y - q); s.lineTo(-x, -y + q); s.quadraticCurveTo(-x, -y, -x + q, -y);
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * e), bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelSegments: 4, curveSegments: 5 });
    g.translate(0, 0, -d / 2 + e); return g;
  });
}
export const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
export const ball = (R = 1, a = 20) => once(`s${R},${a}`, () => new THREE.SphereGeometry(R, a, Math.ceil(a * 0.7)));
export const cyl = (a, b, h, n = 28) => once(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
export const tor = (R, t) => once(`t${R},${t}`, () => new THREE.TorusGeometry(R, t, 12, 36).rotateX(Math.PI / 2));

const liquid = (q, inset = 0.02) => once(`l${q},${inset}`, () => {
  const h = Math.max(0.02, (q / 20) * TOP * H), g = new THREE.CylinderGeometry(r(h) - inset, r(0) - inset, h, 36, 6).translate(0, h / 2 + 0.03, 0), p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const k = 0.78 + 0.34 * (p.getY(i) / (TOP * H)); c.push(k, k, k); } // milkier to the top
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); return g;
});
const shell = () => once("shell", () => new THREE.LatheGeometry([V(0, 0), V(r(0) - 0.03, 0), V(r(0), 0.03), V(r(H), H), V(r(H) + 0.02, H + 0.01)], 40));
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

// inside the wall (r - 0.03) and in front of an opaque core, seen through a thin layer of tea
function topping(i) {
  const g = new THREE.Group(), R = rnd(7 + i);
  if (i === 0) for (const [n, y, o] of [[10, 0.11, 0], [10, 0.215, 0.31], [11, 0.32, 0.05], [8, 0.42, 0.3]]) for (let k = 0; k < n; k++) { const a = o + (k / n) * 6.283 + R() * 0.1, d = r(y) - 0.1; g.add(mesh(ball(0.066, 14), M.boba, Math.cos(a) * d, y + R() * 0.025, Math.sin(a) * d)); }
  if (i === 1) for (let k = 0; k < 10; k++) { const a = k * 1.2566 + (k > 4 ? 0.63 : 0), y = k > 4 ? 0.36 : 0.15, d = r(y) - 0.115, o = new THREE.Group(); o.add(mesh(rbox(0.21, 0.17, 0.11, 0.03), M.pud), mesh(rbox(0.21, 0.055, 0.115, 0.02), M.caramel, 0, 0.075, 0)); o.position.set(Math.sin(a) * d, y, Math.cos(a) * d); o.rotation.set(0, a, (R() - 0.5) * 0.4); g.add(o); }
  if (i === 2) for (let k = 0; k < 24; k++) { const a = k * 2.4, y = 0.11 + (k / 24) * 0.42, d = r(y) - 0.12, o = mesh(rbox(0.115, 0.115, 0.115, 0.02), M.jelly[k % 3], Math.sin(a) * d, y, Math.cos(a) * d); o.rotation.set(R() * 0.8, a, R() * 3); g.add(o); }
  if (i === 3) for (let k = 0; k < 8; k++) {
    const a = k * 0.785 + (k % 2) * 0.1, y = 0.24 + (k % 2) * 0.33, d = r(y) - 0.085, o = new THREE.Group(), b = mesh(ball(0.13, 18), M.berry), h = mesh(ball(0.07, 12), M.heart, 0, 0.01, 0.022);
    b.scale.set(0.9, 1.15, 0.22); h.scale.set(0.8, 1.15, 0.2); o.add(b, h); o.position.set(Math.sin(a) * d, y, Math.cos(a) * d); o.rotation.set(0, a, Math.PI + (R() - 0.5) * 0.7); g.add(o);
  }
  return g;
}
function cover(i) {
  const g = new THREE.Group(), y = TOP * H, R = r(y) - 0.012;
  if (i === 0) { // cheese: a thick smooth layer that runs down inside the wall
    g.add(mesh(cyl(r(y + 0.17) - 0.012, R, 0.17), M.cheese, 0, y + 0.085, 0)); const t = mesh(ball(1, 30), M.cheese, 0, y + 0.16, 0); t.scale.set(r(H) - 0.05, 0.07, r(H) - 0.05); g.add(t);
    [0.13, 0.06, 0.18, 0.08, 0.15, 0.05, 0.12, 0.17, 0.07].forEach((h, k) => { const a = k * 0.698, d = mesh(once(`d${h}`, () => new THREE.CapsuleGeometry(0.062, h, 5, 10)), M.cheese, Math.sin(a) * (R - 0.045), y - h / 2 + 0.02, Math.cos(a) * (R - 0.045)); g.add(d); });
    // a wedge of cheese on top: the outline is a triangle
    const w = mesh(once("wedge", () => { const s = new THREE.Shape([V(-0.3, 0), V(0.3, 0), V(0.3, 0.34)]); return new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3 }).translate(0, 0, -0.08); }), M.wedge, 0, y + 0.22, 0); g.add(w);
    for (const [a, b, s] of [[0.16, 0.1, 0.055], [0.0, 0.06, 0.035], [0.22, 0.22, 0.035]]) for (const z of [0.1, -0.1]) { const o = mesh(ball(1, 12), M.hole, a, y + 0.22 + b, z); o.scale.set(s, s, 0.012); g.add(o); }
  } else if (i === 1) { // cookie: crumbs on cream and a whole one standing up, a circle
    g.add(mesh(cyl(r(y + 0.16) - 0.012, R, 0.16), M.whip, 0, y + 0.08, 0)); const t = mesh(ball(1, 30), M.whip, 0, y + 0.15, 0), q = rnd(5); t.scale.set(r(H) - 0.05, 0.09, r(H) - 0.05); g.add(t);
    for (let k = 0; k < 26; k++) { const a = k * 2.4, d = 0.07 * Math.sqrt(k), o = mesh(rbox(0.07, 0.05, 0.06, 0.012), M.cookie, Math.sin(a) * d, y + 0.235 - d * d * 0.45, Math.cos(a) * d); o.rotation.set(q() * 3, q() * 3, 0); g.add(o); }
    const c = new THREE.Group(); for (const z of [-0.055, 0.055]) { const o = mesh(cyl(0.27, 0.27, 0.06, 32), M.cookie, 0, 0, z); o.rotation.x = Math.PI / 2; c.add(o); } const f = mesh(cyl(0.245, 0.245, 0.06, 32), M.whip); f.rotation.x = Math.PI / 2; c.add(f); for (let k = 0; k < 8; k++) c.add(mesh(ball(0.025, 8), M.crumb, Math.cos(k * 0.785) * 0.17, Math.sin(k * 0.785) * 0.17, 0.085)); c.position.set(0, y + 0.42, 0.02); g.add(c);
  } else { // whipped cream: a swirl
    const pts = []; for (let k = 0; k <= 90; k++) { const t = k / 90, d = 0.27 * (1 - t) ** 0.8; pts.push(new THREE.Vector3(Math.cos(t * 20) * d, y + 0.1 + t * 0.5, Math.sin(t * 20) * d)); }
    g.add(mesh(once("whip", () => { const c = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 110, 0.125, 10), p = c.attributes.position, n = 11; for (let s = 0; s <= 110; s++) { const k = 1 - 0.75 * (s / 110) ** 1.6, q = pts[Math.round((s / 110) * 90)]; for (let j = 0; j < n; j++) { const a = s * n + j; p.setXYZ(a, q.x + (p.getX(a) - q.x) * k, q.y + (p.getY(a) - q.y) * k, q.z + (p.getZ(a) - q.z) * k); } } c.computeVertexNormals(); return c; }), M.whip), mesh(cyl(R + 0.008, R, 0.12), M.whip, 0, y + 0.05, 0), mesh(ball(0.07, 14), M.berry, 0, y + 0.68, 0));
  }
  return g;
}
/** A cup that can be half made. look: {tea, level 0..1, top, cov, covL 0..1, done} */
export function makeCup() {
  const g = new THREE.Group(), liq = mesh(liquid(0, 0.17), M.tea[0]), thin = mesh(liquid(0), M.thin[0]), sh = mesh(shell(), M.glass), rim = mesh(tor(r(H), 0.022), M.rim, 0, H, 0), straw = mesh(cyl(0.05, 0.05, 1.5, 14), M.straw, 0.13, 1.02, -0.06);
  const tops = {}, covs = {}; let key = ""; straw.rotation.z = -0.13; sh.renderOrder = 3; rim.renderOrder = 4;
  thin.renderOrder = 1; g.add(liq, thin, sh, rim, straw);
  const pick = (box, f, i) => { if (i != null && !box[i]) g.add((box[i] = f(i))); for (const k in box) box[k].visible = +k === i; };
  g.look = (c) => {
    const q = Math.round((c.level ?? 0) * 20), v = Math.round((c.covL ?? 0) * 12), k = [c.tea, q, c.top, c.cov, v, c.done].join();
    if (k === key) return; key = k;
    liq.visible = q > 0 && c.tea != null; thin.visible = liq.visible; if (liq.visible) { liq.geometry = liquid(q, 0.17); liq.material = M.tea[c.tea]; thin.geometry = liquid(q); thin.material = M.thin[c.tea]; }
    pick(tops, topping, c.top ?? null); pick(covs, cover, v ? c.cov : null);
    if (v) { const s = v / 12, o = covs[c.cov]; o.scale.set(0.5 + s / 2, s, 0.5 + s / 2); o.position.y = TOP * H * (1 - s); }
    straw.visible = !!c.done;
  };
  g.look({}); return g;
}
export function makeBag() {
  const g = new THREE.Group(), paper = new THREE.Group(), clear = new THREE.Group(), cup = makeCup();
  const fold = mesh(rbox(1, 0.2, 0.52, 0.04), M.kraft2, 0, 1.42, 0), grip = mesh(once("grip", () => new THREE.TorusGeometry(0.2, 0.035, 10, 24, Math.PI)), M.kraft2, 0, 1.5, 0);
  paper.add(mesh(rbox(1.04, 1.42, 0.7, 0.05), M.kraft, 0, 0.71, 0), fold, grip, mesh(cyl(0.27, 0.27, 0.02), M.stick, 0, 0.72, 0.355), mesh(cyl(0.2, 0.2, 0.02), M.mark, 0, 0.72, 0.362));
  paper.children[3].rotation.x = paper.children[4].rotation.x = Math.PI / 2;
  const w = mesh(rbox(1.1, 1.75, 0.95, 0.06), M.clear, 0, 0.87, 0); w.renderOrder = 6; cup.position.y = 0.03; clear.add(cup, w, mesh(rbox(1.12, 0.1, 0.97, 0.03), M.mark, 0, 1.72, 0), grip.clone()); clear.children[3].position.y = 1.77;
  g.add(paper, clear); g.look = (c, see) => { paper.visible = !see; clear.visible = see; if (see) cup.look(c); }; return g;
}
/** What lies in a tank or bowl */
export function pile(i) {
  const g = new THREE.Group(), R = rnd(31 + i);
  if (i < 4) { const d = mesh(ball(0.2), mat(ING[i].c, { roughness: 0.15 })); d.scale.set(1, 1.15, 1); g.add(d, mesh(once("cone", () => new THREE.ConeGeometry(0.165, 0.3, 24)), d.material, 0, 0.28, 0)); }
  else if (i < 8) for (let k = 0; k < 9; k++) {
    const a = k * 2.4, d = k ? 0.05 + 0.062 * Math.sqrt(k) : 0, y = 0.12 - d * 0.6; let o;
    if (i === 4) o = mesh(ball(0.085, 16), M.boba); else if (i === 5) { o = new THREE.Group(); o.add(mesh(rbox(0.2, 0.13, 0.2, 0.03), M.pud), mesh(rbox(0.2, 0.05, 0.2, 0.02), M.caramel, 0, 0.07, 0)); }
    else if (i === 6) o = mesh(rbox(0.14, 0.14, 0.14, 0.025), M.jelly[k % 3]); else { o = new THREE.Group(); const b = mesh(ball(0.1, 16), M.berry), l = mesh(ball(0.05, 10), M.leaf, 0, 0.1, 0); b.scale.set(0.95, 1.15, 0.95); l.scale.set(1.2, 0.35, 1.2); o.add(b, l); }
    o.position.set(Math.cos(a) * d, y + R() * 0.03, Math.sin(a) * d); if (i === 6 || i === 7) o.rotation.set(R(), R() * 3, R() - 0.5); g.add(o);
  } else { const o = cover(i - 8); o.position.y = -TOP * H - 0.12; g.add(o); }
  return g;
}
export function makeHand(flip = 1) {
  const g = new THREE.Group(), p = mesh(ball(0.24), M.skin), t = mesh(ball(0.1), M.skin, -0.2 * flip, 0.06, 0.06), s = mesh(cyl(0.2, 0.27, 1.3, 20), M.sleeve, 0.12 * flip, -0.86, 0);
  p.scale.set(1, 1.1, 0.8); t.scale.set(0.9, 1.5, 0.9); t.rotation.z = 0.5 * flip; s.rotation.z = 0.14 * flip; g.add(p, t, s, mesh(tor(0.205, 0.035), M.steel, 0.035 * flip, -0.24, 0)); return g;
}
export function light(scene, rend) {
  const env = new THREE.Scene(); env.background = new THREE.Color("#8f8580");
  const panel = (x, y, z, w, h, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); m.material.color.multiplyScalar(3.2); env.add(m); };
  panel(-4, 5, 4, 5, 3, "#ffffff"); panel(5, 2, 3, 2, 5, "#fff1e2"); panel(0, 6, -3, 7, 2, "#ffffff");
  const pm = new THREE.PMREMGenerator(rend); scene.environment = pm.fromScene(env, 0.03).texture; scene.environmentIntensity = 0.55; pm.dispose();
  const sun = new THREE.DirectionalLight("#fff3e4", 2.1), hemi = new THREE.HemisphereLight("#ffffff", "#c98a80", 0.9); sun.position.set(-2.5, 5, 5); scene.add(sun, hemi); return { sun, hemi };
}
/** Little pictures for orders and labels, drawn once from the same models */
let studio; const pics = new Map();
export function pic(kind, d) {
  const k = kind + (kind === "cup" ? [d.tea, d.top, d.cov] : d); if (pics.has(k)) return pics.get(k);
  if (!studio) { const re = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); re.setPixelRatio(1); re.setSize(180, 210); re.toneMapping = THREE.NeutralToneMapping; const sc = new THREE.Scene(), ca = new THREE.PerspectiveCamera(24, 144 / 168, 0.1, 30); light(sc, re); studio = { re, sc, ca }; }
  const { re, sc, ca } = studio; let o;
  if (kind === "cup") { o = makeCup(); o.look({ ...d, level: 1, covL: 1, done: false }); ca.position.set(0, 1.2, 4.35); ca.lookAt(0, 0.84, 0); } else { o = pile(d); ca.position.set(0, 0.75, 1.9); ca.lookAt(0, d < 4 ? 0.1 : d > 7 ? 0.16 : 0.07, 0); if (d > 7) ca.position.multiplyScalar(1.45); }
  sc.add(o); re.render(sc, ca); sc.remove(o); const u = re.domElement.toDataURL("image/png"); pics.set(k, u); return u;
}
