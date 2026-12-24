/** The hall in 3D: everybody walks where they tapped, dances, sits down and comes up to the microphone. Rules: host/hall/plan.ts. */
import * as THREE from "three";
import { heightAt, HALL, STAGE, TIERS, type Emote, type HallHost } from "@harre/core";
import { hallBus, isDance, type HallMsg, type HallView } from "../hall/bus";
import { Plan } from "../hall/plan";
import { MAX_ZOOM } from "../hall/zoom";
import type { Shot } from "../../three/camera";
import { Avatar, loadIfPresent } from "../../three/avatars";
import { ContactShadows } from "../../three/fx";
import { Loiter, MOOD } from "../../three/habits";
import { mapMaterial } from "../../three/look";
import { shortNames } from "../names";
import { weak } from "../motion";
import type { Ctx, Scene } from "./scenes";

export interface HallState { players: readonly { id: string; name: string; avatar: string; connected: boolean }[]; hall: HallHost }

const FOV = 20, TALL = 1.45;
/** three who dance the same this close together keep one time */
const NEAR = 2.6;
interface One { av: Avatar; loiter: Loiter; lift: number; v: number; wait: number; dance: Emote | null; sitting: boolean; y: number; was: boolean; /** what stands on the head bone, and the clothes it was measured for */ top: number; geo: unknown }

let model: Promise<THREE.Group> | null = null;
/** the set, once per page; its greys become the quiz's ramp in `paint` */
export const loadHall = () => (model ??= loadIfPresent("/3d/map/hall.glb").then((g) => {
  if (!g) throw new Error("no hall");
  return g.scene;
}).catch((e: unknown) => { model = null; throw e; }));

/** g0 … g5 of the page as it is now, 0–255 */
export function ramp(el: HTMLElement): number[][] {
  const box = document.createElement("i"), g = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
  box.style.colorScheme = "dark";
  el.append(box);
  const out = [0, 1, 2, 3, 4, 5].map((k) => {
    box.style.color = `var(--g${k})`;
    g.fillStyle = getComputedStyle(box).color;
    g.fillRect(0, 0, 1, 1);
    return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  });
  box.remove();
  return out;
}

export class Hall implements Scene<HallState> {
  private ones = new Map<string, One>();
  private plan = new Plan();
  private discs = new ContactShadows(120);
  private set3: { mesh: THREE.Mesh; src: Uint8Array }[] = [];
  private spot = new THREE.SpotLight(0xfff1d8, 0, 14, 0.42, 0.7, 0);
  private lamp = 0;
  private first = true;
  private painted = "";
  private hall: HallHost = { seated: false, hands: [], speakers: [] };
  private t = 0;
  private slow = 0;
  private aimed = "";
  private frame = 0;
  private near = new THREE.Vector3();
  /** the framing the class asks for; the teacher's own look is that, shrunk by `s` and moved by `t` */
  private base: Shot | null = null;
  private print = 1;
  private look = { s: 1, t: new THREE.Vector3() };
  private off: () => void;
  private lights: { sun: number; fill: number };
  private half = weak();

  constructor(private c: Ctx, scene: THREE.Group) {
    const { stage } = c, mat = mapMaterial(0.08);
    scene.updateMatrixWorld(true);
    scene.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      const col = m.geometry.getAttribute("color") ?? m.geometry.getAttribute("tint"), src = new Uint8Array(col.count * 4);
      for (let i = 0; i < col.count; i++) for (let k = 0; k < 4; k++) src[i * 4 + k] = Math.round(col.getComponent(i, k) * 255);
      const g = m.geometry.clone();
      g.deleteAttribute("color");
      const mesh = new THREE.Mesh(g, mat);
      mesh.applyMatrix4(m.matrixWorld);
      this.set3.push({ mesh, src });
      stage.scene.add(mesh);
    });
    this.spot.position.set(1.6, 7.5, 5);
    this.spot.target.position.set((STAGE.x0 + STAGE.x1) / 2, 0.6, -1.6);
    stage.scene.add(this.spot, this.spot.target, this.discs.mesh);
    this.lights = { sun: stage.sun.intensity, fill: this.fill().intensity };
    stage.director.drift = c.still || c.calm ? 0 : 0.5;
    this.off = hallBus.on(this.hear);
    hallBus.pick = this.pick;
    hallBus.view = this.view;
  }
  private fill = () => this.c.stage.scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight;

  private paint() {
    const key = document.documentElement.dataset.color ?? "";
    if (key === this.painted && !this.first) return;
    this.painted = key;
    const r = ramp(this.c.el);
    for (const { mesh, src } of this.set3) {
      const out = new Uint8Array(src);
      for (let i = 0; i < src.length; i += 4) {
        if (src[i] !== src[i + 1] || src[i] !== src[i + 2]) continue;
        const q = Math.min(4.999, src[i]! / 40), k = Math.floor(q);
        for (let c = 0; c < 3; c++) out[i + c] = Math.round(r[k]![c]! + (r[k + 1]![c]! - r[k]![c]!) * (q - k));
      }
      mesh.geometry.setAttribute("tint", new THREE.BufferAttribute(out, 4, true));
    }
    (this.c.stage.scene.background as THREE.Color).setRGB(r[0]![0]! / 255, r[0]![1]! / 255, r[0]![2]! / 255, THREE.SRGBColorSpace);
  }

  set(s: HallState) {
    const { f, stage, tags, css, still } = this.c, list = s.players, names = shortNames(list);
    this.paint();
    for (const [id, o] of this.ones)
      if (!list.some((p) => p.id === id)) {
        o.av.dispose();
        tags.remove(id);
        this.plan.remove(id);
        this.ones.delete(id);
      }
    const fresh: One[] = [], many = this.c.region().w / this.c.u / list.length < 54; // asked once: every question costs a layout
    for (const p of list) {
      let o = this.ones.get(p.id);
      if (!o) {
        const av = this.spawn(p.avatar, p.name, p.id), was = this.plan.add(p.id);
        o = { av, loiter: new Loiter(av, [5, 14]), lift: 0, v: 0, wait: 0, dance: null, sitting: false, y: 0, was, top: 0.6, geo: null };
        this.ones.set(p.id, o);
        const w = this.plan.flock.all.get(p.id)!;
        av.place(w.x, w.z, w.h);
        const e = hallBus.asked.get(p.id)?.emote;
        if (e) this.dance(o, e);
        if (!was && !this.plan.seated) fresh.push(o);
      } else if (o.av.code !== p.avatar) {
        o.av.wear(p.avatar);
        if (!still && !o.sitting && !o.dance) o.av.play("Hop");
      }
      o.av.shade = p.connected ? 0 : 0.55;
      const el = tags.add(p.id, names.get(p.id)!, css.tagUp!);
      el.dataset.person = p.id;
      el.toggleAttribute("data-off", !p.connected);
      el.toggleAttribute("data-few", list.length <= 8);
      el.toggleAttribute("data-many", many);
      el.toggleAttribute("data-first", s.hall.hands.includes(p.id));
    }
    if (s.hall.seated !== this.hall.seated || s.hall.speakers.join() !== this.hall.speakers.join()) this.whole();
    this.plan.hall(s.hall, this.first || still);
    const sat = this.hall.seated;
    this.hall = s.hall;
    if (sat && !s.hall.seated) for (const o of this.ones.values()) this.stand(o);
    if (s.hall.seated) for (const o of this.ones.values()) o.dance = null;
    // people already here when the screen opens just stand there; a whole class at once does too
    if (!this.first && !still && fresh.length <= 12)
      fresh.forEach((o, i) => {
        o.lift = 5;
        o.wait = i * 0.13;
        o.av.play("Jump_Air", { fade: 0 });
        o.av.setExpr("surprised", 1);
        o.loiter.hush(3);
      });
    this.aim(this.first || still);
    this.first = false;
    if (still) this.settle();
  }
  private spawn(code: string, name: string, id: string) {
    const av = this.c.f.spawn(code, name, { id });
    av.onGround = (x, z) => heightAt(HALL, x, z);
    this.c.stage.scene.add(av.root);
    return av;
  }
  /** motion low: everybody is where they belong at once */
  private settle() {
    for (const w of this.plan.flock.all.values()) if (w.walking) Object.assign(w, { x: w.to.x, z: w.to.z, h: w.face, walking: false, ghost: false, wait: 0 });
  }

  // ---------- what pupils send ----------
  private hear = (m: HallMsg) => {
    const o = this.ones.get(m.id);
    if (!o) return;
    if (m.t === "go") {
      if (!this.plan.go(m.id, m.x, m.z)) return;
      this.stand(o);
      if (this.c.still) this.settle();
      this.aim(this.c.still);
    } else if (this.hall.seated) {
      if (m.emote === "clap" && o.sitting) o.av.play("Sit_Clap", { fade: 0.15 }), o.av.setExpr("smile", 2);
    } else if (isDance(m.emote)) {
      this.stand(o);
      this.dance(o, m.emote);
    } else {
      this.stand(o);
      const a = o.av;
      o.loiter.hush(3);
      if (m.emote === "wave") a.play("Wave"), a.setExpr("smile", 2);
      else if (m.emote === "clap") a.play("Clap"), a.setExpr("smile", 2);
      else if (m.emote === "jump") a.play("Hop"), a.setExpr("laugh", 1.4);
      else a.play("Cheer"), a.setExpr("cry_happy", 2.6);
    }
  };
  private dance(o: One, e: Emote) {
    o.dance = e;
    o.loiter.hush(1e9);
    o.av.play(`Dance_${e}`, { fade: 0.3 });
    o.av.setExpr("laugh");
  }
  private stand(o: One) {
    if (o.dance || o.sitting) o.av.rest(0.3);
    o.dance = null;
    o.sitting = false;
    o.av.beat = null;
    o.av.setExpr(MOOD[o.av.personality]);
    o.av.lookAt(null);
    o.loiter.hush(3 + Math.random() * 5);
  }
  /** who dances the same thing beside each other falls into step */
  private groups() {
    for (const o of this.ones.values()) o.av.beat = null;
    const left = new Set([...this.ones.values()].filter((o) => o.dance && !o.av.moving && o.av.v < 0.1));
    for (const a of left) {
      const g = [a];
      left.delete(a);
      for (const b of g) for (const o of left) if (o.dance === a.dance && Math.hypot(o.av.x - b.av.x, o.av.z - b.av.z) < NEAR) g.push(o), left.delete(o);
      if (g.length >= 3) for (const o of g) o.av.beat = this.t;
    }
  }

  // ---------- the camera ----------
  layout() {
    this.whole();
    this.aimed = "";
    this.aim(true);
  }
  private aim(cut = false) {
    const d = this.c.stage.director, { seated, speakers } = this.hall, all = [...this.plan.flock.all.values()];
    let shot, secs = 1.6;
    const mic = speakers.flatMap((id) => this.plan.flock.all.get(id) ?? []);
    const wide = this.c.region().w / this.c.region().h;
    if (seated && mic.length) {
      const x = mic.map((w) => w.to.x), z = mic.map((w) => w.to.z);
      // the first rows stay in the picture on the left when it is wide
      shot = d.fit(Math.min(...x) - (wide > 1.9 ? 2.5 : 0.6), Math.max(...x) + 0.7, Math.min(...z), Math.max(...z), STAGE.y + 1.5, 9, FOV, 1.03);
      shot.az = -9;
      secs = 1.3;
    } else if (seated) {
      const x = all.map((w) => w.to.x);
      shot = d.fit(Math.min(-4, ...x) - 0.5, wide > 1.9 ? 5.6 : Math.max(0.2, ...x) + 0.5, TIERS.z0 + 0.3, -1.4, TIERS.rise * TIERS.n + 0.95, 12, FOV);
    } else {
      // as close as the class allows, in steps, so that one walker does not pull the camera about
      const x = all.map((w) => w.to.x), z = all.map((w) => w.to.z), q = (v: number, s: number) => Math.round(v / s) * s;
      const side = all.length ? 2.6 : 6; // an empty hall is shown whole
      const x0 = q(Math.min(-side, ...x) - 0.45, 0.4), x1 = q(Math.max(side, ...x) + 0.45, 0.4), z0 = q(Math.min(0, ...z), 0.9), z1 = q(Math.max(1.2, ...z), 0.6);
      shot = d.fit(Math.max(-6.9, x0), Math.min(6.9, x1), z0, z1, TALL + heightAt(HALL, 0, z0), 20, FOV, 1.02);
    }
    const key = [shot.at.x, shot.at.z, shot.d, shot.az].map((v) => v.toFixed(2)).join();
    if (key === this.aimed || this.look.s < 1) return; // someone looked at closely stays in the picture
    this.aimed = key;
    this.base = shot;
    if (cut) d.cut(shot);
    else d.chase(shot, secs);
  }

  private whole() {
    this.look.s = 1;
    this.look.t.set(0, 0, 0);
  }
  private point = new THREE.Vector3();
  /** the place in the hall under a point of the page, about chest high */
  private under(x: number, y: number): THREE.Vector3 {
    const { stage, el } = this.c, b = el.getBoundingClientRect(), eye = stage.camera.position;
    const v = this.point.set(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2, 0.5).unproject(stage.camera).sub(eye).normalize();
    // the back wall when the point lies above the floor
    const k = Math.min(v.y < -0.01 ? (0.6 - eye.y) / v.y : Infinity, v.z < -0.01 ? (HALL.bounds.z0 - eye.z) / v.z : Infinity);
    return v.multiplyScalar(Number.isFinite(k) ? k : 10).add(eye);
  }
  private show(secs: number) {
    const b = this.base, { s, t } = this.look, B = HALL.bounds;
    if (!b) return;
    const at = b.at.clone().multiplyScalar(s).add(t), was = at.clone();
    if (s < 1) {
      // never past the edge of the hall
      at.set(THREE.MathUtils.clamp(at.x, B.x0, B.x1), THREE.MathUtils.clamp(at.y, 0.2, 2.6), THREE.MathUtils.clamp(at.z, B.z0, B.z1));
      t.add(was.subVectors(at, was));
    }
    const shot = { ...b, at, d: b.d * s };
    if (this.c.still) this.c.stage.director.cut(shot);
    else this.c.stage.director.chase(shot, secs);
  }
  private view: HallView = {
    // shrinking the whole view about a point leaves that point where it is on the screen
    zoom: (x, y, k, direct) => {
      const l = this.look, s = THREE.MathUtils.clamp(l.s / k, 1 / MAX_ZOOM, 1), q = s / l.s;
      if (q === 1) return;
      if (s > 0.999) return this.view.reset();
      l.t.multiplyScalar(q).addScaledVector(this.under(x, y), 1 - q);
      l.s = s;
      this.show(direct ? 0.12 : 0.42);
    },
    pan: (dx, dy) => {
      if (this.look.s > 0.999) return;
      const n = this.c.stage.director.now, m = (2 * n.d * Math.tan((n.fov * Math.PI) / 360)) / this.c.region().h, el = (n.el * Math.PI) / 180, az = (n.az * Math.PI) / 180;
      const back = -dy * m * Math.sin(el);
      this.look.t.add(this.point.set(-dx * m * Math.cos(az) + back * Math.sin(az), dy * m * Math.cos(el), dx * m * Math.sin(az) + back * Math.cos(az)));
      this.show(0.12);
    },
    reset: () => {
      this.whole();
      this.aimed = "";
      this.aim(this.c.still);
    },
  };

  update(dt: number) {
    const { tags, fx, still, stage } = this.c, f = this.plan.flock;
    this.t += dt;
    this.frame++;
    if (!still) f.step(dt);
    if ((this.slow += dt) > 0.5) {
      this.slow = 0;
      this.groups();
      // nobody cuts in here for minutes: a machine that falls behind may give way at once
      if (stage.late) stage.govern();
    }
    const talk = this.hall.seated && this.hall.speakers.length > 0, k = 1 - Math.exp(-3 * dt);
    this.lamp += ((talk ? 1 : this.hall.seated ? 0.35 : 0) - this.lamp) * (dt ? k : 1);
    stage.sun.intensity = this.lights.sun * (1 - 0.42 * this.lamp);
    this.fill().intensity = this.lights.fill * (1 - 0.38 * this.lamp);
    this.spot.intensity = 3.2 * this.lamp;
    const ear = talk ? f.all.get(this.hall.speakers[0]!) : null;
    const cam = stage.camera, px = stage.size.h / (2 * Math.tan((cam.fov * Math.PI) / 360));
    // names grow a little when somebody looks closer
    const near = Math.round(Math.min(1.7, (this.base ? this.base.d / stage.director.now.d : 1) ** 0.45) * 10) / 10;
    if (this.look.s === 1 ? this.print !== 1 : near !== this.print) {
      this.print = this.look.s === 1 ? 1 : Math.max(1, near);
      this.c.el.style.setProperty("--near", String(this.print));
      tags.remeasure();
    }
    this.discs.begin();
    const faces = this.c.tags.avoid;
    faces.length = 0;
    for (const [id, o] of this.ones) {
      const a = o.av, w = f.all.get(id)!, up = this.hall.speakers.includes(id);
      if (o.lift > 0 && (o.wait -= dt) <= 0) {
        o.v += 15 * dt;
        o.lift -= o.v * dt;
        if (o.lift <= 0) {
          o.lift = 0;
          fx.dust(a.x, o.y, a.z, 8, 0.09, 0xffffff);
          this.c.say("lobby.land", a.root.position);
          a.rest(0.05);
          a.play("Jump_Land", { fade: 0.05, then: () => a.play("Wave") });
          a.setExpr(MOOD[a.personality]);
        }
      }
      if (!w.walking && w.v < 0.08 && this.plan.sits.has(id)) {
        if (!o.sitting) (o.sitting = true), a.play("Sit_Floor", { fade: still ? 0 : 0.35 }), o.loiter.hush(1e9);
        // a raised hand stays up
        const hand = this.hall.hands.includes(id);
        if (hand !== a.raised) (a.raised = hand), a.play(hand ? "Sit_Hand" : "Sit_Floor", { fade: 0.25 });
      } else if (o.sitting && w.walking) this.stand(o);
      if (ear && !up) a.lookAt({ x: ear.x, y: 1.1, z: ear.z });
      else if (o.sitting) a.lookAt(null);
      if (!still && !o.sitting && !this.hall.seated) o.loiter.update(dt);
      const far = (px * TALL) / this.near.set(a.x, 1, a.z).distanceTo(cam.position);
      a.every = up || this.frame < 5 ? 1 : Math.max(stage.every, far < (this.half ? 130 : 85) ? 2 : 1);
      a.drive({ x: w.x, z: w.z, h: w.h, v: w.v, dist: w.dist, w: w.w });
      a.update(still ? 0 : dt);
      // up and down steps without a jolt
      const y = heightAt(HALL, w.x, w.z);
      o.y = dt && !still ? o.y + (y - o.y) * (1 - Math.exp(-16 * dt)) : y;
      a.root.position.y = o.y + o.lift;
      this.discs.put(a.x, y, a.z, o.sitting ? 0.95 : 0.8, o.lift);
      if (o.geo !== a.mesh.geometry) {
        // hats differ by half a head; a kite on the back does not count
        o.geo = a.mesh.geometry;
        a.mesh.geometry.computeBoundingBox();
        o.top = Math.min(0.82, Math.max(0.5, a.mesh.geometry.boundingBox!.max.y * a.mesh.parent!.scale.y - 0.646)) + 0.03;
      }
      const head = a.bone("head");
      head.updateWorldMatrix(true, false); // where it is in this frame, not in the last picture
      const q = this.near.setFromMatrixPosition(head.matrixWorld);
      tags.at(id, q.x, q.y + o.top, q.z);
      q.y += 0.15;
      const r = (px * 0.13) / q.distanceTo(cam.position);
      q.project(cam);
      if (!talk) faces.push({ x: (q.x / 2 + 0.5) * stage.size.w, y: (0.5 - q.y / 2) * stage.size.h, w: r * 1.15, h: r, of: id });
      tags.show(id, o.lift < 0.5 && (!talk || (!up && this.hall.hands.includes(id))));
    }
    this.discs.end();
  }
  /** the figure under a click, if any */
  private pick = (cx: number, cy: number): string | null => {
    const { stage, el } = this.c, b = el.getBoundingClientRect(), v = this.near;
    let best: string | null = null, bd = 1;
    for (const [id, o] of this.ones) {
      const h = o.sitting ? 0.5 : 0.62;
      v.set(o.av.x, o.y + h, o.av.z).project(stage.camera);
      const x = (v.x / 2 + 0.5) * b.width + b.left, y = (0.5 - v.y / 2) * b.height + b.top;
      const r = (stage.size.h * 0.55) / (2 * Math.tan((stage.camera.fov * Math.PI) / 360)) / this.near.set(o.av.x, o.y + h, o.av.z).distanceTo(stage.camera.position);
      const d = Math.hypot((cx - x) / (r * 0.75), (cy - y) / (r * 1.25));
      if (d < bd) (bd = d), (best = id);
    }
    return best;
  };
  people = () => [...this.ones.values()].map((o) => o.av);
  dispose() {
    this.plan.keep();
    this.off();
    if (hallBus.pick === this.pick) hallBus.pick = null;
    if (hallBus.view === this.view) hallBus.view = null;
    for (const o of this.ones.values()) o.av.dispose();
  }
}
