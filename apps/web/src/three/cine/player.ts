/**
 * Plays edits (take.ts) with any pupils: figures, camera, lamps and air at second t. Knows nothing of the page around it.
 * `Theatre` is the set of the night scenes.
 */
import * as THREE from "three";
import type { Stage3D } from "../stage";
import { Beam, boards, curtain, Dust, filmCurve, foreground, Haze, Paper, type Edge } from "./look";
import type { Figure } from "./figure";
import type { Edit, Take } from "./take";

/** the quiz's hue, three steps of it */
export interface Hue { dark: THREE.Color; mid: THREE.Color; light: THREE.Color }
/** strength 0 … 1; `key_x`, `key_z` = where the key points, `back_x` = where the lamp behind points */
export interface Lamps { back: number; rim: number; key: number; fill: number; wash: number; haze: number; key_x: number; key_z: number; back_x: number; back_z: number; /** how many the key has to reach: 0 = one person */ wide: number }
export const lampsOff = (): Lamps => ({ back: 0, rim: 0, key: 0, fill: 0, wash: 0, haze: 0, key_x: 0, key_z: 0, back_x: 0, back_z: 0, wide: 0 });
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), OFF = V(0.13, -0.35, 0.42);
const BACK = [V(-0.75, 3.7, -3.1), V(0.1, 0.3, -0.35)] as const, KEY = [V(-2.45, 1.95, 2.7), V(0, 0.72, 0)] as const, WARM = new THREE.Color(0xffe6c4);

/** An empty stage at night: boards, a heavy curtain far behind, a lamp behind the figure, the key on the far side of the face. */
export class Theatre {
  readonly group = new THREE.Group();
  /** what the figures get from the lamps behind them */
  readonly edge: Edge = { dirs: [new THREE.Vector3(-0.55, 0.5, -0.67), new THREE.Vector3(0.86, 0.22, -0.46)], now: [new THREE.Color(), new THREE.Color()] };
  private pale: THREE.Color;
  private back: THREE.SpotLight;
  private rim: THREE.SpotLight | null = null;
  private key: THREE.SpotLight;
  private wash: THREE.SpotLight;
  private fill: THREE.HemisphereLight;
  private beams: Beam[];
  private haze: Haze[];
  private dust: Dust;
  private paper: Paper | null;
  private wing: ReturnType<typeof foreground>;
  private feet: THREE.InstancedMesh;
  private cloth: THREE.Mesh;
  private m = new THREE.Matrix4();
  private from = V(0, 0, 0);
  private to = V(0, 0, 0);

  constructor(hue: Hue, weak: boolean, calm: boolean, people = 1) {
    const g = this.group, B = BACK, K = KEY, warm = WARM, pale = hue.light.clone().lerp(new THREE.Color(0xffffff), 0.35);
    this.pale = pale;
    const spot = (c: THREE.Color, from: THREE.Vector3, to: THREE.Vector3, angle: number, soft: number, shadow: number) => {
      const l = new THREE.SpotLight(c, 0, 0, angle, soft, 0);
      l.position.copy(from);
      l.target.position.copy(to);
      if (shadow) {
        l.castShadow = true;
        l.shadow.mapSize.set(shadow, shadow);
        l.shadow.camera.near = 1.2;
        l.shadow.camera.far = 9;
        l.shadow.bias = -0.0006;
        l.shadow.normalBias = 0.012;
        l.shadow.radius = 5;
        l.shadow.intensity = 0.72;
      }
      g.add(l, l.target);
      return l;
    };
    this.back = spot(pale, ...B, 0.42, 0.9, weak ? 0 : 1024);
    this.key = spot(warm, ...K, 0.27, 0.55, weak ? 0 : 1024);
    this.wash = spot(hue.light, V(0.4, 3.6, 1.6), V(0.1, 1.0, -3.9), 0.52, 1, 0);
    if (!weak) this.rim = spot(pale, V(2.4, 1.5, -2.2), V(0, 0.75, 0), 0.4, 0.9, 0);
    this.fill = new THREE.HemisphereLight(pale, 0xb08a6a, 0);
    g.add(this.fill);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 13).rotateX(-Math.PI / 2), boards(hue.mid.clone().lerp(new THREE.Color(0x6b4a34), 0.6).multiplyScalar(0.62)));
    floor.position.z = 0.6;
    floor.receiveShadow = true;
    const cloth = curtain(19, 5.2, -4.1, new THREE.MeshStandardMaterial({ color: hue.mid, roughness: 0.85, side: THREE.DoubleSide, dithering: true }));
    this.cloth = curtain(1.6, 3.4, 0.66, cloth.material as THREE.Material); // in front of the whole figure, the brim of a wide hat too
    this.cloth.scale.z = 0.5;
    this.cloth.castShadow = true;
    this.cloth.visible = false;
    g.add(floor, cloth, this.cloth);

    this.beams = [new Beam(B[0], B[1].clone().add(OFF), 0.12, 1.45, pale), new Beam(K[0], K[1].clone().add(V(0, -0.45, 0)), 0.1, 0.92, warm)];
    this.haze = (weak ? [[0, 0.9, -2.7, 5.5, 3.2]] : [[-0.4, 0.95, -3.2, 6.5, 3.6], [0.9, 0.7, -2.5, 4.4, 2.4], [-1.2, 0.5, -1.2, 3.2, 1.5]]).map(([x, y, z, w, h], i) => new Haze(x!, y!, z!, w!, h!, hue.light, i * 3.7 + 1));
    this.dust = new Dust(weak ? 160 : 520, [{ from: B[0], to: B[1], cos: Math.cos(0.4), color: pale }, { from: K[0], to: K[1], cos: Math.cos(0.26), color: warm }]);
    this.paper = calm ? null : new Paper(weak ? 50 : 130, [new THREE.Color(0xffffff), new THREE.Color(0xf2c14e), hue.light, new THREE.Color(0xf6e3b4)]);
    this.wing = foreground(1.14, 0.3, 2.75, hue.dark.clone().multiplyScalar(0.25), hue.light);
    g.add(...this.beams.map((b) => b.mesh), ...this.haze.map((h) => h.mesh), this.dust.points, this.wing.mesh);
    if (this.paper) g.add(this.paper.mesh);

    // where a shoe meets the boards no lamp gets in
    this.feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: "varying vec2 q; varying float a; void main(){ q = uv * 2.0 - 1.0; a = instanceMatrix[1][1]; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }",
      fragmentShader: "varying vec2 q; varying float a; void main(){ float d = 1.0 - smoothstep( 0.0, 1.0, length( q ) ); gl_FragColor = vec4( 0.0, 0.0, 0.0, 0.75 * d * a ); }",
    }), people * 2);
    this.feet.frustumCulled = false;
    this.feet.renderOrder = 1;
    g.add(this.feet);
  }
  /** `side` = the key comes from the left (1) or the right (−1) of the audience; `since` = seconds since the paper was let go; `wing` = the curtain before the lens */
  set(l: Lamps, t: number, o: { side: number; since: number; px: number; wing: boolean; /** right edge of a curtain at the front, to look round */ cloth?: number }) {
    const { side, since, px } = o;
    this.from.set(KEY[0].x * side + l.key_x, KEY[0].y, KEY[0].z + l.key_z);
    this.to.set(l.key_x, KEY[1].y, l.key_z);
    this.key.position.copy(this.from);
    this.key.target.position.copy(this.to);
    this.dust.aim(1, this.from, this.to);
    this.to.y -= 0.45;
    this.beams[1]!.aim(this.from, this.to);
    this.from.set(BACK[0].x + l.back_x, BACK[0].y, BACK[0].z + l.back_z);
    this.to.set(BACK[1].x + l.back_x, BACK[1].y, BACK[1].z + l.back_z);
    this.back.position.copy(this.from);
    this.back.target.position.copy(this.to);
    this.dust.aim(0, this.from, this.to);
    this.to.add(OFF);
    this.beams[0]!.aim(this.from, this.to);
    this.key.angle = 0.27 + 0.26 * l.wide;
    this.beams[1]!.mesh.visible = l.wide < 0.5;
    this.back.intensity = 4.2 * l.back;
    this.edge.now[0]!.copy(this.pale).multiplyScalar(2.6 * l.back);
    this.edge.now[1]!.copy(this.pale).multiplyScalar(1.5 * l.rim);
    if (this.rim) this.rim.intensity = 1.9 * l.rim;
    this.key.intensity = 5.4 * l.key;
    this.wash.intensity = 2 * l.wash;
    // never quite nothing: a breath of the hue lets the clothes be guessed at
    this.fill.intensity = 0.32 * l.back + 0.95 * l.fill;
    this.beams[0]!.set(0.7 * l.back * (0.4 + 0.6 * l.haze), t);
    this.beams[1]!.set(0.13 * l.key * (0.4 + 0.6 * l.haze), t);
    this.haze.forEach((h, i) => h.set((i ? 0.08 : 0.12) * l.haze * l.back + 0.05 * l.wash, t));
    this.dust.set([1.4 * l.back, 0.6 * l.key], t, px);
    this.wing.mesh.visible = o.wing;
    this.cloth.visible = o.cloth !== undefined;
    if (o.cloth !== undefined) {
      this.cloth.position.x = o.cloth - 0.8;
      this.cloth.updateMatrixWorld(); // nobody else does: a print is one single picture, and there the curtain hung where it was made
    }
    this.wing.set(l.back);
    this.paper?.set(since, 1);
  }
  /** shoes from the i-th on are not there */
  shoes(i: number) {
    this.feet.count = i;
    this.feet.instanceMatrix.needsUpdate = true;
  }
  shoe(i: number, x: number, z: number, yaw: number, up: number) {
    const k = Math.max(0, 1 - up * 14), s = Math.sin(yaw), c = Math.cos(yaw), w = 0.15, d = 0.24;
    this.m.set(w * c, 0, d * s, x, 0, k, 0, 0.004 + (i % 6) * 0.001, -w * s, 0, d * c, z, 0, 0, 0, 1);
    this.feet.setMatrixAt(i, this.m);
  }
}

/** one role in an edit: who, which act, where */
export interface Part { fig: Figure; take: Take; act: string; x: number; z: number; h: number; at: number; mirror?: boolean; y?: number }
/** an edit with its people */
export interface Piece { take: Take; id: string; edit: Edit; parts: Part[]; /** a camera that is worked out here instead of made in Blender: sets place, turn and height of the frame, says which set-up it is */ view?: (t: number) => string }
/** the edit `id` of a take, cast: role → figure. An act written as a family (`peek`) goes to the one that suits the person */
export function castEdit(take: Take, id: string, who: (role: string) => Figure | undefined, pick: (act: string, f: Figure) => string = (a) => a): Piece {
  const edit = take.edits[id]!;
  return { take, id, edit, parts: edit.cast.flatMap(([role, act, x, z, h, at]) => {
    const fig = who(role);
    return fig ? [{ fig, take, act: pick(act, fig), x, z, h: (h * Math.PI) / 180, at }] : [];
  }) };
}

/** the top of the crate (host/live/cine.ts), whose middle is 14 cm behind the act */
const TOP = 0.296;
export class Player {
  shot = "";
  piece: Piece | null = null;
  private lamps = lampsOff();
  private v = new THREE.Vector3();
  private d = new THREE.Vector3();
  /** how far the picture reaches, against the 16:9 it was composed for */
  private open = 1;
  private shift = 0;

  constructor(private stage: Stage3D, private set: Theatre, readonly figs: readonly Figure[]) {
    filmCurve(stage.renderer);
    stage.director.on = false;
    stage.scene.matrixWorldAutoUpdate = false;
    for (const f of figs) f.av.root.visible = false;
    this.layout();
  }
  dispose() {
    for (const f of this.figs) f.dispose();
  }
  layout() {
    const { w, h } = this.stage.size, a = w / h, wide = 16 / 9;
    // narrower than composed: some more room at the sides, some more above; upright the figure stands in the middle
    this.open = a < wide ? (wide / a) ** 0.8 : 1;
    this.shift = a < 1 ? 1 : 0;
  }
  /** this edit from now on */
  cue(p: Piece) {
    if (this.piece === p) return;
    this.piece = p;
    for (const f of this.figs) f.av.root.visible = false;
    for (const x of p.parts) x.fig.perform(x.take, x.act, { mirror: x.mirror }), x.fig.place(x.x, x.z, x.h, x.y), /^(wait|second)/.test(x.act) && x.fig.sit(TOP, -0.14);
  }
  /** everybody and everything at second t of the edit */
  seek(t: number) {
    const p = this.piece;
    if (!p) return;
    // whoever comes later is not there at all before: they come in from outside the picture
    for (const x of p.parts) x.fig.av.root.visible = t >= x.at || !/^late/.test(x.act), x.fig.seek(t - x.at, false);
    // joints of everybody once; the renderer does not do it again
    this.stage.scene.updateMatrixWorld();
    for (const x of p.parts) x.fig.read();
    this.view(t);
    this.light(t);
  }
  private view(t: number) {
    const { stage, piece } = this, { take, id, edit, view } = piece!, cam = stage.camera, { w, h } = stage.size;
    if (view) this.shot = view(t);
    else {
      const i = take.shotAt(id, t);
      this.shot = edit.shots[i]!.id;
      cam.fov = (Math.atan(Math.tan((take.camera(id, i, t, cam) * Math.PI) / 360) * this.open) * 360) / Math.PI;
    }
    cam.aspect = w / h;
    cam.near = 0.12;
    cam.far = 24;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (this.shift && !view) {
      // upright: the lens looks past its middle, so that the figure stands in it
      this.v.set(edit.marks.look ?? 0, 0.7, 0).project(cam);
      cam.projectionMatrix.elements[8]! += this.v.x * this.shift;
      cam.projectionMatrix.elements[9]! += this.shot === "feet" ? 0 : -0.24;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
  }
  private light(t: number) {
    const { take, id, edit, parts } = this.piece!, L = this.lamps;
    for (const k in L) L[k as keyof Lamps] = take.lamp(id, k, t);
    this.set.set(L, t, { side: (edit.marks.side ?? 1) * (t >= (edit.marks.turn ?? Infinity) ? -1 : 1), since: edit.marks.joy === undefined || edit.marks.plain ? -1 : t - edit.marks.joy - 0.15, px: this.stage.renderer.domElement.height, wing: this.shot === "dark", cloth: edit.marks.cloth });
    let n = 0;
    for (const { fig } of parts) if (fig.av.root.visible) for (const k of [2, 6]) {
      const at = fig.legs[k]!, to = fig.legs[k + 1]!;
      this.d.copy(to).sub(at);
      const l = Math.hypot(this.d.x, this.d.z) || 1;
      this.set.shoe(n++, at.x + (this.d.x / l) * 0.02, at.z + (this.d.z / l) * 0.02, Math.atan2(this.d.x, this.d.z), Math.max(0, at.y - 0.078));
    }
    this.set.shoes(n);
  }
}
