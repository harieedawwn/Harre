/** Plays a film (shots.ts): places the people of each shot, moves the camera, and lets everybody act in their own way. */
import * as THREE from "three";
import type { Avatar, Expression, Personality } from "../../../three/avatars";
import { hashOf } from "../../../three/avatars";
import type { Shot as View } from "../../../three/camera";
import { ContactShadows } from "../../../three/fx";
import { MOOD } from "../../../three/habits";
import { planLeg } from "../../../three/walk";
import type { CueId } from "../../../sound";
import { shortNames } from "../../names";
import type { Pace } from "../../../three/pace";
import type { Ctx, Scene } from "../scenes";
import { hue, risers, studio, yard } from "./set";
import { cutFor, type Actor, type Beat, type Cam, type Shot, type StoryId, type Who } from "./shots";

export interface Person { id: string; code: string; name: string }
export interface Act { place: number; name: string; people: Person[] }
export interface FilmState {
  story: StoryId;
  set: "studio" | "yard";
  /** first, second, third; a team counts as one */
  acts: Act[];
  rest: Person[];
  /** a new shot is on; the words and the page's ground follow */
  onShot?: (shot: Shot) => void;
  onEnd?: () => void;
}

/** how each one comes on, and the first face and pose at the mark */
const ENTER: Record<Personality, { speed: number; clip: string; walk: Expression; there: Expression; then: Expression; look?: "down" }> = {
  confident: { speed: 1.15, clip: "Pose_Hero", walk: "smile", there: "smug", then: "laugh" },
  shy: { speed: 0.8, clip: "Pose_Shy", walk: "shy", there: "shy", then: "smile", look: "down" },
  silly: { speed: 1.05, clip: "Pose_Silly", walk: "laugh", there: "laugh", then: "wink" },
  cool: { speed: 0.95, clip: "Pose_Cool", walk: "neutral", there: "smug", then: "wink" },
  sweet: { speed: 1, clip: "Pose_Heart", walk: "smile", there: "kiss", then: "laugh" },
  dramatic: { speed: 1.25, clip: "Pose_Selfie", walk: "surprised", there: "cry_happy", then: "wink" },
  sleepy: { speed: 0.72, clip: "Pose_Peace", walk: "sleepy", there: "sleepy", then: "smile" },
};
/** the winner's face once it has sunk in, and what the body does with it */
const JOY: Record<Personality, [Expression, string]> = {
  confident: ["laugh", "Cheer"], shy: ["cry_happy", "Pose_Heart"], silly: ["laugh", "Dance_A"], cool: ["smile", "Pose_Cool"], sweet: ["cry_happy", "Pose_Heart"], dramatic: ["cry_happy", "Cheer"], sleepy: ["laugh", "Clap"],
};
/** poses for the photo; the first of each list is the most like them. Wide ones only where there is room */
const PHOTO: Record<Personality, string[]> = {
  confident: ["Pose_Hero", "Pose_Proud", "Good_Sport"], shy: ["Pose_Shy", "Pose_Heart", "Good_Sport"], silly: ["Pose_Peace", "Pose_Selfie", "Pose_Heart"], cool: ["Pose_Cool", "Good_Sport", "Pose_Proud"],
  sweet: ["Pose_Heart", "Pose_Peace", "Good_Sport"], dramatic: ["Pose_Selfie", "Pose_Heart", "Pose_Proud"], sleepy: ["Good_Sport", "Pose_Shy", "Pose_Proud"],
};
const SMILES: Expression[] = ["laugh", "smile", "wink", "laugh", "smug", "smile", "kiss", "proud"];
const DX = 0.8, DZ = 0.7, STEP = 0.4;

interface One { av: Avatar; act: number; k: number; r: (salt: number) => number; shade: number; y: number; at: number; pose: string }

export class Film implements Scene<FilmState> {
  private s: FilmState | null = null;
  private ones: One[] = [];
  private on: One[] = [];
  private shots: Shot[] = [];
  private i = -1;
  private t = 0;
  private done = false;
  private beats: Beat[] = [];
  private discs = new ContactShadows(120);
  private cup: THREE.Mesh;
  private steps: THREE.Mesh | null = null;
  private stepsKey = "";
  private v = new THREE.Vector3();
  private step = 0;

  constructor(private c: Ctx) {
    c.stage.scene.add(this.discs.mesh);
    this.cup = new THREE.Mesh(c.props!.piece("trophy", 0, 0, 0, 0.72), c.props!.material());
    this.cup.castShadow = true;
    this.cup.visible = false;
    c.stage.scene.add(this.cup);
    c.stage.director.drift = c.calm ? 0 : 0.35;
  }

  /** seconds of the whole film */
  get length() { return this.shots.reduce((n, s) => n + s.len, 0) * this.c.k; }
  get now() { return this.shots[this.i]; }
  get time() { return this.shots.slice(0, Math.max(0, this.i)).reduce((n, s) => n + s.len, 0) * this.c.k + this.t; }

  set(_: FilmState) {
    if (this.i < 0 && this.s) this.cut(0); // `ahead` has the state; the film never changes it
  }
  async ahead(s: FilmState, pace: Pace) {
    this.s = s;
    const { f, stage, tags, css } = this.c;
    (s.set === "yard" ? yard : studio)(this.c);
    const ink = s.set === "studio" ? new THREE.Color(hue(this.c, "--g0")) : null; // a silhouette in the quiz's own dark
    const add = (p: Person, act: number, k: number) => {
      const av = f.spawn(p.code, p.name, { id: p.id });
      av.mesh.castShadow = act < 3;
      av.material.side = THREE.DoubleSide; // the low camera looks into hats and skirts
      if (ink) av.material.u.uInk!.value = ink;
      av.root.visible = false;
      stage.scene.add(av.root);
      this.ones.push({ av, act, k, r: (n) => (hashOf(`${p.id}:${n}`) % 1000) / 1000, shade: 0, y: 0, at: 0, pose: "" });
    };
    await pace.breathe();
    for (const [i, a] of s.acts.entries()) for (const [k, p] of a.people.entries()) add(p, i, k);
    for (const [k, p] of s.rest.entries()) {
      add(p, 9, k);
      await pace.breathe();
    }
    const short = shortNames([...s.acts.flatMap((a) => a.people), ...s.rest]);
    s.acts.forEach((a, i) => {
      tags.add(`p${i + 1}`, a.people.length === 1 ? short.get(a.people[0]!.id)! : a.name, css.tag!).toggleAttribute("data-few", true);
      if (a.place === 1) tags.get(`p${i + 1}`)!.toggleAttribute("data-first", true);
      tags.hide(`p${i + 1}`);
    });
    f.onStep = ({ avatar, run }) => {
      const o = this.on.find((q) => q.av === avatar);
      if (!o) return;
      const crowd = this.now?.id === "march";
      // a class is a soft patter, not forty pairs of shoes
      if (crowd && this.t < this.step) return;
      this.step = this.t + 0.13;
      this.c.say("end.step", avatar.root.position, { gain: crowd ? 0.5 : run ? 1 : 0.8 });
      if (run && s.set === "yard") this.c.fx.dust(avatar.x, 0, avatar.z, 2, 0.05, 0xfff0d0);
    };
    this.shots = cutFor(s.story, s.acts.length);
    // the steps of the class photo now, not in the middle of the film
    const last = this.shots.find((x) => x.photo);
    await pace.breathe(true);
    if (last) this.arrange(last.cam[1], last.fov ?? 22);
    await pace.breathe(true);
  }

  private who(w: Who): One[] {
    const top = (this.s?.acts ?? []).filter((a) => a.place === 1).length;
    return this.ones.filter((o) => (w === "all" ? true : w === "rest" ? o.act === 9 : w === "top" ? o.act < Math.max(1, top) : o.act === Number(w[1]) - 1));
  }

  // ---------- a new shot ----------
  private cut(i: number) {
    const { stage, k, tags } = this.c;
    const shot = this.shots[i]!;
    this.i = i;
    this.t = 0;
    this.step = 0;
    this.on = [];
    this.eyes.clear();
    this.beats = [...(shot.beats ?? [])].sort((a, b) => a.t - b.t);
    for (const o of this.ones) o.av.root.visible = false;
    for (const a of shot.cast) this.seat(shot, a);
    this.cup.visible = shot.id === "hero" || !!shot.photo;
    if (this.steps) this.steps.visible = !!shot.photo;
    (this.s!.acts).forEach((_, n) => tags.show(`p${n + 1}`, !!shot.photo));
    // already in motion when the picture opens
    // (a whole class in steps of a slow frame: posing everybody three times in one frame holds up a weak machine)
    const pre = (shot.pre ?? 0.1) * k, steps = Math.max(1, Math.round(pre * (this.on.length > 8 ? 10 : 30)));
    for (let n = 0; n < steps; n++) for (const o of this.on) o.av.update(pre / steps);
    this.frame(shot, true);
    this.s!.onShot?.(shot);
    stage.govern();
  }

  /** the camera of a shot; `move` = start at the beginning, otherwise stay at its end (the window changed) */
  private frame(shot: Shot, move: boolean) {
    const { stage, k, calm } = this.c;
    const d = stage.director, { w, h } = stage.size;
    const tall = w < h;
    // words along the bottom: the picture ends above them
    const low = shot.words?.low ? 0.78 : shot.words?.versus ? 0.84 : 0;
    // a close-up sits further out, so that hat and hands leave the name alone; without a name, further in
    const out = shot.id === "face" ? 0.05 * w : /^eyes/.test(shot.id) ? -0.08 * w : 0;
    d.window(tall ? (shot.photo ? null : { x: 0, y: h * 0.26, w, h: h * 0.74 }) : shot.side === "left" ? { x: -out, y: 0, w: w * 0.54, h } : shot.side === "right" ? { x: w * 0.46 + out, y: 0, w: w * 0.54, h } : low ? { x: 0, y: 0, w, h: h * low } : null);
    const aspect = d.cam.aspect;
    const fov = shot.fov ?? 22;
    const see = (c: Cam): View => {
      if (shot.photo) return this.photoView(c, fov);
      // three people coming on stay in the picture to the end; of a whole class some may leave it
      const few = shot.id === "march" && this.on.length <= 3, row = this.on.length < 2 ? 0 : shot.id === "hero" ? this.on.length * 1.05 + 0.2 : shot.id === "faces" ? this.on.length * 0.7 + 0.1 : shot.id === "wedge" && this.on.length > 3 ? 3.7 : 0;
      const m = Math.max(few ? 2.3 : c.m, Math.max(shot.wide ?? 0, few ? 3 : row) / aspect);
      return { at: this.c.vec(...(c.at as [number, number, number])), az: c.az, el: c.el, d: m / 2 / Math.tan((fov * Math.PI) / 360), fov };
    };
    const a = see(shot.cam[0]), b = see(shot.cam[1]);
    if (shot.photo) a.d *= 1.14;
    const left = shot.len * k - this.t;
    if (!move) return d.cut(b);
    d.cut(calm ? { ...a, d: (a.d + b.d) / 2 } : a);
    // starts and ends in motion: a push that never stands still
    d.move(b, left, (t) => t * (1.25 - 0.25 * t));
  }

  private seat(shot: Shot, a: Actor) {
    let list = this.who(a.who);
    let dark = a.shade ?? 0;
    // a handful of players: the winners themselves come on, unrecognised
    if (a.how === "march" && list.length < 3) (list = this.ones), (dark = 1);
    // whoever holds the cup too already has a place beside it
    if (shot.id === "hero") list = list.filter((o) => !this.on.includes(o));
    const n = list.length;
    const cols = Math.min(6, Math.max(Math.min(3, n), Math.ceil(Math.sqrt(n * 0.95)))); // of the march
    if (a.how === "march") list = this.mix(list, (i, q) => (i % cols && q === i - 1) || Math.abs(i - cols - q) < 2, (i) => i < cols);
    if (a.how === "photo") {
      this.c.stage.director.window(null);
      this.arrange(shot.cam[1], shot.fov ?? 22);
      const p = this.spots;
      list = this.mix(list, (i, q) => Math.hypot(p[i]!.x - p[q]!.x, p[i]!.z - p[q]!.z) < DX * 1.45, (i) => p[i]!.y === 0);
    }
    const k = this.c.k;
    const cam = shot.cam[0];
    const toCam = (cam.az * Math.PI) / 180;
    list.forEach((o, i) => {
      const av = o.av;
      const j = (s: number, w: number) => (o.r(s) - 0.5) * w;
      if (!this.on.includes(o)) this.on.push(o);
      av.root.visible = true;
      av.stop();
      av.rest(0);
      av.lookAt(null);
      av.cock = 0;
      av.stare = /^(eyes|breath)/.test(shot.id);
      o.y = 0;
      o.at = 0;
      o.pose = "";
      o.shade = av.shade = dark;
      av.onGround = () => 0;
      const mood = a.expr ?? MOOD[av.personality];
      av.setExpr(mood);
      const mid = i - (n - 1) / 2;
      const x0 = a.x ?? 0, z0 = a.z ?? 0;
      switch (a.how) {
        case "march": {
          const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols);
          const x = ((i % cols) - (inRow - 1) / 2) * 0.92 + (row % 2 ? 0.4 : 0) + j(1, 0.16);
          const z = 1.1 - row * 1.2 + j(2, 0.3) - 0.35 * Math.abs((i % cols) - (inRow - 1) / 2) * 0.4;
          av.place(x, z, 0);
          av.moveTo(line(x, z, x, z + 9), 1.08 / k);
          if (!dark && o.r(3) < 0.45) this.aim(o, "cam");
          return;
        }
        case "aisle": {
          const side = i % 2 ? 1 : -1, m = i >> 1, row = Math.floor(m / 7);
          if (row > 2) return void this.leave(o);
          const x = side * (0.98 + row * 0.64 + j(1, 0.08)), z = -0.75 - (m % 7) * 0.8 - (row % 2) * 0.4 + j(2, 0.1);
          av.place(x, z, -side * (0.45 + j(3, 0.4)));
          av.play(["Clap", "Cheer", "Clap", "Wave", "Hop"][Math.floor(o.r(4) * 5)]!, { fade: 0, speed: 0.85 + o.r(5) * 0.3 });
          o.at = 0.9 + o.r(6);
          return this.aim(o, "p1");
        }
        case "photo":
          return this.photo(o);
        case "enter": {
          const e = ENTER[av.personality];
          // a few of a team stand as a triangle around the mark
          const [ox, oz] = n === 1 ? [0, 0] : n === 2 ? [mid * 0.86, 0] : n === 3 ? ([[0, 0.12], [-0.74, -0.3], [0.74, -0.3]] as const)[i]! : [mid * 0.76, i % 2 ? -0.32 : 0.06];
          const x = x0 + ox, z = z0 + oz;
          const speed = e.speed / k;
          const lead = (shot.pre ?? 0) * k + 0.9 * k + i * 0.13;
          const dist = reach(speed, lead);
          const from = n > 1 ? -Math.sin(toCam) * dist * 0.9 : -Math.sign(cam.az || 1) * dist * 0.35;
          const back = Math.sqrt(Math.max(0, dist * dist - from * from));
          av.place(x + from, z - back, Math.atan2(-from, back));
          av.setExpr(e.walk);
          if (e.look) this.aim(o, "down");
          else this.aim(o, "cam");
          av.moveTo(line(av.x, av.z, x, z), speed, () => {
            av.face3(toCam * 0.7 + j(4, 0.15));
            av.play(e.clip, { hold: true, fade: 0.2 });
            av.setExpr(e.there);
            if (i === 0) {
              this.c.say(`end.place${a.who === "p3" ? 3 : 2}` as CueId, av.root.position, { delay: 0.1 });
              if (!this.c.calm) this.c.stage.director.kick(0.4);
            }
            o.at = this.t + (e.look ? 0.55 : 0.75) * k;
          });
          return;
        }
        case "walk":
        case "run":
        case "wedge": {
          const w = a.how === "wedge" ? Math.ceil(i / 2) * (i % 2 ? -0.74 : 0.74) : 0, zz = a.how === "wedge" ? -Math.abs(w) * 1.05 : 0;
          const [gx, gz] = a.go!;
          av.place(x0 + w, z0 + zz, a.h ?? Math.atan2(gx - x0, gz - z0));
          av.moveTo(line(av.x, av.z, gx + w, gz + zz), a.speed! / k);
          break;
        }
        case "line":
          av.place(x0 + (n === 1 ? 0 : Math.ceil(i / 2) * (i % 2 ? -1 : 1) * (shot.id === "hero" ? (i % 2 ? 1.2 : 0.92) : 0.7) + (n % 2 ? 0 : 0.4)), z0 - (i ? 0.1 + 0.08 * i : 0), (a.h ?? 0) + j(1, 0.3));
          break;
        default:
          av.place(x0 + mid * 0.8, z0, a.h ?? toCam * 0.6);
      }
      if (a.clip) av.play(a.clip, { fade: 0, speed: 0.92 + o.r(7) * 0.16 });
      if (a.look) this.aim(o, a.look);
      av.cock = j(8, 0.16);
    });
  }
  /** nobody beside or in front of somebody in the same clothes or hat, and nobody dressed like the first three in the front row; the first three keep their places */
  private mix(list: One[], near: (i: number, q: number) => boolean | 0, front: (i: number) => boolean): One[] {
    const left = list.filter((o) => o.act === 9), out = list.filter((o) => o.act < 9), stars = this.ones.filter((o) => o.act < 9);
    const like = (a: One, b: One) => (a.av.code[4] === b.av.code[4] ? 2 : 0) + (a.av.code[5] !== "0" && a.av.code[5] === b.av.code[5] ? 1 : 0);
    while (left.length) {
      const i = out.length, by = out.filter((_, q) => near(i, q));
      const cost = left.map((o) => by.reduce((n, b) => n + like(o, b), 0) + (front(i) ? Math.max(0, ...stars.map((x) => like(o, x))) : 0));
      out.push(...left.splice(cost.indexOf(Math.min(...cost)), 1));
    }
    return out;
  }
  private leave(o: One) {
    o.av.root.visible = false;
    this.on = this.on.filter((q) => q !== o);
  }

  private eyes = new Map<Avatar, NonNullable<Beat["look"]>>();
  private aim(o: One, l: NonNullable<Beat["look"]>) {
    this.eyes.set(o.av, l);
  }
  private look(o: One) {
    const l = this.eyes.get(o.av);
    if (!l || l === "ahead" || !this.on.includes(o)) return o.av.lookAt(null);
    if (l === "cam") return o.av.lookAt(this.c.stage.camera.position);
    if (l === "down") return o.av.lookAt({ x: o.av.x + Math.sin(o.av.h), y: 0.35, z: o.av.z + Math.cos(o.av.h) });
    const p = this.who(l)[0];
    return o.av.lookAt(p && p !== o ? { x: p.av.x, y: 0.82 + p.y, z: p.av.z } : null);
  }

  // ---------- the class photo ----------
  private spots: { x: number; y: number; z: number; edge: boolean }[] = [];
  private box = { x: 1, z: 0, h: 1.5 };
  /** winners in the middle of the front, the class on steps behind them; as many rows as make people biggest */
  private arrange(cam: Cam, fov: number) {
    const n = this.ones.length, d = this.c.stage.director;
    let best: { cols: number; rows: number; far: number } | null = null;
    for (let rows = 1; rows <= 6 && rows <= n; rows++) {
      let cols = 1;
      while (rows * cols - Math.floor(rows / 2) < n) cols++;
      const far = d.fit(-(cols * DX) / 2 - 0.15, (cols * DX) / 2 + 0.15, -(rows - 1) * DZ, 0.5, 1.5 + (rows - 1) * STEP, cam.el, fov, 1.05).d;
      if (!best || far < best.far) best = { cols, rows, far };
    }
    const { cols, rows } = best!;
    this.spots = [];
    const steps: { y: number; z: number; half: number }[] = [];
    for (let r = 0; r < rows; r++) {
      const c = Math.min(cols - (r % 2), n - this.spots.length);
      if (c <= 0) break;
      // a short last row closes up toward the middle, on the gaps of the row in front
      const odd = (cols - (r % 2) - c) % 2;
      const row = Array.from({ length: c }, (_, i) => ({ x: (i - (c - 1) / 2) * DX + (odd ? DX / 2 : 0), y: r * STEP, z: -r * DZ, edge: i === 0 || i === c - 1 }));
      this.spots.push(...row.sort((a, b) => Math.abs(a.x) - Math.abs(b.x) || a.x - b.x));
      if (r) steps.push({ y: r * STEP, z: -r * DZ, half: (cols * DX) / 2 + 0.1 });
    }
    // room for the cup on the winner's right hand
    const mid = this.spots[0]!.x;
    for (const p of this.spots.slice(0, Math.min(cols, n))) p.x += p.x < mid ? -0.2 : 0.14;
    this.box = { x: Math.max(...this.spots.map((p) => Math.abs(p.x))) + 0.45, z: -(rows - 1) * DZ, h: 1.42 + (rows - 1) * STEP };
    const key = `${rows}:${cols}`;
    if (key !== this.stepsKey) {
      this.stepsKey = key;
      if (this.steps) {
        this.steps.removeFromParent();
        this.steps.geometry.dispose();
        (this.steps.material as THREE.Material).dispose();
      }
      this.steps = risers(this.c, steps, DZ, this.s!.set === "studio");
      if (this.steps) this.c.stage.scene.add(this.steps);
    }
  }
  private photoView(cam: Cam, fov: number): View {
    const b = this.box;
    return { ...this.c.stage.director.fit(-b.x, b.x, b.z, 0.5, b.h, cam.el, fov, 1.04), az: cam.az };
  }
  private photo(o: One) {
    const i = this.on.indexOf(o), av = o.av, shot = this.shots[this.i]!;
    const p = this.spots[i]!;
    const j = (s: number, w: number) => (o.r(s) - 0.5) * w;
    const lead = o.act === 0;
    o.y = p.y;
    av.onGround = () => p.y;
    const x = p.x + (o.act < 9 ? 0 : j(1, 0.08));
    av.place(x, p.z + (lead ? 0.28 : p.y ? j(2, 0.06) : j(2, 0.14)), -x * 0.07 + j(3, 0.5));
    // nobody does what the neighbour does: the one before in the row and the one in front
    const list = PHOTO[av.personality].filter((q) => p.edge || !["Pose_Selfie", "Pose_Peace"].includes(q));
    const near = this.on.filter((q) => q !== o && q.pose && Math.hypot(q.av.x - av.x, q.av.z - av.z) < DX * 1.3).map((q) => q.pose);
    o.pose = (o.act < 1 && o.k === 0 ? "Pose_Trophy" : null) ?? list.find((q) => !near.includes(q)) ?? ["Pose_Cool", "Pose_Shy", "Pose_Proud", "Good_Sport", "Pose_Heart", "Pose_Hero"].find((q) => !near.includes(q)) ?? list[0]!;
    o.at = (shot.photo! - 1 + o.r(4) * 0.62) * this.c.k;
    const idle = ["Clap", "Idle_Look", "Cheer", "Wave", "Clap", "Idle_Stretch", "Hop", "Idle"];
    if (o.pose === "Pose_Trophy") av.play("Pose_Trophy", { fade: 0, hold: true });
    else av.play(p.edge ? idle[Math.floor(o.r(5) * 8)]! : idle[[0, 1, 4, 7][Math.floor(o.r(5) * 4)]!]!, { fade: 0, speed: 0.85 + o.r(6) * 0.3 });
    av.setExpr(SMILES[Math.floor(o.r(7) * 3)]!);
    if (o.act === 9 && o.r(8) < 0.6) this.aim(o, "p1");
    else this.aim(o, "ahead");
  }

  // ---------- running ----------
  private play(b: Beat) {
    const { say, stage, fx, calm, k } = this.c;
    const list = b.who ? this.who(b.who).filter((o) => this.on.includes(o)) : [];
    if (b.sound) say(b.sound, list[0]?.av.root.position ?? null);
    if (b.kick && !calm) stage.director.kick(b.kick);
    if (b.confetti && !calm) for (const x of [-1, 1]) fx.confetti(x * 1.1, 0.3, -0.7, 0, b.confetti / 2);
    list.forEach((o, i) => {
      const late = i * 0.12 * k;
      const go = () => {
        const [face, move] = JOY[o.av.personality];
        if (b.shade !== undefined) o.shade = b.shade;
        if (b.turn !== undefined) o.av.face3(b.turn);
        if (b.look) this.aim(o, b.look);
        if (b.expr) o.av.setExpr(b.expr === "joy" ? face : b.expr);
        // one cup: whoever stands beside the winner celebrates in their own way
        const clip = b.clip === "Pose_Trophy" && i ? ["Victory_Jump", "Cheer", "Pose_Hero", "Clap"][i % 4]! : b.clip ?? (b.expr === "joy" ? move : null);
        if (clip) o.av.play(clip, { hold: clip.startsWith("Pose") || clip === "Startled", fade: b.fade ?? 0.24, speed: b.speed ?? 1 });
      };
      if (late) this.later.push({ t: this.t + late, go });
      else go();
    });
  }
  private later: { t: number; go: () => void }[] = [];

  update(dt: number) {
    const s = this.s;
    if (!s || this.i < 0) return;
    const { k, tags } = this.c;
    if (dt > 0 && !this.done) {
      this.t += dt;
      const shot = this.shots[this.i]!;
      while (this.beats[0] && this.t >= this.beats[0].t * k) this.play(this.beats.shift()!);
      this.later = this.later.filter((l) => this.t < l.t || (l.go(), false));
      for (const o of this.on) if (o.at && this.t >= o.at) this.turn(shot, o);
      if (this.t >= shot.len * k) {
        this.later = [];
        if (this.i + 1 < this.shots.length) this.cut(this.i + 1);
        else {
          this.done = true;
          s.onEnd?.();
        }
      }
    }
    this.discs.begin();
    for (const o of this.on) {
      const a = o.av;
      a.shade += (o.shade - a.shade) * (1 - Math.exp(-11 * dt));
      this.look(o);
      a.update(dt);
      this.discs.put(a.x, o.y, a.z, 0.8);
    }
    this.discs.end();
    const shot = this.now!;
    if (this.cup.visible) {
      const w = this.ones[0]!.av;
      w.root.updateMatrixWorld(true);
      w.bone("handslot.r").getWorldPosition(this.v);
      // held by one handle, clear of the hat
      const c = Math.cos(w.h), n = Math.sin(w.h);
      this.cup.position.set(this.v.x - 0.17 * c + 0.04 * n, this.v.y - 0.24, this.v.z + 0.17 * n + 0.04 * c);
      this.cup.rotation.set(0, w.h, 0.1);
    }
    if (shot.photo) s.acts.forEach((_, n) => {
      const o = this.ones.find((q) => q.act === n)!;
      tags.at(`p${n + 1}`, o.av.x, -0.16, o.av.z + 0.3);
    });
  }
  /** the second half of what somebody does: the pose for the photo, the smile after the pose, the next clap */
  private turn(shot: Shot, o: One) {
    const a = o.av;
    o.at = 0;
    if (shot.photo) {
      a.play(o.pose, { hold: true, fade: 0.26, speed: 1.15 });
      a.setExpr(o.act < 1 ? "laugh" : SMILES[Math.floor(o.r(9) * SMILES.length)]!);
      a.cock = (o.r(10) - 0.5) * 0.36;
      this.aim(o, o.act === 9 && o.r(11) < 0.14 ? "p1" : "cam");
      a.face3(-a.x * 0.05 + (o.r(12) - 0.5) * 0.5);
    } else if (shot.id === "aisle") {
      a.play(["Clap", "Cheer", "Clap", "Wave"][Math.floor(o.r(this.t) * 4)]!);
      o.at = this.t + 1.2 + o.r(this.t + 1);
    } else {
      a.setExpr(ENTER[a.personality].then);
      a.cock = (o.r(8) < 0.5 ? -1 : 1) * 0.12;
      this.aim(o, "cam");
    }
  }
  layout() {
    const shot = this.now;
    if (!shot) return;
    if (shot.photo) this.c.stage.director.window(null);
    this.frame(shot, false);
  }
  people = () => this.on.map((o) => o.av);
  /** for the tools: who is on screen as what */
  roles = () => this.on.map((o) => ({ av: o.av, act: o.act }));
  dispose() {
    for (const o of this.ones) o.av.dispose();
  }
}
const line = (x0: number, z0: number, x1: number, z1: number) => {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.06));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n }));
};
/** metres somebody covers in so many seconds, starting and stopping included */
function reach(speed: number, secs: number): number {
  let a = 0.1, b = speed * secs + 0.1;
  for (let i = 0; i < 12; i++) {
    const m = (a + b) / 2;
    if (planLeg(line(0, 0, 0, m), 0, speed).dur < secs) a = m;
    else b = m;
  }
  return a;
}
