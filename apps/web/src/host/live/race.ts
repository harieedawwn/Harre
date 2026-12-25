/**
 * The race: a lane for each of the first twelve, a little pack for everyone behind them, the rest of the class at the fence. Before the
 * first run they line up in the half dark, shake out their legs and go down into the start as the light opens; whoever crosses the line
 * is still running then and finds out what to do with their arms (tools/3d/cine/race.py).
 */
import * as THREE from "three";
import type { Avatar } from "../../three/avatars";
import { Figure } from "../../three/cine/figure";
import { Take } from "../../three/cine/take";
import { ContactShadows } from "../../three/fx";
import type { Pace } from "../../three/pace";
import { shortNames } from "../names";
import type { TrackState } from "../race/state";
import { CHALK, CLAY, cssColor, GRASS, Paint, SAND, surroundings } from "./field";
import type { Ctx, Scene } from "./scenes";

export type RaceScene = TrackState & { code: (id: string) => string; pack: string; others: readonly { id: string; name: string }[] };

const FOV = 24, AZ = 38, EL = 15;
/** second of the act at which they push off; later runs begin with the last part of it */
const GO = 2.3, SHORT = 1.5;
/** metres a second at the line: what the finish acts begin with */
const HOME = 1.8;
const MARK = ["mark.a", "mark.b", "mark.c"], TAPE = ["tape.a", "tape.c", "tape.b"];
const SOFT = (k: number) => k * k * k * (k * (6 * k - 15) + 10);
const ease = (k: number) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
const INK = 0x3a3266;
interface Man { /** seconds after the go they need to get away */ late: number; av: Avatar; fig: Figure; /** an act plays, begun at this second */ act: number | null; id: string; x0: number; x1: number; z: number; lane: number; done: boolean; fresh: boolean; crossed: boolean; gone: boolean }

export class Race implements Scene<RaceScene> {
  private men: Man[] = [];
  private fans: { av: Avatar; next: number }[] = [];
  private discs = new ContactShadows(120);
  private world: THREE.Object3D[] = [];
  private s: RaceScene | null = null;
  private key = "";
  private t = 0;
  private L = 12;
  private step = 0.64;
  private lanes = 12;
  private shot = 0;
  private lastStep = 0;
  private finishAt = 0;
  private take: Take | null = null;
  /** seconds from the first picture to the push off */
  private go = GO;
  private first = false;
  private v = new THREE.Vector3();

  constructor(private c: Ctx) {
    c.stage.scene.add(this.discs.mesh);
    c.stage.renderer.shadowMap.autoUpdate = false;
    if (c.still || c.calm) c.stage.director.drift = 0;
  }
  private X = (pos: number) => -this.L / 2 + (this.L * Math.min(100, pos)) / 100;
  private Z = (lane: number) => ((this.lanes - 1) / 2 - lane) * this.step;

  private build() {
    const { stage, props, el } = this.c;
    for (const o of this.world) o.removeFromParent();
    const h = (this.lanes * this.step) / 2, x0 = -this.L / 2, x1 = this.L / 2;
    const p = new Paint().rect(-40, 40, -34, 28, 0, SAND).rect(-18, 18, -h - 1.2, h + 1, 1, GRASS).rect(-18, 18, -h, h, 2, CLAY);
    for (let i = 0; i <= this.lanes; i++) p.rect(-18, 18, -h + i * this.step - 0.02, -h + i * this.step + 0.02, 3, CHALK);
    p.rect(x0 - 0.05, x0 + 0.05, -h, h, 4, CHALK);
    for (const q of [0.25, 0.5, 0.75]) p.rect(x0 + this.L * q - 0.02, x0 + this.L * q + 0.02, -h, h, 4, 0xf0a184);
    // chequered line, and a gate over it that everybody runs through
    const n = Math.round((h * 2) / 0.22), d = (h * 2) / n;
    for (let i = 0; i < n; i++) for (const k of [0, 1]) p.rect(x1 - 0.22 + k * 0.22, x1 + k * 0.22, -h + i * d, -h + (i + 1) * d, 4, (i + k) % 2 ? INK : CHALK);
    const col = cssColor("--c1", el);
    for (const s of [-1, 1]) p.post(x1, s * (h + 0.25), 0.07, s < 0 ? 2.3 : 0.45, col).box(x1, s < 0 ? 2.3 : 0.45, s * (h + 0.25), 0.24, 0.12, 0.24, CHALK); // the near one is low: winners stand behind it
    const ground = p.mesh();
    const around = surroundings(props!, this.L / 2 + 1.4, -h - 3.6);
    this.world = [ground, around];
    stage.scene.add(...this.world);
    stage.renderer.shadowMap.needsUpdate = true;
  }

  async ahead(_: RaceScene, pace: Pace) {
    this.take = await Take.load("race");
    await pace.breathe(true);
  }
  set(s: RaceScene) {
    this.s = s;
    if (s.key === this.key) return;
    this.key = s.key;
    const { f, stage, tags, css, still } = this.c;
    this.clear();
    tags.clear();
    this.pos.clear();
    this.t = 0;
    this.shot = 0;
    this.finishAt = 0;
    this.fans = [];
    // everybody at zero: the first run of the game
    this.first = !still && s.runners.every((r) => r.from <= 0) && s.runners.some((r) => r.pos > 0);
    this.go = this.first ? GO : GO - SHORT;
    stage.mood(this.first ? 0.05 : 1);
    this.lanes = Math.max(3, s.runners.length + (s.crowd.n ? 1 : 0));
    this.step = this.lanes <= 6 ? 0.95 : 0.66;
    this.L = this.lanes <= 6 ? 7.6 : 9.8;
    this.build();
    const names = shortNames([...s.runners, ...s.others]);
    const put = (id: string, name: string, from: number, to: number, done: boolean, lane: number, back = 0) => {
      const av = f.spawn(s.code(id), name, { id });
      const was = done && from >= 100;
      const x0 = was ? this.L / 2 + 0.95 : this.X(from) - 0.22 - back;
      const x1 = done ? this.L / 2 + 0.95 : this.X(to) - 0.22 - back;
      const m: Man = { late: ((lane * 5 + this.men.length) % 13) * 0.013, av, fig: new Figure(av), act: null, id, x0, x1, z: this.Z(lane), lane, done, fresh: done && !was, crossed: was, gone: was || still };
      av.place(still ? x1 : x0, m.z, was ? 0.25 : Math.PI / 2);
      av.setExpr(was ? "laugh" : "determined");
      if (still || was) this.settle(m);
      else m.fig.learn(this.take!, TAPE[lane % 3]!), m.fig.perform(this.take!, MARK[(lane * 2 + this.men.length) % 3]!), m.fig.seek(this.first ? 0 : SHORT), (m.act = this.first ? 0 : -SHORT);
      stage.scene.add(av.root);
      this.men.push(m);
      return m;
    };
    this.men = [];
    s.runners.forEach((r, i) => {
      put(r.id, r.name, r.from, r.pos, r.done, i);
      const el = tags.add(r.id, names.get(r.id) ?? r.name, css.tag!);
      const b = document.createElement("b");
      b.textContent = String(r.place);
      el.prepend(b);
      el.toggleAttribute("data-lane", true);
      el.toggleAttribute("data-first", r.place === 1);
      tags.hide(r.id);
    });
    if (s.crowd.n) {
      s.others.slice(0, 3).forEach((p, i) => put(p.id, p.name, s.crowd.from, s.crowd.pos, false, s.runners.length, i * 0.55));
      tags.add("pack", s.pack, css.tag!).toggleAttribute("data-lane", true);
      tags.hide("pack");
    }
    const h = (this.lanes * this.step) / 2;
    s.others.slice(3, 33).forEach((p, i, all) => {
      const cols = Math.min(all.length, 15), row = Math.floor(i / 15);
      const av = f.spawn(s.code(p.id), p.name, { id: p.id });
      av.place(((i % 15) - (cols - 1) / 2) * 0.82 + row * 0.4, -h - 1.15 - row * 0.85, 0);
      av.setExpr("smile");
      stage.scene.add(av.root);
      this.fans.push({ av, next: Math.random() * 2 });
    });
    this.layout();
  }

  private wide() {
    const h = (this.lanes * this.step) / 2;
    return this.c.stage.director.fit(-this.L / 2 - 2.6, this.L / 2 + 2, -h - (this.fans.length ? 1.2 : 0), h, 1.3, 36, FOV, 1);
  }
  layout() {
    const d = this.c.stage.director;
    if (this.c.still || this.shot > 0 || !this.men.length) return d.cut(this.wide());
    // on the marks: low and close to the group that is about to move most
    const go = this.men.filter((m) => m.x1 - m.x0 > 0.1);
    const g = go.length ? go : this.men;
    const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
    const x = mid(g.map((m) => m.x0)) + 0.5, z = mid(g.map((m) => m.z));
    const shot = { at: this.c.vec(x, 0.55, z), az: AZ, el: EL, d: this.far(g, x, z), fov: FOV };
    if (!this.first || this.t > 0) return d.cut(shot);
    // along the row while they get ready
    d.cut({ ...shot, az: AZ + 13, el: EL - 6, d: shot.d * 1.04 });
    d.move(shot, this.go + 0.3, SOFT);
  }

  /** how far back the camera goes until feet and hats of all of them are in the picture, with some air */
  private far(g: Man[], x: number, z: number) {
    const r = this.c.region(), v = Math.tan((FOV * Math.PI) / 360) * 0.86, h = v * (r.w / r.h);
    const a = (AZ * Math.PI) / 180, e = (EL * Math.PI) / 180;
    let d = 8;
    for (const m of g)
      for (const y of [0, 1.35]) for (const w of [-0.35, 0.35]) {
        const p = { x: m.x0 + w - x, y: y - 0.55, z: m.z - z };
        const flat = p.x * Math.sin(a) + p.z * Math.cos(a); // towards the camera
        const near = flat * Math.cos(e) + p.y * Math.sin(e);
        d = Math.max(d, near + Math.abs(p.x * Math.cos(a) - p.z * Math.sin(a)) / h, near + Math.abs(p.y * Math.cos(e) - flat * Math.sin(e)) / v);
      }
    return d;
  }

  /** out of the start and into the run, or up again */
  private off(m: Man) {
    const len = m.x1 - m.x0;
    m.act = null;
    m.av.place(m.x0, m.z, Math.PI / 2);
    m.av.rest(0);
    m.av.setExpr("determined");
    m.av.melt(0.2);
    if (len < 0.05) return this.settle(m);
    // a finisher is still running at the line: the way is longer than it will be used
    const way = m.done ? len + 2.4 : len, n = Math.ceil(way / 0.05);
    m.av.moveTo(Array.from({ length: n + 1 }, (_, i) => ({ x: m.x0 + (way * i) / n, z: m.z })), m.done ? HOME : Math.min(4.9, Math.max(1.1, len / (1.15 * this.c.k))), () => this.settle(m));
  }
  /** over the line, at full run */
  private home(m: Man) {
    const a = m.av;
    m.gone = m.crossed = true;
    const x = a.x, z = a.z;
    m.fig.perform(this.take!, TAPE[m.lane % 3]!, { melt: 0.16 });
    a.stop();
    m.fig.place(x, z, Math.PI / 2, 0);
    m.fig.seek(0);
    m.act = this.t;
  }
  private settle(m: Man) {
    const a = m.av;
    m.gone = true;
    if (m.done) {
      // has been there since an earlier question
      m.fig.perform(this.take!, TAPE[m.lane % 3]!);
      m.fig.place(m.x1 - 1.08, m.z, Math.PI / 2);
      m.act = this.t - 3 - m.lane * 0.37;
      m.fig.seek(this.t - m.act);
    } else if (m.x1 - m.x0 > 0.1) {
      a.setExpr("smile");
      a.play(m.lane === 0 ? "Pose_Proud" : "Hop");
    } else a.setExpr("worried");
  }

  update(dt: number) {
    const { k, still, tags, say, stage, fx, f } = this.c;
    if (!this.s) return;
    const step = still ? 0 : dt;
    const was = this.t;
    this.t += step;
    const t = this.t;
    if (this.first && t < this.go + 0.2) stage.mood(ease((t - 0.35) / (this.go - 0.5)));
    else if (this.first) stage.mood(1), (this.first = false);
    if (!still && was < this.go && t >= this.go) {
      f.onStep = (e) => {
        const p = e.avatar.root.position;
        fx.dust(p.x, 0.04, p.z, 1, 0.05, 0xf0b08f);
        if (this.t - this.lastStep > 0.07) {
          this.lastStep = this.t;
          say("race.step", p, { gain: 0.55 });
        }
      };
      if (this.men.some((m) => !m.gone && m.x1 - m.x0 >= 0.05)) say("race.run", null);
    }
    // nobody gets away in the same moment as the neighbour
    if (!still && t >= this.go && was < this.go + 0.3) for (const m of this.men) if (!m.gone && m.act !== null && !m.crossed && t >= this.go + m.late) this.off(m);
    // the picture opens as they run; whoever crosses the line gets a look of their own, then the whole field again
    const d = stage.director;
    if (!still && this.shot === 0 && t > this.go + 0.35) {
      this.shot = 1;
      d.move(this.wide(), 2.8 * k, SOFT);
    }
    for (const m of this.men) {
      const a = m.av;
      if (m.act !== null) m.fig.seek(t - m.act);
      else a.update(step), m.fig.settle();
      if (m.fresh && !m.crossed && a.x >= this.L / 2 - 0.1) {
        this.home(m);
        if (!this.finishAt) {
          this.finishAt = t;
          say("race.finish", a.root.position);
          if (!this.c.calm) for (const s of [-1, 1]) fx.confetti(this.L / 2, 2.3, (s * this.lanes * this.step) / 2, 0.06, 60);
          const near = this.men.filter((q) => q.fresh);
          const z = near.reduce((x, q) => x + q.z, 0) / near.length;
          this.shot = 2;
          // a cut on the step over the line, then slowly nearer
          const shot = { at: this.c.vec(this.L / 2 + 0.85, 0.62, z), az: 34, el: 8, d: 4.1 + near.length * 0.8, fov: FOV };
          d.cut(shot);
          d.move({ ...shot, az: 21, d: shot.d * 0.88 }, 3 * k, SOFT);
        }
      }
    }
    if (this.shot === 2 && t > this.finishAt + 3.3 * k) {
      this.shot = 3;
      d.move(this.wide(), 3.2 * k, SOFT);
    }
    this.discs.begin();
    const calm = still || (this.shot === 1 && t > this.go + 2.2) || (this.shot === 3 && t > this.finishAt + 6 * k);
    for (const m of this.men) {
      m.av.bone("hips").getWorldPosition(this.v);
      this.discs.put(this.v.x, 0.04, this.v.z, 0.8);
      if (!tags.has(m.id)) continue;
      // seen from close by, whoever comes in has the name at their feet
      if (this.shot === 2 && m.fresh && m.crossed) tags.at(m.id, this.v.x, 0, this.v.z + 0.45), tags.show(m.id, true);
      else this.label(m.id, m, calm);
    }
    const first = this.men.filter((m) => m.lane === this.s!.runners.length);
    if (first.length) this.label("pack", first[first.length - 1]!, calm);
    for (const q of this.fans) {
      q.next -= step;
      if (q.next < 0 && !q.av.busy) {
        q.av.play((["Cheer", "Clap", "Wave", "Hop"] as const)[Math.floor(Math.random() * 4)]!);
        q.av.setExpr("laugh", 1.5);
        q.next = 1.2 + Math.random() * 2.6;
      }
      if (this.men[0]) q.av.lookAt({ x: this.men[0].av.x, y: 0.7, z: this.men[0].z });
      q.av.update(step);
      this.discs.put(q.av.x, 0.02, q.av.z, 0.8);
    }
    this.discs.end();
  }
  private pos = new Map<string, number>();
  /** lane names stand in one column before the start, as on television: beside a runner they would lie on the heads of the next lanes */
  private label(id: string, m: Man, on: boolean) {
    const { tags, stage, region } = this.c;
    let w = this.pos.get(id);
    if (!w) this.pos.set(id, (w = tags.get(id)!.offsetWidth / 2));
    const r = region().w || 1;
    const cam = stage.camera;
    const mpp = (2 * Math.tan((cam.fov * Math.PI) / 360) * stage.director.now.d * cam.aspect) / r;
    const edge = Math.min(-this.L / 2 - 0.75, id === "pack" ? m.av.x - 0.45 : 0);
    tags.at(id, edge - w * mpp, 0, m.z + 0.16);
    tags.show(id, on);
  }
  people = () => [...this.men.map((m) => m.av), ...this.fans.map((q) => q.av)];
  /** for smooth.mjs: a finisher, else the first lane, while an act plays */
  hero = () => { const m = this.men.find((x) => x.fresh) ?? this.men[0]; return m && m.act !== null && (!m.crossed || this.t - m.act > 0.17) ? m.av : null; };
  get fast() { const m = this.men.find((x) => x.fresh); return !!m?.crossed && !!m.fig.act?.fast?.some(([a, b]) => this.t - m.act! >= a && this.t - m.act! <= b); }
  private clear() {
    for (const m of this.men) m.fig.dispose();
    for (const a of this.people()) a.dispose();
  }
  dispose() {
    this.clear();
  }
}
