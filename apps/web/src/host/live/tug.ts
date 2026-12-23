/** Tug of war: both teams on the rope, the rest of the class cheering behind them. The rope goes where the points sent it. */
import * as THREE from "three";
import type { Avatar } from "../../three/avatars";
import { ContactShadows } from "../../three/fx";
import { pride } from "../../three/habits";
import { shortNames } from "../names";
import type { RopeState } from "../tug/state";
import { CHALK, cssColor, GRASS, Paint, SAND, surroundings } from "./field";
import type { Ctx, Scene } from "./scenes";

export type TugScene = RopeState & { code: (id: string) => string; /** after the film: everybody is back on their feet */ settled?: boolean };

/** metres: how far the rope travels to a win, the first puller from the flag, the gap between pullers */
const REACH = 1.7, FIRST = 1, STEP = 0.88;
const HOLD = 0.44;
/** seconds: grip, then the pull */
const GRIP = 0.7, PULL = 2.4;
interface Man { av: Avatar; id: string; i: number; side: 0 | 1; base: number; seed: number }

export class Tug implements Scene<TugScene> {
  private men: Man[] = [];
  private fans: { av: Avatar; side: 0 | 1; next: number }[] = [];
  private rope = new THREE.Group();
  private discs = new ContactShadows(120);
  private s: TugScene | null = null;
  private key = "";
  private t = 0;
  private x = 0;
  private stage = 0;
  private creak = 0;
  private fell = false;

  constructor(private c: Ctx) {
    const { stage, props } = c;
    const p = props!;
    const mine = [cssColor("--c1", c.el), cssColor("--c2", c.el)];
    const ground = new Paint().rect(-40, 40, -34, 26, 0, SAND).rect(-9.4, 9.4, -5.2, 2.6, 1, GRASS).rect(-0.05, 0.05, -1.5, 1.5, 2, CHALK);
    for (const i of [0, 1] as const) {
      const d = i ? 1 : -1;
      ground.rect(d * REACH - 0.09, d * REACH + 0.09, -1.5, 0.5, 2, mine[i]!);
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
    this.s = s;
    if (s.key === this.key) return;
    const again = this.key !== "" && s.winner !== null;
    this.key = s.key;
    this.t = 0;
    this.stage = 0;
    this.fell = false;
    if (!again) this.cast(s);
    this.x = (s.from / 100) * REACH;
    this.layout();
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
      this.x = (s.to / 100) * REACH;
      this.stage = 2;
      if (s.winner !== null) this.finish(s.winner);
      this.pose(1);
    } else this.pose(0);
  }

  /** a team takes turns at the rope: the next four every question */
  private cast(s: TugScene) {
    const { f, stage, tags, css } = this.c;
    for (const a of this.people()) a.dispose();
    this.men = [];
    this.fans = [];
    tags.clear();
    const r = this.c.region();
    const on = r.w / r.h < 1.1 ? 3 : 4;
    const turn = parseInt(s.key, 10) || 0;
    const names = shortNames(s.sides.flatMap((x) => x.members));
    for (const { index, members } of s.sides) {
      const d = index ? 1 : -1;
      const order = members.map((_, i) => members[(i + turn * on) % members.length]!);
      order.slice(0, on).forEach((m, i) => {
        const av = f.spawn(s.code(m.id), m.name, { id: m.id });
        const base = d * (FIRST + i * STEP);
        av.place(base, d * -0.065, d * (-Math.PI / 2));
        av.play("Pull_Idle", { fade: 0, speed: 0.9 + (i % 3) * 0.1 });
        stage.scene.add(av.root);
        this.men.push({ av, id: m.id, i, side: index, base, seed: i * 1.7 + index });
        tags.add(m.id, names.get(m.id)!, css.tag!).toggleAttribute("data-row", true);
      });
      const rest = order.slice(on, on + 24);
      const cols = Math.min(8, Math.max(4, Math.ceil(rest.length / 3)));
      rest.forEach((m, i) => {
        const row = Math.floor(i / cols);
        const av = f.spawn(s.code(m.id), m.name, { id: m.id });
        av.place(d * (1.3 + (i % cols) * 0.86 + (row % 2) * 0.42), -3.1 - row * 0.85, d * -0.35);
        av.lookAt({ x: 0, y: 0.7, z: 0 });
        av.setExpr("smile");
        stage.scene.add(av.root);
        this.fans.push({ av, side: index, next: Math.random() * 2.5 });
      });
    }
  }

  layout() {
    const d = this.c.stage.director;
    const w = Math.max(...this.men.map((m) => Math.abs(m.base)), 2.6) + REACH * 0.5 + 0.3;
    d.cut(d.fit(-w, w, -2.2, 1.5, 1.5, 17, 24, 1));
  }

  /** clips, faces and strain for how hard the rope is being pulled (0 … 1) */
  private strain(hard: number) {
    const s = this.s!;
    const dir = Math.sign(s.to - s.from);
    for (const m of this.men) {
      const winning = dir === (m.side ? 1 : -1);
      m.av.play("Pull_Strain", { fade: 0.25, speed: 0.7 + hard * 0.7 + (m.seed % 0.2) });
      m.av.setExpr(winning || dir === 0 ? "determined" : hard > 0.5 ? "worried" : "angry_cute");
    }
  }
  private ease() {
    for (const m of this.men) {
      m.av.play("Pull_Idle", { fade: 0.35 });
      m.av.setExpr("determined");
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
    stage.director.chase({ at: this.c.vec(d * 2.2, 0.75, 0), az: -d * 14, el: 12, d: stage.director.now.d * 0.72, fov: 24 }, 1.3 * k);
    say("tug.tumble", null, { pan: -d * 0.4, delay: 0.95 });
  }

  private pose(amount: number) {
    const s = this.s!;
    const w = s.winner;
    // near the line everybody trembles; the two teams never sway in step
    const jerk = amount * (0.5 + Math.abs(s.to) / 100) * 0.035;
    const x = this.x + Math.sin(this.t * 11) * jerk + Math.sin(this.t * 6.3) * jerk;
    this.rope.position.x = x;
    this.rope.position.z = 0;
    this.rope.rotation.x = Math.sin(this.t * 17) * 0.02 * amount;
    for (const m of this.men) {
      const lost = this.fell && w !== null && w !== "draw" && m.side !== w;
      if (this.fell && !lost && w !== "draw") continue;
      const push = Math.sin(this.t * 7 + m.seed) * 0.02 * amount;
      m.av.root.position.x = m.base + x + push;
    }
  }

  update(dt: number) {
    const { k, still, tags, say, stage, fx } = this.c;
    const s = this.s;
    if (!s) return;
    const step = still ? 0 : dt;
    this.t += step;
    const t = this.t / k;
    const a = (s.from / 100) * REACH, b = (s.to / 100) * REACH;
    const over = s.winner !== null;
    const hard = Math.min(1, Math.abs(s.to) / 100 + Math.abs(s.to - s.from) / 40);
    let amount = 0.15;
    if (!still && !over) {
      if (this.stage === 0 && t > GRIP) {
        this.stage = 1;
        this.strain(hard);
        say("tug.strain", this.rope.position);
      }
      if (this.stage === 1) {
        const p = Math.min(1, (t - GRIP) / PULL);
        // a tug: hold, give, hold, give
        const q = p + (Math.sin(p * Math.PI * 4) * -0.05) * (1 - p) * 2;
        this.x = a + (b - a) * q * q * (3 - 2 * q);
        amount = 1;
        if (t > this.creak) {
          this.creak = t + 0.7 + Math.random() * 0.4;
          say("tug.creak", this.rope.position, { gain: 0.6 + hard * 0.4 });
          for (const m of this.men) if (Math.random() < 0.35) fx.dust(m.av.x + (m.side ? -0.1 : 0.1), 0, 0.12, 2, 0.05, 0xfff0d0);
        }
        if (p >= 1) {
          this.stage = 2;
          this.creak = 0;
          this.ease();
        }
      }
    } else if (!still && over) {
      const w = s.winner!;
      // one last heave: the rope goes over the line and the other side goes down
      if (this.stage === 0) {
        this.stage = 1;
        this.strain(1);
        if (w !== "draw") say("tug.strain", this.rope.position);
      }
      if (this.stage === 1) {
        amount = 1;
        const p = Math.min(1, t / 1.5);
        const goal = w === "draw" ? 0 : (w ? 1 : -1) * REACH * 1.12;
        this.x = b + (goal - b) * p ** 3;
        if (p >= 1) {
          this.stage = 2;
          this.pose(0);
          this.fell = true;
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
    }
    if (!still) this.pose(amount);
    this.discs.begin();
    for (const m of this.men) {
      m.av.update(step);
      this.discs.put(m.av.x, 0.02, m.av.z, 0.8);
      tags.at(m.id, m.av.x, 0, 0.75);
    }
    for (const q of this.fans) {
      q.next -= step;
      const good = over ? q.side === s.winner : (s.to - s.from) * (q.side ? 1 : -1) > 0;
      if (q.next < 0 && !q.av.busy) {
        const c = good ? (["Cheer", "Hop", "Clap", "Clap"] as const) : (["Clap", "Idle_Look", "Idle", "Clap"] as const);
        q.av.play(c[Math.floor(Math.random() * 4)]!);
        q.av.setExpr(good ? "laugh" : "worried");
        q.next = 1.4 + Math.random() * 2.4;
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
