/**
 * The race: up to eight run the whole way at the pace of their answers, the world goes by, and a director (race/shots.ts) decides how one
 * sees it. Where everybody is comes from `Field`: the same function of time as in the room, so nothing here ever waits for a message.
 * Before the start they line up in the half dark, shake out their legs and go down as the light opens; whoever crosses the line is still
 * running then and finds out what to do with their arms (tools/3d/cine/race.py).
 */
import * as THREE from "three";
import { runAt, STUMBLE_S, TOP } from "@harre/core/modes/race/pace.js";
import type { Field } from "../../net/strides";
import type { Avatar } from "../../three/avatars";
import type { Shot as Lens } from "../../three/camera";
import { Figure } from "../../three/cine/figure";
import { Take } from "../../three/cine/take";
import { ContactShadows } from "../../three/fx";
import type { Pace } from "../../three/pace";
import { hallBus, isDance, type HallMsg } from "../hall/bus";
import { shortNames } from "../names";
import { cam, Director, type Mark, type Shot } from "../race/shots";
import { LANE, World } from "../race/world";
import { cssColor } from "./field";
import type { Ctx, Scene } from "./scenes";

export interface RaceScene { key: string; field: Field; now: () => number; code: (id: string) => string; others: readonly { id: string; name: string }[] }

/** second of the act at which they push off */
const GO = 2.3;
/** metres a second at which the finish acts begin, and how far behind the line */
const HOME = 1.8, OVER = 2.3;
const MARK = ["mark.a", "mark.b", "mark.c"], TAPE = ["tape.a", "tape.c", "tape.b"];
const FANS = 16;
const SOFT = (k: number) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
/** how every shot looks: azimuth (never past ±90°, so everybody always runs to the right), height of the camera, lens, room to the front */
const LOOK: Record<Shot, { az: number; el: number; fov: number; air: number; ahead: number }> = {
  side: { az: 14, el: 12, fov: 26, air: 1.16, ahead: 0.7 },
  front: { az: 54, el: 8, fov: 24, air: 1.3, ahead: 0.2 },
  chase: { az: -48, el: 20, fov: 28, air: 1.14, ahead: 1 },
  high: { az: -10, el: 34, fov: 28, air: 1.12, ahead: 0.5 },
  duel: { az: 32, el: 9, fov: 22, air: 1.42, ahead: 0.2 },
  line: { az: 40, el: 10, fov: 26, air: 1.06, ahead: 0 },
};
const TURNS = [0, -9, 9, -18, 18];

interface Man {
  id: string; av: Avatar; fig: Figure; lane: number; z: number;
  /** seconds they get away later than the neighbour: made up within two */
  late: number;
  x: number; dist: number; v: number; p: number;
  act: "mark" | "run" | "home";
  /** when they crossed the line, and the second at which the act there began */
  over: number | null; actAt: number;
  /** how far they run out: the first ones the farthest, so that nobody stands before anybody */
  out: number;
  trip: number; tripOf: number;
  look: { id: string; until: number } | null; lookNext: number; faceAt: number;
}
interface Fan { id: string; av: Avatar; x: number; row: number; next: number; emote: string | null; until: number }

/** critically damped: from where it is to where it should be, without a jolt */
class Ease {
  v = 0;
  constructor(public x = 0) {}
  go(to: number, time: number, dt: number) {
    if (dt <= 0) return this.x;
    const w = 2 / time, q = w * dt, e = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q), d = this.x - to, k = (this.v + w * d) * dt;
    this.v = (this.v - w * k) * e;
    return (this.x = to + (d + k) * e);
  }
  put(x: number) { this.x = x; this.v = 0; }
}

export class Race implements Scene<RaceScene> {
  private men: Man[] = [];
  private fans: Fan[] = [];
  private discs = new ContactShadows(120);
  private world: World | null = null;
  private s: RaceScene | null = null;
  private take: Take | null = null;
  private key = "";
  /** seconds since the start (negative = on the marks) */
  t = 0;
  /** tools: the clock is moved by hand */
  free = false;
  readonly direct = new Director();
  private heard = -1;
  private lens = { x: new Ease(), y: new Ease(), z: new Ease(), az: new Ease(), el: new Ease(), d: new Ease(), fov: new Ease() };
  private turn = 0;
  private turnAt = 0;
  private lastStep = 0;
  private finished = false;
  private started = false;
  private names = new Map<string, { at: number }>();
  private v = new THREE.Vector3();
  private off = () => {};

  constructor(private c: Ctx) {
    c.stage.scene.add(this.discs.mesh);
    c.stage.sun.castShadow = false;
    c.stage.director.drift = 0;
    this.off = hallBus.on(this.hear);
    cam.live(true);
  }

  async ahead(_: RaceScene, pace: Pace) {
    this.take = await Take.load("race");
    await pace.breathe(true);
  }
  private get track() { return this.s!.field.track; }
  private real() { const f = this.s!.field; return (f.at(this.s!.now()) - f.openAt) / 1000; }

  set(s: RaceScene) {
    this.s = s;
    if (s.key === this.key) return;
    this.key = s.key;
    const { f, stage, tags, css, props, el } = this.c, runners = s.field.list;
    this.tear();
    tags.clear();
    this.names.clear();
    this.t = this.real();
    this.finished = runners.some((r) => r.done !== null);
    this.started = this.t > 0.3;
    this.world = new World(props!, Math.max(4, runners.length), s.field.track, cssColor("--c1", el));
    stage.scene.add(this.world.group);
    const names = shortNames(runners), take = this.take!;
    this.men = runners.map((r, lane) => {
      const av = f.spawn(s.code(r.id), r.name, { id: r.id });
      const m: Man = { id: r.id, av, fig: new Figure(av), lane, z: ((runners.length - 1) / 2 - lane) * LANE, late: ((lane * 5) % 8) * 0.028, x: 0, dist: 0, v: 0, p: 0, act: "run", over: null, actAt: 0, out: OVER, trip: -9, tripOf: 0, look: null, lookNext: 2 + lane, faceAt: 0 };
      av.setExpr("determined");
      m.fig.learn(take, TAPE[lane % 3]!);
      if (this.t < 0) {
        m.act = "mark";
        av.place(0, m.z, Math.PI / 2);
        m.fig.place(0, m.z, Math.PI / 2); // the act turns nobody: they look down the track
        m.fig.perform(take, MARK[(lane * 2) % 3]!);
      } else {
        const x = this.way(m);
        av.place(Math.min(x, s.field.track + OVER), m.z, Math.PI / 2);
        m.x = x;
        if (x >= s.field.track) this.home(m, true);
      }
      stage.scene.add(av.root);
      tags.add(r.id, names.get(r.id) ?? r.name, css.tag!).toggleAttribute("data-lane", true);
      tags.hide(r.id);
      this.names.set(r.id, { at: -99 });
      return m;
    });
    // everybody else is there twice: they cheer, and when the runners have gone by they take the short cut to a place further on
    this.fans = s.others.slice(0, this.c.weak ? FANS / 2 : FANS).map((p, i) => {
      const av = f.spawn(s.code(p.id), p.name, { id: p.id }), row = i % 2;
      const q: Fan = { id: p.id, av, x: Math.max(0, this.t) * 3 + 6 + (i - row) * 0.62 + row * 0.35, row, next: Math.random() * 2, emote: null, until: 0 };
      av.setExpr("smile");
      stage.scene.add(av.root);
      this.stand(q);
      return q;
    });
    f.onStep = (e) => {
      const p = e.avatar.root.position, m = this.men.find((x) => x.av === e.avatar);
      if (!m) return;
      if (this.t - this.lastStep > 0.09 && this.direct.who.includes(m.id)) (this.lastStep = this.t), this.c.say("race.step", p, { gain: 0.12 + 0.07 * m.p });
    };
    this.direct.since = -Infinity;
    this.direct.who = [];
    this.move(0);
    this.shoot(0, true);
  }

  // ---------- where everybody is ----------
  /** metres from the start; beyond the line everybody runs out on their own */
  private way(m: Man): number {
    const f = this.s!.field, r = f.list.find((x) => x.id === m.id);
    if (!r) return m.x;
    const slow = m.late * Math.max(0, 1 - Math.max(0, this.t) / 2);
    return runAt(r.k, f.openAt + (this.t - slow) * 1000).x;
  }
  private move(dt: number) {
    const field = this.s!.field, L = this.track;
    for (const m of this.men) {
      const r = field.list.find((x) => x.id === m.id);
      if (!r) continue;
      if (m.act === "mark") {
        m.fig.seek(Math.max(0, GO + this.t - m.late));
        if (this.t < m.late) continue;
        // off: the act melts into the run
        m.act = "run";
        m.av.place(0, m.z, Math.PI / 2);
        m.av.rest(0);
        m.av.setExpr("determined");
        m.av.melt(0.22);
      }
      if (m.act === "home") {
        m.fig.seek(this.t - m.actAt);
        continue;
      }
      const before = m.x;
      if (m.over === null) {
        // the place never jumps: what a late message has changed is made up at once but softly
        const x = Math.max(before, this.way(m)), most = before + (TOP + 2) * dt;
        m.x = dt > 0 && x - before < 3 ? Math.min(x, most) : x;
        if (m.x >= L) (m.over = this.t), this.cross(m);
      } else {
        m.v = HOME + (m.v - HOME) * Math.exp(-dt / 0.45);
        m.x += m.v * dt;
      }
      const { p } = runAt(r.k, field.openAt + this.t * 1000);
      m.p = p;
      if (dt > 0 && m.over === null) m.v += ((m.x - before) / dt - m.v) * Math.min(1, dt * 14);
      m.dist += m.x - before;
      m.av.drive({ x: m.x, z: m.z, h: Math.PI / 2, v: m.v, dist: m.dist, w: 0 });
      this.mood(m, r.k.trip ? r.k.at : 0);
      m.av.update(dt);
      this.body(m);
      m.fig.settle();
      if (m.over !== null && m.x >= L + m.out) this.home(m);
    }
  }
  /** face, a look at the one beside, the moment of a stumble */
  private mood(m: Man, trip: number) {
    const t = this.t, { fx, calm } = this.c;
    if (trip && trip !== m.tripOf) {
      m.tripOf = trip;
      const since = t - (trip - this.s!.field.openAt) / 1000;
      if (since < STUMBLE_S) {
        m.trip = t - Math.min(since, 0.12);
        m.av.setExpr("surprised", 0.7);
        if (!calm) fx.dust(m.x + 0.15, 0.05, m.z, 5, 0.09, 0xf0b08f);
      }
    }
    if (m.over !== null) return;
    if (t > m.faceAt && t - m.trip > 1.2) {
      m.faceAt = t + 1.6;
      const first = this.men.every((o) => o === m || o.x < m.x);
      m.av.setExpr(m.p < 0.16 ? "worried" : first && m.p > 0.75 ? "laugh" : m.p > 0.5 ? "determined" : first ? "smile" : "neutral");
    }
    const beside = m.look && this.men.find((o) => o.id === m.look!.id);
    if (m.look && (!beside || t > m.look.until || Math.abs(beside.x - m.x) > 1.6)) (m.look = null), (m.lookNext = t + 5 + (m.lane % 3)), m.av.lookAt(null);
    else if (m.look) m.av.lookAt({ x: beside!.x + 0.25, y: 0.85, z: beside!.z });
    else if (t > m.lookNext) {
      const o = this.men.find((q) => q !== m && q.over === null && Math.abs(q.lane - m.lane) <= 2 && Math.abs(q.x - m.x) < 1.2);
      if (o) m.look = { id: o.id, until: t + 1.1 };
      else m.lookNext = t + 1;
    }
  }
  /** power shows in the body: it leans into the run; a wrong answer trips it */
  private body(m: Man) {
    // the head stays up: one runs towards something, and a brim would hide the face
    if (m.over === null) m.av.bone("head").rotateX(-0.26 - 0.1 * m.p);
    const l = m.av.lean3, u = (this.t - m.trip) / STUMBLE_S;
    if (m.over === null) l.x += 0.02 + 0.13 * m.p;
    if (u < 0 || u > 1.25) return;
    const k = Math.sin(Math.PI * Math.min(1, u / 1.25)), side = m.lane % 2 ? 1 : -1, wave = Math.sin(u * 11) * k;
    l.x += 0.5 * k;
    l.z += 0.14 * wave * side;
    m.av.root.position.y -= 0.035 * k;
    // the arms go out for balance
    for (const s of ["l", "r"] as const) m.av.bone(`upperarm.${s}`).rotateZ((s === "l" ? 1 : -1) * 0.75 * k + 0.35 * wave);
  }
  private cross(m: Man) {
    const { fx, say, calm } = this.c;
    m.av.lookAt(null);
    m.av.setExpr("determined");
    const place = this.men.filter((o) => o !== m && o.over !== null).length;
    m.out = OVER + (this.men.length - 1 - place) * 0.75;
    if (this.finished) return;
    this.finished = true;
    say("race.finish", m.av.root.position);
    if (!calm) for (const s of [-1, 1]) fx.confetti(this.track, 2.9, s * this.world!.half * 0.8, 0.06, 70);
  }
  private home(m: Man, there = false) {
    const x = this.track + OVER + (m.lane % 4) * 0.5;
    if (there) (m.over = this.t - 9), (m.x = x);
    m.av.stop();
    m.act = "home";
    m.actAt = there ? this.t - 5 - m.lane * 0.4 : this.t;
    m.fig.perform(this.take!, TAPE[m.lane % 3]!, there ? {} : { melt: 0.2 });
    m.fig.place(m.x, m.z, Math.PI / 2, 0);
    m.fig.seek(this.t - m.actAt);
  }

  // ---------- those who watch ----------
  private hear = (e: HallMsg) => {
    const q = e.t === "emote" && this.fans.find((x) => x.id === e.id);
    if (!q) return;
    const clip = { wave: "Wave", clap: "Clap", jump: "Hop", laugh: "Cheer" }[e.emote as "wave"] ?? (isDance(e.emote) ? `Dance_${e.emote}` : "Cheer");
    q.emote = clip;
    q.until = this.t + 6;
    q.next = 0;
  };
  private stand(q: Fan) { q.av.place(q.x, -this.world!.half - 1.2 - q.row * 0.75, 0); }
  private seen(x: number, z: number) { this.v.set(x, 0.6, z).project(this.c.stage.camera); return this.v.z < 1 && Math.abs(this.v.x) < 1.15; }
  private cheer(dt: number) {
    const run = this.men.filter((m) => m.over === null), first = run.length ? Math.max(...run.map((m) => m.x)) : this.track, end = this.track + 3;
    for (const [i, q] of this.fans.entries()) {
      const z = q.av.z;
      // gone by and out of the picture: a place further on, which nobody sees being taken
      if (q.x < first - 7 && !this.seen(q.x, z)) {
        const spread = (Math.floor(i / 2) % 4) * 1.15 + (i % 2) * 0.5, block = 11 + Math.floor(i / 8) * 13;
        const on = first + block + spread, x = on > this.track - 16 ? end - 4.5 + (Math.floor(i / 2) % 8) * 1.05 + (i % 2) * 0.5 : on;
        if (x > q.x + 2 && !this.seen(x, z)) (q.x = x), this.stand(q);
      }
      const near = this.men.reduce((a, m) => (Math.abs(m.x - q.x) < Math.abs(a.x - q.x) ? m : a), this.men[0]!);
      q.av.lookAt({ x: near.x, y: 0.7, z: near.z });
      q.next -= dt;
      if (q.emote && this.t > q.until) (q.emote = null), q.av.rest();
      if (q.next <= 0 && (q.emote || (!q.av.busy && Math.abs(near.x - q.x) < 9))) {
        q.av.play(q.emote ?? (["Cheer", "Clap", "Wave", "Hop"] as const)[Math.floor(Math.random() * 4)]!);
        q.av.setExpr("laugh", 1.5);
        q.next = q.emote ? 1.6 : 1.3 + Math.random() * 2.4;
      }
      q.av.every = this.c.weak ? 2 : this.c.stage.every;
      q.av.update(dt);
      this.discs.put(q.x, 0.03, z, 0.8);
    }
  }

  // ---------- the camera ----------
  private order(): Mark[] {
    return [...this.men].sort((a, b) => (a.over ?? Infinity) - (b.over ?? Infinity) || b.x - a.x || a.lane - b.lane).map((m) => ({ id: m.id, x: m.x, v: Math.max(m.v, 1), done: m.over !== null, trip: m.trip }));
  }
  private shoot(dt: number, now = false) {
    const D = this.direct, order = this.order(), L = this.track;
    if (this.heard !== cam.version) {
      if (cam.hand !== D.hand || cam.focus !== D.focus) D.choose(cam.hand, cam.focus);
      this.heard = cam.version;
    }
    cam.order = order.map((m) => m.id);
    const was = new Set(D.who);
    let cut = D.update(this.t, order, L) || now;
    // on the marks: along the row, close by
    const marks = this.t < 0 && !D.hand;
    // names come a moment after a cut, when they have found their places
    if (cut) (this.turn = 0), (this.turnAt = -9), this.names.forEach((n) => (n.at = Math.max(n.at, this.t + 0.3)));
    cam.seen(D.shot);
    this.heard = cam.version;
    this.c.el.dataset.shot = D.shot;
    this.c.el.dataset.who = D.who.join(" ");
    const line = D.shot === "line";
    let who = this.men.filter((m) => D.who.includes(m.id));
    if (marks || (!who.length && !line)) who = this.men;
    const look = LOOK[D.shot];
    if (marks) this.marks = true;
    else if (this.marks) (this.marks = false), (cut = true);
    let az = marks ? 46 - 14 * SOFT((this.t + 4) / 4) - 8 : look.az, el = marks ? 11 : look.el;
    const span = who.length ? Math.max(...who.map((m) => m.x)) - Math.min(...who.map((m) => m.x)) : 0;
    // a field that is far apart is seen along the way, or everybody would be a dot
    if (D.shot === "high" && !marks) (az = -10 - 25 * SOFT((span - 8) / 24)), (el = 34 - 8 * SOFT((span - 8) / 24));
    if (!line && !marks) az += this.clear(who, az, el);
    const pts = this.points(who, look.ahead); // nobody there yet: the line alone
    if (line) {
      // the line itself is always in it, and room for whoever comes
      const h = this.world!.half - 0.4;
      // whoever has crossed it: where they will come to a stand
      for (const m of who) if (m.over !== null) for (const y of [0, 1.72]) pts.push([L + m.out + 1.7, y, m.z]);
      // the whole line while somebody is on the way to it; else nearer, to the people
      if (!who.length || this.men.some((m) => m.x > L - 13 && m.x < L + 1.5)) pts.push([L - 1.1, 0, h]);
      else pts.push([L - 1.1, 0, 0]);
      pts.push([L - 0.6, 1.3, -h + 1], [L + OVER + 1.4, 1.2, 0]);
    }
    const want = this.frame(pts, az, el, marks ? 24 : look.fov, marks ? 1.15 : look.air), e = this.lens;
    // whoever the picture is about takes it along; what is left of the difference is made up softly
    const flow = !cut && !line && who.length && dt > 0 ? who.reduce((a, m) => a + (was.has(m.id) || marks ? m.v * (m.act === "run" ? 1 : 0) : 0), 0) / who.length * dt : 0;
    e.x.x += flow;
    if (cut) {
      e.x.put(want.at.x), e.y.put(want.at.y), e.z.put(want.at.z), e.az.put(want.az), e.el.put(want.el), e.d.put(want.d), e.fov.put(want.fov!);
      this.c.stage.director.cut(want);
      return;
    }
    const T = 1.1;
    this.c.stage.director.put({ at: this.c.vec(e.x.go(want.at.x, T, dt), e.y.go(want.at.y, T, dt), e.z.go(want.at.z, T, dt)), az: e.az.go(want.az, 1.8, dt), el: e.el.go(want.el, 1.8, dt), d: e.d.go(want.d, T, dt), fov: e.fov.go(want.fov!, T, dt) });
  }
  private marks = false;
  private points(who: readonly Man[], ahead: number): [number, number, number][] {
    return who.flatMap((m) => [-0.4, 0.4].flatMap((w) => [0, 1.72].map((y) => [m.x + (m.act === "home" ? 0.8 : 0) + w + (w > 0 ? ahead : 0), y, m.z] as [number, number, number])));
  }
  /** from this side every point is in the free part of the picture; the middle of them in its middle */
  private frame(pts: readonly (readonly [number, number, number])[], az: number, el: number, fov: number, air: number): Lens {
    const r = this.c.region(), v = Math.tan((fov * Math.PI) / 360) / air, h = v * (r.w / r.h), a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
    const R = [Math.cos(a), 0, -Math.sin(a)], F = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], U = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
    const at = [0, 1, 2].map((i) => (Math.min(...pts.map((p) => p[i]!)) + Math.max(...pts.map((p) => p[i]!))) / 2);
    const dot = (p: readonly number[], q: readonly number[]) => (p[0]! - at[0]!) * q[0]! + (p[1]! - at[1]!) * q[1]! + (p[2]! - at[2]!) * q[2]!;
    let d = 5;
    for (let k = 0; k < 5; k++) {
      let need = 3.6, l = Infinity, g = -Infinity, b = Infinity, t = -Infinity;
      for (const p of pts) {
        const x = dot(p, R), y = dot(p, U), w = dot(p, F);
        need = Math.max(need, w + Math.abs(x) / h, w + Math.abs(y) / v);
      }
      d = need;
      for (const p of pts) { const q = d - dot(p, F), x = dot(p, R) / q, y = dot(p, U) / q; (l = Math.min(l, x)), (g = Math.max(g, x)), (b = Math.min(b, y)), (t = Math.max(t, y)); }
      for (let i = 0; i < 3; i++) at[i]! += (((l + g) / 2) * R[i]! + ((b + t) / 2) * U[i]!) * d * 0.9;
    }
    return { at: this.c.vec(at[0]!, at[1]!, at[2]!), az, el, d, fov };
  }
  /** a few degrees to the side when somebody stands before a face the picture is about */
  private clear(who: readonly Man[], az: number, el: number): number {
    if (this.t - this.turnAt < 1.5) return this.turn;
    this.turnAt = this.t;
    const cost = (q: number) => {
      const a = ((az + q) * Math.PI) / 180, up = Math.tan((el * Math.PI) / 180);
      let n = Math.abs(q) * 0.004;
      for (const m of who) for (const o of this.men) {
        if (o === m) continue;
        const dx = o.x - m.x, dz = o.z - m.z, along = dx * Math.sin(a) + dz * Math.cos(a), side = Math.abs(dx * Math.cos(a) - dz * Math.sin(a));
        if (along > 0.1 && side < 0.5 && 0.95 + along * up < 1.25) n += (1 - side / 0.5) * (m === who[0] ? 2 : 1);
      }
      return n;
    };
    const best = TURNS.reduce((a, b) => (cost(b) < cost(a) ? b : a), 0);
    if (cost(best) < cost(this.turn) - 0.12) this.turn = best;
    return this.turn;
  }
  layout() {
    if (this.s) this.shoot(0, true);
  }

  // ---------- every frame ----------
  update(dt: number) {
    const { stage, say } = this.c;
    if (!this.s) return;
    const paused = this.s.field.pausedAt !== null;
    let step = paused ? 0 : dt;
    if (!this.free && !paused) {
      // the room's clock: small differences are walked off, a large one (a sleeping tab) is a jump
      const err = this.real() - (this.t + step);
      step = Math.abs(err) > 1.2 ? step + err : Math.max(0, step + Math.max(-0.25 * dt, Math.min(0.25 * dt, err * 0.06)));
    }
    this.t += step;
    const jump = step > 0.5;
    if (!this.started && this.t >= 0) (this.started = true), say("race.run", null);
    const light = this.t < 0.2 ? SOFT((this.t + 3.4) / 2.9) : 1;
    stage.mood(light);
    this.world!.day(light);
    this.discs.begin();
    this.move(jump ? 0 : step);
    if (this.c.still && step > 0) for (const m of this.men) m.av.setExpr("determined");
    this.shoot(step, jump);
    this.world!.look(stage.director.now.at.x);
    for (const m of this.men) {
      m.av.bone("hips").getWorldPosition(this.v);
      this.discs.put(this.v.x, 0.05, this.v.z, 0.8);
    }
    if (this.men.length) this.cheer(step);
    this.discs.end();
    this.label();
  }
  /** a name over every head the picture is about, and over others when it covers nobody's face */
  private label() {
    const { tags, stage } = this.c, { w, h } = stage.size, cam3 = stage.camera, on = this.t > 0.4 || (this.t > -2.6 && this.t < -0.5) || this.direct.hand !== null, r = this.c.region();
    // white = who leads; once somebody is home, who has won
    const lead = this.men.some((m) => m.over !== null) ? cam.order[0] : this.direct.lead;
    const plates: { x: number; y: number; w: number; h: number }[] = [], rank = new Map(cam.order.map((id, i) => [id, i]));
    const faces = this.men.map((m) => {
      m.av.bone("head").getWorldPosition(this.v);
      const x = this.v.x, y = this.v.y, z = this.v.z;
      this.v.set(x, y + 0.13, z).project(cam3);
      const px = (this.v.x / 2 + 0.5) * w, py = (0.5 - this.v.y / 2) * h, s = this.size(x, y, z, h);
      tags.at(m.id, x, y + 0.62, z);
      return { m, x: px, y: py, s, near: cam3.position.distanceTo(this.v.set(x, y, z)) };
    });
    tags.avoid = faces.map((q) => ({ x: q.x, y: q.y, w: 0.19 * q.s, h: 0.21 * q.s, of: q.m.id }));
    // the one further ahead keeps the name when two would touch
    for (const q of [...faces].sort((a, b) => rank.get(a.m.id)! - rank.get(b.m.id)!)) {
      const el = tags.get(q.m.id), n = this.names.get(q.m.id);
      if (!el || !n) continue;
      // where the label would stand without being pushed about
      const tw = el.offsetWidth / 2, ty = q.y - 0.49 * q.s, th = el.offsetHeight;
      const clash = faces.some((o) => o !== q && Math.abs(o.x - q.x) < tw + 0.27 * o.s && ty - th < o.y + 0.34 * o.s && ty > o.y - 0.34 * o.s) || faces.some((o) => o !== q && o.near < q.near && Math.abs(o.x - q.x) < 0.3 * o.s && Math.abs(o.y - q.y) < 0.3 * o.s);
      el.toggleAttribute("data-first", this.t > 1 && q.m.id === lead);
      // the first five say their place behind the name
      const no = rank.get(q.m.id)! + 1, place = this.t > 1 && no <= 5 ? String(no) : "";
      if (el.dataset.place !== place) el.dataset.place = place;
      const out = q.x < r.x || q.x > r.x + r.w || q.y - 0.3 * q.s < r.y || q.y + 0.9 * q.s > r.y + r.h;
      const touch = plates.some((o) => Math.abs(o.x - q.x) < o.w + tw + 6 && Math.abs(o.y - ty) < Math.max(o.h, th) + 6);
      if (clash || touch || out) n.at = this.t + 0.5;
      else if (on && q.s > 26) plates.push({ x: q.x, y: ty, w: tw, h: th });
      tags.show(q.m.id, on && !clash && !touch && !out && this.t >= n.at && q.s > 26);
    }
  }
  /** px of a metre at this place */
  private size(x: number, y: number, z: number, h: number) {
    const c = this.c.stage.camera;
    return h / (2 * Math.tan((c.fov * Math.PI) / 360) * Math.max(0.5, c.position.distanceTo(this.v.set(x, y, z)))) * (this.c.region().h / h);
  }

  people = () => [...this.men.map((m) => m.av), ...this.fans.map((q) => q.av)];
  /** for smooth.mjs: a finisher, else the first lane, while an act plays */
  hero = () => { const m = this.men.find((x) => x.act === "home") ?? this.men[0]; return m && m.act !== "run" && (m.act === "mark" || this.t - m.actAt > 0.2) ? m.av : null; };
  get fast() { const m = this.men.find((x) => x.act === "home"); return !!m && !!m.fig.act?.fast?.some(([a, b]) => this.t - m.actAt >= a && this.t - m.actAt <= b); }
  private tear() {
    for (const m of this.men) m.fig.dispose();
    for (const a of this.people()) a.dispose();
    this.world?.group.removeFromParent();
    this.world?.dispose();
  }
  dispose() {
    this.off();
    cam.order = [];
    cam.live(false);
    this.tear();
  }
}
