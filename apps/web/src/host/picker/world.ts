/**
 * Hide-and-seek in 3D. Plays whatever the host view says: the crowd in the lobby, the scatter, the bot's hunt
 * (rebuilt from the server's path), the manual shadows, the catch. It decides nothing about who is found.
 * Hiding: with the computer seeker (it draws by itself, so nobody can use what they see) everyone runs to the place its
 * owner chose. With a manual seeker the choices never arrive here: people wait in the yard and all vanish at once.
 */
import * as THREE from "three";
import { clearance, crowdSlots, manualLeg, route, sampleLeg, seekPlan, slotStand, type MapId, type P2, type PickerHostView, type SeekPlan } from "@harre/core";
import { AvatarFactory, type Avatar, type Expression } from "../../three/avatars";
import { emitWorld, type WorldEventName } from "../../three/events";
import { HABITS, MOOD } from "../../three/habits";
import { ContactShadows, Fx, Hen, Sack } from "../../three/fx";
import { MapScene } from "../../three/maps";
import { Stage3D } from "../../three/stage";
import { Pace } from "../../three/pace";
import { upload } from "../../three/upload";
import { learnSlow, weak } from "../motion";
import { quiet } from "../shell/vt";
import { Tags } from "../../three/tags";
import { shortNames } from "../names";
import type { Shot } from "../../three/camera";

export interface WorldOptions {
  now: () => number;
  /** low/off: no travel, the story is told with cuts */
  still: boolean;
  /** off: nothing moves between cuts */
  frozen: boolean;
  onLost: () => void;
  /** the close-up of a catch begins / ends (manual: the host can pick again) */
  onHero: (on: boolean) => void;
  perf?: boolean;
  css: { name: string; spot: string; bubble: string };
  text: { counting: string };
  /** a dark moment over the picture, while everybody vanishes */
  dark: (on: boolean) => void;
  /** share of the width under the lobby panel */
  panel: () => number;
}
interface Actor {
  id: string;
  av: Avatar;
  slot: number;
  st: "drop" | "idle" | "walk" | "run" | "gone" | "found";
  lift: number;
  next: number;
  /** the place it is in or runs to, the one its owner asked for, and when it may set off */
  spot: number | null;
  want: number | null;
  runAt: number;
  /** counts the runs: an older one that was overtaken by a new choice ends quietly */
  go: number;
}
interface Cue {
  t: number;
  f: () => void;
}
const DEG = 180 / Math.PI;
/** where a spot's number points when another prop crosses the place above it: metres right and up */
const BADGE: Record<string, readonly [number, number]> = { hedge: [-0.55, -0.1], pipe: [0.35, 0], tree: [0, -0.5], cart: [0, 0] };
const LEAFY = new Set(["tree", "hedge", "plant", "board"]);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!;

export class PickerWorld {
  readonly stage: Stage3D;
  readonly tags: Tags;
  private map!: MapScene;
  private seeker: Avatar;
  private actors = new Map<string, Actor>();
  private shadows: Avatar[] = [];
  /** silhouettes pulled out by the bot, one per catch step */
  private pulled = new Map<number, Avatar>();
  private discs = new ContactShadows(140);
  private fx = new Fx();
  private hen = new Hen();
  private sack = new Sack();
  private ring: THREE.Mesh;
  private hover = -1;
  private v: PickerHostView | null = null;
  private key = "";
  private plan: SeekPlan | null = null;
  private step = -1;
  private cues: Cue[] = [];
  private legKey = "";
  private leg: { leg: ReturnType<typeof manualLeg>; slot: number; done: boolean; az: number } | null = null;
  private tweens: { t: number; d: number; f: (k: number) => void }[] = [];
  private heroUntil = 0;
  private hero = false;
  private t = 0;
  private busyMap: Promise<void> | null = null;
  private gone = false;

  private constructor(el: HTMLElement, tagRoot: HTMLElement, private f: AvatarFactory, private o: WorldOptions) {
    this.stage = new Stage3D(el, { onLost: o.onLost, perf: o.perf, weak: weak(), onSlow: learnSlow });
    this.tags = new Tags(tagRoot);
    this.seeker = f.spawn("seeker00", "", { id: "seeker", kind: "seeker", scale: 1.12 });
    this.seeker.gaits = { walk: "Walk", run: "Run" };
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 36).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd35c }));
    this.ring.visible = false;
    this.stage.scene.add(this.seeker.root, this.discs.mesh, this.fx.group, this.hen.group, this.sack.mesh, this.ring);
    f.onStep = (e) => {
      if (e.run || e.avatar === this.seeker) {
        const p = e.avatar.root.position;
        if (e.run) this.fx.dust(p.x, p.y, p.z, 1, 0.055);
        this.emit(e.run ? "run" : "step", p, e.avatar === this.seeker ? 1 : 0.35);
      }
    };
    if (o.still) this.stage.director.drift = 0;
    this.stage.each((dt) => this.update(dt));
  }

  static async create(el: HTMLElement, tagRoot: HTMLElement, v: PickerHostView, o: WorldOptions): Promise<PickerWorld> {
    const [f, map] = await Promise.all([AvatarFactory.load(), MapScene.load(v.settings.map)]);
    const pace = new Pace();
    await f.prepare(v.players.map((p) => p.avatar), pace);
    await quiet();
    const w = new PickerWorld(el, tagRoot, f, o);
    w.stage.run(false);
    await pace.breathe(true);
    w.setMap(map);
    await pace.breathe(true);
    w.sync(v);
    w.stage.director.inset(v.phase === "lobby" ? o.panel() : 0, 0, true);
    w.stage.director.cut(w.wide());
    await pace.breathe(true);
    await upload(w.stage, [...w.actors.values()].map((a) => a.av), pace, () => w.gone);
    w.stage.run(true);
    return w;
  }

  private setMap(m: MapScene) {
    if (this.map) this.map.group.removeFromParent();
    this.map = m;
    this.stage.scene.add(m.group);
    const b = m.data.base;
    this.seeker.onGround = m.y;
    this.seeker.place(b.x, b.z, 0);
    for (const id of [...this.spotTags]) this.tags.remove(id);
    this.spotTags = m.data.spots.map((s, i) => {
      const el = this.tags.add(`spot${i}`, String(i + 1), this.o.css.spot, true);
      el.style.setProperty("--cc", `var(--c${(i % 4) + 1})`);
      el.dataset.on = String((i % 4) + 1);
      const [dx, dy] = BADGE[s.id] ?? [0, 0];
      this.tags.at(`spot${i}`, s.x + dx, m.y(s.x, s.z) + s.h + 0.12 + dy, s.z + 0.3);
      this.tags.show(`spot${i}`, false);
      return `spot${i}`;
    });
    for (const a of this.actors.values()) {
      a.av.onGround = m.y;
      const p = this.slots[a.slot]!;
      a.av.place(p.x, p.z, rand(-0.8, 0.8));
      a.st = "idle";
    }
  }
  private spotTags: string[] = [];
  private get slots() {
    return crowdSlots(this.map.data);
  }

  // ---------- following the view ----------
  sync(v: PickerHostView) {
    const old = this.v;
    this.v = v;
    if (v.settings.map !== this.map.data.id && !this.busyMap) {
      this.busyMap = MapScene.load(v.settings.map as MapId).then((m) => {
        this.busyMap = null;
        if (this.gone) return;
        this.setMap(m);
        this.stage.director.cut(this.wide());
        if (this.v) this.sync(this.v);
      });
      return;
    }
    if (this.busyMap) return;
    this.people(v, !old);
    const key = `${v.phase}:${v.round}:${v.manual ? `${v.manual.cur}:${v.manual.gone.length}` : ""}`;
    if (key !== this.key) {
      const from = this.key.split(":")[0]!;
      this.key = key;
      this.enter(v, from);
    }
    if (v.hides)
      for (const p of v.players) {
        const a = this.actors.get(p.id)!, want = v.hides[p.id] ?? null;
        if (want === a.want) continue;
        a.want = want;
        a.runAt = p.typed ? this.t + rand(0.2, 1.8) : 0; // typed names have all chosen when hiding begins
        if (!old && want !== null) this.hideAt(a, want, true);
      }
  }

  private people(v: PickerHostView, first: boolean) {
    const ids = new Set(v.players.map((p) => p.id));
    for (const [id, a] of this.actors)
      if (!ids.has(id)) {
        a.av.dispose();
        this.tags.remove(id);
        this.actors.delete(id);
      }
    const short = shortNames(v.players);
    const fresh = v.players.filter((p) => !this.actors.has(p.id));
    const used = new Set([...this.actors.values()].map((a) => a.slot));
    // somebody changed clothes in the lobby
    for (const p of v.players) {
      const a = this.actors.get(p.id);
      if (!a || a.av.code === p.avatar || a.st !== "idle") continue;
      const old = a.av;
      a.av = this.f.spawn(p.avatar, p.name, { id: p.id });
      a.av.onGround = this.map.y;
      a.av.place(old.x, old.z, old.h);
      a.av.setExpr(MOOD[a.av.personality]!);
      this.stage.scene.add(a.av.root);
      old.dispose();
    }
    for (const p of fresh) {
      let slot = 0;
      while (used.has(slot) && slot < this.slots.length - 1) slot++;
      used.add(slot);
      const av = this.f.spawn(p.avatar, p.name, { id: p.id });
      av.onGround = this.map.y;
      const at = this.slots[slot]!;
      av.place(at.x, at.z, rand(-0.7, 0.7));
      av.setExpr(MOOD[av.personality]!);
      this.stage.scene.add(av.root);
      const a: Actor = { id: p.id, av, slot, st: "idle", lift: 0, next: this.t + rand(0.5, 7), spot: null, want: null, runAt: 0, go: 0 };
      this.actors.set(p.id, a);
      if (v.phase !== "lobby" && v.phase !== "hiding") this.vanish(a);
      else if (!first && fresh.length < 12 && !this.o.still) this.drop(a);
    }
    for (const p of v.players) {
      this.tags.add(p.id, short.get(p.id)!, this.o.css.name).toggleAttribute("data-off", !p.connected);
      if (this.actors.get(p.id)!.st === "gone") this.tags.show(p.id, false); // joined while people are being searched for
    }
  }

  private enter(v: PickerHostView, from: string) {
    const d = this.stage.director;
    if (v.phase !== "caught" && v.phase !== "ended") this.setHero(false);
    if (v.phase === "lobby") {
      d.inset(this.o.panel());
      for (const a of this.actors.values()) if (a.st === "gone") this.home(a);
      this.badges(false);
      return;
    }
    if (v.phase === "hiding") {
      d.inset(0);
      this.clearHunt();
      const cut = from !== "lobby";
      if (cut || this.o.still) d.inset(0, 0, true);
      if (cut || this.o.still) d.cut(this.wide());
      else d.chase(this.wide(), 0.9);
      for (const a of this.actors.values()) if (cut || a.st === "gone" || a.st === "found") this.home(a);
      this.count();
      this.badges(true);
      this.stage.govern();
      return;
    }
    this.badges(false);
    this.tags.show("bubble", false);
    if (v.manual) return this.enterManual(v, from);
    if (v.phase === "ended" && !v.path) return;
    // the hunt; on a reload it starts from where the clock is
    if (v.path && !this.plan) {
      // whoever is still running is out of sight before the seeker takes the first step
      for (const a of this.actors.values()) {
        if (from === "" || this.o.still || a.st === "gone") this.vanish(a);
        else this.duck(a, 0.28, true);
      }
      this.plan = seekPlan(this.map.data, v.path);
      this.step = -1;
      this.seeker.rest(0.35);
      this.seeker.setExpr("determined");
      this.seeker.resync(0);
      if (from === "") this.seeker.resync(this.plan.sample(this.o.now() - v.seekAt).dist);
    }
    if (v.phase !== "seeking" && v.caught) this.reveal(v);
  }

  // ---------- crowd ----------
  private drop(a: Actor) {
    a.st = "drop";
    a.lift = 4.6;
    a.av.play("Jump_Air", { fade: 0 });
    a.av.setExpr("surprised", 0.9);
    let v = 0;
    const fall = (dt: number) => {
      v += 15 * dt;
      a.lift = Math.max(0, a.lift - v * dt);
      if (a.lift > 0) return false;
      const p = a.av.root.position;
      this.fx.dust(p.x, p.y, p.z, 7, 0.1);
      this.emit("land", p, 0.6);
      a.av.rest(0.05);
      a.av.play("Jump_Land", { fade: 0.05, then: () => a.st === "idle" && a.av.play("Wave") });
      a.st = "idle";
      a.next = this.t + rand(3, 7);
      return true;
    };
    this.falls.add(fall);
  }
  private falls = new Set<(dt: number) => boolean>();

  private home(a: Actor) {
    const p = this.slots[a.slot]!;
    a.av.root.visible = true;
    a.av.shade = 0;
    a.lift = 0;
    a.av.place(p.x, p.z, rand(-0.6, 0.6));
    a.av.rest(0);
    a.av.lookAt(null);
    a.av.setExpr(MOOD[a.av.personality]!);
    a.av.root.scale.setScalar(1);
    a.st = "idle";
    a.spot = a.want = null;
    a.go++;
    a.next = this.t + rand(0.5, 6);
    this.tags.show(a.id, true);
  }
  private vanish(a: Actor) {
    a.st = "gone";
    a.av.stop();
    a.av.root.visible = false;
    a.av.root.scale.setScalar(1);
    a.av.shade = 1;
    a.lift = 0;
    a.go++;
    const s = a.spot === null ? null : this.map.data.spots[a.spot]!;
    if (s) a.av.place(s.hide.x, s.hide.z);
    this.tags.show(a.id, false);
  }

  /** drop out of sight at once: small and gone, slipping behind a prop or with a puff in the open */
  private duck(a: Actor, d: number, open = false, to?: P2) {
    const p = a.av.root.position;
    const x = p.x, z = p.z;
    const go = ++a.go;
    a.st = "run";
    this.tags.show(a.id, false);
    if (open) this.fx.dust(p.x, p.y, p.z, 7, 0.1);
    this.tween(d, (k) => {
      if (a.go !== go) return;
      a.av.root.scale.setScalar(Math.max(0.05, 1 - k * k));
      if (to) (p.x = x + (to.x - x) * k * 0.8), (p.z = z + (to.z - z) * k * 0.8);
      if (k === 1) this.vanish(a);
    });
  }
  /** small habits, and now and then a stroll to a free place */
  private loiter(a: Actor) {
    a.next = this.t + rand(3.5, 9);
    if (a.st !== "idle" || a.av.moving) return;
    if (Math.random() < 0.34) {
      const used = new Set([...this.actors.values()].map((b) => b.slot));
      const here = a.av.root.position;
      const near = this.slots.map((p, i) => ({ i, p, d: Math.hypot(p.x - here.x, p.z - here.z) })).filter((q) => !used.has(q.i) && q.d < 3.2 && q.d > 0.5);
      if (near.length) {
        const to = pick(near);
        const path = route(this.map.data, { x: here.x, z: here.z }, to.p);
        a.slot = to.i;
        a.st = "walk";
        a.av.moveTo(path, a.av.gaits.walk === "Walk_Bouncy" ? 0.8 : rand(0.8, 1.05), () => {
          a.st = "idle";
          a.av.face3(rand(-0.7, 0.7));
        });
        return;
      }
    }
    const clip = pick(HABITS[a.av.personality]!);
    a.av.play(clip, { speed: rand(0.92, 1.08), then: () => a.st === "idle" && a.av.rest() });
    if (this.f.clips.get(clip)?.loop) window.setTimeout(() => !this.gone && a.st === "idle" && a.av.rest(), rand(1800, 3200));
    if (Math.random() < 0.4) a.av.setExpr(pick(["smile", "laugh", "wink", "smug"] as Expression[]), rand(1.5, 3));
  }

  /** its owner chose a place: turn into a shadow, run there and out of sight. A new choice starts from the last place. */
  private hideAt(a: Actor, i: number, now = false) {
    const from = a.spot === null ? null : this.map.data.spots[a.spot]!;
    const s = this.map.data.spots[i]!;
    a.spot = i;
    if (now || this.o.still) return this.vanish(a);
    this.tags.show(a.id, false);
    a.av.setExpr("surprised");
    this.setOff(a, from);
    const shade = a.av.shade;
    this.tween(0.45, (k) => { if (a.spot === i) a.av.shade = Math.max(shade, k); });
    this.runTo(a, s.stand, () => {
      this.map.shake(i, 0.22);
      this.duck(a, 0.26, false, s.hide);
    });
  }
  /** its owner sits this round out after all: back into the yard */
  private comeOut(a: Actor) {
    const from = a.spot === null ? null : this.map.data.spots[a.spot]!;
    a.spot = null;
    if (this.o.still) return this.home(a);
    this.setOff(a, from);
    this.tween(0.45, (k) => { if (a.spot === null) a.av.shade = 1 - k; });
    this.runTo(a, this.slots[a.slot]!, () => {
      a.st = "idle";
      a.av.face3(rand(-0.6, 0.6));
      a.av.setExpr(MOOD[a.av.personality]!);
      a.next = this.t + rand(1, 5);
      this.tags.show(a.id, true);
    });
  }
  private setOff(a: Actor, from: { stand: P2 } | null) {
    if (a.st === "gone" && from) {
      a.av.root.visible = true;
      a.av.rest(0);
      a.av.place(from.stand.x, from.stand.z, 0);
      const go = a.go + 1; // the run that starts now
      this.tween(0.2, (k) => { if (a.go === go) a.av.root.scale.setScalar(Math.max(0.05, k)); });
    } else a.av.root.scale.setScalar(1);
    a.st = "run";
    a.av.lookAt(null);
  }
  private runTo(a: Actor, to: P2, done: () => void) {
    const p = a.av.root.position, go = ++a.go;
    a.av.moveTo(route(this.map.data, { x: p.x, z: p.z }, to), rand(2.6, 3.8), () => a.go === go && done());
  }
  private count() {
    const b = this.map.data.base;
    const s = this.seeker;
    this.hen.group.visible = false;
    s.place(b.x, b.z, b.face);
    s.lookAt(null);
    s.setExpr("neutral");
    s.play("Cover_Eyes", { fade: 0.25 });
    this.tags.add("bubble", this.o.text.counting, this.o.css.bubble, true);
    // beside the head, so the covered eyes stay in view
    this.tags.at("bubble", b.x - 1.5, this.map.y(b.x, b.z) + 1.35, b.z);
    this.tags.show("bubble", true);
  }
  private badges(on: boolean) {
    this.spotTags.forEach((id, i) => this.tags.show(id, on && i < (this.v?.spots ?? 0)));
  }
  private clearHunt() {
    this.plan = null;
    this.step = -1;
    this.cues = [];
    this.leg = null;
    this.legKey = "";
    this.tweens = [];
    for (const p of this.pulled.values()) p.dispose();
    this.pulled.clear();
    for (const s of this.shadows) s.dispose();
    this.shadows = [];
    this.sack.off(true);
    this.ring.visible = false;
    this.hover = -1;
    this.seeker.stop();
  }

  // ---------- the bot's hunt ----------
  private hunt() {
    const v = this.v!;
    const plan = this.plan!;
    let ms = v.phase === "seeking" ? this.o.now() - v.seekAt : Infinity;
    const last = plan.steps[plan.steps.length - 1]!;
    ms = Math.min(ms, last.at + last.hold - 1);
    let p = plan.sample(ms);
    const d = this.stage.director;
    if (this.o.still && p.held < 0) {
      // between stops: one picture of the way there
      const L = plan.legs[p.step]!;
      p = plan.sample(ms < 0 ? -1 : (L.start + L.leg.dur * 0.5) * 1000);
      p.v = 0;
    }
    if (this.o.still) {
      if (this.legKey !== `${p.step}:${p.held >= 0}`) {
        this.legKey = `${p.step}:${p.held >= 0}`;
        this.seeker.place(p.x, p.z, p.h);
        d.cut(this.huntShot(p));
        this.seeker.update(0.01);
      }
    } else {
      this.seeker.drive(p);
      if (v.phase === "seeking") d.chase(this.huntShot(p), p.held >= 0 ? 0.62 : 0.95);
    }
    if (p.held < 0) {
      if (ms >= 0) {
        const to = this.map.data.spots[plan.steps[p.step]!.spot]!;
        this.seeker.lookAt({ x: to.x, y: this.map.y(to.x, to.z) + 0.7, z: to.z });
      }
      return;
    }
    if (this.step !== p.step) {
      this.runCues(Infinity);
      // a reload in the middle: earlier catches are already standing there
      for (let i = Math.max(0, this.step + 1); i < p.step; i++) if (plan.steps[i]!.kind === "catch" && !this.pulled.has(i)) this.pull(i, true);
      this.step = p.step;
      this.cues = this.actAt(p.step);
    }
    this.runCues(p.held);
  }
  private runCues(t: number) {
    while (this.cues.length && this.cues[0]!.t <= t) this.cues.shift()!.f();
  }

  /** what happens at a stop, in seconds after arrival */
  private actAt(i: number): Cue[] {
    const st = this.plan!.steps[i]!;
    const H = st.hold / 1000;
    const s = this.map.data.spots[st.spot]!;
    const at = new THREE.Vector3(s.hide.x, this.map.y(s.hide.x, s.hide.z) + 0.5, s.hide.z);
    const me = this.seeker;
    const look = () => me.lookAt({ x: at.x, y: at.y, z: at.z });
    const peek = (secs: number) => {
      me.play("Peek", { fade: 0.14, speed: Math.max(1, me.length("Peek") / secs) });
      this.emit("peek", at, 0.5, s.id);
    };
    const rustle = (a: number) => {
      this.map.shake(st.spot, a);
      this.burst(st.spot, a);
      this.emit(LEAFY.has(s.id) ? "bush" : s.id === "fridge" || s.id === "washer" ? "door" : "rustle", at, a, s.id);
    };
    if (st.kind === "listen") {
      const next = this.plan!.steps[i + 1];
      return [
        { t: 0, f: () => (me.lookAt(null), me.setExpr("surprised", H), this.emit("listen", me.root.position, 0.5)) },
        { t: 0.05, f: () => next && this.map.shake(next.spot, 0.3) },
        { t: H * 0.35, f: () => { if (next) { const q = this.map.data.spots[next.spot]!; me.lookAt({ x: q.x, y: 0.7, z: q.z }); } } },
      ];
    }
    if (st.kind === "glance") return [{ t: 0, f: () => (look(), peek(Math.max(0.5, H))) }, { t: H * 0.7, f: () => me.setExpr("neutral", 0.8) }];
    if (st.kind === "search") return [{ t: 0, f: () => (look(), me.setExpr("determined"), peek(H)) }, { t: H * 0.3, f: () => rustle(0.5) }, { t: H * 0.62, f: () => rustle(0.35) }, { t: H * 0.8, f: () => me.setExpr("worried", 1) }];
    if (st.kind === "fake")
      return [
        { t: 0, f: () => (look(), me.setExpr("smug"), peek(H * 0.55)) },
        { t: H * 0.26, f: () => rustle(0.7) },
        {
          t: H * 0.42,
          f: () => {
            rustle(1);
            this.hen.burst(s.hide, { x: s.out.x * 2 - s.hide.x, z: s.out.z * 2 - s.hide.z }, this.map.y);
            this.fx.leaves(at.x, at.y + 0.4, at.z, this.map.y(at.x, at.z), 10, [0xfff6e6, 0xf3d9b0]);
            me.setExpr("surprised", 0.9);
            me.play("Startled", { fade: 0.08 });
            this.stage.director.kick(0.5);
            this.emit("fake", at, 1, s.id);
            this.emit("hen", at, 1);
          },
        },
        { t: H * 0.84, f: () => (me.setExpr("sad", 1.4), me.rest(0.2)) },
      ];
    return [
      { t: 0, f: () => (look(), me.setExpr("smug"), peek(0.9)) },
      { t: 0.2, f: () => rustle(0.45) },
      { t: 0.42, f: () => (rustle(1), me.play("Haul", { fade: 0.12 }), me.setExpr("determined"), this.stage.director.kick(1), this.emit("catch", at, 1, s.id)) },
      { t: 0.5, f: () => this.pull(i) },
      { t: 0.95, f: () => (me.setExpr("laugh"), me.play("Cheer", { fade: 0.2 }), this.emit("cheer", me.root.position, 0.8)) },
    ];
  }

  private burst(spot: number, a: number) {
    const s = this.map.data.spots[spot]!;
    const y = this.map.y(s.x, s.z);
    if (LEAFY.has(s.id)) this.fx.leaves(s.x, y + Math.min(1.1, s.h * 0.7), s.z, y, Math.round(6 + 14 * a));
    else this.fx.dust(s.x, y + 0.1, s.z + 0.4, Math.round(2 + 4 * a), 0.08);
  }

  /** somebody comes out of the spot: still a silhouette, the name is only sent when the time is up */
  private pull(i: number, now = false) {
    const s = this.map.data.spots[this.plan!.steps[i]!.spot]!;
    const g = this.f.spawn("00000000", "", { kind: "shadow", id: `pull${i}` });
    g.onGround = this.map.y;
    this.stage.scene.add(g.root);
    this.pulled.set(i, g);
    const face = (this.shotOf(s.id).az ?? 0) / DEG;
    if (now || this.o.still) {
      g.place(s.out.x, s.out.z, face);
      g.play("Caught");
      return;
    }
    g.place(s.hide.x, s.hide.z, face);
    g.play("Startled", { fade: 0, then: () => g.play("Caught") });
    this.emit("startled", g.root.position, 1);
    // a hop around the prop: hide → beside the seeker → out
    const y0 = this.map.y(s.hide.x, s.hide.z);
    const y1 = this.map.y(s.out.x, s.out.z);
    const mid = { x: s.stand.x * 0.65 + s.hide.x * 0.35, z: s.stand.z * 0.65 + s.hide.z * 0.35 };
    this.tween(0.48, (k) => {
      const e = k * k * (3 - 2 * k);
      const q = (a: number, b: number, c: number) => (1 - e) * (1 - e) * a + 2 * e * (1 - e) * b + e * e * c;
      g.root.position.set(q(s.hide.x, mid.x, s.out.x), y0 + (y1 - y0) * e + Math.sin(Math.PI * k) * 0.55, q(s.hide.z, mid.z, s.out.z));
      if (k === 1) {
        this.fx.dust(s.out.x, y1, s.out.z, 6, 0.09);
        this.emit("land", g.root.position, 0.8);
      }
    });
  }

  /** the big moment */
  private reveal(v: PickerHostView) {
    const list = v.caught!;
    const plan = this.plan;
    if (!plan) return;
    const catches = plan.steps.map((s, i) => ({ s, i })).filter((x) => x.s.kind === "catch");
    this.runCues(Infinity);
    for (const c of catches) if (!this.pulled.has(c.i)) this.pull(c.i, true);
    const solo = list.length === 1;
    const lastSpot = this.map.data.spots[catches[catches.length - 1]!.s.spot]!;
    // several people: everybody lines up in an open place, behind a cut
    const open = this.map.data.id === "yard" ? { x: -1.9, z: 3.35 } : { x: 1.0, z: 3.9 };
    const at = solo ? lastSpot.out : open;
    const sh = this.shotOf(lastSpot.id);
    const az = solo ? sh.az : 0;
    // the seeker stands beside the person, on the side with more room, both turned to the lens
    const right = { x: Math.cos(az / DEG), z: -Math.sin(az / DEG) };
    const room = (k: number) => {
      const q = { x: at.x + right.x * 0.95 * k, z: at.z + right.z * 0.95 * k };
      return Math.min(0.5, clearance(this.map.data, q.x, q.z)) - Math.abs(this.map.y(q.x, q.z) - this.map.y(at.x, at.z)) * 4;
    };
    const side = room(-1) >= room(1) ? -1 : 1;
    list.forEach((c, i) => {
      const a = this.actors.get(c.id);
      if (!a) return;
      const x = at.x + (i - (list.length - 1) / 2) * 0.92;
      a.st = "found";
      a.lift = 0;
      a.av.root.visible = true;
      a.av.place(x, at.z, az / DEG);
      a.av.lookAt(null);
      a.av.setExpr("surprised", 1.3 + i * 0.15);
      a.av.play("Startled", { fade: 0, then: () => a.st === "found" && this.pose(a) });
      a.av.shade = 0;
      this.tags.show(a.id, false);
      this.fx.dust(x, this.map.y(x, at.z), at.z, 8, 0.12);
    });
    for (const p of this.pulled.values()) p.root.visible = false;
    const y = this.map.y(at.x, at.z);
    if (solo) this.seeker.place(at.x + right.x * 0.95 * side, at.z + right.z * 0.95 * side, (az - side * 30) / DEG);
    else this.seeker.place(at.x - (list.length / 2) * 0.92 - 0.55, at.z, 0.3);
    this.seeker.lookAt(null);
    this.seeker.resync(0);
    this.seeker.play("Cheer", { fade: 0 });
    this.plan = null;
    this.seeker.setExpr("laugh");
    const wide = Math.max(1, (list.length + 1) * 0.42);
    const mid = solo ? 0.4 * side : 0;
    const shot: Shot = { at: new THREE.Vector3(at.x + right.x * mid - (solo ? 0 : 0.35), y + 0.72, at.z + right.z * mid), az, el: 15, d: solo ? 5.3 : 3.6 + wide * 1.5, fov: 30 };
    this.setHero(true);
    // a cut on the surprise, then a slow push in
    this.stage.director.cut(solo && !this.o.still ? { ...shot, d: 6.2 } : shot);
    this.stage.director.inset(0, 0.4, true);
    if (solo && !this.o.still) this.stage.director.chase(shot, 0.9);
    this.fx.confetti(at.x, y + 1.3, at.z - 0.3, y, solo ? 90 : 140);
    this.emit("reveal", new THREE.Vector3(at.x, y + 1, at.z), 1);
  }
  /** the side from which nothing and nobody stands in front of a person */
  private clearSide(p: P2, others: readonly P2[]): number {
    let best = 0;
    let bc = Infinity;
    for (const az of [0, 12, -12, 24, -24, 36, -36, 48, -48]) {
      let c = Math.abs(az) * 0.012;
      for (let t = 0.3; t < 2.4; t += 0.1) {
        const q = { x: p.x + Math.sin(az / DEG) * t, z: p.z + Math.cos(az / DEG) * t };
        if (clearance(this.map.data, q.x, q.z) < 0.12) c += 1.1 * (2.5 - t);
        for (const o of others) if (Math.hypot(o.x - q.x, o.z - q.z) < 0.5) c += 0.35 * (2.5 - t);
      }
      if (c < bc) (bc = c), (best = az);
    }
    return best;
  }
  /** during a close-up the shadows between the lens and the subject duck away, and come back after it */
  private stepAside(dt: number) {
    const to = this.leg ? this.slots[this.leg.slot]! : this.hero ? this.last : null;
    const cam = this.stage.camera.position;
    const L = to ? Math.hypot(cam.x - to.x, cam.z - to.z) || 1 : 1;
    this.shadows.forEach((q, i) => {
      if (!q.root.visible) return;
      let away = false;
      if (to && i !== this.leg?.slot) {
        const ux = (cam.x - to.x) / L, uz = (cam.z - to.z) / L;
        const t = (q.x - to.x) * ux + (q.z - to.z) * uz;
        const across = Math.abs((q.x - to.x) * uz - (q.z - to.z) * ux);
        away = t > 0.15 && t < L + 1 && across < 0.75 + 0.5 * Math.max(0, L - t);
      }
      const k = q.root.scale.x + ((away ? 0.02 : 1) - q.root.scale.x) * (1 - Math.exp(-9 * dt));
      q.root.scale.setScalar(k);
    });
  }
  private last: P2 | null = null;
  private pose(a: Actor) {
    const p = a.av.personality;
    a.av.setExpr("dizzy"); // caught: spiral eyes until the next round
    a.av.play(p === "shy" || p === "sleepy" ? "Pose_Shy" : p === "confident" || p === "cool" ? "Pose_Proud" : p === "sweet" ? "Pose_Heart" : "Pose_Silly", { hold: true });
  }
  private setHero(on: boolean) {
    // the band with the name covers the lower part of the picture
    this.stage.director.inset(0, on ? 0.4 : 0, on && this.o.still);
    if (on === this.hero) return;
    this.hero = on;
    this.o.onHero(on);
  }

  // ---------- manual seeker ----------
  private enterManual(v: PickerHostView, from: string) {
    const m = v.manual!;
    const d = this.stage.director;
    if (!this.shadows.length) {
      const spots = this.map.data.spots;
      // the end of hiding: everybody turns into the same shadow, scatters and is gone behind a dark moment
      const veil = from === "hiding" && !this.o.still ? 0.55 : 0;
      if (veil) {
        this.emit("scatter", this.seeker.root.position, 1);
        this.o.dark(true);
        for (const a of this.actors.values()) {
          this.tags.show(a.id, false);
          a.st = "run";
          a.av.lookAt(null);
          a.av.setExpr("surprised");
          this.tween(0.25, (k) => (a.av.shade = k));
          this.runTo(a, pick(this.slots), () => {});
        }
        this.after(veil, () => {
          for (const a of this.actors.values()) this.vanish(a);
          this.o.dark(false);
        });
      } else for (const a of this.actors.values()) this.vanish(a);
      this.seeker.rest(0.3);
      const b = this.map.data.base;
      this.seeker.place(b.x, b.z, from === "" ? 0 : b.face);
      this.seeker.face3(0.2);
      this.seeker.setExpr("smile");
      for (let i = 0; i < m.count; i++) {
        const s = this.f.spawn("00000000", "", { kind: "shadow", id: `shadow${i}` });
        s.onGround = this.map.y;
        s.gaits = { walk: "Walk", run: "Run" };
        const to = this.slots[i]!;
        s.place(to.x, to.z, rand(-0.5, 0.5));
        this.stage.scene.add(s.root);
        this.shadows.push(s);
        if (from === "" || this.o.still) continue;
        // they come out from everywhere: the spot a shadow leaves is drawn here, not known
        const o = spots[(i * 7 + v.round) % v.spots]!;
        s.root.visible = false;
        this.after(veil + 0.25 + (i / m.count) * 1.6, () => {
          s.root.visible = true;
          s.place(o.stand.x, o.stand.z, 0);
          s.root.scale.setScalar(0.05); // grows as it steps out
          s.moveTo(route(this.map.data, o.stand, to), rand(2.4, 3.4), () => s.face3(rand(-0.5, 0.5)));
        });
      }
      if (from === "" || this.o.still) d.cut(this.wide());
      else d.chase(this.wide(), 1.2);
    }
    m.gone.forEach((g) => this.shadows[g] && (this.shadows[g]!.root.visible = false));
    if (v.phase === "seeking" && m.cur !== null) {
      const to = this.slots[m.cur]!;
      this.leg = { leg: manualLeg(this.map.data, m.from, m.cur), slot: m.cur, done: false, az: this.clearSide(to, [slotStand(this.map.data, m.cur)]) };
      this.seeker.rest(0.2);
      this.seeker.resync(0);
      this.seeker.setExpr("determined");
      this.ring.visible = false;
      this.hover = -1;
      this.emit("whoosh", this.seeker.root.position, 0.4);
      return;
    }
    if (v.phase !== "caught" && v.phase !== "ended") return;
    // everybody revealed so far; only the last one gets the moment
    (v.caught ?? []).forEach((c, i, all) => {
      const slot = m.gone[i];
      const a = this.actors.get(c.id);
      if (slot === undefined || !a || a.st === "found") return;
      const p = this.slots[slot]!;
      a.st = "found";
      a.lift = 0;
      a.av.root.visible = true;
      a.av.shade = 0;
      const stand = slotStand(this.map.data, slot);
      const az = this.clearSide(p, [stand, ...this.shadows.filter((q, k) => k !== slot && q.root.visible), ...[...this.actors.values()].filter((b) => b.st === "found" && b !== a).map((b) => b.av)]);
      a.av.place(p.x, p.z, az / DEG);
      this.tags.show(a.id, i < all.length - 1);
      if (i < all.length - 1) return a.av.setExpr("dizzy"), a.av.play("Pose_Shy", { hold: true });
      this.last = p;
      a.av.setExpr("surprised", 1.3);
      a.av.play("Startled", { fade: 0, then: () => a.st === "found" && this.pose(a) });
      const y = this.map.y(p.x, p.z);
      this.sack.off();
      this.leg = null;
      if (from === "") this.seeker.place(stand.x, stand.z, Math.atan2(p.x - stand.x, p.z - stand.z));
      this.seeker.setExpr("laugh");
      this.seeker.lookAt(null);
      this.seeker.face3((az + (p.x > stand.x ? 35 : -35)) / DEG);
      this.seeker.play("Cheer");
      this.fx.confetti(p.x, y + 1.3, p.z, y, 90);
      this.emit("reveal", a.av.root.position, 1);
      const shot: Shot = { at: new THREE.Vector3((p.x * 3 + stand.x) / 4, y + 0.7, p.z), az, el: 24, d: 5.1, fov: 30 };
      this.setHero(true);
      if (this.o.still) d.cut(shot);
      else d.chase(shot, 0.5);
      this.heroUntil = this.t + 4.2;
    });
  }
  private manual() {
    const v = this.v!;
    const L = this.leg;
    if (L) {
      const t = (this.o.now() - v.seekAt) / 1000;
      const p = sampleLeg(L.leg, Math.min(Math.max(0, this.o.still ? L.leg.dur : t), L.leg.dur));
      const s = this.slots[L.slot]!;
      const y = this.map.y(s.x, s.z);
      if (this.o.still) this.seeker.place(p.x, p.z, p.h);
      else this.seeker.drive({ ...p, dist: p.s, v: t >= L.leg.dur ? 0 : p.v });
      this.seeker.lookAt({ x: s.x, y: y + 0.7, z: s.z });
      const shot: Shot = { at: new THREE.Vector3((s.x + p.x) / 2, y + 0.7, (s.z + p.z) / 2), az: L.az, el: 26, d: Math.max(4.3, Math.min(8, 3.7 + Math.hypot(s.x - p.x, s.z - p.z))), fov: 30 };
      if (!this.o.still) this.stage.director.chase(shot, 0.9);
      if (t >= L.leg.dur && !L.done) {
        L.done = true;
        if (this.o.still) this.stage.director.cut(shot);
        const sh = this.shadows[L.slot]!;
        this.seeker.stop();
        this.seeker.face3(Math.atan2(s.x - p.x, s.z - p.z));
        this.seeker.play("Haul", { fade: 0.12 });
        sh.play("Startled", { fade: 0.08 });
        this.stage.director.kick(0.8);
        this.after(0.16, () => {
          sh.root.visible = false;
          this.sack.cover(s.x, y, s.z);
          this.fx.dust(s.x, y, s.z, 8, 0.1);
          this.emit("sack", sh.root.position, 1);
        });
      }
    } else if (this.hero && this.t > this.heroUntil && v.phase === "caught" && v.manual!.gone.length < v.manual!.count) {
      this.setHero(false);
      const last = v.caught?.[v.caught.length - 1];
      if (last) this.tags.show(last.id, true);
      if (this.o.still) this.stage.director.cut(this.wide());
      else this.stage.director.chase(this.wide(), 1.1);
    }
  }
  get canPick(): boolean {
    const m = this.v?.manual;
    return !!m && !this.leg && !this.hero && (this.v!.phase === "caught" || (this.v!.phase === "seeking" && m.cur === null));
  }
  /** the shadow nearest to a point on screen (CSS pixels inside the stage) */
  slotAt(x: number, y: number): number | null {
    if (!this.canPick) return null;
    const { w, h } = this.stage.size;
    const p = new THREE.Vector3();
    let best: number | null = null;
    let bd = Math.max(46, w * 0.04);
    this.shadows.forEach((s, i) => {
      if (!s.root.visible) return;
      p.copy(s.root.position).setY(s.root.position.y + 0.55).project(this.stage.camera);
      const d = Math.hypot((p.x * 0.5 + 0.5) * w - x, ((0.5 - p.y * 0.5) * h - y) * 0.75);
      if (d < bd) (bd = d), (best = i);
    });
    return best;
  }
  point(slot: number | null) {
    const i = slot ?? -1;
    if (i === this.hover) return;
    this.hover = i;
    const s = this.shadows[i];
    this.ring.visible = !!s;
    if (s) this.ring.position.set(s.x, s.root.position.y + 0.05, s.z);
  }

  // ---------- camera ----------
  private wide(): Shot {
    const b = this.map.data.bounds;
    return this.stage.director.fit(b.x0 - 0.3, b.x1 + 0.3, b.z0, b.z1 + 0.4, 3.4, 33, 26);
  }
  private shotOf(id: string): { az: number; el: number } {
    const s = this.map.shots.find((q) => q.id === id);
    return { az: Math.max(-42, Math.min(42, (s?.az ?? 0.35) * DEG)), el: (s?.el ?? 0.42) * DEG };
  }
  private huntShot(p: { x: number; z: number; h: number; v: number; step: number; held: number }): Shot {
    const y = this.map.y(p.x, p.z);
    const st = this.plan!.steps[p.step]!;
    const s = this.map.data.spots[st.spot]!;
    if (p.held >= 0 && st.kind !== "listen") {
      const q = this.shotOf(s.id);
      const d = { glance: 6.4, search: 5.4, fake: 4.7, catch: 4.4, listen: 6 }[st.kind];
      return { at: new THREE.Vector3((p.x + s.out.x + s.x) / 3, y + 0.62, (p.z + s.out.z + s.z) / 3), az: q.az, el: q.el, d, fov: 30 };
    }
    if (p.held >= 0) return { at: new THREE.Vector3(p.x, y + 0.75, p.z), az: 0, el: 20, d: 4.4, fov: 30 };
    // walking: a little ahead of it, high enough to see where it might go; the angle swings slowly from stop to stop
    const near = Math.max(0, 1 - Math.hypot(p.x - s.stand.x, p.z - s.stand.z) / 2.4);
    const q = this.shotOf(s.id);
    return {
      at: new THREE.Vector3(p.x + Math.sin(p.h) * p.v * 0.32, y + 0.6, p.z + Math.cos(p.h) * p.v * 0.22),
      az: q.az * near + Math.sin(p.step * 1.9) * 12 * (1 - near),
      el: 30 - 6 * near,
      d: 8.2 - 2 * near,
      fov: 30,
    };
  }

  // ---------- frame ----------
  private tween(d: number, f: (k: number) => void) {
    this.tweens.push({ t: 0, d, f });
  }
  private after(d: number, f: () => void) {
    this.tween(d, (k) => k === 1 && f());
  }
  private emit(name: WorldEventName, p: THREE.Vector3, power: number, what?: string) {
    const c = this.stage.camera;
    const q = p.clone().project(c);
    emitWorld({ name, x: p.x, y: p.y, z: p.z, pan: Math.max(-1, Math.min(1, q.x)), far: c.position.distanceTo(p), power, what });
  }

  private update(dt: number) {
    const v = this.v;
    if (!v || !this.map) return;
    this.t += dt;
    for (let i = 0; i < this.tweens.length; i++) {
      const w = this.tweens[i]!;
      w.t += dt;
      const k = Math.min(1, w.t / w.d);
      w.f(k);
      if (k === 1) this.tweens.splice(i--, 1);
    }
    for (const f of this.falls) if (f(dt)) this.falls.delete(f);
    if (this.plan) this.hunt();
    else if (v.manual) this.manual();

    const step = this.o.frozen ? 0 : dt;
    if (this.shadows.length) this.stepAside(dt);
    this.discs.begin();
    const disc = (av: Avatar, lift = 0) => {
      const p = av.root.position;
      this.discs.put(p.x, this.map.y(p.x, p.z), p.z, 0.66 * av.root.scale.x, lift);
    };
    for (const a of this.actors.values()) {
      if (v.hides && a.want !== a.spot && a.st !== "drop" && this.t >= a.runAt) {
        if (a.want === null) this.comeOut(a);
        else this.hideAt(a, a.want);
      }
      if (!a.av.root.visible) continue;
      if ((v.phase === "lobby" || v.phase === "hiding") && this.t > a.next && !this.o.still) this.loiter(a);
      a.av.update(step);
      const p = a.av.root.position;
      if (a.lift > 0) p.y = this.map.y(p.x, p.z) + a.lift;
      disc(a.av, a.lift);
      this.tags.at(a.id, p.x, p.y + 1.3, p.z);
    }
    for (const s of this.shadows) if (s.root.visible && s.root.scale.x > 0.06) (s.update(step), disc(s));
    for (const s of this.pulled.values()) if (s.root.visible) (s.update(step), disc(s, s.root.position.y - this.map.y(s.x, s.z)));
    this.seeker.update(step);
    disc(this.seeker);
    this.hen.update(dt);
    if (this.hen.on) this.discs.put(this.hen.pos.x, this.map.y(this.hen.pos.x, this.hen.pos.z), this.hen.pos.z, 0.4);
    this.sack.update(dt);
    this.discs.end();
    this.map.update(dt);
    this.fx.update(dt);
    const { w, h } = this.stage.size;
    this.tags.update(dt, this.stage.camera, w, h, v.phase === "lobby" ? this.o.panel() * w : 0);
  }

  /** the lobby frame changed size */
  reframe() {
    this.tags.remeasure();
    if (!this.v) return;
    const wide = this.v.phase === "lobby" || this.v.phase === "hiding" || this.canPick;
    this.stage.director.inset(this.v.phase === "lobby" ? this.o.panel() : 0, this.hero ? 0.4 : 0, true);
    if (wide) this.stage.director.cut(this.wide());
  }
  /** numbers for tests and tools */
  probe() {
    const p = this.seeker.root.position;
    const foot = (n: string) => this.seeker.bone(n).getWorldPosition(new THREE.Vector3());
    return { t: this.t, x: p.x, y: p.y, z: p.z, h: this.seeker.h, v: this.seeker.v, step: this.step, ground: this.map.y(p.x, p.z), l: foot("toes.l").toArray(), r: foot("toes.r").toArray(), ...this.stage.counters() };
  }

  dispose() {
    this.gone = true;
    this.tags.clear();
    for (const a of this.actors.values()) a.av.dispose();
    for (const s of [...this.shadows, ...this.pulled.values(), this.seeker]) s.dispose();
    this.f.release();
    this.stage.dispose();
  }
}
