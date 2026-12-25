/**
 * Tug of war. The teams come in from the dark on both sides and take the rope; it goes tight and the light opens. In the match the
 * rope glides to where the answers have pulled it, and each team strains as hard as it answers right, the rest of the class cheering
 * behind. At the end the rope gives way: one side goes over man by man, the other understands it a moment later (tools/3d/cine/tug.py).
 */
import * as THREE from "three";
import type { Avatar } from "../../three/avatars";
import type { Shot } from "../../three/camera";
import { Figure } from "../../three/cine/figure";
import { Clock, Take } from "../../three/cine/take";
import { ContactShadows } from "../../three/fx";
import type { Pace } from "../../three/pace";
import { shortNames } from "../names";
import type { RopeState } from "../tug/state";
import { CHALK, cssColor, GRASS, Paint, SAND, surroundings } from "./field";
import type { Print } from "./cine";
import { onto, snap } from "./film/snap";
import { faceBox, hatTop, headAt } from "./overhead";
import type { Ctx, Scene } from "./scenes";

export type TugScene = RopeState & { code: (id: string) => string; /** changes when somebody comes or goes */ people: string; /** the match has not begun: the teams come in */ ready?: boolean; /** the end is left early */ stop?: boolean; /** 0 … 1: how near the end of the clock is */ tense?: () => number; /** the last picture stands: one print per team, in the order of their places */ onEnd?: (p: Print[]) => void };

/** metres: how far the rope travels to a win, the first puller from the flag, the gap between pullers */
const REACH = 1.7, FIRST = 1, STEP = 0.88;
const HOLD = 0.44;
/** the camera goes along with this part of the way: the teams are seen to travel, and the last one stays in the picture */
const ALONG = 0.3;
/** seconds the rope takes for most of a move: single answers melt into one glide */
const GLIDE = 1.1;
/** a team strains above the first and eases below the second */
const HARD = 0.42, SOFT = 0.24;
/** seconds after the rope gave way: the next one in the team goes over / understands; the picture goes to the winners */
const NEXT = 0.17, WAKE = 0.11, TURN = 1.35;
/** … and it stands for the photo */
const STAND = 4.75;
/** how the teams come in, by place in the row, and who falls and rejoices how (only the first may fly far) */
const GRAB = ["grab.a", "grab.b", "grab.c", "grab.a", "grab.c", "grab.b"], LOSE = ["lose.b", "lose.a", "lose.c", "lose.a", "lose.c", "lose.a"], WIN = ["win.a", "win.c", "win.b", "win.a", "win.c", "win.b"];
const ease = (k: number) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
interface Man { av: Avatar; fig: Figure; /** second (of the ending) at which their act begins */ go: number; on: boolean; from: { x: number; lean: number }; id: string; i: number; side: 0 | 1; base: number; seed: number; /** from the head to above the hat */ top: number }

export class Tug implements Scene<TugScene> {
  private men: Man[] = [];
  private fans: { av: Avatar; id: string; side: 0 | 1; next: number }[] = [];
  private rope = new THREE.Group();
  private point = new THREE.Vector3();
  private point2 = new THREE.Vector3();
  private discs = new ContactShadows(120);
  private s: TugScene | null = null;
  private crew = "";
  /** seconds since the winner is known */
  private t = 0;
  private clock = 0;
  private x = 0;
  /** speed of the rope */
  private vx = 0;
  /** where the last heave began */
  private from = 0;
  private force: [number, number] = [0, 0];
  private hard: [boolean, boolean] = [false, false];
  /** the last seconds: more weight on the rope, the camera a little nearer */
  private tense = 0;
  private stage = 0;
  private take: Take | null = null;
  private clock2 = new Clock();
  /** second of the entrance; null = the match is on */
  private enter: number | null = null;
  private steps: { t: number; x: number }[] = [];
  private flag: THREE.Mesh;
  /** height of the rope on the left and on the right, and how much it hangs through between the hands */
  private line = { uL: { value: HOLD }, uR: { value: HOLD }, uSag: { value: 0 } };
  private creak = 0;
  private quietTill = 0;
  private fell = false;
  /** seconds since the rope gave way */
  private fall = 0;
  private shot: Shot | null = null;

  constructor(private c: Ctx) {
    const { stage, props } = c;
    const p = props!;
    const mine = [cssColor("--c1", c.el), cssColor("--c2", c.el)];
    const ground = new Paint().rect(-40, 40, -34, 26, 0, SAND).rect(-9.4, 9.4, -5.2, 2.6, 1, GRASS).rect(-0.05, 0.05, -1.5, 1.5, 2, CHALK);
    for (const i of [0, 1] as const) {
      const d = i ? 1 : -1;
      ground.rect(d * REACH - 0.15, d * REACH + 0.15, -1.5, 1.6, 2, mine[i]!);
      ground.post(d * REACH, -1.5, 0.05, 0.6, mine[i]!).box(d * REACH, 0.6, -1.5, 0.16, 0.16, 0.16, CHALK); // none in front: it would stand on their legs
    }
    stage.scene.add(ground.mesh(), surroundings(p, 8, -6.3), this.discs.mesh, this.rope);
    const cord = p.material(), light = cord.onBeforeCompile;
    cord.onBeforeCompile = (sh, r) => {
      light.call(cord, sh, r);
      Object.assign(sh.uniforms, this.line);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uL, uR, uSag;").replace("#include <begin_vertex>", `#include <begin_vertex>
        transformed.y += max( mix( uL, uR, smoothstep( -0.9, 0.9, position.x ) ) - uSag * ( 0.5 - 0.5 * cos( ( position.x - 1.0 ) * ${((Math.PI * 2) / STEP).toFixed(4)} ) ), 0.035 );`);
    };
    cord.customProgramCacheKey = () => "harre-cord";
    const strand = new THREE.Mesh(p.piece("rope", -5.96, 0, Math.PI / 2), cord);
    const other = new THREE.Mesh(p.piece("rope", 0, 0, Math.PI / 2), cord);
    // the file's rope starts or is centred at its origin: put the two lengths end to end around the flag
    for (const [m, at] of [[strand, -3], [other, 3]] as const) {
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox!;
      m.geometry.translate(at - (b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2);
    }
    const flag = this.flag = new Paint().box(0, -0.42, 0, 0.3, 0.44, 0.035, cssColor("--c3", c.el)).box(0, -0.09, 0, 0.2, 0.18, 0.18, cssColor("--c3", c.el)).mesh();
    flag.castShadow = false;
    this.rope.add(strand, other, flag);
    strand.frustumCulled = other.frustumCulled = false;
    stage.renderer.shadowMap.autoUpdate = false;
    stage.renderer.shadowMap.needsUpdate = true;
    if (c.still || c.calm) stage.director.drift = 0;
  }

  async ahead(s: TugScene, pace: Pace) {
    this.take = await Take.load("tug");
    await pace.breathe(true);
  }

  set(s: TugScene) {
    const before = this.s;
    this.s = s;
    const ends = s.winner !== null && (!before || before.winner === null);
    if (s.people !== this.crew && !(before && s.winner !== null)) {
      this.crew = s.people;
      this.cast(s);
      if (!before) this.x = (s.pos / 100) * REACH;
      this.hard = [false, false];
      this.layout();
    }
    if (ends) {
      this.t = 0;
      this.stage = 0;
      this.from = this.x;
    }
    if (s.stop && s.winner !== null) this.leave();
    if (!before && s.ready && s.winner === null && !this.c.still) this.begin();
    if (this.c.still) {
      this.x = (s.pos / 100) * REACH;
      this.force = [...s.force];
      if (ends) {
        this.stage = 2;
        this.t = 99;
        this.x = s.winner === "draw" ? 0 : (s.winner ? 1 : -1) * REACH * 1.12;
        this.pose(0);
        this.finish(s.winner!);
      } else if (s.winner === null) this.strain();
      this.pose(0);
      this.layout();
    }
  }

  /** up to six of each team are on the rope, the others stand behind them and cheer */
  private cast(s: TugScene) {
    const { f, stage, tags, css } = this.c;
    // who is there already stays: somebody who joins in the middle must not rebuild the class
    const old = new Map([...this.men, ...this.fans].map((x) => [x.id, x.av]));
    const get = (m: { id: string; name: string }) => {
      const had = old.get(m.id);
      if (had) return old.delete(m.id), had;
      const av = f.spawn(s.code(m.id), m.name, { id: m.id });
      stage.scene.add(av.root);
      return av;
    };
    const figs = new Map(this.men.map((m) => [m.av, m.fig]));
    this.men = [];
    this.fans = [];
    tags.clear();
    const r = this.c.region();
    const on = r.w / r.h < 1.1 ? 3 : r.w / r.h < 2.2 ? 4 : 6;
    const names = shortNames(s.sides.flatMap((x) => x.members));
    for (const { index, members } of s.sides) {
      const d = index ? 1 : -1;
      members.slice(0, on).forEach((m, i) => {
        const av = get(m);
        const base = d * (FIRST + i * STEP);
        av.place(base, d * -0.065, d * (-Math.PI / 2));
        av.play("Pull_Idle", { fade: 0, speed: 0.9 + (i % 3) * 0.1 });
        av.setExpr("determined");
        this.men.push({ av, fig: figs.get(av) ?? new Figure(av), go: 0, on: false, from: { x: 0, lean: 0 }, id: m.id, i, side: index, base, seed: i * 1.7 + index, top: hatTop(av) });
        figs.delete(av);
        const fig = this.men.at(-1)!.fig;
        if (this.take) for (const x of [LOSE[i]!, WIN[i]!, "tie.a"]) fig.learn(this.take, x, index === 1);
        tags.add(m.id, names.get(m.id)!, css.tagUp!).toggleAttribute("data-few", true);
      });
      const rest = members.slice(on, on + 24);
      const cols = Math.min(8, Math.max(4, Math.ceil(rest.length / 3)));
      rest.forEach((m, i) => {
        const row = Math.floor(i / cols);
        const av = get(m);
        av.place(d * (1.3 + (i % cols) * 0.86 + (row % 2) * 0.42), -3.9 - row * 0.75, d * -0.35);
        av.lookAt({ x: 0, y: 0.7, z: 0 });
        av.setExpr("smile");
        if (!av.busy) av.play("Idle");
        this.fans.push({ av, id: m.id, side: index, next: Math.random() * 2.5 });
      });
    }
    for (const f of figs.values()) f.dispose();
    for (const a of old.values()) a.dispose();
  }

  layout() {
    const d = this.c.stage.director;
    const w = Math.max(...this.men.map((m) => Math.abs(m.base)), 2.6) + REACH * (1 - ALONG) + 0.55;
    this.shot = d.fit(-w, w, -2.2, 0.95, 1.5, 17, 24, 1);
    if (this.fell && !this.c.still) return void (this.t > TURN && d.cut(this.heroes(1)));
    d.cut(this.enter === null ? { ...this.shot, at: this.along() } : this.low());
  }
  /** second of the cut from the close picture to the whole field */
  private get open() { return this.take!.acts["grab.a"]!.marks.tight! + 0.3; }
  /** the entrance is seen from near the ground, the two or three next to the flag as tall as half the picture, and creeps nearer; a moment after the jolt a cut opens the picture */
  private low(t = 0): Shot {
    const s = this.shot!;
    return t >= this.open ? { ...s, at: this.along() } : { at: this.point2.set(0, 0.56, 0), az: -10 + t, el: 4, d: Math.min(s.d * 0.76, 3.7 - 0.14 * t), fov: s.fov };
  }
  /** whoever won, all of them, from the front */
  private heroes(near: number): Shot {
    const w = this.s!.winner, l = this.men.filter((m) => w === "draw" || m.side === w).map((m) => m.av.x + (w === "draw" ? 0 : (m.side ? 1 : -1) * 0.38));
    const s = this.c.stage.director.fit(Math.min(...l) - 0.55, Math.max(...l) + 0.55, -0.1, 0.35, 1.45, 9, 21, 1.02);
    return { ...s, az: w === "draw" ? 0 : w ? 5 : -5, d: s.d * near };
  }

  /** the teams stand outside in the dark, the rope lies there */
  private begin() {
    this.enter = 0;
    for (const m of this.men) {
      const act = GRAB[(m.i + m.side * 2) % 6]!;
      m.fig.perform(this.take!, act);
      m.fig.place(m.base, (m.side ? 1 : -1) * -0.065, (m.side ? 1 : -1) * (-Math.PI / 2));
      m.fig.seek(0);
      this.c.tags.show(m.id, false);
      if (m.i < 3) for (const [t] of this.take!.acts[act]!.steps) if (t < 1.9) this.steps.push({ t, x: (m.side ? 1 : -1) * (3 - t) });
    }
    this.steps.sort((a, b) => a.t - b.t);
    for (const q of this.fans) q.av.lookAt({ x: 0, y: 0.5, z: 0 });
    this.c.stage.mood(0);
    this.layout();
  }
  private entrance(dt: number) {
    const { stage, say, tags } = this.c, m = this.take!.acts["grab.a"]!.marks, end = this.take!.acts["grab.a"]!.secs, was = this.enter!;
    const t = (this.enter = was + this.clock2.step(dt) / this.c.k), up = HOLD * ease((t - m.take! - 0.1) / 0.38);
    this.line.uL.value = this.line.uR.value = up;
    this.line.uSag.value = 0.13 * ease((t - m.take! - 0.1) / 0.4) * (1 - ease((t - m.tight! + 0.12) / 0.16));
    if (t > m.tight!) this.rope.rotation.x = Math.sin((t - m.tight!) * 60) * 0.03 * Math.exp(-5 * (t - m.tight!));
    this.flag.rotation.x = (1 - up / HOLD) * 1.45;
    while (this.steps.length && this.steps[0]!.t <= t) say("end.step", this.c.vec(this.steps.shift()!.x, 0.1, 0), { gain: 0.4 });
    if (was < m.tight! && t >= m.tight!) {
      say("tug.creak", this.rope.position, { gain: 0.8 });
    }
    if (was < this.open && t >= this.open) stage.director.cut(this.low(t));
    else stage.director.put(this.low(t));
    // the light opens with the jolt: the people first, the ground and the sky with them
    stage.mood(ease((t - m.tight! + 0.05) / 0.95), 1.5 * ease(t / 0.9));
    for (const x of this.men) x.fig.seek(t);
    if (t < end) return;
    this.enter = null;
    stage.mood(1);
    this.rope.rotation.x = this.flag.rotation.x = this.line.uSag.value = 0;
    this.line.uL.value = this.line.uR.value = HOLD;
    for (const x of this.men) {
      x.av.place(x.base, (x.side ? 1 : -1) * -0.065, (x.side ? 1 : -1) * (-Math.PI / 2));
      x.av.play("Pull_Idle", { fade: 0, speed: 0.9 + (x.i % 3) * 0.1 });
      x.av.setExpr("determined");
      x.av.melt(0.45);
      tags.show(x.id, true);
    }
  }
  private along = () => this.shot!.at.clone().setX(this.shot!.at.x + Math.max(-1, Math.min(1, this.x / REACH)) * REACH * ALONG);

  /** each team grips harder or eases with its own right answers; it changes seldom, so the picture stays calm */
  private strain(all?: number) {
    for (const i of [0, 1] as const) {
      const f = all ?? this.force[i], was = this.hard[i];
      const now = was ? f > SOFT : f > HARD;
      if (now === was && all === undefined) continue;
      this.hard[i] = now;
      for (const m of this.men) {
        if (m.side !== i) continue;
        if (now) m.av.play("Pull_Strain", { fade: 0.4, speed: 0.75 + f * 0.45 + (m.seed % 0.2) });
        else m.av.play("Pull_Idle", { fade: 0.5, speed: 0.9 + (m.i % 3) * 0.1 });
        m.av.setExpr(!now ? "determined" : this.force[i] >= this.force[1 - i]! ? "angry_cute" : "worried");
      }
    }
  }

  /** the rope gives way: from here on everybody has an act of their own */
  private finish(w: 0 | 1 | "draw") {
    const { stage, say, still, k } = this.c;
    this.fell = true;
    for (const m of this.men) {
      m.go = w === "draw" ? 0.09 * m.i + 0.05 * m.side : m.side === w ? 0.05 + WAKE * m.i : NEXT * m.i;
      if (still) this.play(m), m.fig.seek(99);
    }
    if (w === "draw" || still) return still ? stage.director.cut(this.heroes(1)) : undefined;
    say("tug.tumble", null, { pan: (w ? -1 : 1) * 0.4, delay: 0.75 * k });
  }
  /** the clips let go of this one */
  private play(m: Man) {
    const w = this.s!.winner, a = m.av.root;
    m.on = true;
    m.from = { x: a.position.x, lean: a.rotation.x };
    m.fig.perform(this.take!, w === "draw" ? "tie.a" : m.side === w ? WIN[m.i]! : LOSE[m.i]!, { mirror: m.side === 1, melt: 0.24 });
  }
  private left = false;
  /** everybody in their last pose, a print of each team; the scene is over */
  private leave() {
    const s = this.s!, w = s.winner!, { stage, tags } = this.c, cam = stage.camera;
    if (this.left || !s.onEnd) return;
    this.left = true;
    if (!this.fell) this.finish(w);
    for (const m of this.men) {
      if (!m.on) this.play(m);
      m.fig.place(m.from.x, 0.065, (m.side ? 1 : -1) * (-Math.PI / 2));
      m.fig.seek(m.fig.act!.secs - 0.05);
    }
    this.line.uL.value = this.line.uR.value = 0.03;
    // for the photo each team moves together: three in front, the others in the gaps behind; whoever lies flat lies before them
    const spot: [number, number] = [0, 0];
    for (const m of this.men) {
      const flat = m.fig.act === this.take!.acts["lose.b"], k = flat ? 0 : spot[m.side]++, p = m.av.bone("hips").getWorldPosition(this.point), mid = (m.side ? 1 : -1) * 4;
      const row = Math.floor(k / 3), x = flat ? mid : mid + ((k % 3) - 1 + (row ? 0.5 : 0)) * 0.78, z = flat ? 0.62 : -row * 0.7;
      m.av.root.position.x += x - p.x;
      m.av.root.position.z += z - p.z;
      m.fig.settle();
    }
    this.rope.visible = false;
    for (const q of this.fans) q.av.root.visible = false;
    const team = (i: 0 | 1) => this.men.filter((m) => m.side === i).map((m) => m.av), order: (0 | 1)[] = w === 1 ? [1, 0] : [0, 1];
    for (const m of this.men) tags.show(m.id, false);
    const aim = (l: Avatar[], i: 0 | 1) => {
      const x = l.reduce((a, b) => a + b.bone("hips").getWorldPosition(this.point).x, 0) / l.length;
      cam.fov = 21;
      cam.near = 0.5;
      cam.position.set(x + (i ? 0.7 : -0.7), 1.25, 7);
      cam.lookAt(x, 0.6, 0);
    };
    // the match is framed in a part of the screen (`area`); a lens that keeps that window would squeeze the print
    stage.director.window(null);
    const out = order.filter((i) => team(i).length).map((i, act) => ({ act, img: snap(stage, () => {
      const l = team(i);
      aim(l, i);
      onto(cam, l, 0.05);
    }) }));
    stage.director.window(this.c.region());
    if (out.length) aim(team(order.find((i) => team(i).length)!), order.find((i) => team(i).length)!), cam.updateProjectionMatrix(), cam.updateMatrixWorld();
    stage.render();
    s.onEnd(out);
  }
  /** one frame of the ending, t seconds after the rope gave way */
  private over(t: number, before: number) {
    const { stage, fx, say, k } = this.c, w = this.s!.winner!;
    const low = (at: number, to = 0.03) => HOLD + (to - HOLD) * ease((t - at) / 0.32) ** 1.4;
    if (w === "draw") this.line.uL.value = this.line.uR.value = low(0.55);
    else (w ? this.line.uL : this.line.uR).value = low(0.72), ((w ? this.line.uR : this.line.uL).value = t < 1.9 ? low(0.1, 0.4) : 0.4 + (0.03 - 0.4) * ease((t - 1.9) / 0.3) ** 1.4);
    this.flag.rotation.x = (1 - Math.min(1, (this.line.uL.value + this.line.uR.value) / 2 / HOLD)) * 1.45;
    this.flag.position.y = Math.max(0.05, (this.line.uL.value + this.line.uR.value) / 2);
    for (const m of this.men) {
      const u = t - m.go, d = m.side ? 1 : -1;
      if (u < 0) continue;
      if (!m.on) this.play(m);
      const q = ease(u / 0.26);
      m.fig.place(m.from.x, d * -0.065 + (m.side ? 0.13 * ease(u / 0.34) : 0), d * (-Math.PI / 2));
      m.av.root.rotation.x = m.from.lean * (1 - q);
      m.fig.seek(u);
      const hit = m.fig.act!.marks.hit;
      if (hit && before - m.go < hit && u >= hit) fx.dust(m.av.bone("hips").getWorldPosition(this.point).x, 0, 0.1, 5, 0.09, 0xfff0d0), say("lobby.land", this.point, { gain: 0.45 });
    }
    if (t >= STAND) return this.leave();
    if (w === "draw") return;
    // the cut lies in the moment they stop: first the rope in the hands, then it dawns on them, then the picture goes nearer
    if (before < TURN && t >= TURN) stage.director.cut(this.heroes(1.06)), stage.director.move(this.heroes(0.97), 3.2 * k);
    if (before < 2.15 && t >= 2.15) {
      say("end.winner");
      if (!this.c.calm) fx.confetti((w ? 1 : -1) * (1.12 * REACH + 2.2), 2.4, 0, 0, 120);
    }
  }

  /** `amount` = how much the bodies and the rope tremble */
  private pose(amount: number) {
    const jerk = amount * 0.022;
    const x = this.x + Math.sin(this.clock * 11) * jerk + Math.sin(this.clock * 6.3) * jerk;
    this.rope.position.x = x;
    this.rope.rotation.x = Math.sin(this.clock * 17) * 0.02 * amount;
    for (const m of this.men) {
      if (m.on) continue;
      const f = this.force[m.side];
      // the harder they pull, the further their weight goes back; the two teams never sway in step
      m.av.root.position.x = m.base + x + (m.side ? 1 : -1) * f * 0.07 + Math.sin(this.clock * (3 + f * 4) + m.seed) * 0.02 * f;
    }
  }

  /** the match runs: the rope glides to where it is, nothing jumps */
  private pull(dt: number) {
    const s = this.s!, { say, fx, stage } = this.c;
    this.tense += ((s.tense?.() ?? 0) - this.tense) * (1 - Math.exp(-dt * 1.2));
    for (const i of [0, 1] as const) this.force[i] += (Math.min(1, s.force[i] + 0.3 * this.tense) - this.force[i]) * (1 - Math.exp(-dt * 1.6));
    const to = (s.pos / 100) * REACH, w = 2 / GLIDE;
    // critically damped: soft start, soft landing, never past the goal
    const a = w * w * (to - this.x) - 2 * w * this.vx;
    this.vx += a * dt;
    this.x += this.vx * dt;
    this.strain();
    const hard = Math.max(0, Math.max(...this.force) - 0.3 * this.tense); // what is heard stays as it was
    if (hard > HARD && this.clock > this.quietTill) {
      this.quietTill = this.clock + 14 + Math.random() * 6;
      say("tug.strain", this.rope.position, { gain: 0.6 });
    }
    if (Math.abs(this.vx) > 0.05 && this.clock > this.creak) {
      this.creak = this.clock + 3.5 + Math.random() * 2.5;
      say("tug.creak", this.rope.position, { gain: 0.35 + hard * 0.35 });
      for (const m of this.men) if (Math.random() < 0.3) fx.dust(m.av.x + (m.side ? -0.1 : 0.1), 0, 0.12, 2, 0.05, 0xfff0d0);
    }
    // nearer only while the flag is near the middle: the last ones in the row stay in the picture
    const near = this.c.calm ? 0 : 0.07 * this.tense * (1 - Math.min(1, Math.abs(this.x) / REACH));
    stage.director.chase({ ...this.shot!, at: this.along(), d: this.shot!.d * (1 - near) }, 1.6);
    this.pose(0.15 + hard * 0.6 + 0.3 * this.tense);
  }

  update(dt: number) {
    const { k, still, tags, say, stage } = this.c;
    const s = this.s;
    if (!s) return;
    const step = still ? 0 : dt;
    this.clock += step;
    if (this.enter !== null && s.winner === null) this.entrance(dt);
    else if (!still && s.winner === null) this.pull(Math.min(dt, 0.05));
    if (!still && s.winner !== null) {
      this.t += step;
      const t = this.t / k, w = s.winner;
      let amount = 0.15;
      // one last heave: the rope goes over the line and the other side goes down
      if (this.stage === 0) {
        this.stage = 1;
        this.force = [1, 1];
        this.strain(1);
        if (w !== "draw") say("tug.strain", this.rope.position);
      }
      if (this.stage === 1) {
        amount = 1;
        const p = Math.min(1, t / 1.5);
        const goal = w === "draw" ? 0 : (w ? 1 : -1) * REACH * 1.12;
        this.x = this.from + (goal - this.from) * p ** 3;
        stage.director.chase({ ...this.shot!, at: this.along() }, 1.2);
        if (p >= 1) {
          this.stage = 2;
          this.pose(0);
          this.finish(w);
          this.fall = 0;
        }
      }
      if (this.stage === 2) {
        const before = this.fall;
        this.fall += this.clock2.step(step) / k;
        if (w !== "draw" && this.fall < 0.5) this.x += (w ? 1 : -1) * 0.9 * (1 - this.fall / 0.5) * dt;
        this.over(this.fall, before);
      }
      this.pose(amount);
    }
    this.discs.begin();
    tags.avoid.length = 0;
    for (const m of this.men) {
      m.av.root.rotation.order = "YXZ";
      if (this.enter === null && !m.on) {
        m.av.update(step);
        // the weight goes back as far as they pull (the figure sets its own turn first)
        m.av.root.rotation.x = -(0.05 + 0.34 * this.force[m.side]);
        m.fig.settle();
      }
      m.av.bone("hips").getWorldPosition(this.point);
      this.discs.put(this.point.x, 0.02, this.point.z, 0.8);
      // over the head like in the hall; it goes along when they lean or fall
      const q = headAt(m.av, this.point);
      tags.at(m.id, q.x, q.y + m.top, q.z);
      tags.avoid.push(faceBox(q, stage.camera, stage.size.w, stage.size.h, m.id));
    }
    for (const q of this.fans) {
      q.next -= step;
      const good = s.winner !== null ? q.side === s.winner && this.fall > 1.6 : this.force[q.side] > HARD;
      if (q.next < 0 && !q.av.busy) {
        const c = good ? (["Cheer", "Hop", "Clap", "Clap"] as const) : (["Clap", "Idle_Look", "Idle", "Clap"] as const);
        q.av.play(c[Math.floor(Math.random() * 4)]!);
        q.av.setExpr(good ? "laugh" : "smile");
        q.next = (s.winner !== null ? 1.4 : 2.4) + Math.random() * 3;
      }
      q.av.update(step);
      this.discs.put(q.av.x, 0.02, q.av.z, 0.8);
    }
    this.discs.end();
  }
  people = () => [...this.men.map((m) => m.av), ...this.fans.map((q) => q.av)];
  /** for smooth.mjs: the first of the winners, while they play an act and have let go of the pose before it */
  get done() { return this.left; }
  hero = () => this.left ? null : this.men.find((m) => !m.i && m.side === (this.s?.winner === 1 ? 1 : 0) && (this.enter !== null || (m.on && this.fall - m.go > 0.25)))?.av ?? null;
  /** seconds in which the hero runs, jumps or falls (smooth.mjs) */
  get fast() { const m = this.men[0], t = this.enter ?? this.fall - (m?.go ?? 0); return !!m?.fig.act?.fast?.some(([a, b]) => t >= a && t <= b); }
  dispose() {
    for (const m of this.men) m.fig.dispose();
    for (const a of this.people()) a.dispose();
  }
}
