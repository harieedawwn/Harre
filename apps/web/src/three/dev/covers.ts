/** Pictures of the modes for the chooser and the home page: the clips, rope, trophy, trees and lanes of the real scenes (host/live), transparent. Driven by tools/3d/covers.mjs. */
import * as THREE from "three";
import { AvatarFactory, type Avatar, type Expression } from "../avatars";
import { lights } from "../look";
import { Paint, Props } from "../../host/live/field";
import { Cup, WHOLE } from "../tea/cup";
import { loadKit } from "../tea/kit";
import { hour, paint as teaPaint } from "../tea/look";

const SS = 2;
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setClearColor(0, 0);
const [f, props] = await Promise.all([AvatarFactory.load(), Props.load()]);
await f.dances();
const tea = new Cup(await loadKit());
teaPaint(28, 0.1); hour(0.1);
const RED = 0xc8434a, BLUE = 0x3f6fc4, AMBER = 0xe9b33e, GREEN = 0x3f9a68, WHITE = 0xffffff, CREAM = 0xfff6e6;

/** a person: code, place, heading in degrees, clip, seconds into it, face; `to` = a point the head turns to, `up` = height in the air */
interface Who { c: string; x: number; z: number; h: number; clip: string; t: number; e: Expression; to?: [number, number, number]; up?: number; lean?: number; seeker?: boolean }
interface Shot { who: Who[]; eye: [number, number, number]; at: [number, number, number]; fov: number; set?: (s: THREE.Scene) => void }

const blob = (() => {
  const c = Object.assign(document.createElement("canvas"), { width: 64, height: 64 }), g = c.getContext("2d")!, q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, "rgba(0,0,0,.42)"); q.addColorStop(0.6, "rgba(0,0,0,.2)"); q.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const prop = (s: THREE.Scene, ...a: Parameters<Props["piece"]>) => { const m = new THREE.Mesh(props.piece(...a), props.material()); s.add(m); return m; };
const paint = (s: THREE.Scene, p: Paint) => { const m = p.mesh(); m.castShadow = false; s.add(m); return m; };

// people who are easy to tell apart, faces free
const A = "01001300", B = "11b14c00", C = "02420600", D = "12d25100", E = "00713800", F = "13c1a100", G = "0120g700", H = "10g08000";
const SHOTS: Record<string, Shot> = {
  // a crowd in the air, hands up
  classic: {
    eye: [0, 1.0, 7.4], at: [0, 0.98, 0], fov: 28,
    // on the four answers
    set: (s) => { const p = new Paint(); for (const [x, z, c] of [[-0.5, -0.1, RED], [0.5, -0.1, BLUE], [-0.5, 1.4, AMBER], [0.5, 1.4, GREEN]] as const) p.rect(x - 0.46, x + 0.46, z - 0.7, z + 0.7, 0, c); paint(s, p); },
    who: [
      { c: A, x: 0.02, z: 1.3, h: 0, clip: "Victory_Jump", t: 0.5, e: "laugh", up: 0.05 },
      { c: B, x: -0.4, z: 0.4, h: 8, clip: "Cheer", t: 0.62, e: "laugh", up: 0.62 },
      { c: G, x: 0.46, z: 0.3, h: -8, clip: "Victory_Jump", t: 0.42, e: "laugh", up: 0.7 },
      { c: E, x: -0.5, z: -0.9, h: 6, clip: "Victory_Jump", t: 0.5, e: "laugh", up: 1.42 },
      { c: D, x: 0.3, z: -0.9, h: -4, clip: "Victory_Jump", t: 0.55, e: "smile", up: 1.56 },
    ],
  },
  // two groups face to face, one in red, one in blue
  team: {
    eye: [0, 3.9, 6.6], at: [0, 0.5, 0], fov: 28.5,
    who: [
      { c: "0100g600", x: -0.42, z: 1.15, h: 52, clip: "Pose_Hero", t: 1.2, e: "determined" },
      { c: "11b1g000", x: -0.5, z: 0.05, h: 54, clip: "Pose_Proud", t: 1.2, e: "smug" },
      { c: "0272g500", x: -0.55, z: -1.15, h: 56, clip: "Pose_Cool", t: 1.2, e: "angry_cute" },
      { c: "1210s000", x: 0.42, z: 1.15, h: -52, clip: "Pose_Cool", t: 1.2, e: "smug" },
      { c: "0051s700", x: 0.5, z: 0.05, h: -54, clip: "Pose_Hero", t: 1.2, e: "determined" },
      { c: "13d3s000", x: 0.55, z: -1.15, h: -56, clip: "Pose_Proud", t: 1.2, e: "smile" },
    ],
  },
  // the rope runs away from us; everybody leans on it
  tug: {
    eye: [3.4, 4.6, 6.4], at: [0.05, 0.4, 0.2], fov: 34,
    who: [
      { c: "0100g500", x: 0, z: 0.62, h: 180, clip: "Pull_Strain", t: 0.4, e: "determined", to: [3, 1.2, 0.6] },
      { c: "11d1g000", x: 0, z: 1.36, h: 180, clip: "Pull_Strain", t: 0.7, e: "angry_cute", to: [3, 1.2, 1.2] },
      { c: "0231s700", x: 0, z: -0.72, h: 0, clip: "Pull_Strain", t: 0.5, e: "worried" },
      { c: "12b0s000", x: 0, z: -1.46, h: 0, clip: "Pull_Strain", t: 0.2, e: "determined" },
    ],
  },
  race: {
    eye: [0.7, 2.7, 7.2], at: [0, 0.55, 0], fov: 26,
    set: (s) => { const p = new Paint(); p.rect(-0.95, 0.95, -5, 3.2, 0, 0xd9795a); for (const x of [-0.95, -0.15, 0.55, 0.95]) p.rect(x - 0.025, x + 0.025, -5, 3.2, 1, CREAM); paint(s, p); },
    who: [
      { c: "0112s500", x: 0.2, z: 1.3, h: 4, clip: "Run_Fast", t: 0.12, e: "laugh", to: [0.6, 1.9, 7] },
      { c: "11b02000", x: -0.5, z: -0.1, h: 4, clip: "Run_Fast", t: 0.3, e: "determined", to: [0.4, 1.9, 7] },
      { c: "0270f000", x: 0.55, z: -1.1, h: 4, clip: "Run_Fast", t: 0.42, e: "worried", to: [1, 1.9, 7] },
      { c: "13c3b000", x: -0.4, z: -2.4, h: 4, clip: "Run_Silly", t: 0.2, e: "cry_happy", to: [0.9, 1.9, 7] },
    ],
  },
  cup: {
    eye: [0, 1.7, 7.2], at: [0, 1.0, 0], fov: 25,
    set: (s) => { prop(s, "trophy", 0, -0.7, 0, 2.05, 0.95); const p = new Paint(); p.box(0, 0, -0.7, 0.9, 0.86, 0.6, 0x4a3f63).box(0, 0.86, -0.7, 1.02, 0.09, 0.7, 0x6a5c88); paint(s, p); },
    who: [
      { c: "0100z300", x: -0.42, z: 0.6, h: 24, clip: "Pose_Cool", t: 1.2, e: "smug", to: [1.4, 0.95, 1.7] },
      { c: "12d0h000", x: 0.42, z: 0.6, h: -24, clip: "Pose_Hero", t: 1.2, e: "determined", to: [-1.4, 0.95, 1.7] },
    ],
  },
  // one cup as big as they are
  tea: {
    eye: [0, 1.7, 7.2], at: [0, 1.0, 0], fov: 25,
    set: (s) => { tea.set({ ...WHOLE({ tea: 2, top: 0, cov: 1 }) }); tea.root.scale.setScalar(1.35); tea.root.position.set(0, 0.04, -0.75); tea.root.rotation.y = 0.5; s.add(tea.root); },
    who: [
      { c: "0112g500", x: -0.43, z: 0.6, h: 22, clip: "Cheer", t: 0.55, e: "laugh" },
      { c: "13b14000", x: 0.43, z: 0.6, h: -22, clip: "Pose_Peace", t: 1.2, e: "smile" },
    ],
  },
  // one peeks out from behind the tree, the seeker looks the other way
  hall: {
    eye: [0, 1.5, 7.4], at: [0, 0.66, 0], fov: 22.5,
    who: [
      { c: "0263c600", x: -0.98, z: 0.55, h: 14, clip: "Dance_egypt", t: 0.55, e: "laugh" },
      { c: "11d3a000", x: 0, z: 0.75, h: 0, clip: "Dance_hippo", t: 1.6, e: "laugh" },
      { c: "0101g700", x: 1, z: 0.55, h: -14, clip: "Dance_twist", t: 0.5, e: "smile" },
      { c: "12f4b000", x: -0.52, z: -0.85, h: 8, clip: "Dance_salsa", t: 0.9, e: "smile" },
      { c: "03418a00", x: 0.52, z: -0.85, h: -8, clip: "Dance_monkey", t: 0.7, e: "wink" },
    ],
  },
  picker: {
    eye: [0.2, 1.3, 7], at: [0.2, 0.86, 0], fov: 16,
    set: (s) => { prop(s, "tree_round", 0.6, -0.3, 0.4, 0.8); prop(s, "bush_big", 1.2, 0.1, 1, 0.42); },
    who: [
      { c: "", seeker: true, x: -0.62, z: 0.55, h: -48, clip: "Idle_Look", t: 0.6, e: "determined", to: [-3, 1, 1.4] },
      { c: "1150b000", x: 0.82, z: -0.72, h: -14, clip: "Idle", t: 0.4, e: "smile", lean: -0.24, to: [-0.6, 0.9, 1.4] },
    ],
  },
  // people are the columns of the chart
  poll: {
    eye: [0.5, 1.9, 7.4], at: [0, 1.08, 0], fov: 18,
    set: (s) => { const p = new Paint(); p.box(-0.86, 0, 0, 0.76, 0.42, 0.7, RED); p.box(0, 0, 0, 0.76, 1, 0.7, BLUE); p.box(0.86, 0, 0, 0.76, 0.2, 0.7, AMBER); paint(s, p); },
    who: [
      { c: "01203500", x: -0.86, z: 0, h: 6, clip: "Wave", t: 0.7, e: "smile", up: 0.42 },
      { c: "11d08000", x: 0, z: 0, h: 0, clip: "Cheer", t: 0.6, e: "laugh", up: 1 },
      { c: "0373c000", x: 0.86, z: 0, h: -10, clip: "Pose_Shy", t: 1.2, e: "worried", up: 0.2 },
    ],
  },
  // notes on a board
  wall: {
    eye: [0.3, 1.35, 7.4], at: [0, 0.84, 0], fov: 14,
    set: (s) => {
      const p = new Paint();
      p.box(0, 0.42, -0.42, 2.3, 1.3, 0.06, CREAM);
      const notes: [number, number, number][] = [[-0.85, 1.42, RED], [-0.42, 1.48, AMBER], [0.02, 1.42, GREEN], [0.46, 1.48, BLUE], [0.88, 1.4, AMBER], [-0.1, 1.08, BLUE], [0.3, 1.06, RED], [-0.88, 1.06, GREEN], [0.9, 1.02, GREEN], [0.02, 0.74, AMBER]];
      for (const [x, y, c] of notes) p.box(x, y - 0.13, -0.37, 0.34, 0.26, 0.04, c);
      paint(s, p);
    },
    who: [
      { c: "13b14000", x: -0.72, z: 0.25, h: 28, clip: "Wave", t: 0.55, e: "smile", to: [1, 1.1, 3] },
      { c: "02410100", x: 0.78, z: 0.3, h: -24, clip: "Pose_Peace", t: 1.2, e: "laugh" },
    ],
  },
  // three circles, a few people in each
  split: {
    eye: [0, 4.4, 7], at: [0, 0.48, 0], fov: 17.5,
    set: (s) => { for (const [x, z, c] of [[-0.82, 0.55, RED], [0.82, 0.55, BLUE], [0, -0.95, AMBER]] as const) { const p = new Paint(); p.post(x, z, 0.72, 0.05, c); paint(s, p); } },
    who: [
      { c: "0100g000", x: -1.08, z: 0.6, h: 18, clip: "Cheer", t: 0.5, e: "laugh" }, { c: "11b1g000", x: -0.52, z: 0.55, h: -14, clip: "Pose_Peace", t: 1.2, e: "smile" },
      { c: "0231s000", x: 0.55, z: 0.6, h: 14, clip: "Wave", t: 0.6, e: "smile" }, { c: "12d0s000", x: 1.1, z: 0.52, h: -18, clip: "Pose_Proud", t: 1.2, e: "smug" },
      { c: "03423000", x: -0.28, z: -0.95, h: 14, clip: "Pose_Cool", t: 1.2, e: "wink" }, { c: "10h03000", x: 0.3, z: -0.95, h: -14, clip: "Cheer", t: 0.6, e: "laugh" },
    ],
  },
};

function cover(id: string, w: number, h: number) {
  const S = SHOTS[id]!, s = new THREE.Scene(), { sun, fill } = lights(6, 0, 0), men: Avatar[] = [];
  sun.castShadow = false;
  s.add(sun, sun.target, fill);
  if (id === "tug") {
    // the piece lies along z from its own origin: centred on the flag, at the height of the hands
    const g = props.piece("rope"), b = new THREE.Box3().setFromBufferAttribute(g.getAttribute("position") as THREE.BufferAttribute), m = new THREE.Mesh(g, props.material());
    m.position.set(0, 0.44 - (b.min.y + b.max.y) / 2, -0.1 - (b.min.z + b.max.z) / 2);
    s.add(m, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.2).translate(0, 0.32, 0.12), new THREE.MeshBasicMaterial({ color: RED })));
  } else S.set?.(s);
  for (const p of S.who) {
    const a = f.spawn(p.c || "00000000", id, { id: `${id}${p.x}`, kind: p.seeker ? "seeker" : "kid" });
    s.add(a.root);
    a.place(p.x, p.z, (p.h * Math.PI) / 180);
    a.stare = true;
    a.play(p.clip, { fade: 0, hold: true });
    a.setExpr(p.e);
    if (p.to) a.lookAt({ x: p.to[0], y: p.to[1], z: p.to[2] });
    for (let i = 0; i < 40; i++) a.update(i < 40 - Math.round(p.t * 30) ? 0 : 1 / 30);
    a.root.position.y = p.up ?? 0;
    if (p.lean) a.root.rotation.z = p.lean;
    if (!p.up) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })); d.position.set(p.x, id === "split" ? 0.06 : 0.045, p.z); s.add(d); }
    men.push(a);
  }
  const cam = new THREE.PerspectiveCamera(S.fov, w / h, 0.1, 60);
  cam.position.set(...S.eye);
  cam.lookAt(...S.at);
  r.setSize(w * SS, h * SS, false);
  r.render(s, cam);
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(r.domElement, 0, 0, w, h);
  // heads in per cent of the picture, for the tool to check that nobody is cut off or hidden
  const heads = men.map((m) => { const q = m.bone("head").getWorldPosition(new THREE.Vector3()); q.y += 0.2; const d = q.distanceTo(cam.position), R = 0.27 / (2 * d * Math.tan((S.fov * Math.PI) / 360)); q.project(cam); return { x: Math.round((q.x + 1) * 50), y: Math.round((1 - q.y) * 50), rx: Math.round((R * 100 * h) / w), ry: Math.round(R * 100), d: +d.toFixed(2) }; });
  men.forEach((m) => m.dispose());
  return { url: c.toDataURL("image/png"), heads };
}
Object.assign(window, { cover, ready: true });
