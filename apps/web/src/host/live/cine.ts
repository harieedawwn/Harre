/** The final film on a quiz screen: the scenes from Blender in their order (film/reel.ts), the class photo, their sounds, one clock for picture and words (host/film/Cine.tsx), and the prints for the table. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { personalityFor, type Avatar, type Personality } from "../../three/avatars";
import type { Person, Story } from "../film/story";
import { Figure, natureOf } from "../../three/cine/figure";
import { boards } from "../../three/cine/look";
import { Player, Theatre } from "../../three/cine/player";
import { Clock, Take } from "../../three/cine/take";
import type { Pace } from "../../three/pace";
import { upload } from "../../three/upload";
import { hue } from "./field";
import { klassPiece, steps } from "./film/klass";
import { castOf, filesOf, reelOf, type Reel, type Title } from "./film/reel";
import { rowOf } from "./film/pick";
import { onto, snap, whole } from "./film/snap";
import type { Ctx, Scene } from "./scenes";

/** a picture for the table: of which place (index in the story's acts) */
export interface Print { act: number; img: HTMLCanvasElement }
export interface CineState {
  story: Story;
  /** another nature than the pupils' own (/cine.html) */
  as?: Personality;
  /** … and of the one beside the winner */
  as2?: Personality;
  /** the hand on the machine (/cine.html): speed, and a second to jump to */
  hand?: { rate: number; to: number | null };
  /** only the prints are wanted: nothing runs */
  still?: boolean;
  /** the names and when they stand there, before the first picture */
  onPlan?: (titles: readonly Title[], secs: number) => void;
  onPrints?: (p: Print[]) => void;
  /** every frame, with the second just shown and the set-up it belongs to; `x` = 0 … 1 across the picture where a title's person stands */
  onTime?: (t: number, shot: string, x: (t: Title) => number) => void;
  onEnd?: () => void;
}
interface Sound { t: number; go: () => void }

export class Cine implements Scene<CineState> {
  /** the camera is the takes' own */
  readonly camera = true;
  t = 0;
  done = false;
  player: Player | null = null;
  reel: Reel | null = null;
  private s: CineState | null = null;
  private figs = new Map<string, Figure>();
  private clock = new Clock();
  private sounds: Sound[] = [];
  private next = 0;
  private crates: THREE.Mesh[] = [];
  private stand: THREE.Mesh[] = [];
  private v = new THREE.Vector3();

  constructor(private c: Ctx) {
    const { scene } = c.stage;
    // the toy town's lamps stay outside
    for (const o of [...scene.children]) if ((o as THREE.Light).isLight || o === c.stage.sun.target) o.removeFromParent();
    scene.background = new THREE.Color(hue(c, "--g0")).multiplyScalar(0.16);
  }
  /** which scene, which set-up */
  get shot() { return `${this.reel?.segs[this.at]?.id ?? ""}:${this.player?.shot ?? ""}`; }
  get secs() { return this.reel?.secs ?? 0; }
  private at = 0;

  async ahead(s: CineState, pace: Pace) {
    const { f, stage, calm, weak } = this.c, { story } = s;
    this.s = s;
    const as = (p: Person) => (s.as2 && p.id === story.acts[1]?.people[0]?.id ? s.as2 : s.as), row = rowOf(story, (p) => natureOf(as(p) ?? personalityFor(p.id)));
    const takes = new Map(await Promise.all(filesOf(row).map(async (id) => [id, await Take.load(id)] as const)));
    await pace.breathe(true);
    const c = (n: string) => new THREE.Color(hue(this.c, n)), h = { dark: c("--g0"), mid: c("--g3"), light: c("--g5") }, people = castOf(story);
    const set = new Theatre(h, weak, calm, people.length);
    stage.scene.add(set.group);
    for (const { person, fine } of people) {
      if (this.figs.has(person.id)) continue;
      const av = f.spawn(person.code, person.name, { id: person.id }), [skin, hair] = f.wardrobe.colours(person.code);
      stage.scene.add(av.root);
      this.figs.set(person.id, new Figure(av, { as: as(person), look: { atlas: f.wardrobe.atlas, skin, hair, edge: set.edge }, fine: fine && !weak, plain: !fine }));
      await pace.breathe(fine);
    }
    const fig = (p: Person) => this.figs.get(p.id)!, first = story.id === "none" ? [] : (story.acts[0]?.people ?? []).map(fig), others = [...this.figs.values()].filter((x) => x !== first[0]);
    let rows: ReturnType<typeof klassPiece>["rows"] = [];
    this.reel = reelOf(story, row, takes, fig, () => { const k = klassPiece(this.c, takes.get("klass")!, first[0] ?? null, others.slice(0, 4), others.slice(4)); rows = k.rows; return k.piece; });
    // crates to sit on, steps for the class
    const wood = new THREE.MeshStandardMaterial({ color: h.mid.clone().lerp(new THREE.Color(0x8a6244), 0.55), roughness: 0.6, dithering: true });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.296, 0.36, 3, 0.022).translate(0, 0.148, 0), wood);
      m.castShadow = m.receiveShadow = true;
      m.visible = false;
      this.crates.push(m);
    }
    this.stand = steps(rows, boards(h.mid.clone().lerp(new THREE.Color(0x6b4a34), 0.5).multiplyScalar(0.8)));
    stage.scene.add(...this.crates, ...this.stand);
    this.player = new Player(stage, set, [...this.figs.values()]);
    s.onPlan?.(this.reel.titles, this.reel.secs);
    this.plan();
    await pace.breathe(true);
    // everything that will be seen is drawn once now: every lamp, every set-up, every face
    this.show(this.reel.secs - 0.4);
    await upload(stage, [...this.figs.values()].map((x) => x.av), pace, () => false);
    for (const g of s.still ? [] : this.reel.segs) for (const x of g.piece.view ? [{ from: 0, to: 1 }, { from: 2.4, to: 3 }] : g.piece.edit.shots) {
      this.show(g.from + Math.max(0, (x.from + x.to) / 2 - g.skip));
      stage.render();
      await pace.breathe(true);
    }
    for (const { person, fine } of s.still ? [] : people) if (fine) {
      const x = fig(person), words = new Set(this.reel.segs.flatMap((g) => g.piece.parts.filter((p) => p.fig === x).map((p) => p.take.acts[p.act]!)));
      for (const a of words) for (const [e, shut] of x.faces(a)) x.av.wearFace(e, shut);
      await pace.breathe(true);
    }
    s.onPrints?.(await this.prints(pace));
    this.show(0);
  }
  /** one picture per place, each from its own scene */
  private async prints(pace: Pace): Promise<Print[]> {
    const out: Print[] = [], cam = this.c.stage.camera;
    for (const x of this.reel!.stills) {
      out.push({ act: x.act, img: snap(this.c.stage, () => { this.show(x.t); if (x.who.length) onto(cam, x.who.map((f) => f.av), x.who.length > 1 ? 0.3 : 0.5); else whole(cam); }, x.who.length ? 1.25 : 1) });
      await pace.breathe(true);
    }
    return out.sort((a, b) => a.act - b.act);
  }
  /** the picture at second t of the film */
  show(t: number) {
    const { segs } = this.reel!, p = this.player!;
    let i = segs.length - 1;
    while (i > 0 && t < segs[i]!.from) i--;
    const s = segs[i]!;
    if (p.piece !== s.piece) {
      p.cue(s.piece);
      this.crates.forEach((m) => (m.visible = false));
      let n = 0;
      for (const x of s.piece.parts) if (/^(second|wait)/.test(x.act)) {
        const m = this.crates[n++]!;
        m.visible = true;
        m.position.set(x.x, 0, x.z - 0.14);
      }
      for (const m of this.stand) m.visible = s.id === "klass";
    }
    this.at = i;
    p.seek(Math.min(s.piece.edit.secs, t - s.from + s.skip));
  }
  /** sounds in their order; steps are heard before anything is seen */
  private plan() {
    const { say } = this.c, list: Sound[] = [];
    for (const s of this.reel!.segs) {
      const { edit, parts } = s.piece, at = (t: number) => s.from + t - s.skip, put = (t: number, go: () => void) => { if (t >= s.skip - 0.05 && t < edit.secs) list.push({ t: Math.max(0, at(t)), go }); };
      if (s.id === "klass") {
        put(edit.secs - 0.6, () => say("end.winner"));
        continue;
      }
      parts.forEach((p, k) => {
        const a = p.take.acts[p.act]!, x = new THREE.Vector3(p.x, 0.1, p.z);
        if (k < 2) a.steps.forEach(([t], i) => put(t + p.at - 0.02, () => say("end.step", x, { gain: (0.4 + 0.55 * Math.min(1, i / a.steps.length)) / (s.id === "duo" ? 1.4 : k + 1) })));
        if (a.marks.hit) put(a.marks.hit + p.at, () => say("lobby.land", x, { gain: 0.6 }));
      });
      const m = edit.marks;
      if (m.light) put(m.light, () => say("lobby.land", null, { gain: 0.7 }));
      if (m.name !== undefined) put(m.name - 0.06, () => say(s.id === "third" ? "end.place3" : s.id === "second" ? "end.place2" : "end.place1"));
      if (m.second) put(m.second - 0.06, () => say("end.place2"));
      if (m.third) put(m.third - 0.06, () => say("end.place3"));
      if (m.joy !== undefined && !["third", "second"].includes(s.id)) put(m.joy - 0.36, () => say("end.winner"));
    }
    this.sounds = list.sort((a, b) => a.t - b.t);
  }
  set(s: CineState) {
    this.s = s;
  }
  private x = (t: Title) => {
    if (!t.of) return 0.5;
    t.of.av.bone("hips").getWorldPosition(this.v).project(this.c.stage.camera);
    return this.v.x / 2 + 0.5;
  };
  update(dt: number) {
    const s = this.s, r = this.reel;
    if (!s || !r || s.still) return;
    const h = s.hand;
    if (h && h.to !== null) {
      this.t = Math.min(r.secs, Math.max(0, h.to));
      h.to = null;
      this.done = false;
      this.next = this.sounds.findIndex((x) => x.t > this.t);
      if (this.next < 0) this.next = this.sounds.length;
    } else if (!this.done) this.t = Math.min(r.secs, this.t + (this.clock.step(dt) * (h?.rate ?? 1)) / this.c.k);
    while (this.next < this.sounds.length && this.sounds[this.next]!.t <= this.t) this.sounds[this.next++]!.go();
    this.show(this.t);
    s.onTime?.(this.t, this.shot, this.x);
    if (this.t >= r.secs - 1e-6 && !this.done) {
      this.done = true;
      s.onEnd?.();
    }
  }
  layout() {
    this.player?.layout();
  }
  people = () => [...this.figs.values()].map((f) => f.av).filter((a) => a.root.visible);
  /** for the tools: the one the scene of now is about */
  hero = (): Avatar | null => this.player?.piece?.parts[0]?.fig.av ?? null;
  get fast() {
    const p = this.player?.piece?.parts[0], s = this.reel?.segs[this.at];
    if (!p || !s) return false;
    const t = this.t - s.from + s.skip - p.at;
    return !!p.take.acts[p.act]!.fast?.some(([a, b]) => t >= a && t <= b);
  }
  dispose() {
    this.player?.dispose();
    for (const f of this.figs.values()) f.av.dispose();
  }
}
