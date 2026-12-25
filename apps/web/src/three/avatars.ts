/**
 * Avatars: spawn(code, name) → a character that walks, turns, blinks and plays clips by the names in docs/spec/art-kit.md.
 * Bodies come from avatar.glb (wardrobe.ts).
 * Clips: moves.glb holds the ones tuned here (gaits share a step phase and have measured speeds), clips.glb adds the rest.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { Pace } from "./pace";
import { planLeg, sampleLeg, wrapPi, type Leg, type P2 } from "./walk";
import { vinylMaterial, type ToyMaterial } from "./look";
import { SEEKER_CODE, Wardrobe, type Expression } from "./wardrobe";

export type { Expression } from "./wardrobe";
export const PERSONALITIES = ["confident", "shy", "silly", "cool", "sweet", "dramatic", "sleepy"] as const;
export type Personality = (typeof PERSONALITIES)[number];
export type AvatarKind = "kid" | "seeker";

export const makeLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** The site answers unknown paths with index.html, so presence means "starts with glTF", not "200". */
export async function loadIfPresent(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[]; userData: Record<string, unknown> } | null> {
  try {
    const r = await fetch(url);
    if (!r.ok || (r.headers.get("content-type") ?? "").includes("html")) return null;
    const b = await r.arrayBuffer();
    if (new TextDecoder().decode(b.slice(0, 4)) !== "glTF") return null;
    return (await makeLoader().parseAsync(b, "")) as never;
  } catch {
    return null;
  }
}

export const hashOf = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  // final mix: ids that differ in one character must not give neighbouring values
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
};
export const personalityFor = (id: string): Personality => PERSONALITIES[hashOf(`${id}:who`) % PERSONALITIES.length]!;

interface ClipInfo {
  clip: THREE.AnimationClip;
  speed: number;
  loop: boolean;
}
type Gait = "Walk" | "Walk_Bouncy" | "Run" | "Run_Fast" | "Run_Silly";
const GAITS: ReadonlySet<string> = new Set<Gait>(["Walk", "Walk_Bouncy", "Run", "Run_Fast", "Run_Silly"]);
export interface StepEvent {
  avatar: Avatar;
  foot: "l" | "r";
  run: boolean;
}

export class AvatarFactory {
  readonly clips = new Map<string, ClipInfo>();
  /** called on every footfall of a walking avatar */
  onStep: ((e: StepEvent) => void) | null = null;
  private rig: THREE.Object3D;
  private bones: string[];
  private inverses: THREE.Matrix4[];
  /** built bodies by code, the last ones used at the end: the same class stands in every scene of a lesson. `n` = who wears it now */
  private bodies = new Map<string, { geo: THREE.BufferGeometry; n: number }>();
  /** how many bodies are kept without a wearer */
  private keep = 72;
  /** skeletons cloned ahead by `prepare` */
  private rigs: ReturnType<AvatarFactory["cloneRig"]>[] = [];

  private constructor(rig: THREE.Object3D, readonly wardrobe: Wardrobe, sources: THREE.AnimationClip[][]) {
    this.rig = rig;
    const list: THREE.Bone[] = [];
    rig.traverse((n) => {
      if ((n as THREE.Bone).isBone || (n !== rig && n.type === "Object3D")) list.push(n as THREE.Bone);
    });
    list.sort((a, b) => wardrobe.bones.indexOf(a.name) - wardrobe.bones.indexOf(b.name));
    this.bones = list.map((b) => b.name);
    rig.updateMatrixWorld(true);
    this.inverses = list.map((b) => b.matrixWorld.clone().invert());
    for (const clips of sources)
      for (const clip of clips) {
        const x = clip.userData as { speed?: number; loop?: boolean };
        this.clips.set(clip.name, { clip, speed: x.speed ?? 0, loop: x.loop ?? /^(Idle|Walk|Run|Sit|Crouch|Cover|Jump_Air|Dance|Pull_Idle|Pose|Caught)/.test(clip.name) });
      }
  }

  /** One set of files for the whole page: every scene shares it, and gives the graphics card's part back with `release`. */
  private static one: Promise<AvatarFactory> | null = null;
  static load(base = "/3d"): Promise<AvatarFactory> {
    return (AvatarFactory.one ??= AvatarFactory.fetch(base).catch((e: unknown) => {
      AvatarFactory.one = null;
      throw e;
    }));
  }
  private static async fetch(base: string): Promise<AvatarFactory> {
    const [model, clips, moves] = await Promise.all(["avatar", "clips", "moves"].map((n) => loadIfPresent(`${base}/avatar/${n}.glb`)));
    if (!model || !clips || !moves) throw new Error("no avatar files");
    const wardrobe = await Wardrobe.from(model.scene, base);
    return new AvatarFactory(wardrobe.rig, wardrobe, [clips.animations, moves.animations]);
  }
  private danced: Promise<void> | null = null;
  /** The dances of the hall (dances.glb), and what the upper body does on a seat: clapping and a raised hand. */
  dances(base = "/3d"): Promise<void> {
    return (this.danced ??= (async () => {
      const g = await loadIfPresent(`${base}/avatar/dances.glb`);
      for (const clip of g?.animations ?? []) this.clips.set(clip.name, { clip, speed: 0, loop: true });
      const sit = this.clips.get("Sit_Floor")!.clip, arm = (t: THREE.KeyframeTrack, side = "[lr]") => new RegExp(`(upperarm|lowerarm|wrist|hand)\\.?${side}\\.`).test(t.name);
      const put = (name: string, from: string, side: string, still?: number) => {
        const src = this.clips.get(from)!.clip, dur = still === undefined ? src.duration : sit.duration;
        const arms = src.tracks.filter((t) => arm(t, side)).map((t) => {
          if (still === undefined) return t;
          const v = (t as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant().evaluate(still) as ArrayLike<number>;
          return new (t.constructor as new (n: string, t: number[], v: number[]) => THREE.KeyframeTrack)(t.name, [0], Array.from(v));
        });
        const names = new Set(arms.map((t) => t.name));
        this.clips.set(name, { clip: new THREE.AnimationClip(name, dur, [...sit.tracks.filter((t) => !names.has(t.name)), ...arms]), speed: 0, loop: still !== undefined });
      };
      put("Sit_Clap", "Clap", "[lr]");
      put("Sit_Hand", "Wave", "l", 0.9);
    })().catch((e: unknown) => {
      this.danced = null;
      throw e;
    }));
  }
  /** The dressing room on a phone: skeleton, faces and a few clips; garments come one by one with `need`. */
  static async light(base = "/3d"): Promise<AvatarFactory> {
    const [model, clips] = await Promise.all(["base", "clips"].map((n) => loadIfPresent(`${base}/wear/${n}.glb`)));
    if (!model || !clips) throw new Error("no avatar files");
const wardrobe = await Wardrobe.from(model.scene, base);
    const f = new AvatarFactory(wardrobe.rig, wardrobe, [clips.animations]);
    f.keep = 2; // a phone tries on dozens of things
    return f;
  }
  /** fetches what a code wears and is not here yet */
  async need(code: string, base = "/3d") {
    await Promise.all(this.wardrobe.missing(code).map(async (n) => {
      const g = await loadIfPresent(`${base}/wear/${n}.glb`);
      const m = g?.scene.getObjectByProperty("isMesh", true) as THREE.Mesh | undefined;
      if (!m) throw new Error(`no ${n}`);
      m.name = n;
      this.wardrobe.add(m);
    }));
  }
  release() {
    this.onStep = null;
    this.wardrobe.release();
  }

  /** Bodies and skeletons for these people, built a few at a time; `spawn` then only puts them together. */
  async prepare(codes: readonly string[], pace: Pace) {
    const some = codes.slice(0, this.keep);
    for (const c of some) {
      if (this.bodies.has(c)) continue;
      this.giveBack(c, this.takeBody(c));
      await pace.breathe();
    }
    this.rigs.length = Math.min(this.rigs.length, some.length);
    while (this.rigs.length < some.length) {
      this.rigs.push(this.cloneRig());
      await pace.breathe();
    }
  }
  takeBody(code: string): THREE.BufferGeometry {
    const old = this.bodies.get(code), b = old ?? { geo: this.wardrobe.body(code), n: 0 };
    if (!old && this.wardrobe.missing(code).length) return b.geo; // half dressed: not worth keeping
    b.n++;
    this.bodies.delete(code);
    this.bodies.set(code, b);
    let spare = this.bodies.size - this.keep;
    if (spare > 0) for (const [k, x] of this.bodies) if (!x.n && this.bodies.delete(k) && --spare <= 0) break;
    return b.geo;
  }
  /** off the graphics card when nobody wears it; the numbers stay for the next scene */
  giveBack(code: string, geo: THREE.BufferGeometry) {
    const b = this.bodies.get(code);
    if (b?.geo !== geo || --b.n <= 0) geo.dispose();
  }

  /** Bones cloned, geometry built or picked for this code. */
  skeletonOf() {
    return this.rigs.pop() ?? this.cloneRig();
  }
  private cloneRig(): { rig: THREE.Object3D; skeleton: THREE.Skeleton; bone: (n: string) => THREE.Object3D } {
    const rig = this.rig.clone(true);
    const by = new Map<string, THREE.Object3D>();
    rig.traverse((n) => by.set(n.name, n));
    const bone = (n: string) => by.get(n) ?? by.get(n.replace(".", "")) ?? rig;
    return { rig, skeleton: new THREE.Skeleton(this.bones.map((b) => by.get(b) as THREE.Bone), this.inverses), bone };
  }

  /** body geometry and the material that goes with it */
  dress(code: string): { geo: THREE.BufferGeometry; mat: ToyMaterial } {
    const w = this.wardrobe;
    const [skin, hair] = w.colours(code);
    return { geo: this.takeBody(code), mat: vinylMaterial(w.atlas, skin, hair) };
  }

  spawn(code: string, name: string, opt: { kind?: AvatarKind; id?: string; scale?: number } = {}): Avatar {
    const kind = opt.kind ?? "kid";
    return new Avatar(this, kind === "seeker" ? SEEKER_CODE : code, name, kind, opt.id ?? name, opt.scale ?? 1);
  }
}

interface Layer {
  action: THREE.AnimationAction;
  w: number;
  target: number;
  rate: number;
}
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const va = new THREE.Vector3();

/** What drives a body from outside (the seeker's plan): place, heading, speed, distance walked, turning rate. */
export interface Drive {
  x: number;
  z: number;
  h: number;
  v: number;
  dist: number;
  w: number;
}

export class Avatar {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  /** the sculpted face; an expression is a geometry */
  private faceMesh: THREE.SkinnedMesh;
  readonly personality: Personality;
  /** heading, radians: 0 faces +Z */
  h = 0;
  v = 0;
  /** hall: the hand is up (which clip a seat plays) */
  raised = false;
  /** the pose is worked out every so many frames (weak machines, small figures); walking itself stays smooth */
  every = 1;
  private skipped = Math.floor(Math.random() * 6);
  private owed = 0;
  /** seconds on a common clock: who dances the same nearby keeps step. null = own time */
  beat: number | null = null;
  private kept: THREE.AnimationAction | null = null;
  /** no blinking: a close-up of the eyes */
  stare = false;
  onGround: (x: number, z: number) => number = () => 0;
  private rig: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private layers = new Map<string, Layer>();
  private current = "";
  private base = "Idle";
  private busyUntil = 0;
  private after: (() => void) | null = null;
  private gait: Gait | null = null;
  private phase = 0;
  private vGait = 0;
  private lastDist = 0;
  private leg: { leg: Leg; t: number; done?: () => void } | null = null;
  private turnTo: number | null = null;
  private pend: Drive | null = null;
  private wTurn = 0;
  private time = 0;
  private expr: Expression = "neutral";
  private exprUntil = Infinity;
  private exprBase: Expression = "neutral";
  private blinkAt: number;
  private blinkEnd = 0;
  private look: { x: number; y: number; z: number } | null = null;
  private lookY = 0;
  private lookP = 0;
  private lean = 0;
  private tilt = 0;
  /** head tipped toward a shoulder, radians */
  cock = 0;
  private cockNow = 0;
  private bones: { head: THREE.Object3D; chest: THREE.Object3D };
  private saved = [new THREE.Quaternion(), new THREE.Quaternion()];
  private dirty = false;
  /** the pose a performance ended in, melting into what the clips do; `raw` = what the clips left on the bones */
  private held: { q: THREE.Quaternion[]; raw: THREE.Quaternion[]; p: THREE.Vector3; rawP: THREE.Vector3; t: number; secs: number } | null = null;
  readonly material: ToyMaterial;
  /** gait clips this character prefers */
  gaits: { walk: Gait; run: Gait } = { walk: "Walk", run: "Run" };
  private rnd: () => number;
  readonly bone: (n: string) => THREE.Object3D;

  constructor(private f: AvatarFactory, public code: string, readonly name: string, readonly kind: AvatarKind, readonly id: string, scale: number) {
    let s = hashOf(id);
    this.rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    this.personality = personalityFor(id);
    const { rig, skeleton, bone } = f.skeletonOf();
    this.rig = rig;
    this.bone = bone;
    const { geo, mat } = f.dress(code);
    this.material = mat;
    this.mesh = new THREE.SkinnedMesh(geo, mat);
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2);
    rig.add(this.mesh);
    rig.updateMatrixWorld(true);
    this.mesh.bind(skeleton);
    this.faceMesh = new THREE.SkinnedMesh(f.wardrobe.face(code, "neutral", false), mat);
    this.faceMesh.boundingSphere = this.mesh.boundingSphere;
    rig.add(this.faceMesh);
    this.faceMesh.updateMatrixWorld(true);
    this.faceMesh.bind(skeleton, this.mesh.bindMatrix);
    this.root.add(rig);
    this.root.scale.setScalar(scale);
    this.bones = { head: bone("head"), chest: bone("chest") };
    this.mixer = new THREE.AnimationMixer(rig);
    if (this.personality === "silly") this.gaits.walk = "Walk_Bouncy";
    this.blinkAt = this.rnd() * 4;
    // posed from the first frame, at a random point of the breath: never a T-pose, never in step with the neighbour
    this.toward("Idle", 0);
    this.layers.get("Idle")!.action.time = this.rnd() * 2.4;
    this.setExpr("neutral");
    this.update(0);
  }

  /** how the whole figure leans into speed and curves */
  get lean3() { return this.rig.rotation; }
  get x() { return this.root.position.x; }
  get z() { return this.root.position.z; }
  get moving() { return !!this.leg; }
  /** true while a one-shot clip is playing */
  get busy() { return this.time < this.busyUntil; }
  /** seconds of a clip */
  length(clip: string) { return this.f.clips.get(clip)?.clip.duration ?? 0; }

  place(x: number, z: number, h = this.h) {
    this.root.position.set(x, this.onGround(x, z), z);
    this.h = h;
    this.leg = null;
    this.turnTo = null;
    this.v = 0;
    this.lastDist = 0;
  }

  // ---------- clips ----------
  private toward(name: string, fade: number, speed = 1, restart = false) {
    const info = this.f.clips.get(name) ?? this.f.clips.get("Idle")!;
    let l = this.layers.get(name);
    if (!l) {
      const action = this.mixer.clipAction(info.clip);
      action.setLoop(info.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      action.clampWhenFinished = true;
      action.play();
      action.setEffectiveWeight(0);
      this.layers.set(name, (l = { action, w: 0, target: 0, rate: 1 }));
      restart = true;
    }
    if (restart) l.action.reset().play();
    l.action.timeScale = speed;
    for (const [k, o] of this.layers) {
      o.target = k === name ? 1 : 0;
      o.rate = fade > 0 ? 1 / fade : 1e6;
    }
    if (fade <= 0) for (const [k, o] of this.layers) o.w = k === name ? 1 : 0;
    this.current = name;
  }

  /** Play a clip. One-shots return to the base loop by themselves; loops become the new base. */
  play(name: string, o: { fade?: number; speed?: number; hold?: boolean; then?: () => void } = {}) {
    const info = this.f.clips.get(name) ?? this.f.clips.get("Idle")!;
    const speed = o.speed ?? 1;
    this.after = o.then ?? null;
    if (info.loop) {
      this.base = name;
      this.busyUntil = 0;
    } else this.busyUntil = o.hold ? Infinity : this.time + info.clip.duration / speed;
    this.toward(name, o.fade ?? 0.22, speed, !info.loop);
  }
  /** back to standing */
  rest(fade = 0.25) {
    this.base = "Idle";
    this.busyUntil = 0;
    this.after = null;
    this.toward("Idle", fade);
  }

  /** other clothes on the same body, in the middle of whatever it does */
  wear(code: string) {
    const [skin, hair] = this.f.wardrobe.colours(code);
    const geo = this.f.takeBody(code);
    this.f.giveBack(this.code, this.mesh.geometry);
    this.mesh.geometry = geo;
    (this.material.u.uSkin!.value as THREE.Color).setHex(skin);
    (this.material.u.uHair!.value as THREE.Color).setHex(hair);
    this.code = code;
    this.face(false);
  }

  // ---------- face ----------
  setExpr(e: Expression, secs = Infinity) {
    if (secs === Infinity) this.exprBase = e;
    this.expr = e;
    this.exprUntil = this.time + secs;
    this.face(false);
  }
  private face(blink: boolean) {
    const g = this.f.wardrobe.face(this.code, this.expr, blink);
    this.faceMesh.geometry = this.fine?.(g) ?? g;
  }
  /** a close-up may draw a finer version of a face (three/cine) */
  fine: ((g: THREE.BufferGeometry) => THREE.BufferGeometry) | null = null;
  /** a second material like the own one: the body's cloth gets out of the way of the legs, the face does not (three/cine) */
  dressed(): ToyMaterial {
    return vinylMaterial(this.f.wardrobe.atlas, ...this.f.wardrobe.colours(this.code));
  }
  /** a performance sets the face itself (three/cine) and never calls update() */
  wearFace(e: Expression, shut: boolean) {
    this.expr = e;
    this.face(shut);
  }
  /** head turns to a point; null = ahead */
  lookAt(p: { x: number; y: number; z: number } | null) {
    this.look = p;
  }

  /** a performance has ended: from this pose into the clips, which go on from here */
  melt(secs: number) {
    const b = this.mesh.skeleton.bones, p = this.bone("hips").position;
    this.held = { q: b.map((x) => x.quaternion.clone()), raw: b.map((x) => x.quaternion.clone()), p: p.clone(), rawP: p.clone(), t: 0, secs };
    this.dirty = false;
    this.setExpr(this.expr);
  }

  // ---------- movement ----------
  /** walk a curve (points every few cm); eases in and out, turns before leaving */
  moveTo(path: P2[], cruise: number, done?: () => void) {
    this.leg = { leg: planLeg(path, this.h, cruise), t: 0, done };
    this.lastDist = 0;
    this.turnTo = null;
  }
  stop() {
    this.leg = null;
    this.v = 0;
  }
  face3(h: number) {
    this.turnTo = h;
  }
  /** driven from outside; call before update() each frame */
  drive(d: Drive) {
    this.leg = null;
    this.root.position.set(d.x, this.onGround(d.x, d.z), d.z);
    this.h = d.h;
    this.wTurn = d.w;
    this.pend = d;
  }
  /** after a jump in the plan (seek, reconnect): don't walk the difference */
  resync(dist: number) {
    this.lastDist = dist;
  }

  /** gait by speed with hysteresis, phase by distance: the planted foot stays planted */
  private advance(ds: number, v: number, dt: number) {
    const g = this.gait;
    const { walk, run } = this.gaits;
    // a start goes straight to the gait it is heading for, a stop keeps the one it has: no walk-run-sprint shuffle on the spot
    const acc = dt > 0 ? (v - this.vGait) / dt : 0;
    this.vGait = v;
    const u = acc > 2 ? v + acc * 0.16 : v;
    let next: Gait | null;
    if (v < 0.06) next = null;
    else if (g && acc < -2) next = g;
    else if (g === "Run_Fast" ? u > 2.9 : u > 3.3) next = "Run_Fast";
    else if (g === run || g === "Run_Fast" ? u > 1.25 : u > 1.5) next = run;
    else next = walk;
    if (next !== g) {
      this.gait = next;
      if (next) this.toward(next, g ? 0.16 : 0.12, 0);
      else this.toward(this.busy ? this.current : this.base, 0.2);
    }
    if (!next || ds <= 0) return;
    // a blend of gaits takes a step as long as the blend says, and half-standing feet sweep half as far
    let stride = 0;
    let sum = 0;
    for (const [k, l] of this.layers) {
      sum += l.w;
      const c = this.f.clips.get(k)!;
      if (GAITS.has(k)) stride += l.w * c.speed * c.clip.duration;
    }
    const lead = this.f.clips.get(next)!;
    const full = lead.speed * lead.clip.duration;
    stride = sum > 0 ? Math.max(stride / sum, full * 0.45) : full;
    const before = this.phase;
    this.phase += ds / Math.max(0.1, stride * this.root.scale.x);
    for (const k of GAITS) {
      const l = this.layers.get(k);
      if (l) l.action.time = (this.phase % 1) * l.action.getClip().duration;
    }
    const a = Math.floor(before * 2);
    const b = Math.floor(this.phase * 2);
    if (a !== b && this.f.onStep) this.f.onStep({ avatar: this, foot: b % 2 ? "r" : "l", run: v > 1.4 });
  }

  update(dt: number) {
    dt = Math.max(0, dt);
    this.time += dt;
    const p = this.root.position;
    let w = this.wTurn;
    let acc = 0;
    const v0 = this.v;
    if (this.leg) {
      const l = this.leg;
      l.t += dt;
      const s = sampleLeg(l.leg, l.t);
      p.set(s.x, this.onGround(s.x, s.z), s.z);
      w = dt > 0 ? wrapPi(s.h - this.h) / dt : 0;
      this.h = s.h;
      this.v = s.v;
      this.advance(s.s - this.lastDist, s.v, dt);
      this.lastDist = s.s;
      if (l.t >= l.leg.dur) {
        this.leg = null;
        this.v = 0;
        this.advance(0, 0, dt);
        this.lastDist = 0;
        l.done?.();
      }
    } else if (this.pend) {
      const d = this.pend;
      this.pend = null;
      this.v = d.v;
      this.advance(d.dist - this.lastDist, d.v, dt);
      this.lastDist = d.dist;
    } else if (this.turnTo !== null) {
      const d = wrapPi(this.turnTo - this.h);
      const step = Math.sign(d) * Math.min(Math.abs(d), Math.min(7, 2 + Math.abs(d) * 6) * dt);
      this.h += step;
      if (Math.abs(d) < 0.01) this.turnTo = null;
    }
    if (dt > 0) acc = (this.v - v0) / dt;
    if (this.busyUntil && this.time >= this.busyUntil) {
      this.busyUntil = 0;
      const a = this.after;
      this.after = null;
      if (!this.gait) this.toward(this.base, 0.28);
      a?.();
    }

    this.root.rotation.set(0, this.h, 0);
    // a crowd on a weak machine: the body follows on some frames only
    this.owed += dt;
    if (dt > 0 && ++this.skipped % this.every) return;
    dt = this.owed;
    this.owed = 0;
    if (this.beat !== null) this.keepTime(this.beat);
    else if (this.kept) (this.kept.timeScale = 1), (this.kept = null);

    // weights ease toward their targets and always add up to one
    let sum = 0;
    for (const l of this.layers.values()) {
      l.w = l.target > l.w ? Math.min(l.target, l.w + l.rate * dt) : Math.max(l.target, l.w - l.rate * dt);
      sum += l.w;
    }
    for (const [k, l] of this.layers) {
      const on = l.w > 0.0005;
      l.action.enabled = on || l.target > 0;
      l.action.setEffectiveWeight(sum > 0 ? l.w / sum : 0);
      if (!on && l.target === 0) {
        l.action.stop();
        this.layers.delete(k);
      }
    }
    const { head, chest } = this.bones, held = this.held;
    if (held?.t) this.mesh.skeleton.bones.forEach((b, i) => b.quaternion.copy(held.raw[i]!)), this.bone("hips").position.copy(held.rawP);
    if (this.dirty) {
      head.quaternion.copy(this.saved[0]!);
      chest.quaternion.copy(this.saved[1]!);
    }
    this.mixer.update(dt);

    // lean into speed changes and curves; the head leads
    this.tilt = damp(this.tilt, THREE.MathUtils.clamp(acc * 0.018, -0.2, 0.16) + this.v * 0.012, 11, dt);
    this.lean = damp(this.lean, THREE.MathUtils.clamp(-w * this.v * 0.03, -0.24, 0.24), 9, dt);
    this.root.rotation.set(0, this.h, 0);
    this.rig.rotation.set(this.tilt, 0, this.lean);

    let ty = 0;
    let tp = 0;
    if (this.look) {
      const dx = this.look.x - p.x;
      const dz = this.look.z - p.z;
      ty = THREE.MathUtils.clamp(wrapPi(Math.atan2(dx, dz) - this.h), -1.25, 1.25);
      if (Math.abs(wrapPi(Math.atan2(dx, dz) - this.h)) > 2.4) ty = 0;
      tp = THREE.MathUtils.clamp(-Math.atan2(this.look.y - p.y - 0.85, Math.hypot(dx, dz) + 0.05), -0.55, 0.5);
    } else if (this.v > 0.2) ty = THREE.MathUtils.clamp(w * 0.12, -0.5, 0.5);
    this.lookY = damp(this.lookY, ty, 8, dt);
    this.lookP = damp(this.lookP, tp, 8, dt);
    this.cockNow = damp(this.cockNow, this.cock, 6, dt);
    this.saved[0]!.copy(head.quaternion);
    this.saved[1]!.copy(chest.quaternion);
    this.dirty = true;
    if (Math.abs(this.lookY) + Math.abs(this.lookP) > 0.002) {
      chest.quaternion.multiply(qa.setFromAxisAngle(va.set(0, 1, 0), this.lookY * 0.3));
      head.quaternion.multiply(qa.setFromAxisAngle(va.set(0, 1, 0), this.lookY * 0.62)).multiply(qb.setFromAxisAngle(va.set(1, 0, 0), this.lookP));
    }

    if (Math.abs(this.cockNow) > 0.002) head.quaternion.multiply(qa.setFromAxisAngle(va.set(0, 0, 1), this.cockNow));

    if (held) {
      const bones = this.mesh.skeleton.bones, hips = this.bone("hips").position;
      bones.forEach((b, i) => held.raw[i]!.copy(b.quaternion)), held.rawP.copy(hips);
      held.t += dt;
      const k = Math.min(1, held.t / held.secs), u = 1 - k * k * (3 - 2 * k);
      if (u > 0) bones.forEach((b, i) => b.quaternion.slerp(held.q[i]!, u)), hips.lerp(held.p, u);
      else this.held = null;
    }

    // blinks every 2–6 s, now and then a double one
    if (this.time > this.exprUntil) {
      this.expr = this.exprBase;
      this.exprUntil = Infinity;
      this.face(false);
    }
    if (this.time > this.blinkAt && !this.stare) {
      this.blinkEnd = this.time + 0.11;
      this.blinkAt = this.time + (this.rnd() < 0.15 ? 0.26 : 2 + this.rnd() * 4);
      this.face(true);
    } else if (this.blinkEnd && this.time > this.blinkEnd) {
      this.blinkEnd = 0;
      this.face(false);
    }
  }

  /** drifts into the common beat instead of jumping there */
  private keepTime(clock: number) {
    const a = this.layers.get(this.current)?.action;
    if (!a || this.gait) return;
    this.kept = a;
    const d = a.getClip().duration, off = (((clock - a.time) / d) % 1 + 1.5) % 1 - 0.5;
    a.timeScale = Math.abs(off) < 0.012 ? 1 : 1 + THREE.MathUtils.clamp(off * 4, -0.4, 0.5);
  }

  dispose() {
    this.root.removeFromParent();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.rig);
    this.f.giveBack(this.code, this.mesh.geometry);
    this.material.dispose();
    this.mesh.skeleton.dispose();
  }
}
