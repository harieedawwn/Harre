/**
 * Somebody who plays acts from a take: the bones follow the act, the face follows its script, cloth keeps clear of the legs.
 * In a dark set they get a material of real light, on the bright ground of the games they keep the toy one.
 */
import * as THREE from "three";
import type { Avatar, Expression, Personality } from "../avatars";
import { drape, figureMaterial, type Edge } from "./look";
import { drapes, refine } from "./refine";
import type { Act, Take } from "./take";

/** which performance somebody gives, and what their face does when the script says "smile" */
export type Nature = Exclude<Personality, "sleepy" | "dramatic">;
/** the user wants neither a sleepy nor an over-excited winner */
export const natureOf = (p: Personality): Nature => (p === "sleepy" ? "sweet" : p === "dramatic" ? "silly" : p);
/** `act` = which of three performances of the same scene suits them. `hope`, `wish`, `feel` are faces with the eyes shut (duo.py) */
export const CAST: Record<Nature, { act: "proud" | "shy" | "bouncy"; face: Record<string, Expression> }> = {
  confident: { act: "proud", face: { walk: "neutral", light: "neutral", name: "smile", calm: "smile", glad: "proud", joy: "laugh", hope: "neutral", wish: "smile", feel: "neutral", see: "surprised", know: "smile", cheer: "laugh", look: "neutral", out: "worried", kind: "smile", happy: "laugh" } },
  cool: { act: "proud", face: { walk: "neutral", light: "neutral", name: "smile", calm: "neutral", glad: "wink", joy: "proud", hope: "neutral", wish: "smug", feel: "neutral", see: "surprised", know: "smug", cheer: "wink", look: "neutral", out: "neutral", kind: "smug", happy: "smile" } },
  shy: { act: "shy", face: { walk: "shy", fright: "surprised", light: "worried", name: "surprised", ask: "worried", calm: "smile", glad: "shy", joy: "laugh", hope: "shy", wish: "worried", feel: "worried", look: "worried", out: "shy", kind: "smile", happy: "laugh" } },
  sweet: { act: "shy", face: { walk: "neutral", fright: "surprised", light: "worried", name: "surprised", ask: "smile", calm: "smile", glad: "laugh", joy: "laugh", hope: "neutral", wish: "worried", feel: "smile", look: "surprised", out: "smile", kind: "smile", happy: "laugh" } },
  silly: { act: "bouncy", face: { walk: "smile", fright: "surprised", light: "neutral", name: "surprised", calm: "smile", glad: "laugh", joy: "laugh", hope: "smile", wish: "worried", feel: "surprised", know: "surprised", look: "surprised", out: "smile", kind: "laugh", happy: "laugh" } },
};
/** Toward its end an act slows down, turns round and goes on to and fro over so many of its last seconds: nobody ever stands frozen. Before its beginning it breathes likewise. */
const REST = 0.5;
const clockOf = (t: number, secs: number) => (t < 0 ? 0.12 * Math.abs(Math.sin(t / 0.12)) : t > secs - REST ? secs - REST + REST * Math.sin((t - secs + REST) / REST) : t);
/** seconds the eyes are shut in a blink */
const BLINK = 0.12;
/** radians a head turns to the one beside them */
const TURN = 0.68;
const LEGS = ["upperleg.l", "lowerleg.l", "foot.l", "toes.l", "upperleg.r", "lowerleg.r", "foot.r", "toes.r"];
export interface Look { atlas: THREE.Texture | null; skin: number; hair: number; edge: Edge }

export class Figure {
  readonly nature: Nature;
  act: Act | null = null;
  /** where the legs are now: cloth keeps clear of them */
  readonly legs = Array.from({ length: 8 }, () => new THREE.Vector3());
  /** the crate under them, see `drape` */
  readonly seat = new THREE.Vector4();
  private joints: THREE.Object3D[];
  private bones: THREE.Object3D[];
  private pose: ((t: number) => void) | null = null;
  private bound = new Map<string, (t: number) => void>();
  private now = "";
  private plain: THREE.BufferGeometry | null = null;
  private finer = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  private own: { mesh: THREE.SkinnedMesh; material: THREE.Material | THREE.Material[] }[] = [];
  /** the pose a new act grows out of */
  private from: { q: THREE.Quaternion[]; p: THREE.Vector3; /** the lean of whoever was running */ x: number; z: number } | null = null;
  private melt = 0;
  private shade: THREE.Material | null = null;

  /** `fine` = a rounder mesh for close-ups; `plain` = one of a crowd: no cloth that gives way, no shadows */
  constructor(readonly av: Avatar, o: { as?: Personality; look?: Look; fine?: boolean; plain?: boolean } = {}) {
    this.nature = natureOf(o.as ?? av.personality);
    this.joints = LEGS.map(av.bone);
    this.bones = av.mesh.skeleton.bones;
    this.plain = av.mesh.geometry;
    if (!o.plain) av.mesh.geometry = drapes(o.fine ? refine(this.plain) : this.plain.clone());
    if (o.fine) av.fine = (g) => {
      let f = this.finer.get(g);
      if (!f) this.finer.set(g, (f = refine(g)));
      return f;
    };
    const make = () => (o.look ? figureMaterial(o.look.atlas, o.look.skin, o.look.hair, o.look.edge) : null), body = make() ?? av.dressed(), face = make();
    if (!o.plain) drape(body, this.legs, this.seat);
    av.root.traverse((m) => {
      const s = m as THREE.SkinnedMesh;
      if (!s.isSkinnedMesh) return;
      this.own.push({ mesh: s, material: s.material });
      s.material = s === av.mesh ? body : (face ?? s.material);
      s.frustumCulled = false; // the way walked is in the hips
      s.castShadow = s.receiveShadow = !o.plain;
      // the shadow of a skirt is that of the skirt as it lies
      if (!o.plain && s === av.mesh) s.customDepthMaterial = this.shade = drape(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), this.legs, this.seat);
    });
  }
  /** metres this person needs to their side so that hair, hat and load touch nobody, however the head turns and tips (at least `least`) */
  span(least: number): number {
    const g = this.av.mesh.geometry, p = g.getAttribute("position"), si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), head = this.bones.findIndex((b) => b.name === "head"), k = this.av.mesh.parent!.scale.y;
    let far = least;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) * k - 0.646;
      if (y < 0.03) continue;
      const x = Math.abs(p.getX(i) * k), z = Math.abs(p.getZ(i) * k), turn = si.getX(i) === head && sw.getX(i) > 0.5 ? TURN : 0.25, a = Math.min(turn, Math.atan2(z, x));
      far = Math.max(far, x * Math.cos(a) + z * Math.sin(a) + 0.17 * y + 0.02);
    }
    return far;
  }
  /** the figure goes back as it came, but its material stays with whoever has it now */
  letGo() {
    for (const { mesh, material } of this.own) mesh.material = material;
    this.dispose();
  }
  /** the figure goes back as it came */
  dispose() {
    this.av.fine = null;
    this.shade?.dispose();
    this.av.mesh.customDepthMaterial = undefined;
    for (const { mesh, material } of this.own) if (mesh.material !== material) (mesh.material as THREE.Material).dispose(), (mesh.material = material);
    if (this.plain && this.av.mesh.geometry !== this.plain) this.av.mesh.geometry.dispose(), (this.av.mesh.geometry = this.plain);
    this.plain = null;
    for (const g of this.finer.values()) g.dispose();
  }

  /** the act that suits this person: `name` itself, or the one of `name.proud`, `name.shy`, `name.bouncy` that is there */
  static pick(take: Take, name: string, nature: Nature): string {
    if (take.acts[name]) return name;
    const own = `${name}.${CAST[nature].act}`;
    if (take.acts[own]) return own;
    return Object.keys(take.acts).find((k) => k.startsWith(`${name}.`)) ?? name;
  }
  /** work of `perform` that can be done before anybody looks */
  learn(take: Take, act: string, mirror = false): (t: number) => void {
    const key = `${take.id}/${act}${mirror ? "'" : ""}`;
    let f = this.bound.get(key);
    if (!f) this.bound.set(key, (f = take.bind(act, this.av.bone, mirror)));
    return f;
  }
  /** `melt` = seconds in which the pose of now turns into the act */
  perform(take: Take, act: string, o: { mirror?: boolean; melt?: number } = {}) {
    this.pose = this.learn(take, act, o.mirror);
    this.act = take.acts[act]!;
    this.melt = o.melt ?? 0;
    this.from = this.melt ? { q: this.bones.map((b) => b.quaternion.clone()), p: this.av.bone("hips").position.clone(), x: this.av.lean3.x, z: this.av.lean3.z } : null;
    this.av.lean3.set(0, 0, 0);
    this.seat.set(0, 0, 0, 0);
  }
  /** x and z in the room, heading in radians */
  place(x: number, z: number, h: number, y = 0) {
    this.av.root.position.set(x, y, z);
    this.av.root.rotation.set(0, h, 0);
  }
  /** the pose and face at second t of the act; `placed` = false: the caller works out where the joints are, for everybody at once, and calls `read` */
  seek(t: number, placed = true) {
    const a = this.act;
    if (!a) return;
    this.pose!(clockOf(t, a.secs));
    if (this.from && t < this.melt) {
      const k = Math.max(0, t / this.melt), u = 1 - k * k * (3 - 2 * k), hips = this.av.bone("hips");
      this.bones.forEach((b, i) => b.quaternion.slerp(this.from!.q[i]!, u));
      hips.position.lerp(this.from.p, u);
      this.av.lean3.set(this.from.x * u, 0, this.from.z * u);
    }
    else this.av.lean3.set(0, 0, 0);
    if (this.seat.w) { const k = Math.min(1, Math.max(0, (t - this.until[0]) / (this.until[1] - this.until[0]))); this.seat.w = 2 - k * k * (3 - 2 * k); }
    if (placed) this.settle();
    let f = a.face[0]![1], shut = false;
    for (const [at, n] of a.face) if (at <= t) f = n;
    for (const b of a.blink) if (t >= b && t < b + BLINK) shut = true;
    if (a.shut) for (const [from, to] of a.shut) if (t >= from && t < to) shut = true;
    if (t > a.secs && (t - a.secs) % 3.1 > 3.1 - BLINK) shut = true;
    this.wear(f, shut);
  }
  /** after a pose from elsewhere (clips): cloth and shadows know where the legs are */
  settle() {
    this.av.root.updateMatrixWorld(true);
    this.read();
  }
  /** sits on a crate at x, z (middle) until the act says `off`; from then on the cloth falls, till they land */
  sit(top: number, z: number) {
    const m = this.act?.marks ?? {}, p = this.av.root.position;
    this.seat.set(p.x, top, p.z + z, 2);
    this.until = [(m.off ?? 1e9) - 0.05, (m.hit ?? 1e9) + 0.12];
  }
  private until: [number, number] = [0, 1];
  read() {
    this.joints.forEach((b, k) => this.legs[k]!.setFromMatrixPosition(b.matrixWorld));
  }
  wear(word: string, shut: boolean) {
    const key = `${word}${shut ? 1 : 0}`;
    if (key === this.now) return;
    this.now = key;
    this.av.wearFace(this.face(word), shut);
  }
  face(word: string): Expression {
    return CAST[this.nature].face[word] ?? (word as Expression);
  }
  /** every face of an act, for warming up */
  faces(a: Act): [Expression, boolean][] {
    return [...new Set(a.face.map(([, f]) => this.face(f)))].flatMap((e) => [[e, false], [e, true]] as [Expression, boolean][]);
  }
}
