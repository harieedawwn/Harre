/**
 * A room of the shop on the phone: eye, loop, fingers, the hand, cups that go where they are wanted, smoke and contact shadows.
 * The three rooms (kho, pha, giao) are built on it. Nothing here decides anything: `Desk` does.
 */
import * as THREE from "three";
import type { TeaCup } from "@harre/core";
import type { AvatarFactory } from "../../three/avatars";
import { BagGeometry, film } from "../../three/tea/bag";
import { Cup, WHOLE, type CupLook } from "../../three/tea/cup";
import type { Kit } from "../../three/tea/kit";
import { hour, LIGHT, mitten, paint, solid } from "../../three/tea/look";
import { DIST, SEATS_X, TALL_VIEW, TAP, TAPS, WIDE_VIEW } from "../../three/tea/place";
import { SKIN_CSS } from "../../ui/look";
import type { Desk, Fx } from "./desk";

export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (k: number) => { const q = clamp(k); return q * q * (3 - 2 * q); };
/** how much of the height the question covers */
export const PANEL = 0.48;

/** a number on a damped spring: starts soft, ends soft, can be sent elsewhere at any moment */
export class Spring {
  v = 0;
  constructor(public x: number, public time = 0.12) {}
  to(goal: number, dt: number, time = this.time) {
    const w = 2 / Math.max(0.01, time), q = w * dt, e = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q), d = this.x - goal, t = (this.v + w * d) * dt;
    this.v = (this.v - w * t) * e;
    return (this.x = goal + (d + t) * e);
  }
  set(x: number) { this.x = x; this.v = 0; return this; }
}
export type P3 = readonly [number, number, number];
/** something that stands or goes somewhere */
export class Thing {
  x: Spring; y: Spring; z: Spring; s: Spring;
  constructor(readonly o: THREE.Object3D, at: P3, scale: number, time = 0.13) { [this.x, this.y, this.z] = at.map((v) => new Spring(v, time)) as [Spring, Spring, Spring]; this.s = new Spring(scale, 0.1); this.put(); }
  go(at: P3, scale: number, dt: number, time?: number) { this.x.to(at[0], dt, time); this.y.to(at[1], dt, time); this.z.to(at[2], dt, time); this.s.to(scale, dt); this.put(); }
  jump(at: P3, scale = this.s.x) { this.x.set(at[0]); this.y.set(at[1]); this.z.set(at[2]); this.s.set(scale); this.put(); }
  put() { this.o.position.set(this.x.x, this.y.x, this.z.x); this.o.scale.setScalar(Math.max(0.001, this.s.x)); }
  far(at: P3) { return Math.hypot(this.x.x - at[0], this.y.x - at[1], this.z.x - at[2]); }
}

const dummy = new THREE.Object3D();
// ---------- the hand
/** curl, thumb, turn (x y z), and the point of the hand that lies on the thing. The arm is as long as an arm: it comes in from the side of the picture and towards the eye */
const POSES = {
  rest: { curl: 0.3, thumb: 0.35, turn: [-0.35, 0.2, 0.2], on: [0, 0.3, 0] },
  press: { curl: 0.22, thumb: 0.55, turn: [-0.8, 0, 0.8], on: [0.01, 0.4, -0.03] },
  hold: { curl: 0.34, thumb: 0.3, turn: [-1, 1.05, -0.1], on: [0, 0.14, -0.1] },
  grip: { curl: 1, thumb: 0.9, turn: [-0.6, 0.1, 0.6], on: [0, 0.13, -0.05] },
  carry: { curl: 0.06, thumb: 0, turn: [1, Math.PI, -0.6], on: [0, 0.12, -0.13] },
} satisfies Record<string, { curl: number; thumb: number; turn: P3; on: P3 }>;
/** the sleeve ends this far below the hand's middle (room.mjs) */
const ARM = 3.85, HAND = 0.86, OFF = Object.fromEntries(Object.entries(POSES).map(([k, p]) => [k, new THREE.Vector3(...p.on).multiplyScalar(-HAND).applyEuler(new THREE.Euler(p.turn[0], p.turn[1], p.turn[2], "YXZ"))])) as Record<keyof typeof POSES, THREE.Vector3>;
export type Pose = keyof typeof POSES;
/** the sleeve is the outfit's (order of art-kit.md) */
const SLEEVES = "f4f4f2 f4f4f2 2f6fb5 7d8794 9a2f3a 5b84b8 f6f4ee b3242c e8b7c4 5d4a42 6b4a34 d77fa1 c9a26a 4a7fb0 e7c53a 2f9a4a cf2a2a 34495e f0b7c8 42578f b02a30 e9dcc2 8a5a34 3e5f45 2fa3a0 fafafa fafafa f2f2f2 3a67b8 a88a5c 26262c d9a25a c99a70 6bb36a f0f0f0 9c2634".split(" ");
class Hand {
  readonly mesh: THREE.Mesh;
  private m: ReturnType<typeof mitten>;
  readonly at = [new Spring(0.9), new Spring(-4), new Spring(1.6)] as const;
  private turn = [new Spring(0, 0.1), new Spring(0, 0.1), new Spring(0, 0.1)] as const;
  private curl = new Spring(0.3, 0.07);
  private thumb = new Spring(0.3, 0.07);
  /** side: 1 = the right hand, −1 = the left: the same one in a mirror */
  constructor(kit: Kit, avatar: string, readonly side: 1 | -1) {
    const n = (i: number) => parseInt(avatar[i] ?? "0", 36) || 0;
    this.m = mitten(SKIN_CSS[n(1) % SKIN_CSS.length]!, `#${SLEEVES[n(4)] ?? SLEEVES[0]}`);
    this.mesh = new THREE.Mesh(kit.geo.hand, this.m);
    this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false;
  }
  to(pose: Pose, at: P3, dt: number, quick = 0.045) {
    const p = POSES[pose], o = OFF[pose].toArray(); this.at.forEach((s, i) => s.to((i ? at[i]! : at[0] * this.side) + o[i]!, dt, quick)); this.turn.forEach((s, i) => s.to(p.turn[i]!, dt));
    this.m.u.uCurl.value = this.curl.to(p.curl, dt); this.m.u.uThumb.value = this.thumb.to(p.thumb, dt);
    dummy.position.set(this.at[0].x, this.at[1].x, this.at[2].x); dummy.rotation.set(this.turn[0].x, this.turn[1].x, this.turn[2].x, "YXZ"); dummy.scale.setScalar(HAND); dummy.updateMatrix();
    this.mesh.matrix.makeScale(this.side, 1, 1).multiply(dummy.matrix);
  }
  dispose() { this.m.dispose(); }
}

/** a place that takes a finger: a rectangle in the plane z */
export interface Spot { act: string; i: number; x: number; y: number; z: number; w: number; h: number }
export interface Touch { act: string; i: number; from: THREE.Vector2; now: THREE.Vector2; at: number; moved: boolean; data?: unknown; used?: boolean }
/** one movement shown without words: from … to, in this pose */
export interface Lesson { id: string; pose: Pose; from: P3; to: P3; hold?: boolean }
export interface Options {
  lost: () => void;
  /** the picture stays this coarse and is never given up (test, pictures) */
  test?: number | undefined;
  /** a guest in somebody else's picture (the projector's look over a shoulder): their renderer, their people, their clock (`look`), this many px */
  guest?: { re: THREE.WebGLRenderer; people: AvatarFactory; w: number; h: number };
}

const ray = new THREE.Raycaster();
export abstract class World {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(30, 0.5, 3, 30);
  readonly re: THREE.WebGLRenderer;
  /** right and left: each reaches for what lies on its own side */
  readonly hands: readonly [Hand, Hand];
  private busy: Hand | null = null;
  private reach = [new Spring(0, 0.2), new Spring(0, 0.2)] as const;
  protected spots: Spot[] = [];
  protected touch: Touch | null = null;
  protected t = 0;
  /** centre of the picture with and without a question */
  protected look: P3 = [0, 0, 0];
  protected asked: P3 = [0, 0, 0];
  protected idle: P3 = [0.95, 0.1, 1.9];
  private eye = [new Spring(0, 0.16), new Spring(0, 0.16)] as const;
  private shakeUntil = 0;
  private puffs: THREE.InstancedMesh;
  private smokeAt: P3 | null = null;
  private smokeFrom = 0;
  private blobs: THREE.InstancedMesh;
  private blobN = 0;
  private raf = 0;
  private before = 0;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private slow = 0;
  private gone = false;
  private frames: number[] = [];
  protected things = new Map<number, { thing: Thing; cup: Cup | null; bag: boolean; look: string }>();
  private bagGeo: Record<"paper" | "clear", BagGeometry>;
  private filmMat = film();
  private lessons = new Set<string>();
  private lesson: { l: Lesson; t: number } | null = null;
  private lastTouch = 0;
  private offs: (() => void)[] = [];
  /** DOM things that stay on a point of the room */
  readonly pins: { el: HTMLElement; at: P3 }[] = [];

  constructor(readonly box: HTMLElement, readonly kit: Kit, readonly desk: Desk, readonly o: Options) {
    this.re = o.guest?.re ?? new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", stencil: false });
    if (!o.guest) this.re.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
    if (!o.guest) this.re.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (!this.gone) o.lost(); });
    paint(desk.room.h, desk.room.c);
    this.hands = [new Hand(kit, desk.room.avatar, 1), new Hand(kit, desk.room.avatar, -1)];
    this.puffs = new THREE.InstancedMesh(kit.geo.puff, kit.solid, 7); this.puffs.visible = false; this.puffs.frustumCulled = false;
    const q = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.blobs = new THREE.InstancedMesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: "varying vec2 u; void main(){ u = position.xz; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position, 1.); }", fragmentShader: "varying vec2 u; void main(){ float d = 1. - min(1., length(u)); gl_FragColor = vec4(.12, .04, .05, .5*d*d*(3. - 2.*d)); }" }), 24);
    this.blobs.frustumCulled = false; this.blobs.renderOrder = 1;
    this.bagGeo = { paper: new BagGeometry({ shut: 1, fold: 1, seal: 1 }, false), clear: new BagGeometry({ shut: 1, fold: 1, seal: 1 }, true) };
    this.scene.add(this.hands[0].mesh, this.hands[1].mesh, this.puffs, this.blobs);
    this.offs.push(desk.onFx((f, x) => { if (f === "shut" || f === "empty") this.shake(0.16); if (f === "wrong") { this.shake(0.4); } this.fx(f, x); }));
    try { (JSON.parse(localStorage.getItem("harre.tea.seen") ?? "[]") as string[]).forEach((x) => this.lessons.add(x)); } catch { /* private window */ }
  }
  /** compiles and draws once before anybody sees it */
  async open() {
    this.size();
    await this.prepare();
    if (this.gone) return;
    this.step(0.016);
    // whatever can turn up later is drawn once now: a program or a picture that is missing in the middle of the game costs a hundred frames
    const first = new THREE.Group(), cups = [0, 1, 2].map((i) => { const c = new Cup(this.kit, true); c.set(WHOLE({ tea: i, top: i, cov: i })); first.add(c.root); return c; });
    for (const m of [new THREE.Mesh(this.bagGeo.paper, this.kit.solid), new THREE.Mesh(this.bagGeo.clear, [this.filmMat, this.kit.solid]), new THREE.Mesh(this.kit.geo.cover_0, this.kit.solid)]) first.add(m);
    for (const k of Object.keys(this.kit.geo)) if (/^(held|cover|done|whole|body|lid|glass)/.test(k)) first.add(new THREE.Mesh(this.kit.geo[k], this.kit.solid));
    first.traverse((o) => { o.frustumCulled = false; }); first.position.z = -6; this.scene.add(first); this.puffs.visible = true;
    await this.re.compileAsync(this.scene, this.cam);
    if (this.gone) return;
    if (!this.o.guest) this.re.render(this.scene, this.cam);
    first.removeFromParent();
    // three throws a program away with its last material: one cup stays in the cupboard until the end, or every new cup would cost a compile
    cups.slice(1).forEach((c) => c.dispose()); this.offs.push(() => cups[0]!.dispose()); this.puffs.visible = false;
    if (this.o.guest) return;
    this.re.render(this.scene, this.cam);
    this.box.prepend(this.re.domElement);
    const c = this.re.domElement, on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => { c.addEventListener(k, f); this.offs.push(() => c.removeEventListener(k, f)); };
    on("pointerdown", (e) => this.down(e)); on("pointermove", (e) => this.move(e)); on("pointerup", (e) => this.up(e)); on("pointercancel", (e) => this.up(e)); on("contextmenu", (e) => e.preventDefault());
    // no click after a touch: the question that has just come up under the finger would take it for an answer
    const still = (e: Event) => e.preventDefault(); for (const k of ["touchstart", "touchend"]) { c.addEventListener(k, still, { passive: false }); this.offs.push(() => c.removeEventListener(k, still)); }
    const ro = new ResizeObserver(() => this.size()); ro.observe(this.box); this.offs.push(() => ro.disconnect());
    this.before = performance.now();
    this.raf = requestAnimationFrame((n) => this.loop(n));
  }
  /** what has to be here before the door opens */
  protected async prepare(): Promise<void> {}
  dispose() {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.offs.forEach((f) => f());
    for (const t of this.things.values()) t.cup?.dispose();
    this.hands.forEach((h) => h.dispose()); this.filmMat.dispose(); this.bagGeo.paper.dispose(); this.bagGeo.clear.dispose(); this.blobs.geometry.dispose(); (this.blobs.material as THREE.Material).dispose();
    if (!this.o.guest) { this.re.dispose(); this.re.forceContextLoss(); this.re.domElement.remove(); return; }
    // the guest's own matter; shapes and materials of the kit are everybody's
    this.puffs.dispose();
  }
  /** a guest's next picture, drawn by whoever has the clock */
  on(dt: number) { this.desk.tick(dt); this.step(dt); }
  private size() {
    const g = this.o.guest;
    this.w = g ? g.w : this.box.clientWidth; this.h = g ? g.h : this.box.clientHeight;
    if (!this.w || !this.h) return;
    if (this.o.test) this.dpr = this.o.test;
    if (!g) { this.re.setPixelRatio(Math.min(2, devicePixelRatio || 1) * this.dpr); this.re.setSize(this.w, this.h, false); }
    this.cam.aspect = this.w / this.h;
    this.cam.fov = (Math.atan(this.tall / 2 / DIST) * 360) / Math.PI;
    this.cam.updateProjectionMatrix();
    // a new size empties the picture: without this the room blinks each time it gets coarser
    if (this.raf) this.re.render(this.scene, this.cam);
  }
  /** height of the picture at z = 0 */
  get tall() { return Math.max(TALL_VIEW, WIDE_VIEW / (this.w / this.h || 0.5)); }
  /** lower edge of the picture at the depth z */
  bottom(z: number) { const k = (DIST - z) / DIST; return this.cam.position.y - 0.5 * k - (this.tall / 2) * k; }

  // ---------- loop
  private loop(now: number) {
    if (this.gone) return;
    this.raf = requestAnimationFrame((n) => this.loop(n));
    const real = (now - this.before) / 1000; this.before = now;
    if (document.hidden || !this.w) return;
    const a = performance.now(), dt = Math.min(0.05, real);
    this.desk.tick(Math.min(0.25, real));
    this.step(dt);
    this.re.render(this.scene, this.cam);
    const cost = performance.now() - a;
    if (this.frames.length < 4000) this.frames.push(cost);
    // the picture gets coarser before it stutters; 3 s of that and the flat room takes over
    if (real > 0.027 && real < 0.5) this.slow += real; else this.slow = Math.max(0, this.slow - real * 2);
    if (this.o.test) this.slow = 0;
    if (this.slow > 1 && this.dpr > 0.55) { this.dpr = Math.max(0.5, this.dpr * 0.78); this.slow = 0; this.size(); }
    else if (this.slow > 3 && real > 0.05) this.o.lost();
  }
  /** a point of the room something of the page is pinned to */
  spotOf(what: "seat" | "digit", k: number): P3 { return what === "seat" ? [SEATS_X[k]!, 2.62, -1] : [TAPS[k]! + 0.17, TAP.tank + 0.13, TAP.r]; }
  /** where a finger has to go for it: pixels of the page (for the test) */
  where(act: string, i: number): { x: number; y: number } | null { const s = this.spots.find((q) => q.act === act && q.i === i); if (!s) return null; const v = new THREE.Vector3(s.x, s.y, s.z).project(this.cam), b = this.re.domElement.getBoundingClientRect(); return { x: b.left + ((v.x + 1) / 2) * b.width, y: b.top + ((1 - v.y) / 2) * b.height }; }
  /** how far inside the picture the end of the busy sleeve is (≤ 0 = outside, as it should be) */
  sleeve(): number { const h = this.busy; if (!h) return -1; const v = new THREE.Vector3(0.01, -ARM, 0).applyMatrix4(h.mesh.matrix).project(this.cam); return 1 - Math.max(Math.abs(v.x), Math.abs(v.y)); }
  /** numbers for the test */
  stats() { const f = [...this.frames].sort((a, b) => a - b), i = this.re.info; return { frames: f.length, median: f[f.length >> 1] ?? 0, p95: f[Math.floor(f.length * 0.95)] ?? 0, worst: f.at(-1) ?? 0, slow: this.frames.flatMap((v, i) => (v > 20 ? [[i, Math.round(v)]] : [])).slice(0, 8), calls: i.render.calls, tris: i.render.triangles, programs: i.programs?.length ?? 0, dpr: this.dpr }; }
  private step(dt: number) {
    this.t += dt;
    const d = this.desk, k = clamp(d.room.now() / d.room.len), open = !!d.gate, [lx, ly] = open ? this.asked : this.look;
    hour(k);
    LIGHT.uKey.value.set(-0.48 + 0.5 * (k - 0.3), 0.74, 0.62).normalize();
    const lean = calm || open ? 0 : 1, x = this.eye[0].to(lx + lean * Math.sin(this.t * 0.5) * 0.012, dt) + this.reach[0].x, y = this.eye[1].to(ly - (open ? (this.tall * PANEL) / 2 - 0.45 : 0), dt) + this.reach[1].x;
    const jolt = this.t < this.shakeUntil && !calm ? Math.sin(this.t * 70) * 0.03 * clamp((this.shakeUntil - this.t) * 5) : 0;
    this.cam.position.set(x + jolt, y + 0.5, DIST); this.cam.rotation.set(-0.5 / DIST, 0, 0); this.cam.updateMatrixWorld();
    // what the picture shows at z = 0 is centred on y
    this.cam.position.y = y + 0.5; this.blobN = 0;
    this.frame(dt);
    this.guide(dt);
    this.blobs.count = this.blobN; this.blobs.instanceMatrix.needsUpdate = true;
    this.smoke();
    const v = new THREE.Vector3();
    for (const q of this.pins) { v.set(...q.at).project(this.cam); q.el.style.transform = `translate(${((v.x + 1) * this.w) / 2}px,${((1 - v.y) * this.h) / 2}px) translate(-50%,-50%)`; }
  }
  protected abstract frame(dt: number): void;
  protected abstract fx(f: Fx, x?: number): void;
  protected abstract press(t: Touch): void;
  protected drag(_t: Touch): void {}
  protected abstract drop(t: Touch): void;
  protected lessonNow(): Lesson | null { return null; }

  // ---------- fingers
  private point(e: PointerEvent) { const b = this.re.domElement.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); }
  /** where the line through this point of the screen meets the plane z */
  at(p: THREE.Vector2, z: number): P3 { ray.setFromCamera(p, this.cam); const r = ray.ray, k = (z - r.origin.z) / r.direction.z; return [r.origin.x + r.direction.x * k, r.origin.y + r.direction.y * k, z]; }
  private down(e: PointerEvent) {
    if (this.touch || !e.isPrimary || e.button) return;
    this.re.domElement.setPointerCapture(e.pointerId);
    const p = this.point(e), hit = this.spots.map((s) => { const q = this.at(p, s.z), a = Math.abs(q[0] - s.x) / (s.w / 2), b = Math.abs(q[1] - s.y) / (s.h / 2); return { s, d: Math.max(a, b) }; }).filter((x) => x.d <= 1).sort((a, b) => a.d - b.d)[0];
    this.lastTouch = this.t; this.lesson = null;
    if (hit) this.begin(hit.s, p);
  }
  private begin(s: Spot, p: THREE.Vector2) {
    this.touch = { act: s.act, i: s.i, from: p, now: p.clone(), at: this.t, moved: false };
    this.desk.fx("touch");
    this.press(this.touch);
  }
  private move(e: PointerEvent) { const t = this.touch; if (t && e.isPrimary) this.pulled(t, this.point(e)); }
  private pulled(t: Touch, now: THREE.Vector2) { t.now = now; t.moved ||= Math.hypot((t.now.x - t.from.x) * this.w, (t.now.y - t.from.y) * this.h) > 16; this.drag(t); }
  private up(e: PointerEvent) { if (e.isPrimary) this.letGo(); }

  // ---------- the same fingers, moved by nobody's hand (ghost.ts)
  /** no lessons while somebody else plays; the hand is on its way to this before it takes it */
  ghost: { lead: { pose: Pose; at: P3 } | null } | null = null;
  spot(act: string, i: number) { return this.spots.find((s) => s.act === act && s.i === i); }
  take(act: string, i: number): boolean { const s = this.spot(act, i); if (this.touch || !s) return false; this.begin(s, this.seen([s.x, s.y, s.z])); return true; }
  /** what is held goes `k` of the way from where it was taken to this point, a little over the straight line */
  carry(to: P3, k: number) { const t = this.touch; if (!t) return; const q = this.seen(to), e = ease(k); this.pulled(t, new THREE.Vector2(t.from.x + (q.x - t.from.x) * e, t.from.y + (q.y - t.from.y) * e + 0.12 * Math.sin(Math.PI * e) * Math.min(1, Math.abs(q.x - t.from.x)))); }
  letGo() { const t = this.touch; if (!t) return; this.lastTouch = this.t; this.touch = null; this.drop(t); }
  private seen(p: P3) { const v = new THREE.Vector3(...p).project(this.cam); return new THREE.Vector2(v.x, v.y); }

  // ---------- the hand when nobody touches, and the one lesson of every movement
  /** set by frame(): what the hand does now */
  protected hold: { pose: Pose; at: P3; /** how far the thing reaches out to the side of the hand */ out?: number } | null = null;
  learned(id: string) { if (this.ghost || this.lessons.has(id)) return; this.lessons.add(id); try { localStorage.setItem("harre.tea.seen", JSON.stringify([...this.lessons])); } catch { /* private window */ } }
  private guide(dt: number) {
    let doing: { pose: Pose; at: P3; out?: number; quick?: number } | null = this.hold; this.hold = null;
    if (this.ghost) { this.lesson = null; if (!doing && this.ghost.lead) doing = { ...this.ghost.lead, quick: 0.085 }; }
    else if (!doing && !this.touch && !this.desk.gate && this.desk.room.running() && this.t - this.lastTouch > 0.9) {
      if (!this.lesson) { const l = this.lessonNow(); if (l && !this.lessons.has(l.id)) this.lesson = { l, t: 0 }; }
      const q = this.lesson;
      if (q) { q.t += dt; const m = ease((q.t - 0.5) / 0.75), a = q.l.from, b = q.l.to; doing = { pose: q.l.pose, at: [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m + 0.06], quick: 0.11 }; if (q.t > 1.9) { this.learned(q.l.id); this.lesson = null; } }
    } else if (!doing) this.lesson = null;
    // carried far to the other side, a thing goes from hand to hand: no arm reaches across the whole room
    if (!doing) this.busy = null; else if (!this.busy || doing.at[0] * this.busy.side < -0.35) this.busy = this.hands[doing.at[0] < -0.12 ? 1 : 0];
    for (const h of this.hands) if (doing && h === this.busy) h.to(doing.pose, [doing.at[0] + h.side * (doing.out ?? 0), doing.at[1], doing.at[2]], dt, doing.quick); else h.to("rest", [h.side * this.idle[0], this.bottom(this.idle[2]) + this.idle[1], this.idle[2]], dt, 0.12);
    // one leans after what is far: a little up, a little to the side
    const far = doing && !calm && !this.desk.gate; this.reach[0].to(far ? clamp(doing!.at[0] * 0.14, -0.16, 0.16) : 0, dt); this.reach[1].to(far ? clamp((doing!.at[1] + 0.9) * 0.11, 0, 0.2) : 0, dt);
  }

  // ---------- small things
  shake(s: number) { this.shakeUntil = this.t + s; }
  /** coughs for as long as it is called every frame */
  protected cough(at: P3 | null) { if (at && !this.smokeAt) this.smokeFrom = this.t; this.smokeAt = at; }
  private smoke() {
    const a = this.smokeAt; this.puffs.visible = !!a; if (!a) return;
    for (let i = 0; i < 7; i++) { const t = (this.t - this.smokeFrom) * 0.95 - i * 0.13, k = t < 0 ? 0 : t % 1, s = t < 0 ? 0 : Math.sin(Math.min(1, k * 1.02) * Math.PI) ** 0.7 * (0.13 + 0.17 * k); dummy.position.set(a[0] + Math.sin(i * 2.4 + k * 2) * (0.06 + 0.2 * k), a[1] + k * 0.95, a[2] + 0.05 * i); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(Math.max(1e-4, s)); dummy.updateMatrix(); this.puffs.setMatrixAt(i, dummy.matrix); }
    this.puffs.instanceMatrix.needsUpdate = true;
  }
  /** soft dark under something that stands at this height */
  protected shade(x: number, y: number, z: number, r: number) { if (this.blobN >= 24 || r < 0.02) return; dummy.position.set(x, y + 0.006, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(r, 1, r); dummy.updateMatrix(); this.blobs.setMatrixAt(this.blobN++, dummy.matrix); }
  protected mesh(name: string, at: P3 = [0, 0, 0], mat: THREE.Material = this.kit.solid) { const m = new THREE.Mesh(this.kit.geo[name], mat); m.position.set(...at); m.frustumCulled = false; this.scene.add(m); return m; }
  protected tinted() { return solid(); }
  /** a finished cup or a bag of the shop; made when it is first asked for */
  protected thing(c: TeaCup, bag: boolean, from: P3, scale: number) {
    let t = this.things.get(c.id);
    if (t && t.bag !== bag) { t.cup?.dispose(); t.thing.o.removeFromParent(); const at: P3 = [t.thing.x.x, t.thing.y.x, t.thing.z.x]; this.things.delete(c.id); t = undefined; from = at; }
    if (!t) {
      const clear = bag && this.desk.room.clear, cup = bag && !clear ? null : new Cup(this.kit), o = new THREE.Group();
      if (cup) { cup.set(WHOLE(c)); o.add(cup.root); }
      if (bag) { const m = new THREE.Mesh(clear ? this.bagGeo.clear : this.bagGeo.paper, clear ? [this.filmMat, this.kit.solid] : this.kit.solid); m.renderOrder = clear ? 3 : 0; o.add(m); }
      this.scene.add(o);
      this.things.set(c.id, (t = { thing: new Thing(o, from, scale), cup, bag, look: `${c.tea}${c.top}${c.cov}` }));
    }
    return t.thing;
  }
  /** a cup that was finished here gets its number from the room a moment later: it stays the same cup */
  protected adopt(cups: readonly TeaCup[]) {
    const ids = new Set(cups.map((c) => c.id));
    for (const c of cups) if (!this.things.has(c.id)) for (const [id, t] of this.things) if (id < 0 && !ids.has(id) && t.look === `${c.tea}${c.top}${c.cov}`) { this.things.delete(id); this.things.set(c.id, t); break; }
  }
  protected free(id: number) { const t = this.things.get(id); if (t) { t.cup?.dispose(); t.thing.o.removeFromParent(); this.things.delete(id); } }
  protected keep(ids: Set<number>) { for (const [id, t] of this.things) if (!ids.has(id)) { t.cup?.dispose(); t.thing.o.removeFromParent(); this.things.delete(id); } }
  /** a round rod from `y0` down to `y1` in one colour: what runs out of a tap or a bottle */
  protected rod() {
    const g = new THREE.CylinderGeometry(1, 0.86, 1, 10, 1, true), n = g.getAttribute("position").count, m = solid();
    g.setAttribute("aCol", new THREE.BufferAttribute(new Uint8Array(n * 4).fill(255), 4, true));
    g.setAttribute("aMat", new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => [0, 190, 150, 255][i % 4]!), 4, true));
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; this.scene.add(o);
    return { o, m, put: (x: number, y0: number, y1: number, z: number, r: number) => { o.visible = y0 - y1 > 0.01 && r > 0.002; o.position.set(x, (y0 + y1) / 2, z); o.scale.set(r, Math.max(0.001, y0 - y1), r); } };
  }
  protected film() { return this.filmMat; }
}
export type { CupLook };
