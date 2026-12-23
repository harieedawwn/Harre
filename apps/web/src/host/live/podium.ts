/** People on the page's own podium: every figure stands on an element of the page and moves with it. */
import { Avatar } from "../../three/avatars";
import { Loiter, pride } from "../../three/habits";
import type { CueId } from "../../sound";
import type { Ctx, Scene } from "./scenes";

export interface PodiumState { /** after the film: they already stand there */ settled?: boolean; figs: readonly { id: string; code: string; place: 1 | 2 | 3 }[] }

/** metres of a person's box, hat included; the page gives the box in px */
const TALL = 1.62;
const VIEW = 4;
const FOV = 12;
/** seconds after which a place's block has risen (Podiums in Screens.tsx): third, second, first */
const RISEN = { 3: 0.62, 2: 1.37, 1: 2.12 };
interface One { av: Avatar; el: HTMLElement; place: 1 | 2 | 3; lift: number; v: number; at: number; loiter: Loiter; down: boolean; s: number }

export class PodiumPeople implements Scene<PodiumState> {
  private ones: One[] = [];
  private t = 0;
  private key = "";
  constructor(private c: Ctx) {
    c.stage.director.drift = 0;
  }
  set(s: PodiumState) {
    const key = s.figs.map((f) => f.id + f.code).join();
    if (key === this.key) return;
    this.key = key;
    this.dispose();
    this.t = 0;
    const { f, stage, still, k } = this.c;
    stage.director.cut({ at: this.c.vec(0, VIEW / 2, 0), az: 0, el: 0, d: VIEW / 2 / Math.tan((FOV * Math.PI) / 360), fov: FOV });
    const up = still || !!s.settled;
    const seen = new Map<number, number>();
    for (const p of s.figs) {
      const el = document.querySelector<HTMLElement>(`[data-fig="${CSS.escape(p.id)}"]`);
      if (!el) continue;
      const i = seen.get(p.place) ?? 0;
      seen.set(p.place, i + 1);
      const av = f.spawn(p.code, "", { id: p.id });
      stage.scene.add(av.root);
      const o: One = { av, el, place: p.place, lift: up ? 0 : 4, v: 0, at: RISEN[p.place] * k - 0.6 + i * 0.12, loiter: new Loiter(av, [3, 6]), down: up, s: 1 };
      if (up) this.pose(o);
      else av.play("Jump_Air", { fade: 0 });
      this.ones.push(o);
    }
  }
  private pose(o: One) {
    o.av.setExpr(o.place === 1 ? "laugh" : "smile");
    o.loiter.hush(5);
    pride(o.av);
  }
  update(dt: number) {
    this.t += dt;
    const b = this.c.el.getBoundingClientRect();
    const px = b.height / VIEW;
    for (const o of this.ones) {
      const r = o.el.getBoundingClientRect();
      const a = o.av;
      const s = r.height / px / TALL;
      const y = (b.bottom - r.bottom) / px;
      a.root.scale.setScalar(s || 1);
      if (!o.down && this.t > o.at) {
        o.v += 15 * dt;
        o.lift = Math.max(0, o.lift - o.v * dt);
        if (!o.lift) {
          o.down = true;
          const first = this.ones.find((q) => q.place === o.place) === o;
          if (first) this.c.say(`end.place${o.place}` as CueId, a.root.position);
          if (first && o.place === 1) this.c.say("end.winner", null, { delay: 0.2 });
          this.c.fx.dust(a.x, y, 0.3, 8, 0.07, 0xffffff);
          a.rest(0.05);
          a.play("Jump_Land", { fade: 0.05, then: () => (o.place === 1 ? a.play("Cheer", { then: () => this.pose(o) }) : this.pose(o)) });
          a.setExpr("laugh");
          if (o.place === 1 && !this.c.calm) this.c.fx.confetti(a.x, y + 1.9 * s, 0, -1, 110);
        }
      }
      if (o.down && !this.c.still && o.place !== 1) o.loiter.update(dt);
      a.onGround = () => y;
      a.root.position.set((r.left + r.width / 2 - b.left - b.width / 2) / px, y + o.lift, 0);
      a.update(this.c.still ? 0 : dt);
    }
  }
  layout() {}
  people = () => this.ones.map((o) => o.av);
  dispose() {
    for (const o of this.ones) o.av.dispose();
    this.ones = [];
  }
}
