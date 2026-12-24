/**
 * The stage of the duels: a dark hall in the quiz's colour, two desks turned to each other and to the class, a warm light on each figure
 * and a wide quiet one behind. It lives through the whole tournament; a new pair dresses while the bracket covers it. The page decides where
 * the two stand (`[data-fig]` boxes), so names, scores and the question never meet a figure.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Avatar } from "../../three/avatars";
import { ContactShadows } from "../../three/fx";
import { pride } from "../../three/habits";
import { mapMaterial } from "../../three/look";
import { Pace } from "../../three/pace";
import type { Shot } from "../../three/camera";
import type { DuelState } from "./duel-times";
import { ramp } from "./hall";
import type { Ctx, Scene } from "./scenes";

export type { DuelState };
const FOV = 18;
/** metres from the floor to the top of a tall hat: the height of a figure's box */
const TALL = 1.4;
const TURN = 0.62;
const DESK_Z = 0.5;
/** where the walk into the light begins: it ends well before the cut */
const WALK_Z = -0.85;
interface One { av: Avatar; desk: THREE.Group; light: THREE.SpotLight; pool: THREE.Mesh; halo: THREE.Mesh; on: number; walked: boolean }

const glow = (col: THREE.Color) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { col: { value: col }, k: { value: 0 } },
  vertexShader: "varying vec2 q; void main(){ q = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
  fragmentShader: "varying vec2 q; uniform vec3 col; uniform float k; void main(){ float d = max( 0.0, 1.0 - length( q ) ); gl_FragColor = vec4( pow( col, vec3( 0.4545 ) ) * d * d * ( 3.0 - 2.0 * d ) * k, 1.0 ); }",
});

export class Duel implements Scene<DuelState> {
  private s: DuelState | null = null;
  private pair: One[] = [];
  private key = "";
  private want = "";
  private x = [-2, 2];
  private wide: Shot = { at: new THREE.Vector3(), az: 0, el: 6, d: 14, fov: FOV };
  private discs = new ContactShadows(8);
  private desks: THREE.Group[] = [];
  private lights: THREE.SpotLight[] = [];
  private pools: THREE.Mesh[] = [];
  private halos: THREE.Mesh[] = [];
  private back: THREE.Mesh;
  private cup: THREE.Mesh;
  private did = "";
  private step = "";
  private burst = false;
  private dead = false;
  private t = 0;
  private v = new THREE.Vector3();

  constructor(private c: Ctx) {
    const { stage } = c, r = ramp(c.el), col = (k: number) => new THREE.Color().setRGB(r[k]![0]! / 255, r[k]![1]! / 255, r[k]![2]! / 255, THREE.SRGBColorSpace);
    (stage.scene.background as THREE.Color).copy(col(0)).multiplyScalar(0.42);
    stage.sun.intensity *= 0.17;
    const fill = stage.scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight;
    fill.intensity *= 0.3;
    fill.color.lerp(col(4), 0.4);
    // the wide light behind: one soft disc far away
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(17, 7.5), glow(col(3)));
    this.back.position.set(0, 2, -6);
    (this.back.material as THREE.ShaderMaterial).uniforms.k!.value = 0.5;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 13).rotateX(-Math.PI / 2), glow(col(2)));
    floor.position.set(0, -0.02, -0.5);
    (floor.material as THREE.ShaderMaterial).uniforms.k!.value = 0.2;
    stage.scene.add(this.back, floor, this.discs.mesh);
    const mat = mapMaterial(0.5), wood = this.deskGeo(r);
    for (const i of [0, 1]) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(i ? wood.clone() : wood, mat));
      const l = new THREE.SpotLight(0xffe2b4, 0, 16, 0.2, 0.75, 0);
      l.position.set(0, 7.5, 5);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6).rotateX(-Math.PI / 2), glow(new THREE.Color(0xffd9a0)));
      p.position.y = 0.004;
      const a = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.6), glow(new THREE.Color(0xe0a878)));
      stage.scene.add(g, l, l.target, p, a);
      this.halos.push(a);
      this.desks.push(g);
      this.lights.push(l);
      this.pools.push(p);
    }
    this.cup = new THREE.Mesh(c.props!.piece("trophy", 0, 0, 0, 0.72), c.props!.material());
    this.cup.visible = false;
    stage.scene.add(this.cup);
    stage.director.drift = c.still || c.calm ? 0 : 0.35;
  }

  /** a narrow console: body, a wider top, and a light edge toward the class */
  private deskGeo(r: number[][]) {
    const part = (w: number, h: number, d: number, y: number, z: number, k: number, x = 0) => {
      const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.28).translate(x, y + h / 2, z), n = g.getAttribute("position").count, t = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) t.set([r[k]![0]! / 255, r[k]![1]! / 255, r[k]![2]! / 255, 1], i * 4);
      g.deleteAttribute("uv");
      g.setAttribute("tint", new THREE.BufferAttribute(t, 4));
      return g.index ? g.toNonIndexed() : g;
    };
    return mergeGeometries([part(0.86, 0.46, 0.3, 0, 0, 3), part(1.02, 0.07, 0.42, 0.46, 0, 5), part(0.62, 0.05, 0.05, 0.2, 0.155, 5)])!;
  }

  // ---------- where things stand ----------
  layout() {
    const el = this.c.el.getBoundingClientRect(), box = [0, 1].map((i) => this.c.el.parentElement?.querySelector(`[data-fig="${i}"]`)?.getBoundingClientRect());
    if (box[0] && box[1] && box[0].height > 10) {
      const m = box[0].height / TALL, h = el.height / m;
      this.wide = { at: this.c.vec(0, (box[0].bottom - el.top - el.height / 2) / m, 0), az: 0, el: 6, d: h / 2 / Math.tan((FOV * Math.PI) / 360), fov: FOV };
      this.x = box.map((b) => (b!.left + b!.width / 2 - el.left - el.width / 2) / m);
    }
    this.pair.forEach((_, i) => this.stand(i));
    if (this.s) this.shot(true);
  }
  private stand(i: number) {
    const x = this.x[i]!, side = i ? -1 : 1, h = TURN * side;
    const o = this.pair[i];
    if (o && !o.av.moving) o.av.place(x, 0, h * 0.72);
    this.desks[i]!.position.set(x + Math.sin(h) * DESK_Z, 0, Math.cos(h) * DESK_Z);
    this.desks[i]!.rotation.y = h * 0.72;
    this.lights[i]!.position.x = x * 0.7;
    this.lights[i]!.target.position.set(x, 0.75, 0.1);
    this.halos[i]!.position.set(x * 1.06, 0.85, -1.1);
    this.pools[i]!.position.set(x, 0.004, 0.15);
  }
  /** one of them alone: on their side of the picture, the words have the other */
  private solo(i: number, tall: number, az: number): Shot {
    const el = this.c.el.getBoundingClientRect(), wide = el.width / el.height, up = wide < 1;
    const m = up ? tall * 1.75 : tall, off = up ? 0 : m * wide * 0.25 * (i ? -1 : 1);
    return { at: this.c.vec(this.x[i]! + off, up ? 0.72 - m * 0.2 : 0.74, 0.1), az: az * (i ? -1 : 1), el: 4, d: m / 2 / Math.tan((FOV * Math.PI) / 360), fov: FOV };
  }

  // ---------- the pair ----------
  set(s: DuelState) {
    const old = this.s;
    this.s = s;
    const key = s.figs.map((f) => f.id + f.code).join();
    if (key !== this.want) {
      this.want = key;
      if (!old) this.dress(s, key); // `start` has prepared them
      else void this.change(s, key);
    }
    if (old?.phase !== s.phase || old.at !== s.at) this.enter(!old);
    else if (old.beat !== s.beat && this.key === key) this.beat();
    if (old && s.phase === "open") for (const i of [0, 1] as const) if (s.sent[i] && !old.sent[i]) this.pair[i]?.av.setExpr("determined");
  }
  /** the next two, in pieces, while the bracket covers the stage */
  private async change(s: DuelState, key: string) {
    const pace = new Pace();
    await pace.breathe(true);
    await this.c.f.prepare(s.figs.map((f) => f.code), pace);
    await pace.breathe(true);
    if (this.dead || this.want !== key) return;
    this.dress(s, key);
    this.enter(true);
  }
  private dress(s: DuelState, key: string) {
    for (const o of this.pair) o.av.dispose();
    this.key = key;
    this.pair = s.figs.map((p, i) => {
      const av = this.c.f.spawn(p.code, p.name, { id: p.id });
      this.c.stage.scene.add(av.root);
      return { av, desk: this.desks[i]!, light: this.lights[i]!, pool: this.pools[i]!, halo: this.halos[i]!, on: 0, walked: false };
    });
    this.layout();
  }

  /** what a phase begins with. `late` = the page was opened in the middle of it */
  private enter(late: boolean) {
    const s = this.s!, { still } = this.c, since = s.clock() - s.at;
    if (this.key !== this.want) return;
    const id = `${s.phase}@${s.at}`;
    if (this.did === id && !late) return;
    this.did = id;
    this.step = "";
    this.burst = late && since > 1500;
    this.cup.visible = false;
    this.desks.forEach((d) => (d.visible = !s.solo && s.phase !== "won"));
    this.pair.forEach((o, i) => {
      const a = o.av, other = this.pair[1 - i]?.av;
      a.lookAt(null);
      o.walked = s.phase !== "enter" || still || late;
      a.root.visible = s.phase === "bracket" ? late : !(s.solo && i !== s.winner);
      switch (s.phase) {
        case "enter":
          a.rest(0);
          a.setExpr("determined");
          if (o.walked) this.stand(i);
          else a.place(this.x[i]! * 1.05, WALK_Z, 0), (a.root.visible = false);
          break;
        case "bracket":
          a.rest(0);
          this.stand(i);
          break;
        case "wait": case "turn":
          a.rest();
          a.setExpr("neutral");
          break;
        case "open":
          a.rest(0.2);
          a.setExpr("neutral");
          a.lookAt({ x: 0, y: 1.5, z: 2.2 });
          break;
        case "tie":
          a.setExpr("surprised", 0.9);
          a.rest(0.2);
          if (other) a.lookAt({ x: other.x * 0.4, y: 0.95, z: 1.3 });
          break;
        case "result": {
          const r = s.right?.[i as 0 | 1];
          if (r === null || r === undefined) { a.lookAt(other ? { x: other.x, y: 0.95, z: 0 } : null); break; }
          if (r) a.setExpr("laugh"), still || a.play("Cheer", { fade: 0.12, speed: 1.25 });
          else if (s.picked[i as 0 | 1]) a.setExpr("sad"), a.lookAt({ x: a.x * 0.8, y: 0.45, z: 1.8 });
          else a.setExpr("surprised"), a.lookAt({ x: 0, y: 1.2, z: 2.2 });
          break;
        }
        case "won": case "podium": case "ended":
          if (i === s.winner) {
            a.place(this.x[i]!, 0.25, (i ? -1 : 1) * 0.3);
            a.setExpr("laugh");
            if (still || late) s.solo ? a.play("Pose_Trophy", { hold: true, fade: 0 }) : pride(a);
            else a.play("Victory_Jump", { fade: 0.12, then: () => (s.solo ? a.play("Pose_Trophy", { hold: true }) : pride(a)) });
          } else a.setExpr("smile"), still || a.play("Good_Sport");
          break;
      }
    });
    this.shot(late || still);
  }
  private shot(cut: boolean) {
    const s = this.s!, d = this.c.stage.director, k = this.c.k;
    if (s.phase === "enter") return this.beat(true);
    if (s.phase === "won" || s.solo) {
      const i = s.winner ?? 0, to = this.solo(i, s.solo ? 1.95 : 2.15, -13);
      if (cut) return d.cut(to);
      d.cut({ ...to, d: to.d * 1.16, az: to.az * 1.9 });
      return d.move(to, 2.6 * k, (t) => 1 - (1 - t) ** 3);
    }
    d.cut(this.wide);
  }
  /** the entrance: one, the other, both. The page says which, so its words and the picture change together */
  private beat(force = false) {
    const d = this.c.stage.director, { still, k } = this.c;
    const now = still ? "both" : this.s!.beat;
    if (now === this.step && !force) return;
    this.step = now;
    if (now === "both") {
      this.desks.forEach((x) => (x.visible = true));
      this.pair.forEach((o, i) => { o.av.root.visible = true; if (!o.av.moving) this.stand(i); const other = this.x[1 - i]!; o.av.lookAt({ x: other * 0.4, y: 0.95, z: 1.3 }); });
      return d.cut(this.wide);
    }
    const i = now === "a" ? 0 : 1, o = this.pair[i], to = this.solo(i, 2.05, -16);
    if (!o) return;
    this.desks.forEach((x) => (x.visible = false));
    d.cut({ ...to, az: to.az * 1.7, d: to.d * 1.1 });
    d.move(to, 1.15 * k, (t) => 1 - (1 - t) ** 2);
    this.pair[1 - i]!.av.root.visible = false;
    o.av.root.visible = true;
    if (!o.walked) {
      o.walked = true;
      const x = this.x[i]!, z0 = WALK_Z, n = 16;
      o.av.moveTo(Array.from({ length: n + 1 }, (_, j) => ({ x: x * 1.05 - x * 0.05 * (j / n), z: z0 - z0 * (j / n) })), 1.75 / k, () => { o.av.face3((i ? -1 : 1) * TURN * 0.72); });
    }
  }

  update(dt: number) {
    const s = this.s;
    if (!s) return;
    this.t += dt;
    const { still, fx, calm } = this.c, c = s.clock();
    // the last seconds: whoever has not answered feels them
    if (s.phase === "open" && this.step !== "low" && c > s.closesAt - 3000) {
      this.step = "low";
      this.pair.forEach((o, i) => { if (!s.sent[i as 0 | 1] && (s.turn === null || s.turn === i)) o.av.setExpr("worried"); });
    }
    if ((s.phase === "won" || s.solo) && !this.burst && c > s.at + 450) {
      this.burst = true;
      const x = this.x[s.winner ?? 0]!;
      if (!calm && !still) for (const [dx, n] of s.solo ? [[-0.9, 90], [0.9, 90]] as const : [[0, 60]] as const) fx.confetti(x + dx, 2.1, -0.4, 0, n);
    }
    // while a question stands, the light is on the two
    const wall = (this.back.material as THREE.ShaderMaterial).uniforms.k!, far = ["wait", "turn", "open", "result", "tie"].includes(s.phase) ? 0.2 : 0.45;
    wall.value += (far - wall.value) * (still ? 1 : 1 - Math.exp(-4 * dt));
    this.discs.begin();
    this.pair.forEach((o, i) => {
      const a = o.av;
      let on = 0.85;
      if (s.phase === "bracket") on = 0;
      else if (s.phase === "enter") on = this.step === "both" ? 1 : (this.step === "a") === (i === 0) ? 1.15 : 0;
      else if (s.turn !== null && ["turn", "open", "result"].includes(s.phase)) on = s.turn === i ? 1.1 : 0.12;
      else if (s.phase === "won" || s.solo) on = s.winner === i ? 1.2 : 0;
      o.on += (on - o.on) * (still ? 1 : 1 - Math.exp(-7 * dt));
      o.light.intensity = 5.2 * o.on;
      (o.halo.material as THREE.ShaderMaterial).uniforms.k!.value = 0.34 * o.on;
      (o.pool.material as THREE.ShaderMaterial).uniforms.k!.value = 0.5 * o.on;
      if (!a.root.visible) return;
      a.update(still ? 0 : dt);
      this.discs.put(a.x, 0, a.z, 0.9);
    });
    this.discs.end();
    const w = s.solo ? this.pair[s.winner ?? 0]?.av : null;
    if (w) {
      this.cup.visible = c > s.at + 900 || still;
      w.bone("handslot.r").getWorldPosition(this.v);
      this.cup.position.copy(this.v);
      this.cup.rotation.set(0, w.h, 0);
    }
  }
  people = () => this.pair.map((o) => o.av);
  dispose() {
    this.dead = true;
    for (const o of this.pair) o.av.dispose();
  }
}
