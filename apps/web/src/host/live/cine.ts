/** A cutscene on a quiz screen: the take from Blender with the pupil who won, its sounds, and one clock for picture and words (host/film/Cine.tsx). */
import * as THREE from "three";
import type { Avatar, Personality } from "../../three/avatars";
import { Player, Theatre } from "../../three/cine/player";
import { Clock, Take } from "../../three/cine/take";
import type { Pace } from "../../three/pace";
import { hue } from "./film/set";
import type { Ctx, Scene } from "./scenes";

export interface CineState {
  id: "winner";
  who: { id: string; code: string; name: string };
  /** another nature than the pupil's own (/cine.html) */
  as?: Personality;
  /** the hand on the machine (/cine.html): speed, and a second to jump to */
  hand?: { rate: number; to: number | null };
  /** every frame, with the second just shown and the set-up it belongs to */
  onTime?: (t: number, shot: string) => void;
  onEnd?: () => void;
}
interface Sound { t: number; go: () => void }

export class Cine implements Scene<CineState> {
  /** the camera is the take's own */
  readonly camera = true;
  t = 0;
  done = false;
  player: Player | null = null;
  private s: CineState | null = null;
  private av: Avatar | null = null;
  private take: Take | null = null;
  private clock = new Clock();
  private sounds: Sound[] = [];
  private next = 0;

  constructor(private c: Ctx) {
    const { scene } = c.stage;
    // the toy town's lamps stay outside
    for (const o of [...scene.children]) if ((o as THREE.Light).isLight || o === c.stage.sun.target) o.removeFromParent();
    scene.background = new THREE.Color(hue(c, "--g0")).multiplyScalar(0.16);
  }
  get shot() { return this.player?.shot ?? ""; }
  get secs() { return this.take?.secs ?? 0; }

  async ahead(s: CineState, pace: Pace) {
    const { f, stage, calm, weak } = this.c;
    this.s = s;
    this.take = await Take.load(s.id);
    await pace.breathe(true);
    const c = (n: string) => new THREE.Color(hue(this.c, n));
    const set = new Theatre({ dark: c("--g0"), mid: c("--g3"), light: c("--g5") }, weak, calm);
    stage.scene.add(set.group);
    await pace.breathe(true);
    const av = (this.av = f.spawn(s.who.code, s.who.name, { id: s.who.id }));
    stage.scene.add(av.root);
    this.player = new Player(stage, this.take, av, s.as ?? av.personality, f.wardrobe.atlas, f.wardrobe.colours(s.who.code), set, !weak);
    await pace.breathe(true);
    this.plan();
    // everything that will be seen is drawn once now: every lamp, every set-up, every face
    this.player.seek(this.player.act.joy + 1);
    await stage.renderer.compileAsync(stage.scene, stage.camera);
    await pace.breathe(true);
    for (const x of this.player.act.shots) {
      this.player.seek((x.from + x.to) / 2);
      stage.render();
      await pace.breathe(true);
    }
    for (const [e, shut] of this.player.faces()) {
      av.wearFace(e, shut);
      stage.render();
      await pace.breathe(true);
    }
    this.player.seek(0);
  }
  /** sounds of the take in their order; steps are heard before anything is seen */
  private plan() {
    const { act, take } = this.player!, { say } = this.c, at = new THREE.Vector3();
    const list: Sound[] = act.steps.map(([t], i) => ({ t: Math.max(0, t - 0.02), go: () => say("end.step", at.set(0, 0.1, 0), { gain: 0.45 + 0.55 * Math.min(1, i / act.steps.length) }) }));
    // the lamp is a soft touch, the name has the chord, the cup's three beats fall on the raised hand
    list.push({ t: take.marks.light!, go: () => say("lobby.land", null, { gain: 0.7 }) }, { t: take.marks.name! - 0.06, go: () => say("end.place1") }, { t: act.joy - 0.36, go: () => say("end.winner") });
    this.sounds = list.sort((a, b) => a.t - b.t);
  }
  set(s: CineState) {
    this.s = s;
  }
  update(dt: number) {
    const s = this.s, p = this.player;
    if (!s || !p) return;
    const h = s.hand;
    if (h && h.to !== null) {
      this.t = Math.min(p.take.secs, Math.max(0, h.to));
      h.to = null;
      this.done = false;
      this.next = this.sounds.findIndex((x) => x.t > this.t);
      if (this.next < 0) this.next = this.sounds.length;
    } else if (!this.done) this.t = Math.min(p.take.secs, this.t + (this.clock.step(dt) * (h?.rate ?? 1)) / this.c.k);
    while (this.next < this.sounds.length && this.sounds[this.next]!.t <= this.t) this.sounds[this.next++]!.go();
    p.seek(this.t);
    s.onTime?.(this.t, p.shot);
    if (this.t >= p.take.secs && !this.done) {
      this.done = true;
      s.onEnd?.();
    }
  }
  layout() {
    this.player?.layout();
  }
  people = () => (this.av ? [this.av] : []);
  roles = () => (this.av ? [{ av: this.av, act: 0 }] : []);
  dispose() {
    this.player?.dispose();
    this.av?.dispose();
  }
}
