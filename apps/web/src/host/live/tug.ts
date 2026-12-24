/**
 * Tug of war: both teams on the rope, the rest of the class cheering behind them. The rope glides to where the answers have
 * pulled it, and each team strains as hard as it answers right.
 */
import * as THREE from "three";
import type { Avatar } from "../../three/avatars";
import type { Shot } from "../../three/camera";
import { ContactShadows } from "../../three/fx";
import { pride } from "../../three/habits";
import { shortNames } from "../names";
import type { RopeState } from "../tug/state";
import { CHALK, cssColor, GRASS, Paint, SAND, surroundings } from "./field";
import { faceBox, hatTop, headAt } from "./overhead";
import type { Ctx, Scene } from "./scenes";

export type TugScene = RopeState & { code: (id: string) => string; /** changes when somebody comes or goes */ people: string; /** after the film: everybody is back on their feet */ settled?: boolean };

/** metres: how far the rope travels to a win, the first puller from the flag, the gap between pullers */
const REACH = 1.7, FIRST = 1, STEP = 0.88;
const HOLD = 0.44;
/** the camera goes along with this part of the way: the teams are seen to travel, and the last one stays in the picture */
const ALONG = 0.3;
/** seconds the rope takes for most of a move: single answers melt into one glide */
const GLIDE = 1.1;
/** a team strains above the first and eases below the second */
const HARD = 0.42, SOFT = 0.24;
interface Man { av: Avatar; id: string; i: number; side: 0 | 1; base: number; seed: number; /** from the head to above the hat */ top: number }

export class Tug implements Scene<TugScene> {
  private men: Man[] = [];
  private fans: { av: Avatar; id: string; side: 0 | 1; next: number }[] = [];
  private rope = new THREE.Group();
  private point = new THREE.Vector3();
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
  private stage = 0;
  private creak = 0;
  private quietTill = 0;
  private fell = false;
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
    const strand = new THREE.Mesh(p.piece("rope", -5.96, 0, Math.PI / 2), p.material());
    const other = new THREE.Mesh(p.piece("rope", 0, 0, Math.PI / 2), p.material());
    // the file's rope starts or is centred at its origin: put the two lengths end to end around the flag
    for (const [m, at] of [[strand, -3], [other, 3]] as const) {
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox!;
      m.geometry.translate(at - (b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2);
    }
    const flag = new Paint().box(0, -0.42, 0, 0.3, 0.44, 0.035, cssColor("--c3", c.el)).box(0, -0.09, 0, 0.2, 0.18, 0.18, cssColor("--c3", c.el)).mesh();
    flag.castShadow = false;
    this.rope.add(strand, other, flag);
    this.rope.position.y = HOLD;
    stage.renderer.shadowMap.autoUpdate = false;
    stage.renderer.shadowMap.needsUpdate = true;
    if (c.still || c.calm) stage.director.drift = 0;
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
    if (s.settled && s.winner !== null) {
      this.x = (s.winner === "draw" ? 0 : (s.winner ? 1 : -1) * 1.12) * REACH;
      this.stage = 2;
      this.t = 99;
      this.creak = -1;
      this.pose(0);
      this.fell = true;
      for (const m of this.men) {
        const won = s.winner === m.side;
        m.av.setExpr(won ? "laugh" : "smile");
        m.av.face3(0);
        if (won) pride(m.av);
        else m.av.play("Good_Sport", { fade: 0, hold: true });
      }
    } else if (this.c.still) {
      this.x = (s.pos / 100) * REACH;
      this.force = [...s.force];
      if (ends) {
        this.stage = 2;
        this.fell = true;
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
        this.men.push({ av, id: m.id, i, side: index, base, seed: i * 1.7 + index, top: hatTop(av) });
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
    for (const a of old.values()) a.dispose();
  }

  layout() {
    const d = this.c.stage.director;
    const w = Math.max(...this.men.map((m) => Math.abs(m.base)), 2.6) + REACH * (1 - ALONG) + 0.55;
    this.shot = d.fit(-w, w, -2.2, 0.95, 1.5, 17, 24, 1);
    if (!this.fell || this.s?.settled || this.c.still) d.cut({ ...this.shot, at: this.along() });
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

  private finish(w: 0 | 1 | "draw") {
    const { stage, say, still, k } = this.c;
    for (const m of this.men) {
      const a = m.av;
      if (w === "draw") {
        a.setExpr("cry_happy");
        a.play("Good_Sport", { hold: true });
      } else if (m.side === w) {
        a.setExpr("laugh");
        a.face3(0);
        if (still) a.play("Cheer", { fade: 0, hold: true });
        else a.play("Victory_Jump", { fade: 0.25, speed: 0.9 + (m.seed % 0.3) });
      } else {
        a.setExpr("dizzy");
        a.play("Fall_Over", { fade: 0.1, speed: 2, hold: true });
      }
    }
    if (w === "draw" || still) return;
    const d = w ? 1 : -1;
    stage.director.chase({ at: this.c.vec(d * 1.8, 0.75, 0), az: -d * 14, el: 12, d: stage.director.now.d * 0.86, fov: 24 }, 1.3 * k);
    say("tug.tumble", null, { pan: -d * 0.4, delay: 0.95 });
  }

  /** `amount` = how much the bodies and the rope tremble */
  private pose(amount: number) {
    const w = this.s!.winner;
    const jerk = amount * 0.022;
    const x = this.x + Math.sin(this.clock * 11) * jerk + Math.sin(this.clock * 6.3) * jerk;
    this.rope.position.x = x;
    this.rope.rotation.x = Math.sin(this.clock * 17) * 0.02 * amount;
    for (const m of this.men) {
      const lost = this.fell && w !== null && w !== "draw" && m.side !== w;
      if (this.fell && !lost && w !== "draw") continue;
      const f = this.force[m.side];
      // the harder they pull, the further their weight goes back; the two teams never sway in step
      m.av.root.position.x = m.base + x + (m.side ? 1 : -1) * f * 0.07 + Math.sin(this.clock * (3 + f * 4) + m.seed) * 0.02 * f;
    }
  }

  /** the match runs: the rope glides to where it is, nothing jumps */
  private pull(dt: number) {
    const s = this.s!, { say, fx, stage } = this.c;
    for (const i of [0, 1] as const) this.force[i] += (s.force[i] - this.force[i]) * (1 - Math.exp(-dt * 1.6));
    const to = (s.pos / 100) * REACH, w = 2 / GLIDE;
    // critically damped: soft start, soft landing, never past the goal
    const a = w * w * (to - this.x) - 2 * w * this.vx;
    this.vx += a * dt;
    this.x += this.vx * dt;
    this.strain();
    const hard = Math.max(...this.force);
    if (hard > HARD && this.clock > this.quietTill) {
      this.quietTill = this.clock + 14 + Math.random() * 6;
      say("tug.strain", this.rope.position, { gain: 0.6 });
    }
    if (Math.abs(this.vx) > 0.05 && this.clock > this.creak) {
      this.creak = this.clock + 3.5 + Math.random() * 2.5;
      say("tug.creak", this.rope.position, { gain: 0.35 + hard * 0.35 });
      for (const m of this.men) if (Math.random() < 0.3) fx.dust(m.av.x + (m.side ? -0.1 : 0.1), 0, 0.12, 2, 0.05, 0xfff0d0);
    }
    stage.director.chase({ ...this.shot!, at: this.along() }, 1.6);
    this.pose(0.15 + hard * 0.6);
  }

  update(dt: number) {
    const { k, still, tags, say, stage, fx } = this.c;
    const s = this.s;
    if (!s) return;
    const step = still ? 0 : dt;
    this.clock += step;
    if (!still && s.winner === null) this.pull(Math.min(dt, 0.05));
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
          this.fell = true;
          this.creak = 0;
          stage.director.kick(1);
          this.finish(w);
        }
      }
      if (this.stage === 2 && w !== "draw" && t > 1.5 && t < 2) this.x += (w ? 1 : -1) * 0.5 * dt;
      if (this.stage === 2 && w !== "draw" && t > 2.4 && this.creak >= 0) {
        this.creak = -1;
        for (const m of this.men) {
          if (m.side === w) continue;
          fx.dust(m.av.x + (m.side ? -0.4 : 0.4), 0, 0.1, 5, 0.09, 0xfff0d0);
        }
        if (!this.c.calm) fx.confetti((w ? 1 : -1) * 2.4, 2.4, 0, 0, 120);
      }
      this.pose(amount);
    }
    this.discs.begin();
    tags.avoid.length = 0;
    for (const m of this.men) {
      m.av.update(step);
      // the weight goes back as far as they pull (the figure sets its own turn first); whoever fell or cheers has no rope to lean on
      m.av.root.rotation.order = "YXZ";
      m.av.root.rotation.x = this.fell ? 0 : -(0.05 + 0.34 * this.force[m.side]);
      this.discs.put(m.av.x, 0.02, m.av.z, 0.8);
      // over the head like in the hall; it goes along when they lean or fall
      const q = headAt(m.av, this.point);
      tags.at(m.id, q.x, q.y + m.top, q.z);
      tags.avoid.push(faceBox(q, stage.camera, stage.size.w, stage.size.h, m.id));
    }
    for (const q of this.fans) {
      q.next -= step;
      const good = s.winner !== null ? q.side === s.winner : this.force[q.side] > HARD;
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
  dispose() {
    for (const a of this.people()) a.dispose();
  }
}
