/**
 * Plays a take (take.ts) with any pupil: figure, camera, lamps and air at second t. Knows nothing of the page around it.
 * `theatre` is the set of the winner's scene; the next scene brings its own set and the same player.
 */
import * as THREE from "three";
import type { Avatar, Expression, Personality } from "../avatars";
import type { Stage3D } from "../stage";
import { Beam, boards, curtain, Dust, drapedMaterial, figureMaterial, filmCurve, foreground, Haze, Paper, type Edge } from "./look";
import { drapes, refine } from "./refine";
import type { Act, Take } from "./take";

/** which performance somebody gives, and what their face does when the script says "smile" */
export type Nature = Exclude<Personality, "sleepy" | "dramatic">;
/** the user wants neither a sleepy nor an over-excited winner */
export const natureOf = (p: Personality): Nature => (p === "sleepy" ? "sweet" : p === "dramatic" ? "silly" : p);
export const CAST: Record<Nature, { act: string; face: Record<string, Expression> }> = {
  confident: { act: "proud", face: { walk: "neutral", light: "neutral", name: "smile", smile: "proud", joy: "laugh" } },
  cool: { act: "proud", face: { walk: "neutral", light: "neutral", name: "smile", smile: "wink", joy: "proud" } },
  shy: { act: "shy", face: { walk: "shy", fright: "surprised", light: "worried", name: "surprised", ask: "worried", smile: "shy", joy: "laugh" } },
  sweet: { act: "shy", face: { walk: "neutral", fright: "surprised", light: "worried", name: "surprised", ask: "smile", smile: "laugh", joy: "laugh" } },
  silly: { act: "bouncy", face: { walk: "smile", fright: "surprised", light: "neutral", name: "surprised", smile: "laugh", joy: "laugh" } },
};
/** seconds the eyes are shut in a blink */
const BLINK = 0.12;

/** the quiz's hue, three steps of it */
export interface Hue { dark: THREE.Color; mid: THREE.Color; light: THREE.Color }
export interface Lamps { back: number; rim: number; key: number; fill: number; wash: number; haze: number }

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
  private m = new THREE.Matrix4();

  constructor(hue: Hue, weak: boolean, calm: boolean) {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), g = this.group;
    const warm = new THREE.Color(0xffe6c4), pale = hue.light.clone().lerp(new THREE.Color(0xffffff), 0.35);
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
    const B = [V(-0.75, 3.7, -3.1), V(0.1, 0.3, -0.35)] as const, K = [V(-2.45, 1.95, 2.7), V(0, 0.72, 0)] as const;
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
    g.add(floor, cloth);

    this.beams = [new Beam(B[0], B[1].clone().add(V(0.13, -0.35, 0.42)), 0.12, 1.45, pale), new Beam(K[0], K[1].clone().add(V(0, -0.45, 0)), 0.1, 0.92, warm)];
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
    }), 2);
    this.feet.frustumCulled = false;
    this.feet.renderOrder = 1;
    g.add(this.feet);
  }
  set(l: Lamps, t: number, shot: string, since: number, px: number) {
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
    this.wing.mesh.visible = shot === "dark";
    this.wing.set(l.back);
    this.paper?.set(since, 1);
  }
  shoe(i: number, x: number, z: number, yaw: number, up: number) {
    const k = Math.max(0, 1 - up * 14), s = Math.sin(yaw), c = Math.cos(yaw), w = 0.15, d = 0.24;
    this.m.set(w * c, 0, d * s, x, 0, k, 0, 0.004 + i * 0.001, -w * s, 0, d * c, z, 0, 0, 0, 1);
    this.feet.setMatrixAt(i, this.m);
    this.feet.instanceMatrix.needsUpdate = true;
  }
}

export class Player {
  readonly act: Act;
  readonly name: string;
  shot = "";
  private pose: (t: number) => void;
  private face: Record<string, Expression>;
  private now = "";
  private lamps: Lamps = { back: 0, rim: 0, key: 0, fill: 0, wash: 0, haze: 0 };
  private toes: THREE.Object3D[];
  /** where the legs are now: cloth keeps clear of them */
  private legs = Array.from({ length: 8 }, () => new THREE.Vector3());
  private joints: THREE.Object3D[];
  private v = new THREE.Vector3();
  private d = new THREE.Vector3();
  /** how far the picture reaches, against the 16:9 it was composed for */
  private open = 1;
  private plain: THREE.BufferGeometry | null = null;
  private finer = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  private shift = 0;

  constructor(private stage: Stage3D, readonly take: Take, readonly av: Avatar, who: Personality, atlas: THREE.Texture | null, colours: [number, number], private set: Theatre, fine = true) {
    const c = CAST[natureOf(who)];
    this.name = c.act;
    this.act = take.acts[c.act]!;
    this.face = c.face;
    filmCurve(stage.renderer);
    stage.director.on = false;
    const m = figureMaterial(atlas, ...colours, set.edge), face = figureMaterial(atlas, ...colours, set.edge), body = drapedMaterial(m, this.legs);
    av.root.traverse((o) => {
      const s = o as THREE.SkinnedMesh;
      if (!s.isSkinnedMesh) return;
      s.material = s === av.mesh ? body : face;
      s.frustumCulled = false; // the way walked is in the hips
      s.castShadow = s.receiveShadow = true;
    });
    this.plain = av.mesh.geometry;
    av.mesh.geometry = drapes(fine ? refine(this.plain) : this.plain.clone());
    if (fine) {
      av.fine = (g) => {
        let f = this.finer.get(g);
        if (!f) this.finer.set(g, (f = refine(g)));
        return f;
      };
    }
    av.root.position.set(0, 0, 0);
    av.root.rotation.set(0, 0, 0);
    av.bone("chest").parent!.updateMatrixWorld(true);
    this.pose = take.bind(c.act, av.bone);
    this.joints = ["upperleg.l", "lowerleg.l", "foot.l", "toes.l", "upperleg.r", "lowerleg.r", "foot.r", "toes.r"].map(av.bone);
    this.toes = [av.bone("foot.l"), av.bone("foot.r")];
    this.layout();
  }
  /** the figure goes back as it came */
  dispose() {
    this.av.fine = null;
    if (this.plain) this.av.mesh.geometry.dispose(), (this.av.mesh.geometry = this.plain);
    for (const g of this.finer.values()) g.dispose();
  }
  /** faces this performance needs, for warming up */
  faces(): [Expression, boolean][] {
    const s = new Set(this.act.face.map(([, f]) => this.face[f]!));
    return [...s].flatMap((e) => [[e, false], [e, true]] as [Expression, boolean][]);
  }
  layout() {
    const { w, h } = this.stage.size, a = w / h, wide = 16 / 9;
    // narrower than composed: some more room at the sides, some more above; upright the figure stands in the middle
    this.open = a < wide ? (wide / a) ** 0.8 : 1;
    this.shift = a < 1 ? 1 : 0;
  }
  seek(t: number) {
    const { stage, take, act, av } = this, cam = stage.camera, L = this.lamps;
    this.pose(t);
    const i = take.shotAt(this.name, t), s = act.shots[i]!;
    this.shot = s.id;
    const fov = take.camera(this.name, i, t, cam), { w, h } = stage.size, tan = Math.tan((fov * Math.PI) / 360) * this.open;
    cam.fov = (Math.atan(tan) * 360) / Math.PI;
    cam.aspect = w / h;
    cam.near = 0.12;
    cam.far = 24;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (this.shift) {
      // upright: the lens looks past its middle, so that the figure stands in it
      this.v.set(0, 0.7, 0).project(cam);
      cam.projectionMatrix.elements[8]! += this.v.x * this.shift;
      cam.projectionMatrix.elements[9]! += s.id === "feet" ? 0 : -0.24;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
    for (const k in L) L[k as keyof Lamps] = take.lamp(k, t);
    this.set.set(L, t, s.id, t - act.joy - 0.15, stage.renderer.domElement.height);
    av.root.updateMatrixWorld(true);
    this.joints.forEach((b, k) => b.getWorldPosition(this.legs[k]!));
    this.toes.forEach((b, k) => {
      b.getWorldPosition(this.v);
      this.d.set(0, 1, 0).transformDirection(b.matrixWorld);
      this.set.shoe(k, this.v.x + this.d.x * 0.02, this.v.z + Math.abs(this.d.z) * 0.03, Math.atan2(this.d.x, this.d.z), Math.max(0, this.v.y - 0.078));
    });
    let f = act.face[0]![1];
    for (const [at, n] of act.face) if (at <= t) f = n;
    let shut = false;
    for (const b of act.blink) if (t >= b && t < b + BLINK) shut = true;
    const key = `${f}${shut ? 1 : 0}`;
    if (key !== this.now) {
      this.now = key;
      av.wearFace(this.face[f]!, shut);
    }
  }
}
