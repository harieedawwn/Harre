/**
 * Tug of war. The teams come in from the dark on both sides and take the rope; it goes tight and the light opens. In the match the
 * rope glides to where the answers have pulled it, and each team strains as hard as it answers right. At the end the rope gives way:
 * one side goes over man by man, the other understands it a moment later (tools/3d/cine/tug.py).
 * Up to six a side there is one picture of everybody. With more the rows get long, and a director (tug/shots.ts) decides how one sees them.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Avatar } from "../../three/avatars";
import type { Shot } from "../../three/camera";
import type { P2 } from "../../three/walk";
import { Figure } from "../../three/cine/figure";
import { Clock, Take } from "../../three/cine/take";
import { ContactShadows } from "../../three/fx";
import type { Pace } from "../../three/pace";
import { shortNames } from "../names";
import { frame, Lens, type Frame } from "../race/lens";
import { cam } from "../race/shots";
import { Director, FRONT, HALF, TUG, type Puller, type Shot as Look } from "../tug/shots";
import { CALM, isHere, isLong, ON_ROPE, type RopeState } from "../tug/state";
import { CHALK, cssColor, GRASS, Paint, SAND, surroundings } from "./field";
import type { Print } from "./cine";
import { onto, snap } from "./film/snap";
import { faceBox, hatTop, headAt } from "./overhead";
import type { Ctx, Scene } from "./scenes";

export type TugScene = RopeState & { code: (id: string) => string; /** changes when somebody comes or goes */ people: string; /** the match has not begun: the teams come in */ ready?: boolean; /** the end is left early */ stop?: boolean; /** 0 … 1: how near the end of the clock is */ tense?: () => number; /** the last picture stands: one print per team, in the order of their places */ onEnd?: (p: Print[]) => void };

/** metres: how far the rope travels to a win, the first puller from the flag, the gap between pullers */
const REACH = 1.7, FIRST = 1, STEP = 0.88;
const HOLD = 0.44;
/** a long row: from the fourth on they stand closer together, by turns behind and before the rope, turned a little toward it */
const CLOSE = 0.62, TURNED = { behind: 0.75, before: 0.6 };
/** metres from the rope to where they stand, and to the middle of chest and head however far they lean: it runs past the body, and the arms reach for it */
const BESIDE = 0.2, CLEAR = 0.22, FIST = 0.06;
/** seconds without a line after which somebody has left the rope: phones come and go */
const AWAY = 8;
/** how a shot of the director sees them: degrees toward the flag of that team, height, lens, room around */
const LOOK: Record<Look, { az: number; el: number; fov: number; air: number }> = {
  whole: { az: 0, el: 14, fov: 24, air: 1.06 },
  flag: { az: 0, el: 9, fov: 24, air: 1.08 },
  row: { az: 30, el: 12, fov: 24, air: 1.24 },
  low: { az: 62, el: 2.5, fov: 34, air: 1.1 },
  anchor: { az: 10, el: 8, fov: 24, air: 1.25 },
  face: { az: 40, el: 5, fov: 20, air: 1.1 },
};
/** px of a metre, as a share of the picture's height, from which on somebody counts as seen from near, and from which on a name can be read */
const NEAR = 0.2, READ = 0.15;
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
const loseOf = (i: number) => LOSE[i] ?? (i % 2 ? "lose.a" : "lose.c"), winOf = (i: number) => WIN[i % 6]!;
/** the last one of six goes over after so many seconds, the last one of 25 as well */
const wave = (each: number, i: number, n: number) => (n > 6 ? (each * 5 * i) / (n - 1) : each * i);
const line = (a: P2, b: P2): P2[] => { const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05)); return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })); };
const ease = (k: number) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
interface Man { /** −1 behind the rope, 1 before it, 0 in line with it */ lane: -1 | 0 | 1; z: number; turn: number; /** where they stand now; `base` is where they should */ at: { x: number; z: number; turn: number }; /** on their way to the rope */ walks: boolean; /** how far the hands have found the rope, 0–1 */ hold: number; /** metres to the side that keep the body clear of the rope */ slip: number; /** seconds they were near on the screen */ near: number; av: Avatar; fig: Figure; /** second (of the ending) at which their act begins */ go: number; on: boolean; from: { x: number; lean: number }; id: string; i: number; side: 0 | 1; base: number; seed: number; /** from the head to above the hat */ top: number }

export class Tug implements Scene<TugScene> {
  private men: Man[] = [];
  private fans: { av: Avatar; id: string; side: 0 | 1; next: number; slot: number }[] = [];
  /** built ahead, not on the field yet */
  private pool = new Map<string, { av: Avatar; fig: Figure | null }>();
  /** who has no line, and since when */
  private away = new Map<string, number>();
  /** more than six in a team: once so, always so in this match */
  private long = false;
  readonly direct = new Director();
  private lens = new Lens();
  /** seconds the director has been at work */
  private live = 0;
  private heard = -1;
  /** where the rope was in the last picture */
  private wasX = 0;
  private names = new Map<string, { at: number; w: number; h: number }>();
  private outer: THREE.Object3D[] = [];
  private far: { mesh: THREE.Mesh; x: number }[] = [];
  private rope = new THREE.Group();
  private point = new THREE.Vector3();
  private point2 = new THREE.Vector3();
  private arm = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion() };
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
    // what a long row needs besides is there from the beginning, unseen
    const wings: THREE.BufferGeometry[] = [];
    for (const d of [-1, 1]) {
      for (const [x, z, k] of [[17.2, -7.6, 1], [20.6, -5.2, 0.95], [24, -7.2, 1.05], [23.6, -1.6, 0.9]] as const) wings.push(p.piece("tree_round", d * x, z, d * x, k));
      wings.push(p.piece("tree_tall", d * 18.8, -8.6, d), p.piece("tree_tall", d * 26, -4.4, d * 2));
      for (let i = 0; i < 7; i++) wings.push(p.piece("bush_big", d * (14.4 + i * 1.75), -6.9 - (i % 2) * 0.35, i * 1.3, 0.85));
      for (let i = 0; i < 4; i++) wings.push(p.piece("bush_big", d * (22.2 + (i % 2) * 0.35), -4 + i * 1.7, i * 1.3, 0.85));
    }
    const wing = new THREE.Mesh(mergeGeometries(wings)!, p.material());
    wing.castShadow = wing.receiveShadow = true;
    this.outer = [new Paint().rect(-20, -9.4, -5.2, 2.6, 1, GRASS).rect(9.4, 20, -5.2, 2.6, 1, GRASS).mesh(), wing];
    for (const o of this.outer) (o.visible = false), stage.scene.add(o);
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
    for (const x of [9, 15, -9, -15]) this.far.push({ x, mesh: new THREE.Mesh(p.piece("rope", x, 0, Math.PI / 2), cord) });
    // the file's rope starts or is centred at its origin: put the two lengths end to end around the flag
    for (const [m, at] of [[strand, -3], [other, 3], ...this.far.map((f) => [f.mesh, f.x] as const)] as const) {
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox!;
      m.geometry.translate(at - (b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2);
    }
    const flag = this.flag = new Paint().box(0, -0.42, 0, 0.3, 0.44, 0.035, cssColor("--c3", c.el)).box(0, -0.09, 0, 0.2, 0.18, 0.18, cssColor("--c3", c.el)).mesh();
    flag.castShadow = false;
    flag.position.y = HOLD;
    this.rope.add(strand, other, flag, ...this.far.map((f) => f.mesh));
    for (const f of this.far) f.mesh.visible = f.mesh.frustumCulled = false;
    strand.frustumCulled = other.frustumCulled = false;
    stage.renderer.shadowMap.autoUpdate = false;
    stage.renderer.shadowMap.needsUpdate = true;
    if (c.still || c.calm) stage.director.drift = 0;
  }

  async ahead(s: TugScene, pace: Pace) {
    this.take = await Take.load("tug");
    await pace.breathe(true);
    for (const { index, members } of s.sides) for (const [i, m] of members.filter(isHere).concat(members.filter((m) => !isHere(m))).entries()) {
      const av = this.spawn(s, m), fig = i < ON_ROPE && isHere(m) ? this.figure(av, i, index) : null;
      av.root.visible = false;
      this.pool.set(m.id, { av, fig });
      await pace.breathe();
    }
  }
  private spawn(s: TugScene, m: { id: string; name: string }): Avatar {
    const av = this.c.f.spawn(s.code(m.id), m.name, { id: m.id });
    this.c.stage.scene.add(av.root);
    return av;
  }
  private figure(av: Avatar, i: number, side: 0 | 1): Figure {
    const fig = new Figure(av);
    for (const x of [loseOf(i), winOf(i), "tie.a"]) fig.learn(this.take!, x, side === 1);
    return fig;
  }

  set(s: TugScene) {
    const before = this.s;
    this.s = s;
    const ends = s.winner !== null && (!before || before.winner === null);
    for (const m of s.sides.flatMap((x) => x.members)) if (isHere(m)) this.away.delete(m.id); else if (!this.away.has(m.id)) this.away.set(m.id, before ? this.clock : -AWAY);
    if (!before) this.x = (s.pos / 100) * REACH;
    if (!(before && s.winner !== null)) this.muster();
    if (ends) {
      this.t = 0;
      this.stage = 0;
      this.from = this.x;
      if (this.long && !this.c.still) this.cutTo(this.ending(s.winner!));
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

  /** who should be on the rope now: everybody who is there, in the order they came to it, at most 25 a team. Calls the others to it or away */
  private muster() {
    const s = this.s!, gone = (id: string) => this.clock - (this.away.get(id) ?? Infinity) >= AWAY;
    const rows = s.sides.map(({ index, members }) => {
      const here = members.filter((m) => !gone(m.id)), on = this.men.filter((m) => m.side === index && here.some((x) => x.id === m.id)).map((m) => m.id);
      return [...on, ...here.map((m) => m.id).filter((id) => !on.includes(id))].slice(0, ON_ROPE);
    });
    const crew = rows.map((r) => r.join()).join("|") + "|" + s.people;
    if (crew === this.crew) return;
    const first = !this.crew;
    this.crew = crew;
    this.cast(s, rows, first);
    if (first) this.hard = [false, false];
    if (first || !this.long) this.layout();
  }
  private cast(s: TugScene, rows: string[][], first: boolean) {
    const { tags, css } = this.c;
    const was = this.long;
    this.long ||= isLong(s.sides.map((x, i) => ({ ...x, members: x.members.filter((m) => rows[i]!.includes(m.id)) })));
    if (this.long && !was) this.stretch();
    const names = shortNames(s.sides.flatMap((x) => x.members)), men = new Map(this.men.map((m) => [m.id, m])), fans = new Map(this.fans.map((q) => [q.id, q]));
    this.men = [];
    this.fans = [];
    for (const { index, members } of s.sides) {
      const d = index ? 1 : -1, who = new Map(members.map((m) => [m.id, m]));
      rows[index]!.forEach((id, i) => {
        const p = who.get(id)!, had = men.get(id);
        men.delete(id);
        if (had && had.side === index) return void (had.i = i, this.men.push(had));
        const fan = fans.get(id), kept = this.pool.get(id), av = had?.av ?? fan?.av ?? kept?.av ?? this.spawn(s, p);
        had?.fig.dispose();
        fans.delete(id);
        this.pool.delete(id);
        av.root.visible = true;
        const m: Man = { lane: 0, z: 0, turn: 0, at: { x: NaN, z: 0, turn: 0 }, walks: false, hold: 0, slip: 0, near: 0, av, fig: kept?.fig ?? this.figure(av, i, index), go: 0, on: false, from: { x: 0, lean: 0 }, id, i, side: index, base: 0, seed: i * 1.7 + index, top: hatTop(av) };
        // the shadow is drawn once: in a row that walks on, everybody has the soft disc alone
        if (this.long) this.plain(m);
        this.men.push(m);
        if (first || this.enter !== null || this.c.still) this.grip(m, 0);
        else m.walks = true;
        const el = tags.add(id, names.get(id)!, css.tagUp!);
        el.toggleAttribute("data-few", true);
        tags.hide(id);
        this.names.set(id, { at: 0, w: 0, h: 0 });
        if (!this.long && this.enter === null) tags.show(id, true);
      });
      this.stand(index);
      for (const m of this.men) if (m.side === index) {
        if (!Number.isNaN(m.at.x)) { if (first || this.c.still) m.at = { x: m.base, z: m.z, turn: m.turn }; continue; }
        m.at = { x: m.base, z: m.z, turn: m.turn };
        if (this.enter !== null) m.fig.perform(this.take!, GRAB[(m.i + m.side * 2) % 6]!), this.put(m), m.fig.seek(this.enter);
        if (!m.walks) { this.put(m); continue; }
        // from outside, or from among those who cheer, to the end of the row
        const q = m.av, from = fans.has(m.id) || q.z < -2 ? { x: q.x, z: q.z } : { x: m.base + this.x + d * 4.5, z: m.z - 0.4 };
        q.place(from.x, from.z, Math.atan2(m.base + this.x - from.x, m.z - from.z));
        q.lookAt(null);
        q.rest(0);
        q.setExpr("smile");
        q.moveTo(line(from, { x: m.base + this.x, z: m.z }), 1.7, () => {
          m.walks = false;
          m.at = { x: q.x - this.x, z: q.z, turn: this.turnOf(m, q.h) };
          this.grip(m, 0.3);
        });
      }
      const row = new Set(rows[index]!), taken = new Set<number>(), rest = members.filter((m) => !row.has(m.id)).slice(0, 24);
      for (const m of rest) { const q = fans.get(m.id); if (q) taken.add(q.slot); }
      const cols = Math.min(8, Math.max(4, Math.ceil(rest.length / 3)));
      for (const m of rest) {
        const q = fans.get(m.id), man = men.get(m.id);
        if (q) { fans.delete(m.id); this.fans.push(q); continue; }
        let slot = 0;
        while (taken.has(slot)) slot++;
        taken.add(slot);
        const kept = this.pool.get(m.id), av = man?.av ?? kept?.av ?? this.spawn(s, m), r = Math.floor(slot / cols), to = { x: d * (1.3 + (slot % cols) * 0.86 + (r % 2) * 0.42), z: -3.9 - r * 0.75 };
        this.pool.delete(m.id);
        kept?.fig?.dispose();
        av.root.visible = true;
        if (man) {
          // lets go and steps back to the others
          men.delete(m.id);
          man.fig.dispose();
          tags.remove(m.id);
          av.root.rotation.x = 0;
          av.h = av.root.rotation.y;
          av.rest(0.3);
        }
        if (man && !this.c.still) av.moveTo(line({ x: av.x, z: av.z }, to), 1.5, () => av.face3(d * -0.35));
        else av.place(to.x, to.z, d * -0.35);
        av.lookAt({ x: 0, y: 0.7, z: 0 });
        av.setExpr("smile");
        if (!man && !av.busy) av.play("Idle");
        this.fans.push({ av, id: m.id, side: index, next: Math.random() * 2.5, slot });
      }
    }
    for (const m of men.values()) m.fig.dispose(), m.av.dispose(), tags.remove(m.id);
    for (const q of fans.values()) q.av.dispose();
    if (first) { for (const x of this.pool.values()) x.fig?.dispose(), x.av.dispose(); this.pool.clear(); }
    const ends = [0, 1].map((i) => Math.max(0, ...this.men.filter((m) => m.side === i).map((m) => Math.abs(m.base))));
    for (const f of this.far) f.mesh.visible = this.long && ends[f.x > 0 ? 1 : 0]! > Math.abs(f.x) - 3.4;
    if (this.long) cam.order = [...this.men].sort((a, b) => a.base - b.base).map((m) => m.id);
  }
  /** the places of a team along the rope */
  private stand(side: 0 | 1) {
    const d = side ? 1 : -1;
    let x = FIRST, last = 0;
    this.men.filter((m) => m.side === side).forEach((m, i, row) => {
      const tight = row.length > CALM && i >= FRONT;
      if (tight && !m.lane) m.lane = last === 1 ? -1 : 1;
      else if (!tight) m.lane = 0;
      // two on the same side of the rope, because somebody between them has left, keep the old distance
      if (i) x += !tight || m.lane === last ? STEP : last ? CLOSE : 0.78;
      last = m.lane;
      m.turn = m.lane > 0 ? TURNED.before : -TURNED.behind;
      m.base = d * x;
      m.z = m.lane > 0 ? BESIDE : -BESIDE;
    });
  }
  /** heading of somebody who is turned `turn` to the rope, and back */
  private heading = (m: Man, turn = m.at.turn) => (m.side ? -1 : 1) * (Math.PI / 2 + turn);
  private turnOf(m: Man, h: number) { const t = (m.side ? -1 : 1) * h - Math.PI / 2; return Math.atan2(Math.sin(t), Math.cos(t)); }
  private put(m: Man) { m.av.place(m.at.x, m.at.z, this.heading(m)); }
  private grip(m: Man, fade: number) {
    m.av.play(this.hard[m.side] ? "Pull_Strain" : "Pull_Idle", { fade, speed: 0.9 + (m.i % 3) * 0.1 });
    m.av.setExpr("determined");
    this.glance(m);
  }
  /** both hands close around the rope wherever the body is: shoulder and elbow bend for it, the rope itself stays straight */
  private hold(m: Man, dt: number) {
    m.hold = Math.min(1, m.hold + dt / 0.45);
    const mid = (m.av.bone("chest").getWorldPosition(this.point).z + m.av.bone("head").getWorldPosition(this.point2).z) / 2, off = (m.lane > 0 ? CLEAR : -CLEAR) - mid;
    m.slip = Math.max(-0.4, Math.min(0.4, m.slip + off * (1 - Math.exp(-dt * 4))));
    const w = ease(m.hold), { a, b, c, u, v, q, q2 } = this.arm, L = this.line;
    // one fist before the other, the one of the shoulder that is turned to the flag first
    const d = m.side ? -1 : 1, x = (n: string) => m.av.bone(n).getWorldPosition(a).x, mean = (x("handslot.l") + x("handslot.r")) / 2, lead = (m.side === 0) === (m.lane <= 0) ? "l" : "r";
    for (const side of ["l", "r"]) {
      const goal = mean + d * (side === lead ? FIST : -FIST);
      const up = m.av.bone(`upperarm.${side}`), low = m.av.bone(`lowerarm.${side}`), palm = m.av.bone(`handslot.${side}`);
      const turn = (o: THREE.Object3D, by: THREE.Quaternion) => { o.parent!.getWorldQuaternion(q2); o.quaternion.premultiply(q2.clone().invert().multiply(by).multiply(q2)); o.updateWorldMatrix(false, true); };
      up.getWorldPosition(a), low.getWorldPosition(b), palm.getWorldPosition(c);
      const one = a.distanceTo(b), two = b.distanceTo(c), most = (one + two) * 0.985, k = Math.min(1, Math.max(0, (c.x - this.rope.position.x + 0.9) / 1.8)), y = L.uL.value + (L.uR.value - L.uL.value) * k * k * (3 - 2 * k);
      // as far along the rope as the arm is long
      const side2 = (y - a.y) ** 2 + a.z ** 2, free = Math.sqrt(Math.max(0, most * most - side2)), to = this.point2.set(a.x + Math.max(-free, Math.min(free, goal - a.x)), y, 0).lerp(c, 1 - w);
      const far = Math.min(most, Math.max(Math.abs(one - two) + 0.01, a.distanceTo(to)));
      u.subVectors(a, b).normalize(), v.subVectors(c, b).normalize();
      const now = u.angleTo(v), want = Math.acos(Math.max(-1, Math.min(1, (one * one + two * two - far * far) / (2 * one * two))));
      const axis = u.cross(v);
      if (axis.lengthSq() > 1e-6) turn(low, q.setFromAxisAngle(axis.normalize(), want - now));
      palm.getWorldPosition(c);
      turn(up, q.setFromUnitVectors(u.subVectors(c, a).normalize(), v.subVectors(to, a).normalize()));
    }
  }
  /** in a long row heads turn a little to the side of the camera, or half of the class would show it nothing but hair */
  private glance(m: Man) {
    if (!this.long) return;
    const h = this.heading(m, m.turn - (m.lane > 0 ? 0.62 : m.lane ? 0 : 0.34)), x = m.base + this.x;
    m.av.lookAt({ x: x + 3 * Math.sin(h), y: 0.8, z: m.z + 3 * Math.cos(h) });
  }
  private plain(m: Man) { m.av.root.traverse((o) => { o.castShadow = false; }); }
  /** the picture of more than six a side: a wider field, more rope, the director */
  private stretch() {
    const { stage, el, tags } = this.c;
    for (const o of this.outer) o.visible = true;
    for (const m of this.men) this.plain(m), this.glance(m), tags.hide(m.id);
    stage.director.drift = 0;
    stage.renderer.shadowMap.needsUpdate = true;
    el.dataset.long = "";
    cam.live(true, TUG);
  }

  layout() {
    const d = this.c.stage.director;
    for (const n of this.names.values()) n.w = 0;
    if (this.long && this.s && !this.left) {
      this.shot = this.lensOf(this.whole());
      if (this.fell && !this.c.still) return void (this.fall > TURN && d.cut(this.heroes(1)));
      if (this.enter !== null) return d.cut(this.low());
      if (this.s.winner !== null && !this.c.still) return this.cutTo(this.ending(this.s.winner));
      return this.shoot(0, true);
    }
    const w = Math.max(...this.men.map((m) => Math.abs(m.base)), 2.6) + REACH * (1 - ALONG) + 0.55;
    this.shot = d.fit(-w, w, -2.2, 0.95, 1.5, 17, 24, 1);
    if (this.fell && !this.c.still) return void (this.fall > TURN && d.cut(this.heroes(1)));
    d.cut(this.enter === null ? { ...this.shot, at: this.along() } : this.low());
  }
  /** second of the cut from the close picture to the whole field */
  private get open() { return this.take!.acts["grab.a"]!.marks.tight! + 0.3; }
  /** the entrance is seen from near the ground, the two or three next to the flag as tall as half the picture, and creeps nearer; a moment after the jolt a cut opens the picture */
  private low(t = 0): Shot {
    const s = this.shot!;
    return t >= this.open ? (this.long ? s : { ...s, at: this.along() }) : { at: this.point2.set(0, 0.56, 0), az: -10 + t, el: 4, d: this.long ? 3.7 - 0.14 * t : Math.min(s.d * 0.76, 3.7 - 0.14 * t), fov: s.fov };
  }
  /** whoever won, all of them, from the front */
  private heroes(near: number): Shot {
    const w = this.s!.winner, l = this.men.filter((m) => (w === "draw" || m.side === w) && m.i < (this.long ? (w === "draw" ? 4 : 7) : 99)).map((m) => m.av.x + (w === "draw" ? 0 : (m.side ? 1 : -1) * 0.38));
    const s = this.c.stage.director.fit(Math.min(...l) - 0.55, Math.max(...l) + 0.55, -0.1, 0.35, 1.45, 9, 21, 1.02);
    return { ...s, az: w === "draw" ? 0 : w ? 5 : -5, d: s.d * near };
  }

  /** the teams stand outside in the dark, the rope lies there */
  private begin() {
    this.enter = 0;
    for (const m of this.men) {
      const act = GRAB[(m.i + m.side * 2) % 6]!;
      m.fig.perform(this.take!, act);
      m.fig.place(m.at.x, m.at.z, this.heading(m));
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
    this.flag.position.y = Math.max(0.05, up);
    while (this.steps.length && this.steps[0]!.t <= t) say("end.step", this.c.vec(this.steps.shift()!.x, 0.1, 0), { gain: 0.4 });
    if (was < m.tight! && t >= m.tight!) {
      say("tug.creak", this.rope.position, { gain: 0.8 });
    }
    if (was < this.open && t >= this.open) stage.director.cut(this.low(t));
    else stage.director.put(this.low(t));
    // the light opens with the jolt: the people first, the ground and the sky with them
    stage.mood(ease((t - m.tight! + 0.05) / 0.95), 1.5 * ease(t / 0.9));
    for (const x of this.men) x.fig.seek(t);
    if (this.long && t >= this.open) this.live += dt;
    if (t < end) return;
    this.enter = null;
    stage.mood(1);
    this.rope.rotation.x = this.flag.rotation.x = this.line.uSag.value = 0;
    this.line.uL.value = this.line.uR.value = this.flag.position.y = HOLD;
    for (const x of this.men) {
      this.put(x);
      x.av.play("Pull_Idle", { fade: 0, speed: 0.9 + (x.i % 3) * 0.1 });
      x.av.setExpr("determined");
      x.av.melt(0.45);
      if (!this.long) tags.show(x.id, true);
    }
    if (this.long) this.shoot(0, true);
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
        if (m.side !== i || m.walks) continue;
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
      const n = this.men.filter((o) => o.side === m.side).length;
      m.go = w === "draw" ? wave(0.09, m.i, n) + 0.05 * m.side : m.side === w ? 0.05 + wave(WAKE, m.i, n) : wave(NEXT, m.i, n);
      if (still) this.play(m), m.fig.seek(99);
    }
    if (w === "draw" || still) return still ? stage.director.cut(this.heroes(1)) : undefined;
    say("tug.tumble", null, { pan: (w ? -1 : 1) * 0.4, delay: 0.75 * k });
  }
  /** the clips let go of this one */
  private play(m: Man) {
    const w = this.s!.winner, a = m.av.root;
    m.on = true;
    if (m.walks) m.av.stop(), (m.walks = false), (m.at.turn = this.turnOf(m, a.rotation.y));
    m.at.z = a.position.z;
    m.from = { x: a.position.x, lean: a.rotation.x };
    m.fig.perform(this.take!, w === "draw" ? "tie.a" : m.side === w ? winOf(m.i) : loseOf(m.i), { mirror: m.side === 1, melt: 0.24 });
  }
  private left = false;
  /** everybody in their last pose, a print of each team; the scene is over */
  private leave() {
    const s = this.s!, w = s.winner!, { stage, tags } = this.c, cam = stage.camera;
    if (this.left || !s.onEnd) return;
    this.left = true;
    if (!this.fell) this.finish(w);
    for (const m of this.men) {
      m.av.root.visible = true;
      if (!m.on) this.play(m);
      m.fig.place(m.from.x, 0.065, (m.side ? 1 : -1) * (-Math.PI / 2));
      m.fig.seek(m.fig.act!.secs - 0.05);
    }
    this.line.uL.value = this.line.uR.value = 0.03;
    // for the photo each team moves together: three in front, the others in the gaps behind; whoever lies flat lies before them
    const spot: [number, number] = [0, 0];
    for (const m of this.men) {
      const flat = m.fig.act === this.take!.acts["lose.b"], k = flat ? 0 : spot[m.side]++, p = m.av.bone("hips").getWorldPosition(this.point), mid = (m.side ? 1 : -1) * 4;
      const back = m.i - CALM; // the six by the flag as ever, everybody else in rows behind them
      const row = back < 0 ? Math.floor(k / 3) : 2 + Math.floor(back / 7), x = flat ? mid : back < 0 ? mid + ((k % 3) - 1 + (row ? 0.5 : 0)) * 0.78 : mid + ((back % 7) - 3 + (row % 2 ? 0.5 : 0)) * 0.66, z = flat ? 0.62 : -row * 0.7;
      m.av.root.position.x += x - p.x;
      m.av.root.position.z += z - p.z;
      m.fig.settle();
    }
    this.rope.visible = false;
    for (const q of this.fans) q.av.root.visible = false;
    const team = (i: 0 | 1) => this.men.filter((m) => m.side === i && m.i < CALM).map((m) => m.av), order: (0 | 1)[] = w === 1 ? [1, 0] : [0, 1];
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
      m.fig.place(m.from.x, m.at.z + (m.side ? 0.13 * ease(u / 0.34) : 0), this.heading(m, m.at.turn * (1 - ease(u / 0.5))));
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
      if (m.walks) continue;
      m.av.root.position.z = m.at.z + m.slip;
      m.av.root.position.x = m.at.x + x + (m.side ? 1 : -1) * f * 0.07 + Math.sin(this.clock * (3 + f * 4) + m.seed) * 0.02 * f;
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
    if (!this.long) stage.director.chase({ ...this.shot!, at: this.along(), d: this.shot!.d * (1 - near) }, 1.6);
    this.settle(dt);
    this.pose(0.15 + hard * 0.6 + 0.3 * this.tense);
  }

  update(dt: number) {
    const { k, still, tags, say, stage } = this.c;
    const s = this.s;
    if (!s) return;
    const step = still ? 0 : dt;
    this.clock += step;
    if (s.winner === null && this.away.size) this.muster();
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
        if (this.long) this.chase(this.ending(w), 1.2, dt);
        else stage.director.chase({ ...this.shot!, at: this.along() }, 1.2);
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
      if (this.enter === null && m.walks) m.av.update(step);
      else if (this.enter === null && !m.on) {
        m.av.h = this.heading(m);
        m.av.update(step);
        // the weight goes back as far as they pull (the figure sets its own turn first)
        m.av.root.rotation.x = -(0.05 + 0.2 * this.force[m.side]);
        m.av.root.updateMatrixWorld(true);
        this.hold(m, this.c.still ? 1 : step);
        m.fig.settle();
      }
      m.av.bone("hips").getWorldPosition(this.point);
      this.discs.put(this.point.x, 0.02, this.point.z, 0.8);
      // over the head like in the hall; it goes along when they lean or fall
      const q = headAt(m.av, this.point);
      tags.at(m.id, q.x, q.y + m.top, q.z);
      if (!this.long) tags.avoid.push(faceBox(q, stage.camera, stage.size.w, stage.size.h, m.id));
    }
    if (this.long && !this.left) {
      if (this.enter === null && s.winner === null) this.shoot(dt);
      this.label(step);
    }
    for (const q of this.fans) {
      q.next -= step;
      const good = s.winner !== null ? q.side === s.winner && this.fall > 1.6 : this.force[q.side] > HARD;
      if (q.next < 0 && !q.av.busy && !q.av.moving) {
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
  // ---------- a long row ----------
  /** everybody moves up to their place: a gap closes in small steps */
  private settle(dt: number) {
    for (const m of this.men) {
      const a = m.at, k = 1 - Math.exp(-dt * 1.6), go = (from: number, to: number, most: number) => from + Math.max(-most * dt, Math.min(most * dt, (to - from) * k));
      if (m.walks) continue;
      a.x = go(a.x, m.base, 0.45);
      a.z = go(a.z, m.z, 0.3);
      a.turn = go(a.turn, m.turn, 0.5);
    }
  }
  private lensOf = (f: Frame): Shot => ({ ...f, at: this.c.vec(...f.at) });
  private cutTo(f: Frame) { this.lens.put(f); this.c.stage.director.cut(this.lensOf(f)); }
  private chase(f: Frame, time: number, dt: number) { this.c.stage.director.put(this.lensOf(this.lens.go(f, time, time * 1.4, dt))); }
  /** both rows from end to end */
  private whole(): Frame {
    const l = LOOK.whole, x = this.x * ALONG, e = [0, 1].map((i) => Math.max(2.6, ...this.men.filter((m) => m.side === i).map((m) => Math.abs(m.base))) + REACH * (1 - ALONG) + 0.5) as [number, number];
    // a very long rope is seen from one side, then from the other: it runs across the picture and people are larger
    const az = e[0] + e[1] > 14 ? (this.direct.plan.side ? 1 : -1) * 32 : l.az;
    return frame(this.c.region(), [[x - e[0], 0, 0.5], [x - e[0], 1.3, -0.4], [x + e[1], 0, 0.5], [x + e[1], 1.3, -0.4]], az, az ? 9 : l.el, l.fov, l.air);
  }
  /** the last heave and the fall: the flag and the row of those who lose, running into depth */
  private ending(w: 0 | 1 | "draw"): Frame {
    if (w === "draw") return this.whole();
    const d = w ? -1 : 1, x = this.x, n = Math.max(3, ...this.men.filter((m) => m.side !== w).map((m) => Math.abs(m.base)));
    return frame(this.c.region(), [[x - d * 1.6, 0, 0.4], [x - d * 1.6, 1.5, 0], [x + d * Math.min(n + 0.6, 9), 0, 0.4], [x + d * Math.min(n + 0.6, 9), 1.5, 0]], -d * 30, 11, 26, 1.06);
  }
  private shoot(dt: number, now = false) {
    const D = this.direct, s = this.s!, { calm, still } = this.c;
    this.live += still ? 0 : dt;
    if (this.heard !== cam.version) {
      if (cam.hand !== D.hand || cam.focus !== D.focus) D.choose(cam.hand as Look | null, cam.focus);
      this.heard = cam.version;
    }
    const men: Puller[] = this.men.filter((m) => !m.walks).map((m) => ({ id: m.id, side: m.side, x: Math.abs(m.at.x), seen: m.near > 1.2, open: m.lane <= 0 }));
    const cut = D.update(still && !cam.hand && !cam.focus ? 0 : this.live, { pos: s.pos, force: this.force, tense: s.tense?.() ?? 0, men }) || now, p = D.plan;
    // names come a moment after a cut, when everybody has found their place
    if (cut) for (const n of this.names.values()) n.at = Math.max(n.at, this.clock + 0.25);
    cam.who = p.who[0] ?? "";
    cam.seen(p.shot);
    this.heard = cam.version;
    this.c.el.dataset.shot = p.shot;
    this.c.el.dataset.who = p.who.join(" ");
    // the people take the lens along, or a heave would pull them out of a close picture
    if (!cut && p.shot !== "whole") this.lens.shift((this.x - this.wasX) * (p.shot === "flag" ? 0.8 : 1));
    this.wasX = this.x;
    const since = this.live - D.since, l = LOOK[p.shot], d = p.side ? 1 : -1, x = this.x, pts: [number, number, number][] = [];
    const who = p.who.flatMap((id) => this.men.find((m) => m.id === id) ?? []);
    const body = (m: Man, low = 0, out = 0) => { const top = 0.62 + m.top; for (const w of [-0.36 - (m.side ? 0 : out), 0.36 + (m.side ? out : 0)]) pts.push([m.at.x + x + w, low, m.at.z], [m.at.x + x + w, top, m.at.z]); };
    let az = -d * l.az, least = 2.2;
    if (p.shot === "whole" || !who.length) {
      const f = this.whole(), k = this.near(0.05, since);
      return cut ? this.cutTo({ ...f, d: f.d * k }) : this.chase({ ...f, d: f.d * k }, 1.6, dt);
    }
    if (p.shot === "flag") {
      // the picture goes most of the way with the rope: the flag is seen to travel
      for (const e of [-1, 1]) for (const y of [0, 1.25]) pts.push([x * 0.8 + e * 3.45, y, 0]);
    } else if (p.shot === "row") {
      const u = D.hand && !D.focus ? 1 - Math.abs(1 - ((since / p.secs) % 2)) : Math.min(1, since / p.secs), c = d * (p.from + (p.to - p.from) * (0.15 * ease(u) + 0.85 * u)) + x;
      for (const e of [-HALF, HALF]) for (const y of [0, 1.25]) pts.push([c + e, y, 0]);
    } else if (p.shot === "low") {
      for (const m of who) body(m);
      pts.push([x, 0.1, 0], [x, 0.9, 0]);
    } else if (p.shot === "anchor") for (const m of who) body(m, 0, 0.25);
    else {
      // the feet may go, hands and rope not
      for (const m of who) body(m, 0.28, 0.15);
      if (who.length > 1) (az = 0), pts.push([x - 1.75, 0.5, 0], [x + 1.75, 0.5, 0]);
      else if (who[0]!.lane) az = -d * (who[0]!.lane > 0 ? 44 : 18);
    }
    const f = frame(this.c.region(), pts, az + (calm ? 0 : -d * Math.min(since, 9) * 0.5), l.el, l.fov, l.air, least);
    f.d *= this.near(p.shot === "row" ? 0 : 0.05, since);
    if (cut) this.cutTo(f);
    else this.chase(f, p.shot === "row" ? 0.5 : 1.3, dt);
  }
  /** a slow way nearer within a shot, and a little more in the last seconds */
  private near = (by: number, since: number) => (this.c.calm ? 1 : (1 - by * Math.min(1, since / 8)) * (1 - 0.05 * this.tense));

  /** names over those who are large enough to read, never on a face; and who has been seen from near */
  private label(dt: number) {
    const { tags, stage } = this.c, { w, h } = stage.size, lens = stage.camera, r = this.c.region(), v = this.point, run = this.enter === null && this.s!.winner === null;
    const shown = new Set(run ? this.direct.plan.who : []), plates: { x: number; y: number; w: number; h: number }[] = [], deep = h / (2 * Math.tan((lens.fov * Math.PI) / 360)) * (r.h / h);
    const all = this.men.map((m) => {
      const q = headAt(m.av, v), x = q.x, y = q.y, z = q.z, far = lens.position.distanceTo(q);
      v.set(x, y + 0.14, z).project(lens);
      const ahead = v.z < 1;
      return { m, x: ahead ? (v.x / 2 + 0.5) * w : -9999, y: (0.5 - v.y / 2) * h, s: deep / Math.max(0.5, far), far };
    });
    // who is far out of the picture is not drawn, and posed seldom; the ones the shot is about on every frame
    for (const q of all) {
      const out = q.x < -1.1 * q.s || q.x > w + 1.1 * q.s;
      q.m.av.root.visible = !run || !out;
      q.m.av.every = out ? 3 : q.s > 0.13 * r.h ? 1 : Math.max(2, stage.every);
    }
    for (const q of this.fans) {
      v.set(q.av.x, 0.7, q.av.z).project(lens);
      const out = v.z > 1 || Math.abs(v.x) > 1.2;
      q.av.root.visible = !out;
      q.av.every = out ? 3 : Math.max(2, stage.every);
    }
    const seen = all.filter((q) => q.x > -q.s && q.x < w + q.s);
    const face = (o: (typeof seen)[number], q: (typeof seen)[number], k: number) => o !== q && o.far < q.far && Math.abs(o.x - q.x) < k * o.s && Math.abs(o.y - q.y) < k * 1.1 * o.s;
    const order = [...seen].sort((a, b) => Number(shown.has(b.m.id)) - Number(shown.has(a.m.id)) || a.far - b.far);
    tags.avoid.length = 0;
    const on = new Set<string>();
    for (const q of order) {
      const n = this.names.get(q.m.id), el = tags.get(q.m.id);
      if (!n || !el) continue;
      const inside = q.x > r.x + 0.2 * q.s && q.x < r.x + r.w - 0.2 * q.s && q.y > r.y && q.y < r.y + r.h;
      if (inside && run && q.s > NEAR * r.h && !seen.some((o) => face(o, q, 0.2))) q.m.near += dt;
      if (!run || q.s < READ * r.h || !inside) continue;
      if (!n.w) (n.w = el.offsetWidth / 2), (n.h = el.offsetHeight);
      const y = q.y - (q.m.top - 0.14) * q.s, top = y - n.h;
      const clash = top < 2 || q.x - n.w < 2 || q.x + n.w > w - 2 || seen.some((o) => (o !== q && Math.abs(o.x - q.x) < n.w + 0.24 * o.s && top < o.y + 0.22 * o.s && y > o.y - 0.22 * o.s) || face(o, q, 0.27)) || plates.some((o) => Math.abs(o.x - q.x) < o.w + n.w + 6 && Math.abs(o.y - y) < n.h + 5);
      if (clash) n.at = this.clock + 0.35;
      else plates.push({ x: q.x, y, w: n.w, h: n.h }), this.clock >= n.at && on.add(q.m.id);
    }
    for (const m of this.men) tags.show(m.id, on.has(m.id));
  }
  people = () => [...this.men.map((m) => m.av), ...this.fans.map((q) => q.av)];
  /** for smooth.mjs: the first of the winners, while they play an act and have let go of the pose before it */
  get done() { return this.left; }
  hero = () => this.left ? null : this.men.find((m) => !m.i && m.side === (this.s?.winner === 1 ? 1 : 0) && (this.enter !== null || (m.on && this.fall - m.go > 0.25)))?.av ?? null;
  /** seconds in which the hero runs, jumps or falls (smooth.mjs) */
  get fast() { const m = this.men[0], t = this.enter ?? this.fall - (m?.go ?? 0); return !!m?.fig.act?.fast?.some(([a, b]) => t >= a && t <= b); }
  dispose() {
    if (this.long) (cam.order = []), cam.live(false);
    for (const x of this.pool.values()) x.fig?.dispose(), x.av.dispose();
    for (const m of this.men) m.fig.dispose();
    for (const a of this.people()) a.dispose();
  }
}
