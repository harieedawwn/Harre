/** The lobby: everyone who has joined stands on the quiz's ground and new people drop in from above. */
import { Avatar } from "../../three/avatars";
import { ContactShadows } from "../../three/fx";
import { Loiter, MOOD } from "../../three/habits";
import { shortNames } from "../../three/tags";
import type { Ctx, Scene } from "./scenes";

export interface CrowdState { players: readonly { id: string; name: string; avatar: string; connected: boolean }[] }

/** metres between neighbours, between rows, and the height a person with a hat needs */
const DX = 0.84, DZ = 2, TALL = 1.5, SIDE = 0.45;
const FOV = 16;
interface Place { x: number; z: number }
interface One { av: Avatar; loiter: Loiter; at: Place; lift: number; v: number; wait: number }

/** Front row first and from the middle outwards; every second row stands in the gaps. */
export function places(n: number, rows: number, dx: number): Place[] {
  let c = 1;
  while (rows * c - Math.floor(rows / 2) < n) c++;
  const out: Place[] = [];
  for (let r = 0; r < rows; r++) {
    const m = Math.min(c - (r % 2), n - out.length);
    // the last row may be short: it stays on the grid of its row, so nobody ends up behind a head
    const line = Array.from({ length: c - (r % 2) }, (_, i) => (i - (c - (r % 2) - 1) / 2) * dx).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b).slice(0, m);
    out.push(...line.map((x) => ({ x, z: -r * DZ })));
  }
  return out;
}
const STEPS = [16, 20, 24, 28, 32, 36, 40, 45, 50, 60, 72, 90, 110];
/** a new arrangement only every few people once the class gets big */
export const roomFor = (n: number) => (n <= 12 ? Math.max(1, n) : STEPS.find((x) => x >= n) ?? n);

export class Crowd implements Scene<CrowdState> {
  private ones = new Map<string, One>();
  private discs = new ContactShadows(120);
  private spots: Place[] = [];
  private sig = "";
  private first = true;
  /** px between neighbours in the front row, and how that shrinks with depth */
  private pitch = { px: 100, d: 20 };

  constructor(private c: Ctx) {
    c.stage.scene.add(this.discs.mesh);
    if (c.still || c.calm) c.stage.director.drift = 0;
  }

  set(s: CrowdState) {
    const { f, stage, tags, css, still } = this.c;
    const list = s.players;
    const names = shortNames(list);
    for (const [id, o] of this.ones)
      if (!list.some((p) => p.id === id)) {
        o.av.dispose();
        tags.remove(id);
        this.ones.delete(id);
      }
    const fresh: One[] = [];
    for (const p of list) {
      let o = this.ones.get(p.id);
      if (o && o.av.code !== p.avatar) {
        // changed clothes: the same person on the same spot, with a little hop
        const av = f.spawn(p.avatar, p.name, { id: p.id });
        av.place(o.av.x, o.av.z, 0);
        o.av.dispose();
        stage.scene.add(av.root);
        o.av = av;
        o.loiter = new Loiter(av);
        if (!still) av.play("Hop");
      }
      if (!o) {
        const av = f.spawn(p.avatar, p.name, { id: p.id });
        stage.scene.add(av.root);
        o = { av, loiter: new Loiter(av), at: { x: NaN, z: 0 }, lift: 0, v: 0, wait: 0 };
        this.ones.set(p.id, o);
        fresh.push(o);
      }
      o.av.shade = p.connected ? 0 : 0.55;
      const el = tags.add(p.id, names.get(p.id)!, css.tag!);
      el.toggleAttribute("data-off", !p.connected);
      el.toggleAttribute("data-few", list.length <= 8);
      el.toggleAttribute("data-many", list.length > 28);
    }
    this.layout();
    // people already here when the screen opens just stand there; a whole class at once does too
    if (!this.first && !still && fresh.length <= 12)
      fresh.forEach((o, i) => {
        o.lift = 5;
        o.v = 0;
        o.wait = i * 0.13;
        o.av.play("Jump_Air", { fade: 0 });
        o.av.setExpr("surprised", 1);
        o.loiter.hush(3);
      });
    this.first = false;
  }

  /** the arrangement in which people and names come out biggest */
  layout() {
    const n = roomFor(this.ones.size);
    const r = this.c.region();
    const sig = `${n}:${Math.round(r.w)}:${Math.round(r.h)}`;
    if (sig !== this.sig) {
      this.sig = sig;
      const d = this.c.stage.director;
      const need = this.c.u * 118;
      let best = { score: 0, rows: 1, dx: DX };
      let shot = d.fit(-1, 1, 0, 0, TALL, 6, FOV);
      for (let rows = 1; rows <= 6 && rows <= n; rows++) {
        const el = rows === 1 ? 6 : 24;
        for (const dx of [DX, 1, 1.2, 1.4]) {
          const at = places(n, rows, dx);
          const x = Math.max(...at.map((p) => Math.abs(p.x))) + SIDE;
          const q = d.fit(-x, x, at[at.length - 1]!.z, 0, TALL, el, FOV, 1.02);
          const m = r.h / (2 * q.d * Math.tan((FOV * Math.PI) / 360)); // px per metre
          const score = m * Math.min(1, (m * dx) / need) * (1 + 0.04 * dx);
          if (score > best.score) (best = { score, rows, dx }), (shot = q), (this.pitch = { px: m * dx, d: q.d });
        }
      }
      this.spots = places(n, best.rows, best.dx);
      if (this.first || this.c.still) d.cut(shot);
      else {
        d.move(shot, 0.9 * this.c.k);
        this.c.stage.govern();
      }
      for (const o of this.ones.values()) o.at = { x: NaN, z: o.at.z };
    }
    this.seat();
    this.names();
  }

  /** a name no wider than its place: long ones get a smaller print before they would push others away */
  private names() {
    for (const [id, o] of this.ones) {
      const el = this.c.tags.get(id)!;
      el.style.fontSize = "";
      const room = (this.pitch.px * this.pitch.d) / (this.pitch.d - o.at.z * 0.91) - 4;
      const w = el.offsetWidth;
      if (w > room) el.style.fontSize = `${Math.max(12, 16 * this.c.u, (parseFloat(getComputedStyle(el).fontSize) * room) / w).toFixed(1)}px`;
    }
    this.c.tags.remeasure();
  }

  /** everybody takes the nearest free place; whoever already has one keeps it */
  private seat() {
    const taken = new Set(this.spots.filter((p) => [...this.ones.values()].some((o) => o.at.x === p.x && o.at.z === p.z)));
    const free = () => this.spots.slice(0, Math.max(this.ones.size, taken.size + 1)).filter((p) => !taken.has(p));
    const old = [...this.ones.values()].filter((o) => Number.isNaN(o.at.x));
    for (const o of old) {
      const here = o.av.root.userData.in as boolean | undefined;
      const list = free();
      const to = here ? list.reduce((a, b) => (Math.hypot(b.x - o.av.x, b.z - o.av.z) < Math.hypot(a.x - o.av.x, a.z - o.av.z) ? b : a)) : list[0]!;
      taken.add(to);
      o.at = to;
      const far = Math.hypot(to.x - o.av.x, to.z - o.av.z);
      if (!here || this.c.still || o.lift > 0) o.av.place(to.x, to.z, 0);
      else if (far > 0.04) {
        const k = Math.ceil(far / 0.05);
        o.loiter.hush(4);
        o.av.rest();
        o.av.moveTo(Array.from({ length: k + 1 }, (_, i) => ({ x: o.av.x + ((to.x - o.av.x) * i) / k, z: o.av.z + ((to.z - o.av.z) * i) / k })), far > 2 ? 2.6 : 1.3, () => o.av.face3(0));
      }
      o.av.root.userData.in = true;
    }
  }

  update(dt: number) {
    const { tags, fx, still } = this.c;
    this.discs.begin();
    for (const [id, o] of this.ones) {
      const a = o.av;
      if (o.lift > 0 && (o.wait -= dt) <= 0) {
        o.v += 15 * dt;
        o.lift -= o.v * dt;
        if (o.lift <= 0) {
          o.lift = 0;
          fx.dust(a.x, 0, a.z, 8, 0.09, 0xffffff);
          this.c.say("lobby.land", a.root.position);
          a.rest(0.05);
          a.play("Jump_Land", { fade: 0.05, then: () => a.play("Wave") });
          a.setExpr(MOOD[a.personality]);
        }
      }
      if (!still) o.loiter.update(dt);
      a.update(still ? 0 : dt);
      a.root.position.y = o.lift;
      this.discs.put(a.x, 0, a.z, 0.8, o.lift);
      const back = a.z < -0.6;
      tags.at(id, a.x, o.lift + (back ? 0.36 : -0.24), a.z + 0.1);
      tags.show(id, o.lift < 0.5);
    }
    this.discs.end();
  }
  people = () => [...this.ones.values()].map((o) => o.av);
  dispose() {
    for (const o of this.ones.values()) o.av.dispose();
  }
}
