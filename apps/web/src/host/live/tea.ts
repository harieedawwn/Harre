/**
 * The stage of "Tiệm trà sữa số một": two shops side by side in a dark hall, the street between them, both teams at work and their customers in front.
 * Everything that moves follows the shops of the room (`TeaShop`); only the opening, the last seconds and the closing run on the clock. All of it is
 * built before the first match; a new pair of teams dresses while the tree covers the stage. Words, counts and orders are the page's (host/tea/Tea.tsx).
 */
import * as THREE from "three";
import type { Emote, TeaCup, TeaGuest, TeaPhase, TeaShop } from "@harre/core";
import { TEA_ENTER_MS, TEA_LAST_MS, WALK_MS } from "@harre/core/modes/tea/rules.js";
import type { Avatar } from "../../three/avatars";
import type { Shot } from "../../three/camera";
import { ContactShadows } from "../../three/fx";
import { Pace } from "../../three/pace";
import { BagGeometry, film } from "../../three/tea/bag";
import { Cup, WHOLE } from "../../three/tea/cup";
import { loadKit, type Kit } from "../../three/tea/kit";
import { hour, LIGHT, paint, solid } from "../../three/tea/look";
import { ING_COLORS, TEA_COLORS } from "../../three/tea/shape";
import { planLeg, sampleLeg, type Leg } from "../../three/walk";
import { hallBus } from "../hall/bus";
import { gong } from "../music/keep";
import { near, reach } from "../tea/reach";
import { Spin } from "../tea/spin";
import { SINK_MS, Street } from "../tea/street";
import { BAG, BAGS, BELT, CUP, FLOOR, FRONT, GATE_X, HALF, HEAD, house, letters, LINE_Z, MACH, MID, neon, PUMP_AT, pumpHandle, PUMP_S, SEAT, SEAT_Z, ShopLight, SIGN, STATION, tankAt, TANK_S, TILE_S, TOP, TOWER, TRAY, WORK_Z, type House } from "../tea/shop3d";
import { ramp } from "./hall";
import { PovLook } from "./pov";
import type { Ctx, Scene } from "./scenes";

export interface TeaTeamState { name: string; seats: { id: string; code: string; name: string; /** a real person, and online */ on: boolean }[] }
export interface TeaState {
  /** the match; another one = other teams */
  key: string;
  phase: TeaPhase;
  at: number; openAt: number; closesAt: number;
  /** ms of the room, still in a pause */
  clock: () => number;
  paused: boolean;
  shops: readonly [TeaShop, TeaShop] | null;
  teams: readonly TeaTeamState[];
  winner: 0 | 1 | null;
  clear: boolean;
  decider: boolean;
  closed: string;
  /** the look over a player's shoulder: the words on it, or null = never */
  pov: ((name: string) => string) | null;
  /** everybody who may order: dressed beforehand */
  codes: readonly string[];
}
const FOV = 16, EL = 11;
/** metres the picture shows: across, and at least upright */
const WIDE = 9.55, TALL = 5.08;
/** the opening: ms of it, whatever has been skipped */
export const OPEN = { walk: 0, sign: 2500, lamp: 4250, go: 4300, shutter: 5500, guests: 6150, end: TEA_ENTER_MS };
/** after the gong */
export const SHUT = { sign: 120, lamps: 420, shrug: 300, leave: 1050 };
/** the counts have run up (Tea.tsx): then the sign of the winner lights */
export const WON_MS = 2300;
/** they come along the first lane behind those who stand, and go along the second one: nobody walks through anybody, and always on the own side */
const LANE = 2.08, AWAY = 2.68, SPEED = 2.5;
/** while somebody's own view stands between them (pov.ts), each shop is so far further out, and both are so small */
const APART = 0.86, SMALL = 0.86;
/** s somebody looks at the class before they turn back by themselves */
const LOOK_S = 5;

const clamp = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };
const glow = (col: THREE.Color) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { col: { value: col }, k: { value: 0 } },
  vertexShader: "varying vec2 q; void main(){ q = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
  fragmentShader: "varying vec2 q; uniform vec3 col; uniform float k; void main(){ float d = max( 0.0, 1.0 - length( q ) ); gl_FragColor = vec4( pow( col, vec3( 0.4545 ) ) * d * d * ( 3.0 - 2.0 * d ) * k, 1.0 ); }",
});
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), COL = new THREE.Color();

/** somebody at the counter, or on the way to or from it */
interface Actor { av: Avatar; /** what they wear when they come */ look: string; guest: TeaGuest | null; seat: number; side: 0 | 1; leg: Leg | null; /** seconds (own clock) at which the walk begins */ from: number; state: "free" | "come" | "stand" | "paid" | "go"; bag: Thing | null; no: number; shrug: number; spin: Spin | null; /** the face is to the class until then (own clock); 0 = to the counter */ until: number; /** what to do once they have turned round */ then: Emote | null; /** the computer's people: the next look at a friend, and whether they look at one now */ glance: number; looks: boolean }
/** a cup or a bag on its way through the shop */
interface Thing { o: THREE.Group; cup: Cup; bag: THREE.Mesh; id: number; packed: boolean; a: THREE.Vector3; b: THREE.Vector3; t: number; secs: number; up: number; used: boolean; where: string }
interface Job { /** seconds of their own clock until which the hands do it */ till: number; kind: "" | "pump" | "carry" | "pull" | "load" | "give"; thing: Thing | null }

class Shop {
  readonly m: 1 | -1;
  readonly x: number;
  readonly light = new ShopLight();
  readonly root = new THREE.Group();
  readonly team: Avatar[] = [];
  readonly jobs: Job[] = [0, 1, 2].map(() => ({ till: 0, kind: "", thing: null }));
  readonly things: Thing[] = [];
  readonly actors: Actor[] = [];
  now: TeaShop | null = null;
  /** what the signs say, and how far they have turned */
  sign = new THREE.Group(); name: THREE.ShaderMaterial; closed: THREE.ShaderMaterial; shutter: THREE.Mesh;
  on = 0; jamOn = [0, 0, 0]; readonly jamT = [0, 0, 0]; pumped = 0; plug = new THREE.Vector3(); hoseAt = new THREE.Vector3(); brewAt = -1; brew: number | null = null; gate = 0; button = 0;
  private arm: THREE.Mesh; private nozzle: THREE.Mesh; private hose: THREE.Mesh; private door: THREE.Mesh; private fill: THREE.InstancedMesh; private glass: THREE.InstancedMesh; private lamps: THREE.InstancedMesh; private tower: THREE.Mesh; private stream: THREE.Mesh; private making: Cup; private button3: THREE.Mesh;
  readonly reds: THREE.Mesh[] = [];
  private teaM: THREE.ShaderMaterial; private level = Array<number>(11).fill(-1); private seen = Array<number>(11).fill(4);

  constructor(readonly side: 0 | 1, kit: Kit, readonly h: House, warm: THREE.Color, private clear: () => boolean) {
    this.m = side ? -1 : 1; this.x = side ? MID : -MID;
    const { m, root, light } = this, mesh = (g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(x * m, y, z); root.add(o); return o; };
    root.position.x = this.x;
    mesh(h.still, light.solid); mesh(h.wall, light.tiles).scale.setScalar(TILE_S);
    this.shutter = mesh(h.shutter, light.solid, 0, HEAD, FRONT + 0.03);
    // the sign turns about its middle: the name in front, "closed" behind
    this.sign.position.set(0, HEAD + 0.34, FRONT + 0.09); root.add(this.sign);
    this.sign.add(new THREE.Mesh(h.sign, light.solid));
    this.name = neon(warm); this.closed = neon(new THREE.Color("#ffb3a0")); this.closed.uniforms.uLit!.value = 1;
    const face = new THREE.PlaneGeometry(SIGN.w, SIGN.h), front = new THREE.Mesh(face, this.name), back = new THREE.Mesh(face, this.closed);
    front.position.z = 0.056; back.position.z = -0.056; back.rotation.x = Math.PI; this.sign.add(front, back);
    // Kho
    this.fill = new THREE.InstancedMesh(h.content, light.solid, 11); this.glass = new THREE.InstancedMesh(kit.geo.tank_glass!, kit.clear, 11); this.glass.renderOrder = 2;
    for (let i = 0; i < 11; i++) { const p = tankAt(i); this.glass.setMatrixAt(i, M4.compose(V.set(p[0] * m, p[1] + 0.06 * TANK_S, p[2]), Q0, ONE.setScalar(TANK_S))); this.fill.setColorAt(i, COL.set(ING_COLORS[i]!)); }
    for (const o of [this.fill, this.glass]) { o.frustumCulled = false; root.add(o); }
    this.arm = mesh(kit.geo.pump_arm!, light.solid, PUMP_AT[0], 0, PUMP_AT[2]); this.arm.scale.setScalar(PUMP_S);
    this.nozzle = mesh(h.nozzle, light.solid);
    const pipe = new THREE.BufferGeometry(), N = 13, R = 7;
    pipe.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * R * 3), 3)); pipe.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(N * R * 3), 3));
    pipe.setAttribute("aCol", new THREE.BufferAttribute(new Uint8Array(N * R * 4).map((_, i) => [196, 60, 58, 255][i % 4]!), 4, true)); pipe.setAttribute("aMat", new THREE.BufferAttribute(new Uint8Array(N * R * 4).map((_, i) => [0, 150, 30, 255][i % 4]!), 4, true));
    pipe.setIndex(Array.from({ length: (N - 1) * R }, (_, i) => { const a = i, b = Math.floor(i / R) * R + ((i + 1) % R); return [a, b, a + R, b, b + R, a + R]; }).flat());
    this.hose = mesh(pipe, light.solid); this.hose.frustumCulled = false;
    this.plug.set(-1.62, TOP + 0.02, -0.3); this.hoseAt.copy(this.plug);
    // Pha chế
    this.teaM = solid(); Object.assign(this.teaM.uniforms, { uKeyC: light.solid.uniforms.uKeyC, uSky: light.solid.uniforms.uSky, uGround: light.solid.uniforms.uGround });
    this.tower = mesh(h.content, this.teaM, TOWER[0], TOWER[1] + 0.385, TOWER[2]); this.tower.scale.set(0.105, 0.27, 0.105);
    const tg = mesh(kit.geo.tap_glass!, kit.clear, TOWER[0], TOWER[1] + 0.385, TOWER[2]); tg.scale.set(0.42, 0.46, 0.42); tg.renderOrder = 2;
    this.stream = mesh(h.spout, this.teaM, TOWER[0], TOP + 0.05, TOWER[2]); this.stream.scale.set(0.014, 0.24, 0.014); this.stream.visible = false;
    this.making = new Cup(kit); this.making.root.scale.setScalar(CUP); this.making.root.position.set(TOWER[0] * m, TOP + 0.03, TOWER[2]); root.add(this.making.root);
    this.door = mesh(kit.geo.door!, light.solid, GATE_X, TOP + 0.02, LINE_Z); this.door.scale.set(0.3, 0.36, 0.3); this.door.rotation.y = Math.PI / 2;
    // Giao
    this.button3 = mesh(h.lamp, this.light2(), MACH[0], MACH[1] + 0.52, MACH[2] + 0.2); this.button3.scale.set(0.73, 0.73, 0.4);
    // a red lamp over each of the three
    this.lamps = new THREE.InstancedMesh(h.lamp, this.light2(), 3); this.lamps.frustumCulled = false; root.add(this.lamps);
    STATION.forEach((x, i) => {
      this.lamps.setMatrixAt(i, M4.makeTranslation(x * m, HEAD - 0.07, FRONT + 0.1)); this.lamps.setColorAt(i, COL.setRGB(0.04, 0.012, 0.01));
      const red = mesh(new THREE.PlaneGeometry(1.5, 1.5), glow(new THREE.Color("#ff2a1c")), x, HEAD - 0.3, FRONT + 0.05); red.visible = false; this.reds.push(red);
    });
    // everything that goes through the shop, ready
    const paper = solid(false, true), skin = film(); Object.assign(paper.uniforms, { uKeyC: light.solid.uniforms.uKeyC, uSky: light.solid.uniforms.uSky, uGround: light.solid.uniforms.uGround });
    const shape = { shut: 1, fold: 1, seal: 1 }, bag = new BagGeometry(shape, false), see = new BagGeometry(shape, true);
    bag.clearGroups(); see.clearGroups();
    for (let i = 0; i < 9; i++) {
      const o = new THREE.Group(), cup = new Cup(kit), b = new THREE.Mesh(this.clear() ? see : bag, this.clear() ? skin : paper);
      b.scale.setScalar(BAG); b.renderOrder = this.clear() ? 3 : 0; b.userData = { bag, see, paper, skin };
      cup.root.scale.setScalar(CUP); cup.set(WHOLE({ tea: i % 4, top: i % 4, cov: i % 3 })); o.add(cup.root, b); o.visible = false; root.add(o);
      this.things.push({ o, cup, bag: b, id: -1, packed: false, a: new THREE.Vector3(), b: new THREE.Vector3(), t: 1, secs: 0, up: 0, used: false, where: "" });
    }
  }
  private light2() { const m = solid(); m.uniforms.uGlow = { value: new THREE.Color(1.5, 1.5, 1.5) }; return m; }
  /** place of the shop → place of the world */
  out = (x: number, y: number, z: number, into = new THREE.Vector3()) => into.set(this.x + x * this.m, y, z);

  spot(c: TeaCup, list: TeaCup[]): [THREE.Vector3, string] {
    const i = list.filter((x) => x.at === c.at).indexOf(c);
    if (c.at === "tray") return [V.set(TRAY[Math.min(i, 2)]! * this.m, TOP + 0.022, LINE_Z), `t${i}`];
    if (c.at === "belt") return [V.set((BELT[Math.min(i, 5)]! + (i > 2 ? 0.09 : 0)) * this.m, TOP + 0.022, LINE_Z + (i > 2 ? 0.16 : 0)), `b${i}`];
    if (c.at === "mach") return [V.set(MACH[0] * this.m, MACH[1] + 0.045, MACH[2] + 0.03), "m"];
    return [V.set(BAGS[c.slot]! * this.m, TOP + 0.028, LINE_Z), `s${c.slot}`];
  }
  send(t: Thing, to: THREE.Vector3, secs: number, up: number) { t.a.copy(t.o.position); t.b.copy(to); t.t = 0; t.secs = secs; t.up = up; if (secs <= 0) { t.t = 1; t.o.position.copy(to); } }
  take(c: TeaCup): Thing | null {
    const t = this.things.find((x) => !x.used);
    if (!t) return null;
    t.used = true; t.id = c.id; t.where = ""; t.o.visible = true; t.o.scale.setScalar(1); t.o.rotation.set(0, 0, 0); t.cup.set(WHOLE(c)); this.pack(t, false);
    return t;
  }
  pack(t: Thing, on: boolean) { t.packed = on; const u = t.bag.userData as { bag: BagGeometry; see: BagGeometry; paper: THREE.Material; skin: THREE.Material }, c = this.clear(); t.bag.geometry = c ? u.see : u.bag; t.bag.material = c ? u.skin : u.paper; t.bag.renderOrder = c ? 3 : 0; t.bag.visible = on; t.cup.root.visible = !on || c; }
  free(t: Thing) { t.used = false; t.o.visible = false; t.id = -1; if (t.o.parent !== this.root) this.root.add(t.o); }

  /** everything in the shop that is a number: amounts, lamps, the gate, the hose */
  machines(dt: number, t: number, still: boolean) {
    const s = this.now, m = this.m, k = still ? 1 : 1 - Math.exp(-dt * 7), jobs = this.jobs;
    let dirty = false;
    this.seen.forEach((v, i) => {
      const want = s?.tanks[i] ?? 4, next = this.level[i]! < 0 ? want : v + (want - v) * k * 0.5;
      if (Math.abs(next - this.level[i]!) < 0.003) return;
      this.seen[i] = this.level[i] = next; dirty = true;
      const p = tankAt(i); this.fill.setMatrixAt(i, M4.compose(V.set(p[0] * m, p[1] + 0.065 * TANK_S, p[2]), Q0, V2.set(0.245 * TANK_S, Math.max(0.004, 0.83 * TANK_S * Math.min(1, next / 8)), 0.245 * TANK_S)));
    });
    if (dirty) this.fill.instanceMatrix.needsUpdate = true;
    // pump: three strokes a right answer, half a stroke of waiting before it
    const pumping = jobs[0]!.kind === "pump" && t < jobs[0]!.till, shut = (s?.jam[0] ?? 0) > 0 && this.jamOn[0]! > 0.5;
    this.pumped = shut ? 0.25 + 0.05 * Math.sin(t * 50) : pumping ? 0.5 - 0.5 * Math.cos((jobs[0]!.till - t) * 15) : 0.16 + 0.07 * Math.sin(t * 2.1 + this.side);
    this.arm.position.y = TOP + PUMP_S * (0.56 - 0.26 * this.pumped) - PUMP_S * 0.03;
    const i = s?.plug ?? null, p = i === null ? null : tankAt(i);
    if (p) this.plug.set(p[0] * m, p[1] + 0.1, p[2] + 0.13); else this.plug.set(-1.62 * m, TOP + 0.1, -0.28);
    const far = this.hoseAt.distanceTo(this.plug);
    if (far > 0.002 || !this.hose.userData.drawn) { this.hoseAt.lerp(this.plug, still || !this.hose.userData.drawn ? 1 : 1 - Math.exp(-dt * 9)); this.bendHose(); }
    // the cup under the tap fills while its tea is being poured
    if ((s?.brew ?? null) !== this.brew) { this.brew = s?.brew ?? null; this.brewAt = t; }
    const poured = this.brew === null ? 0 : still ? 0.7 : clamp((t - this.brewAt) / 1.6);
    this.making.root.visible = this.on > 0.2; this.making.set({ tea: this.brew, level: poured, top: null, cov: null, covered: 0, done: false });
    this.stream.visible = this.brew !== null && poured < 1;
    if (this.brew !== null) for (const o of [this.teaM]) (o.uniforms.uTint!.value as THREE.Color).set(TEA_COLORS[this.brew]![1]);
    this.tower.visible = this.brew !== null; 
    this.gate = Math.max(0, this.gate - dt / 0.9); this.door.position.y = TOP + 0.02 + 0.36 * ease(Math.sin(Math.min(1, (1 - this.gate) * 1.02) * Math.PI) * 2) * (this.gate > 0 ? 1 : 0);
    const ready = s?.readyAt ?? null; ((this.button3.material as THREE.ShaderMaterial).uniforms.uGlow!.value as THREE.Color).set(ready === null ? 0x2a3a2e : 0x4dff8a).multiplyScalar((ready === null ? 1 : 1.2) * (0.12 + 0.88 * this.on));
    // red lamps
    this.jamOn.forEach((v, j) => {
      this.reds[j]!.visible = v > 0.01; (this.reds[j]!.material as THREE.ShaderMaterial).uniforms.k!.value = v * 0.9;
      this.lamps.setColorAt(j, COL.setRGB(0.04 + 1.7 * v, 0.012 + 0.1 * v, 0.01 + 0.05 * v));
    });
    this.lamps.instanceColor!.needsUpdate = true;
    for (const x of this.things) if (x.used && x.t < 1) {
      x.t = Math.min(1, x.t + dt / x.secs);
      const e = ease(x.t); x.o.position.lerpVectors(x.a, x.b, e); x.o.position.y += x.up * 4 * e * (1 - e);
    }
  }
  private bendHose() {
    const g = this.hose.geometry, P = g.getAttribute("position") as THREE.BufferAttribute, N = g.getAttribute("normal") as THREE.BufferAttribute, R = 7, n = P.count / R, m = this.m;
    const A = [PUMP_AT[0] * m - 0.06 * m, TOP + 0.05, PUMP_AT[2] - 0.09] as const, D = this.hoseAt, B = [A[0], TOP - 0.02, -0.75] as const, C = [D.x, D.y - 0.02, D.z + 0.34] as const;
    const at = (u: number, k: 0 | 1 | 2) => { const v = 1 - u, d = k === 0 ? D.x : k === 1 ? D.y : D.z; return v * v * v * A[k] + 3 * v * v * u * B[k] + 3 * v * u * u * C[k] + u * u * u * d; };
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), e = 0.01; V.set(at(u, 0), at(u, 1), at(u, 2)); V2.set(at(u + e, 0) - at(u - e, 0), at(u + e, 1) - at(u - e, 1), at(u + e, 2) - at(u - e, 2)).normalize();
      const s1 = new THREE.Vector3(0, 1, 0).cross(V2).normalize(), s2 = V2.clone().cross(s1);
      for (let j = 0; j < R; j++) { const a = (j / R) * Math.PI * 2, x = s1.x * Math.cos(a) + s2.x * Math.sin(a), y = s1.y * Math.cos(a) + s2.y * Math.sin(a), z = s1.z * Math.cos(a) + s2.z * Math.sin(a); P.setXYZ(i * R + j, V.x + x * 0.018, V.y + y * 0.018, V.z + z * 0.018); N.setXYZ(i * R + j, x, y, z); }
    }
    P.needsUpdate = N.needsUpdate = true; this.hose.userData.drawn = true;
    this.nozzle.position.copy(D); this.nozzle.rotation.set(-Math.PI / 2, 0, 0);
  }
}

export class Tea implements Scene<TeaState> {
  private s: TeaState | null = null;
  private kit!: Kit;
  private shops: Shop[] = [];
  private t = 0;
  private key = "";
  private want = "";
  /** x at which somebody is out of the picture */
  private edge = MID + HALF + 0.7;
  private wide: Shot = { at: new THREE.Vector3(), az: 0, el: EL, d: 20, fov: FOV };
  private pushed = false;
  private discs = new ContactShadows(40);
  private spots: THREE.SpotLight[] = [];
  private pools: THREE.Mesh[] = [];
  private back: THREE.Mesh;
  private puffs: THREE.InstancedMesh | null = null;
  private smoke: { x: number; y: number; z: number; r: number; t: number; life: number }[] = [];
  private step = "";
  private pins: (HTMLElement | null)[] = [];
  private pinned = "";
  private dead = false;
  private off: (() => void) | null = null;
  private later: string[] = [];
  private dressing = false;
  private fillLight: THREE.HemisphereLight;
  /** everything of a shop hangs in here; it is only moved for the picture: whoever works or walks knows nothing of it */
  private halves = [new THREE.Group(), new THREE.Group()] as const;
  private look: PovLook | null = null;
  private street = new Street();
  /** how far the shops have moved out, as last drawn */
  private out = 0;

  constructor(private c: Ctx) {
    const { stage } = c, r = ramp(c.el), col = (k: number) => new THREE.Color().setRGB(r[k]![0]! / 255, r[k]![1]! / 255, r[k]![2]! / 255, THREE.SRGBColorSpace);
    (stage.scene.background as THREE.Color).copy(col(0)).multiplyScalar(0.42);
    stage.sun.intensity *= 0.2;
    this.fillLight = stage.scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight;
    this.fillLight.intensity *= 0.42; this.fillLight.color.lerp(col(4), 0.3);
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(19, 9.5), glow(col(3).clone())); this.back.position.set(0, 2.1, -6);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 13).rotateX(-Math.PI / 2), glow(col(2))); floor.position.set(0, -0.02, 0.4); (floor.material as THREE.ShaderMaterial).uniforms.k!.value = 0.3;
    stage.scene.add(this.back, floor, this.discs.mesh, ...this.halves, this.street.group);
    for (const i of [0, 1]) {
      const l = new THREE.SpotLight(0xffe6c4, 0, 22, 0.3, 0.7, 0), x = i ? MID : -MID; l.position.set(x * 0.75, 7.5, 9.5); l.target.position.set(x, 0.9, 0.5);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(6, 4).rotateX(-Math.PI / 2), glow(new THREE.Color(0xffd9a0))); p.position.set(x, 0.006, 1.3);
      stage.scene.add(l, l.target, p); this.spots.push(l); this.pools.push(p);
    }
    stage.director.drift = 0;
  }

  async ahead(s: TeaState, pace: Pace) {
    [this.kit] = await Promise.all([loadKit(), this.street.load()]);
    const css = getComputedStyle(this.c.el); paint(parseFloat(css.getPropertyValue("--h")) || 20, parseFloat(css.getPropertyValue("--c")) || 0.1); hour(0.3);
    await pace.breathe(true);
    for (const i of [0, 1] as const) { const h = house(this.kit, i ? -1 : 1); await pace.breathe(true); const shop = new Shop(i, this.kit, h, new THREE.Color("#ffe3b0"), () => this.s?.clear ?? s.clear); this.shops.push(shop); this.halves[i].add(shop.root); await pace.breathe(true); }
    const font = css.getPropertyValue("--font-display") || "sans-serif";
    await document.fonts?.load(`800 100px ${font}`, s.closed).catch(() => []);
    const shut = letters(s.closed, font); for (const x of this.shops) x.closed.uniforms.map!.value = shut;
    await pace.breathe(true);
    const grey = solid(); (grey.uniforms.uTint!.value as THREE.Color).setRGB(0.5, 0.45, 0.42); Object.assign(grey, { transparent: true });
    this.puffs = new THREE.InstancedMesh(this.kit.geo.puff!, grey, 48); this.puffs.frustumCulled = false; this.puffs.count = 0; this.c.stage.scene.add(this.puffs);
    // six who work and five places a shop for those who come and go: bodies for everybody in the room first
    const all = [...new Set([...s.teams.flatMap((x) => x.seats.map((p) => p.code)), ...this.codesOf(s), ...s.codes])];
    await this.c.f.prepare(all, pace);
    const spare = all[0] ?? "00000000";
    for (const shop of this.shops) {
      for (let k = 0; k < 3; k++) { const av = this.c.f.spawn(s.teams[shop.side]?.seats[k]?.code ?? spare, "", { id: `w${shop.side}${k}` }); av.onGround = (x, z) => (z < FRONT && Math.abs(Math.abs(x) - MID) < HALF + 0.4 ? FLOOR : 0); this.halves[shop.side].add(av.root); shop.team.push(av); await pace.breathe(); }
      for (let k = 0; k < 5; k++) { const av = this.c.f.spawn(spare, "", { id: `g${shop.side}${k}` }); av.root.visible = false; this.halves[shop.side].add(av.root); shop.actors.push({ av, look: spare, guest: null, seat: 0, side: shop.side, leg: null, from: 0, state: "free", bag: null, no: 0, shrug: 0, spin: null, until: 0, then: null, glance: 0, looks: false }); await pace.breathe(); }
    }
    // a weak machine has enough to do with the two shops; without motion nothing slides in
    if (!this.c.weak && !this.c.still) this.look = new PovLook(this.c.stage.renderer, this.c.stage.scene, this.c.f, this.c.el, { h: parseFloat(css.getPropertyValue("--h")) || 20, c: parseFloat(css.getPropertyValue("--c")) || 0.1 });
    this.off = hallBus.on((m) => { if (m.t === "emote") this.emote(m.id, m.emote); else if (m.t === "turn") this.turn(m.id); });
  }
  private codesOf = (s: TeaState) => (s.shops ?? []).flatMap((x) => [...x.seats, ...x.queue].flatMap((g) => (g ? [g.avatar] : [])));

  // ---------- where things stand ----------
  layout() {
    const b = this.c.el.getBoundingClientRect(), a = b.width / (b.height || 1), h = Math.max(TALL, WIDE / a), more = h - TALL, mid = -1.3 - more * 0.36 + h / 2;
    this.wide = { at: this.c.vec(0, mid, 0), az: 0, el: EL, d: h / 2 / Math.tan((FOV * Math.PI) / 360), fov: FOV };
    this.edge = Math.max(MID + HALF + 0.7, (h * a) / 2 + 0.45);
    this.pinned = "";
    if (this.s) this.shot(true);
  }
  /** both shops, always; in the last seconds a slow step nearer */
  private drawnOut = 0;
  private shot(cut: boolean) {
    const s = this.s!, d = this.c.stage.director, late = s.phase === "open" && !s.decider && s.clock() > s.closesAt - TEA_LAST_MS, near = { ...this.wide, d: this.wide.d * 0.965 };
    if (cut) { this.pushed = late; return d.cut(late ? near : this.wide); }
    if (late === this.pushed) { if (this.out !== this.drawnOut) { this.drawnOut = this.out; d.put({ ...this.wide, d: this.wide.d * (1 + (1 / SMALL - 1) * (this.out / APART)) }); } return; }
    this.pushed = late;
    if (this.c.still || this.c.calm) return;
    d.move(late ? near : this.wide, late ? Math.max(1, (s.closesAt - s.clock()) / 1000) : 2.5, (t) => t);
  }

  // ---------- what the room says ----------
  set(s: TeaState) {
    const old = this.s;
    this.s = s;
    if (s.key !== this.want) {
      this.want = s.key;
      if (!old) this.dress(s); else void this.change(s);
    }
    if (this.key !== s.key) return;
    const id = `${s.phase}@${s.at}`, fresh = this.step !== id;
    if (fresh) { this.step = id; this.enter(!old || old.key !== s.key, old); }
    if (s.shops && s.shops !== old?.shops) for (const i of [0, 1] as const) this.hear(this.shops[i]!, s.shops[i], !old || old.key !== s.key || !old.shops);
    for (const c of this.codesOf(s)) if (!this.later.includes(c)) this.later.push(c);
    void this.sew();
  }
  /** clothes of those who will come, one at a time, long before they are seen */
  private async sew() {
    if (this.dressing) return;
    this.dressing = true;
    const pace = new Pace();
    while (this.later.length && !this.dead) { const c = this.later[0]!; await pace.breathe(true); if (this.dead) return; this.c.f.giveBack(c, this.c.f.takeBody(c)); this.later.shift(); }
    this.dressing = false;
  }
  private async change(s: TeaState) {
    const pace = new Pace();
    await pace.breathe(true);
    for (const c of s.teams.flatMap((x) => x.seats.map((p) => p.code))) { this.c.f.giveBack(c, this.c.f.takeBody(c)); await pace.breathe(true); }
    if (this.dead || this.want !== s.key) return;
    this.dress(this.s!); this.step = ""; const now = this.s!; this.s = null; this.set(now);
  }
  private dress(s: TeaState) {
    this.key = s.key;
    const font = getComputedStyle(this.c.el).getPropertyValue("--font-display") || "sans-serif";
    for (const shop of this.shops) {
      const team = s.teams[shop.side];
      (shop.name.uniforms.map!.value as THREE.Texture | null)?.dispose(); shop.name.uniforms.map!.value = letters(team?.name ?? "", font);
      shop.team.forEach((av, k) => { const p = team?.seats[k]; if (p && av.code !== p.code) av.wear(p.code); av.rest(0); av.setExpr("neutral"); });
      for (const a of shop.actors) this.leave(a, true);
      for (const t of shop.things) shop.free(t);
      shop.now = null; shop.jamOn.fill(0);
    }
    this.layout();
  }
  private ms = () => { const s = this.s!; return s.clock() - s.openAt; };
  /** ms of the opening; a skip leaps to its end, a decider has only the end */
  private opening = () => { const s = this.s!; return s.phase === "enter" ? Math.max(s.decider ? OPEN.shutter - 200 : 0, OPEN.end + this.ms()) : 1e9; };

  private enter(late: boolean, old: TeaState | null) {
    const s = this.s!, { still } = this.c, since = s.clock() - s.at;
    if (s.phase === "enter") {
      const o = this.opening(), walk = !still && o < 1500;
      for (const shop of this.shops) {
        for (const a of shop.actors) this.leave(a, true);
        shop.team.forEach((av, k) => {
          const x = shop.x + SEAT[k]! * shop.m;
          if (o >= OPEN.go || still) return this.stand(shop, k);
          av.rest(0); av.root.visible = true; av.setExpr("smile");
          if (!walk) return av.place(x, SEAT_Z, 0);
          // one behind the other from the side, the one with the longest way first
          const from = shop.x - shop.m * (HALF + 0.6 + (2 - k) * 0.76); av.place(from, SEAT_Z, (shop.m * Math.PI) / 2);
          av.moveTo([{ x: from, z: SEAT_Z }, ...curve([[from, SEAT_Z], [x - shop.m * 0.3, SEAT_Z], [x, SEAT_Z]])], 1.48, () => av.face3(0));
        });
      }
    } else if (s.phase === "open") for (const shop of this.shops) shop.team.forEach((_, k) => this.stand(shop, k, !late));
    else if (s.phase === "count" || s.phase === "closing") for (const shop of this.shops) { if (late) shop.team.forEach((_, k) => this.stand(shop, k)); if (s.phase === "count" || (late && since > 2500)) for (const a of shop.actors) this.leave(a, true); }
    if (s.phase === "tree" && old?.phase === "count") for (const shop of this.shops) for (const a of shop.actors) this.leave(a, true);
    // the gong is heard before the room says so: what it has set off goes on
    if (s.phase !== "closing") this.did = new Set();
    this.shot(late || s.phase === "enter");
  }
  /** ms the music is behind the clock of the room: the closing waits for the gong, not the other way round */
  private behind = 0;
  private did = new Set<string>();
  private once(k: string) { if (this.did.has(k)) return false; this.did.add(k); return true; }
  private stand(shop: Shop, k: number, soft = false) {
    const av = shop.team[k]!; av.root.visible = true;
    const x = shop.x + STATION[k]! * shop.m, h = [0.1, -0.3, -0.12][k]! * shop.m;
    if (soft && Math.hypot(av.x - x, av.z - WORK_Z) < 0.05) return;
    av.place(x, WORK_Z, h); av.rest(0);
  }

  /** the difference between what was and what is, as something somebody does */
  private hear(shop: Shop, now: TeaShop, late: boolean) {
    const was = shop.now, s = this.s!, { still } = this.c, t = this.t, snap = late || still || !was;
    shop.now = now;
    const job = (k: number, kind: Job["kind"], secs: number, thing: Thing | null = null) => { if (!still && !late) { const j = shop.jobs[k]!; j.kind = kind; j.till = t + secs; j.thing = thing; } };
    if (was && !snap) {
      if (now.tanks.some((n, i) => n > was.tanks[i]! + 1)) { job(0, "pump", 1.26); }
      now.jam.forEach((j, k) => { if (j > was.jam[k]! && j > this.ms()) { this.c.say("tea.jam", shop.out(STATION[k]!, TOP, 0)); shop.team[k]!.play("Startled", { fade: 0.1, speed: 1.2 }); } });
      if (now.bin && now.bin.at !== was.bin?.at) shop.team[1]!.setExpr("sad", 1.4);
    }
    // cups
    for (const c of now.cups) {
      let x = shop.things.find((y) => y.used && y.id === c.id);
      if (!x) {
        x = shop.take(c) ?? undefined; if (!x) continue;
        x.o.position.set(TOWER[0] * shop.m, TOP + 0.03, TOWER[2]);
        if (!snap) job(1, "carry", 0.62, x);
      }
      const [to, where] = shop.spot(c, now.cups);
      if (x.where === where) continue;
      const from = x.where[0]; x.where = where;
      if (c.at === "bag") { shop.pack(x, true); if (!snap && from === "m") job(2, "load", 0.5, x); }
      if (c.at === "mach" && !snap) job(2, "load", 0.45, x);
      if (c.at === "belt" && from === "t") { shop.gate = 1; if (!snap) job(1, "pull", 0.7); }
      shop.send(x, to, snap ? 0 : from === "t" && c.at === "belt" ? 0.85 : from === where[0] ? 0.35 : 0.48, from === where[0] || (from === "t" && c.at === "belt") ? 0 : 0.16);
    }
    for (const x of shop.things) if (x.used && !now.cups.some((c) => c.id === x.id) && !shop.actors.some((a) => a.bag === x)) {
      const a = now.left && shop.actors.find((y) => y.guest?.id === now.left!.guest.id && y.guest.id !== now.seats[y.seat]?.id);
      if (a && !snap) { a.bag = x; if (!x.packed) shop.pack(x, true); job(2, "give", 0.6, x); } else shop.free(x);
    }
    if (now.no && now.no.at !== was?.no?.at && !snap) { const a = shop.actors.find((y) => y.state === "stand" && y.seat === now.no!.seat); if (a) { a.no = 1; a.av.setExpr("surprised", 1.1); } }
    // people
    for (const a of shop.actors) {
      if (!a.guest || a.state === "go" || a.state === "paid" || now.seats[a.seat]?.id === a.guest.id) continue;
      if (snap) { this.leave(a, true); continue; }
      const sold = now.left?.guest.id === a.guest.id;
      const out = t + (sold ? 0.78 : 0);
      if (sold) {
        this.c.say("tea.sold", shop.out(SEAT[a.seat]!, 1, SEAT_Z));
        a.av.setExpr("laugh", 2.4); shop.team[2]!.setExpr("smile", 1.5);
        // served before they have come to a stand: they take it where they are
        if (a.leg) { if (!a.av.root.visible) { this.leave(a, true); continue; } a.leg = null; a.av.drive({ x: a.av.x, z: a.av.z, h: a.av.h, v: 0, w: 0, dist: 0 }); }
        if (a.bag) { a.av.root.updateWorldMatrix(true, false); near(a.av, 0.02, 0.5, 0.27, V2); shop.send(a.bag, V2.sub(shop.root.position), 0.5, 0.2); }
      }
      this.leave(a, false, out - t);
    }
    now.seats.forEach((g, k) => { if (g && !shop.actors.some((a) => a.guest?.id === g.id)) this.come(shop, g, k, snap); });
    void s;
  }

  // ---------- customers ----------
  private come(shop: Shop, g: TeaGuest, k: number, snap: boolean) {
    const a = shop.actors.find((x) => x.state === "free") ?? shop.actors.filter((x) => x.state === "go").sort((x, y) => x.from - y.from)[0];
    if (!a) return;
    if (a.state !== "free") this.leave(a, true);
    a.look = g.avatar; a.guest = g; a.seat = k; a.no = a.shrug = a.until = 0; a.spin = a.then = null; a.looks = false; a.glance = this.t + 4 + Math.random() * 12; a.av.lookAt(null); a.av.setExpr("neutral"); a.av.rest(0);
    const x = shop.x + SEAT[k]! * shop.m, h = this.facing(a), closed = this.s!.phase === "enter" && this.opening() < OPEN.guests, wait = closed ? (OPEN.guests - this.opening()) / 1000 + k * 0.04 : 0;
    const gone = this.s!.phase === "closing" || this.s!.phase === "count";
    if (gone) return void this.leave(a, true);
    if (snap && !closed && !(this.s!.phase === "enter" && !this.c.still && this.opening() < OPEN.guests + 400)) { this.clothe(a); a.state = "stand"; a.leg = null; a.av.place(x, SEAT_Z, h); a.av.root.visible = true; return; }
    const from = -shop.m * this.edge, path = curve([[from, LANE], [x - shop.m * 0.5, LANE], [x - shop.m * 0.06, LANE - 0.18], [x, SEAT_Z]]);
    a.state = "come"; a.av.root.visible = false; a.av.place(from, LANE, (shop.m * Math.PI) / 2);
    a.leg = planLeg(path, (shop.m * Math.PI) / 2, SPEED); a.from = this.t + this.room(a, a.leg, wait);
  }
  /** to the counter, a little towards its middle */
  private facing = (a: Actor) => Math.PI - 0.14 * (a.side ? -1 : 1) * (1 - a.seat);
  private clothe(a: Actor) { if (a.av.code !== a.look) { a.av.wear(a.look); a.av.rest(0); } }
  /** seconds to wait until this way runs into nobody */
  private room(me: Actor, leg: Leg, least: number): number {
    // everybody's place at every tenth of a second from `least` on, each worked out once
    const STEP = 0.1, WAIT = 40, N = Math.ceil(leg.dur / STEP), mine = Array.from({ length: N + 1 }, (_, i) => { const p = sampleLeg(leg, Math.min(leg.dur, i * STEP)); return [p.x, p.z] as const; });
    const all = this.shops.flatMap((s) => s.actors).filter((a) => a !== me && a.state !== "free").map((a) => {
      const seen: (readonly [number, number] | null)[] = [];
      return (i: number) => {
        if (seen[i] !== undefined) return seen[i]!;
        const T = this.t + least + i * STEP;
        // whoever has been served stands until they go; then their way is planned around the others
        if (!a.leg) return (seen[i] = [a.av.x, a.av.z]);
        if ((a.state === "go" || a.state === "paid") && T - a.from > a.leg.dur) return (seen[i] = null);
        const q = sampleLeg(a.leg, Math.min(a.leg.dur, Math.max(0, T - a.from)));
        return (seen[i] = [q.x, q.z]);
      };
    });
    // an arm's length apart; where that would take too long, just not through each other
    for (const gap of [0.61, 0.48]) for (let w = 0; w < WAIT; w++) if (mine.every(([x, z], i) => all.every((at) => { const q = at(w + i); return !q || Math.hypot(x - q[0], z - q[1]) >= gap; }))) return least + w * STEP;
    return least + 0.6;
  }
  /** away to the own side, out of the picture */
  private leave(a: Actor, now: boolean, wait = 0) {
    const shop = this.shops[a.side]!;
    if (now) { if (a.bag) shop.free(a.bag); a.bag = null; a.guest = null; a.leg = null; a.state = "free"; a.spin = a.then = null; a.until = 0; a.av.lookAt(null); a.av.root.visible = false; a.av.place(shop.x - shop.m * 6, LANE); return; }
    const x = a.av.x, d = -shop.m, out = d * this.edge;
    a.spin = a.then = null; a.until = 0; a.av.lookAt(null); a.av.rest();
    const path = curve([[x, a.av.z], [x + d * 0.3, a.av.z + 0.62], [x + d * 0.85, AWAY], [out, AWAY]]);
    a.leg = planLeg(path, a.av.h, SPEED); a.state = "paid"; a.from = this.t; a.from = this.t + this.room(a, a.leg, wait);
  }
  private standing = (id: string) => (this.c.still ? [] : this.shops.flatMap((x) => x.actors).filter((a) => a.guest?.who === id && a.state === "stand" && !a.leg));
  private turn(id: string) { for (const a of this.standing(id)) if (!a.spin) this.round(a, !a.until); }
  /** round to the class, or back to the counter: always the same way round, so the two steps of the one lead back to where the other began */
  private round(a: Actor, out: boolean) {
    a.av.rest(0.15); a.av.lookAt(null);
    a.until = out ? this.t + Spin.secs + LOOK_S : 0;
    a.spin = new Spin(a.av, out ? this.facing(a) + Math.PI : this.facing(a), out ? null : { x: this.shops[a.side]!.x + SEAT[a.seat]! * this.shops[a.side]!.m, z: SEAT_Z });
  }
  /** their pupil does something on the phone */
  private emote(id: string, e: Emote) {
    for (const a of this.standing(id)) {
      // their faces are to the counter: first round to the class
      if (!a.until || a.spin) { a.then = e; if (!a.until) this.round(a, true); continue; }
      a.until = this.t + LOOK_S;
      a.av.lookAt(null);
      if (e === "wave") a.av.play("Wave"), a.av.setExpr("smile", 2);
      else if (e === "clap") a.av.play("Clap"), a.av.setExpr("smile", 2);
      else if (e === "jump") a.av.play("Hop"), a.av.setExpr("laugh", 1.4);
      else if (e === "laugh") a.av.setExpr("laugh", 2.2), (a.av.cock = 0.16);
      else a.av.play((["Dance_A", "Dance_B", "Dance_C"] as const)[a.seat]!, { fade: 0.2, then: () => a.av.rest() }), a.av.setExpr("laugh", 2);
    }
  }

  // ---------- every picture ----------
  update(dt: number) {
    const s = this.s;
    if (!s || !this.shops.length) return;
    if (s.phase === "enter") this.behind = 0; else if (s.phase === "open" && s.clock() < s.closesAt - 500) this.behind = gong.lag * 1000;
    if (s.paused) dt = 0;
    dt = Math.min(dt, 0.1);
    this.t += dt;
    for (const g of this.halves) g.position.x = 0;
    const { still } = this.c, c = s.clock(), since = c - s.at, o = this.opening(), match = s.phase === "open" || s.phase === "enter", gone = c - s.closesAt - this.behind, closing = s.phase === "count" ? 1e9 : s.phase === "closing" ? Math.max(0, gone) : s.phase === "open" && gone >= 0 ? gone : -1;
    if (this.key === s.key) this.acts(s, o, closing, since);
    this.peek(s, dt, c - s.openAt);
    this.shot(false);
    // the hour: morning to evening over the match
    const day = clamp((c - s.openAt) / (s.closesAt - s.openAt)), night = closing >= 0 ? 1 : s.phase === "enter" ? 0 : day;
    hour(night);
    let most = 0;
    this.shops.forEach((shop, i) => {
      // lamps
      const lamp = s.phase === "enter" ? ease((o - OPEN.lamp - i * 420) / 260) : closing >= 0 ? 1 - ease((closing - SHUT.lamps - i * 380) / 420) : 1, won = s.phase === "count" && s.winner === i ? ease((since - WON_MS) / 500) : 0;
      const on = Math.max(lamp, won * 0.9, 0); shop.on = on; most = Math.max(most, on); shop.light.set(on);
      // at the count both names are back, without light: everybody sees whose number runs
      const turned = s.phase === "count" ? 1 - ease(since / 450) : closing >= 0 ? ease((closing - SHUT.sign) / 700) : 0; shop.sign.rotation.x = -Math.PI * turned;
      shop.name.uniforms.uLit!.value = s.phase === "enter" && !s.decider ? clamp((o - OPEN.sign - i * 130) / 1500) : 1;
      shop.name.uniforms.uOn!.value = closing >= 0 && !won ? Math.max(0.0, 1 - clamp(closing / 500)) : 1;
      shop.closed.uniforms.uOn!.value = 0.75;
      const up = s.phase === "enter" ? ease((o - OPEN.shutter) / 900) : 1; shop.shutter.scale.y = Math.max(0.02, 1 - up * 0.98);
      // people stand in the light from the first step on
      const front = s.phase === "enter" ? Math.max(0.55 * clamp(o / 500), on) : closing >= 0 ? Math.max(on, 0.34) : 1;
      this.spots[i]!.intensity = 3.3 * front; this.spots[i]!.color.setRGB(1, 0.9 - 0.06 * night, 0.77 - 0.14 * night);
      (this.pools[i]!.material as THREE.ShaderMaterial).uniforms.k!.value = 0.4 * front;
      shop.machines(dt, this.t, still);
      const x = shop.x - shop.m * this.out; this.spots[i]!.position.x = x * 0.75; this.spots[i]!.target.position.x = this.pools[i]!.position.x = x;
    });
    for (const u of [LIGHT.uKeyC, LIGHT.uSky, LIGHT.uGround]) if (u !== LIGHT.uGround) (u.value as THREE.Color).multiplyScalar(0.12 + 0.88 * most);
    // behind them the sky of that hour: a street by day, and from the last customers on the dark stage
    const left = s.closesAt - c, light = s.decider || closing >= 0 ? 0 : s.phase === "enter" ? ease((o - OPEN.lamp) / (OPEN.shutter - OPEN.lamp)) : s.phase === "open" ? ease((left - TEA_LAST_MS + SINK_MS) / SINK_MS) : 0;
    const b = (this.back.material as THREE.ShaderMaterial).uniforms; sky(night, b.col!.value as THREE.Color); b.k!.value = (s.phase === "enter" ? 0.12 + 0.38 * ease((o - OPEN.lamp) / 1800) : match ? 0.5 : closing >= 0 ? 0.3 : 0.2) * (1 - light);
    this.street.set(light, b.col!.value as THREE.Color, night, this.out); for (const p of this.pools) (p.material as THREE.ShaderMaterial).uniforms.k!.value *= 1 - 0.8 * light;
    this.discs.begin();
    for (const shop of this.shops) { shop.team.forEach((av, k) => this.work(shop, av, k, dt, closing, since)); for (const a of shop.actors) this.customer(shop, a, dt); }
    this.discs.end();
    // those who will come next dress one a picture, once their clothes are sewn
    const bare = this.shops.flatMap((x) => x.actors).find((a) => a.state === "come" && !a.av.root.visible && a.av.code !== a.look && !this.later.includes(a.look)); if (bare) this.clothe(bare);
    this.fumes(dt);
    this.halves.forEach((g, i) => { g.position.x = (i ? 1 : -1) * this.out; });
    this.pin();
  }
  /** somebody's own view between the two shops, and both of them a little further out */
  private peek(s: TeaState, dt: number, ms: number) {
    if (!this.look) return;
    const on = s.phase === "open" && s.pov && s.shops && this.key === s.key && ms < s.closesAt - s.openAt;
    this.look.update(dt, on ? { ms, len: s.closesAt - s.openAt, key: s.key, match: this.matches(s.key), clear: s.clear, shops: s.shops!, people: s.teams.map((t) => t.seats), label: s.pov! } : null);
    this.out = this.look.open * APART;
  }
  private keys: string[] = [];
  private matches(key: string) { if (this.keys.at(-1) !== key) this.keys.push(key); return this.keys.length; }
  /** things that happen once at their moment of the clock */
  private acts(s: TeaState, o: number, closing: number, since: number) {
    const { still } = this.c;
    if (s.phase === "enter") {
      if (!still && o >= OPEN.sign && o < OPEN.sign + 400 && this.once("sign")) { this.c.say("tea.sign"); for (const shop of this.shops) shop.team.forEach((av) => av.lookAt({ x: shop.x * 1.02, y: 2.9, z: 2.9 })); }
      for (const i of [0, 1]) if (o >= OPEN.lamp + i * 420 && o < OPEN.lamp + i * 420 + 300 && this.once(`lamp${i}`)) this.c.say("tea.lamp", this.shops[i]!.out(0, 2, 0));
      if (o >= OPEN.go && o < OPEN.shutter && this.once("go")) for (const shop of this.shops) shop.team.forEach((av, k) => {
        av.lookAt(null); const to = shop.x - shop.m * (HALF + 0.85);
        av.moveTo([{ x: av.x, z: av.z }, ...curve([[av.x, av.z], [av.x - shop.m * 0.3, av.z], [to, SEAT_Z]])], 2.3 + k * 0.35, () => { av.root.visible = false; });
      });
      if (o >= OPEN.shutter && o < OPEN.shutter + 500 && this.once("shutter")) this.c.say("tea.shutter");
      if (o >= OPEN.shutter && this.once("in")) for (const shop of this.shops) shop.team.forEach((av, k) => { av.lookAt(null); this.stand(shop, k); if (!still) { av.setExpr("laugh", 1.8); if (k === 2) av.play("Wave"); } });
    }
    if (closing >= 0 && s.phase !== "count") {
      if (closing > SHUT.shrug && this.once("shrug")) for (const shop of this.shops) for (const a of shop.actors) { if (a.state === "stand") (a.shrug = this.t), a.av.setExpr("sad", 2.5); else if (a.state === "come") this.leave(a, true); }
      if (closing > SHUT.leave && this.once("leave")) for (const shop of this.shops) for (const a of [...shop.actors].sort((x, y) => x.seat - y.seat)) if (a.state === "stand") { this.leave(a, still); }
    }
    if (s.phase === "count" && since > WON_MS && s.winner !== null && this.once("won")) for (const shop of this.shops) {
      const won = shop.side === s.winner;
      shop.team.forEach((av) => { av.setExpr(won ? "laugh" : "smile"); if (!still) setTimeout(() => { if (!this.dead) av.play(won ? "Cheer" : "Clap", { fade: 0.15 }); }, av.id.charCodeAt(2) * 90 % 300); });
      if (won) this.c.say("tea.sign");
    }
  }

  private work(shop: Shop, av: Avatar, k: number, dt: number, closing: number, since: number) {
    if (!av.root.visible) return;
    const s = this.s!, t = this.t, n = shop.now, { still } = this.c, inside = av.z < FRONT;
    const jam = inside && s.phase === "open" && !!n && n.jam[k]! > this.ms(); shop.jamOn[k] = jam ? Math.min(1, shop.jamOn[k]! + dt * 9 + (still ? 1 : 0)) : Math.max(0, shop.jamOn[k]! - dt * 6);
    if (jam && dt > 0) { if (av.moving === false) av.setExpr("worried", 0.3); this.puff(shop, k, dt); }
    av.update(still ? 0 : dt);
    if (!inside) { this.discs.put(av.x - shop.m * this.out, 0, av.z, 0.8); return; }
    if (still && closing >= 0) return;
    if (av.busy && !jam) return;
    shop.jamT[k] = jam ? shop.jamT[k]! + dt : 0;
    const j = shop.jobs[k]!, busy = t < j.till, both = (l: THREE.Vector3, r: THREE.Vector3, w = 1) => { reach(av, "l", l, w); reach(av, "r", r, w); };
    void since;
    if (closing >= 0) return;
    if (jam) { // a start, then both hands at the head, and the head says no
      const w = still ? 1 : ease((shop.jamT[k]! - 0.25) / 0.2); if (!w) return;
      av.bone("head").rotateY(Math.sin(t * 7) * 0.16 * w); return both(near(av, 0.5, 1.02, 0.2, V), near(av, -0.5, 1.02, 0.2, V2), w);
    }
    if (s.phase !== "open" && s.phase !== "enter") return;
    const right = shop.m; // what lies towards the street is on the left hand of the shop on the left
    if (k === 0) { const y = pumpHandle(shop.pumped) + 0.155, x = PUMP_AT[0]; return both(shop.out(x + 0.07 * right, y, PUMP_AT[2], V), shop.out(x - 0.07 * right, y, PUMP_AT[2], V2)); }
    if (k === 1) {
      const outer = right > 0 ? "r" : "l", inner = right > 0 ? "l" : "r";
      if (busy && j.kind === "carry" && j.thing) { V.copy(j.thing.o.position).add(shop.root.position); V.y += 0.13; reach(av, inner, V2.copy(V).setX(V.x + 0.07 * right), 1); reach(av, outer, V.setX(V.x - 0.07 * right), 1); return; }
      if (busy && j.kind === "pull") { reach(av, inner, shop.out(GATE_X - 0.12, TOP + 0.3, LINE_Z - 0.1, V), 1); reach(av, outer, shop.out(-0.2, TOP + 0.06, -0.3, V2), 1); return; }
      reach(av, outer, shop.out(TOWER[0] + 0.08, n?.brew != null ? TOP + 0.36 : TOP + 0.14, TOWER[2] + 0.02, V), 1);
      reach(av, inner, shop.out(0.12, TOP + 0.05 + (n?.brew != null ? 0.02 * Math.sin(t * 6) : 0), -0.32, V2), 1);
      return;
    }
    const outer = right > 0 ? "r" : "l", inner = right > 0 ? "l" : "r";
    if (busy && (j.kind === "give" || j.kind === "load") && j.thing) { V.copy(j.thing.o.position).add(shop.root.position); V.y += 0.16; if (V.distanceTo(av.root.position) < 1.25) { reach(av, outer, V, 1); return reach(av, inner, V2.copy(V).setX(V.x + 0.12 * right), 1); } }
    reach(av, outer, n?.readyAt != null ? shop.out(MACH[0] + 0.3, TOP + 0.3, MACH[2] - 0.02, V) : shop.out(1.14, TOP + 0.05, -0.3, V), 1);
    reach(av, inner, shop.out(1.46, TOP + 0.05, -0.3, V2), 1);
  }

  private customer(shop: Shop, a: Actor, dt: number) {
    if (a.state === "free") return;
    const av = a.av, t = this.t, { still } = this.c;
    if (a.state === "paid" && t >= a.from) { if (still) return this.leave(a, true); a.state = "go"; }
    if (a.leg && t >= a.from) {
      const u = t - a.from, p = sampleLeg(a.leg, u); if (!av.root.visible) this.clothe(a); av.root.visible = true;
      if (u >= a.leg.dur) { if (a.state === "go") return this.leave(a, true); a.leg = null; a.state = "stand"; av.drive({ x: p.x, z: p.z, h: p.h, v: 0, w: 0, dist: p.s }); av.face3(this.facing(a)); }
      else av.drive({ x: p.x, z: p.z, h: p.h, v: p.v, w: 0, dist: p.s });
    }
    if (!av.root.visible) return;
    const turning = a.spin;
    turning?.step(still ? Spin.secs : dt);
    av.update(still ? 0 : dt);
    turning?.pose();
    if (turning?.over) { a.spin = null; const e = a.then; a.then = null; if (e && a.until && a.guest?.who) this.emote(a.guest.who, e); }
    else if (!turning && a.until && t > a.until && a.state === "stand") this.round(a, false);
    if (a.state === "stand" && !a.leg && !a.until && !a.spin && a.guest && !a.guest.who && t > a.glance && !still) this.glance(shop, a);
    this.discs.put(av.x - shop.m * this.out, 0, av.z, 0.8);
    if (a.no > 0) { a.no = Math.max(0, a.no - dt / 1.1); av.bone("head").rotateY(Math.sin(a.no * 21) * 0.42 * Math.min(1, a.no * 3)); }
    if (a.shrug && !a.leg) { const k = ease((t - a.shrug) / 0.22) * ease((0.95 - (t - a.shrug)) / 0.25); reach(av, "l", near(av, 0.34, 0.66, 0.1, V), k); reach(av, "r", near(av, -0.34, 0.66, 0.1, V2), k); av.cock = k > 0.1 ? 0.22 : 0; }
    if (a.bag) {
      const held = a.state === "go" || a.bag.t >= 1, lift = a.state === "go" ? 0.44 : 0.5;
      near(av, 0.02, lift, 0.27, V2);
      if (held) { a.bag.o.position.copy(V2).sub(shop.root.position); a.bag.o.rotation.y = av.h; }
      const top = V.copy(a.bag.o.position).add(shop.root.position); const k = held ? 1 : ease(a.bag.t * 1.8);
      reach(av, "l", near(av, 0.1, 0, 0, V2).setY(top.y + 0.1).add(new THREE.Vector3(Math.sin(av.h) * 0.25, 0, Math.cos(av.h) * 0.25)), k);
      reach(av, "r", near(av, -0.07, 0, 0, V2).setY(top.y + 0.1).add(new THREE.Vector3(Math.sin(av.h) * 0.25, 0, Math.cos(av.h) * 0.25)), k);
    }
  }

  /** the computer's people only look at a friend now and then */
  private glance(shop: Shop, a: Actor) {
    const near = shop.actors.filter((x) => x !== a && x.state === "stand" && Math.abs(x.seat - a.seat) === 1), f = near[Math.floor(Math.random() * near.length)];
    if (f && a.glance > 0 && !a.looks) { a.looks = true; a.av.lookAt({ x: f.av.x, y: 1.05, z: f.av.z }); a.glance = this.t + 1.4 + Math.random(); }
    else { a.looks = false; a.av.lookAt(null); a.glance = this.t + 7 + Math.random() * 12; }
  }

  // ---------- smoke ----------
  private owed = 0;
  private puff(shop: Shop, k: number, dt: number) {
    this.owed += dt * 13;
    while (this.owed > 1 && this.smoke.length < 48) { this.owed -= 1; const x = [PUMP_AT[0] + 0.44, GATE_X, MACH[0]][k]!, z = [-0.95, -0.2, MACH[2]][k]!; shop.out(x + (Math.random() - 0.5) * 0.16, TOP + [0.42, 0.4, 0.6][k]!, z, V); this.smoke.push({ x: V.x, y: V.y, z: V.z, r: 0.09 + Math.random() * 0.08, t: 0, life: 0.9 + Math.random() * 0.5 }); }
    this.owed = Math.min(this.owed, 2);
  }
  private fumes(dt: number) {
    const m = this.puffs; if (!m) return;
    this.smoke = this.smoke.filter((p) => (p.t += dt) < p.life);
    this.smoke.forEach((p, i) => { const k = p.t / p.life, s = p.r * Math.min(1, k * 5) * (1 + k * 0.9) * (k > 0.6 ? (1 - k) / 0.4 : 1); m.setMatrixAt(i, M4.compose(V.set(p.x + Math.sign(p.x) * this.out + Math.sin(p.t * 3 + i) * 0.03, p.y + p.t * 0.55, p.z + 0.05), Q0, V2.setScalar(Math.max(0.001, s)))); });
    m.count = this.smoke.length; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true;
  }

  // ---------- where the page writes ----------
  /** the cards of the orders stand before the feet: `[data-pin="side.seat"]`, and how much room there is over the signs and under the feet */
  private pin() {
    const { camera } = this.c.stage, { w, h } = this.c.stage.size, box = this.c.el.parentElement;
    if (!box || !w) return;
    camera.updateMatrixWorld();
    const at = (x: number, y: number, z: number) => { V.set(x, y, z).project(camera); return [(V.x / 2 + 0.5) * w, (0.5 - V.y / 2) * h] as const; }, [, top] = at(0, HEAD + 0.72, FRONT), [x0, foot] = at(-MID - this.out, 0, SEAT_Z + 0.24), [x1] = at(-MID - this.out + SEAT[2], 0, SEAT_Z + 0.24), key = `${top.toFixed(1)} ${foot.toFixed(1)} ${x0.toFixed(1)}`;
    if (key === this.pinned) return;
    this.pinned = key;
    const u = h / w > 0.01 ? 1 : 1, st = box.style; if (!this.out) st.setProperty("--over", `${(top * u).toFixed(1)}px`); st.setProperty("--foot", `${foot.toFixed(1)}px`); st.setProperty("--seat", `${(x1 - x0).toFixed(1)}px`);
    for (const side of [0, 1] as const) for (const k of [0, 1, 2]) { const shop = this.shops[side]!; st.setProperty(`--x${side}${k}`, `${at(shop.x - shop.m * this.out + SEAT[k]! * shop.m, 0, SEAT_Z + 0.24)[0].toFixed(1)}px`); }
  }
  people = () => this.shops.flatMap((s) => [...s.team, ...s.actors.map((a) => a.av)]);
  /** for the check script: who stands or walks where */
  probe = () => this.shops.map((s) => ({ actors: s.actors.filter((a) => a.state !== "free" && a.av.root.visible).map((a) => ({ id: a.guest?.id, state: a.state, x: a.av.x - s.m * this.out, z: a.av.z, h: a.av.h, out: !!a.until, spin: !!a.spin, on: a.spin?.on ?? null, up: new THREE.Vector3(0, 1, 0).applyQuaternion(a.av.bone("chest").getWorldQuaternion(new THREE.Quaternion())).y, feet: ["foot.l", "foot.r"].map((n) => { const p = a.av.bone(n).getWorldPosition(new THREE.Vector3()); return [p.x, p.y, p.z]; }), seat: a.seat, side: s.side })), team: s.team.map((a) => [a.x - s.m * this.out, a.root.position.y, a.z]), things: s.things.filter((t) => t.used).length }));
  /** the same for the look over a shoulder */
  povProbe = () => (this.look ? { ...this.look.probe(), out: this.out } : null);
  dispose() {
    this.dead = true; this.off?.(); this.look?.dispose();
    for (const a of this.people()) a.dispose();
    for (const s of this.shops) { for (const t of s.things) t.cup.dispose(); s.light.dispose(); }
  }
}
void WALK_MS;

/** a smooth way through these points, one every few cm */
function curve(p: [number, number][]): { x: number; z: number }[] {
  const c = new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal"), n = Math.max(6, Math.round(c.getLength() / 0.06));
  return c.getSpacedPoints(n).map((v) => ({ x: v.x, z: v.z }));
}
const SKY = [["#f0a27a", 0], ["#ffd9a0", 0.16], ["#9fc4e8", 0.34], ["#8fb4dd", 0.56], ["#f08a52", 0.76], ["#5a4a94", 0.9], ["#2c2a66", 1]].map(([c, k]) => [new THREE.Color(c as string), k as number] as const);
function sky(k: number, into: THREE.Color) { const i = Math.max(1, SKY.findIndex((x) => x[1] >= k)), a = SKY[i - 1]!, b = SKY[i]!; into.copy(a[0]).lerp(b[0], clamp((k - a[1]) / (b[1] - a[1]))); }
