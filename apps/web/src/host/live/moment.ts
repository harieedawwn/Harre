/**
 * Rare moments between a question and the board: seven small ideas of three seconds, acted in Blender (tools/3d/cine/moments.py), each with its
 * own way of looking. The light comes up on them as they begin. The words are in host/rare/Rare.tsx.
 */
import * as THREE from "three";
import { Figure } from "../../three/cine/figure";
import { Clock, Take } from "../../three/cine/take";
import { ContactShadows } from "../../three/fx";
import type { Pace } from "../../three/pace";
import { hatTop } from "./overhead";
import type { Ctx, Scene } from "./scenes";

export type RareKind = "solo" | "streak" | "jump" | "lastUp" | "close" | "noneRight" | "allRight";
export interface MomentState { id: RareKind; who: readonly { id: string; code: string; name: string }[] }
/** Front row first and from the middle outwards; every second row stands in the gaps. */
function places(n: number, rows: number, dx: number): { x: number; z: number }[] {
  let c = 1;
  while (rows * c - Math.floor(rows / 2) < n) c++;
  const out: { x: number; z: number }[] = [];
  for (let r = 0; r < rows; r++) {
    const m = Math.min(c - (r % 2), n - out.length);
    // the last row may be short: it stays on the grid of its row, so nobody ends up behind a head
    const line = Array.from({ length: c - (r % 2) }, (_, i) => (i - (c - (r % 2) - 1) / 2) * dx).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b).slice(0, m);
    out.push(...line.map((x) => ({ x, z: -r * 1.55 })));
  }
  return out;
}
/** how far somebody reaches behind their back while they measure, metres by height (4 cm each): hair, hat and what they carry. Arms and legs do not count. */
function behind(f: Figure, take: Take, mirror: boolean, h: number, at: number): number[] {
  const { mesh } = f.av, g = mesh.geometry, p = g.getAttribute("position"), si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), { bones, boneInverses } = mesh.skeleton;
  // of every bone only the outermost point per direction and height: a few hundred instead of thousands
  const far = new Map<number, [number, THREE.Vector3, number]>(), v = new THREE.Vector3(), m = new THREE.Matrix4(), out: number[] = [];
  for (let i = 0; i < p.count; i++) {
    let k = 0;
    for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j;
    const b = si.getComponent(i, k);
    if (!/^(head|chest|spine|hips)$/.test(bones[b]!.name)) continue;
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), key = (b * 64 + Math.round(p.getY(i) * 20)) * 32 + Math.round((Math.atan2(x, z) / Math.PI + 1) * 15), o = far.get(key);
    if (!o || o[0] < r) far.set(key, [r, new THREE.Vector3().fromBufferAttribute(p, i), b]);
  }
  f.perform(take, "close", { mirror });
  f.place(0, 0, h);
  const side = Math.sign(h);
  for (let t = 0; t <= 3; t += 0.2) {
    f.seek(t - at);
    for (const [, q, b] of far.values()) {
      v.copy(q).applyMatrix4(mesh.bindMatrix).applyMatrix4(m.multiplyMatrices(bones[b]!.matrixWorld, boneInverses[b]!));
      const y = Math.max(0, Math.round(v.y / 0.04));
      // a triangle reaches into the heights next to its corners
      for (const n of [y - 1, y, y + 1]) if (n >= 0) out[n] = Math.max(out[n] ?? 0, -side * v.x);
    }
  }
  return Array.from(out, (x) => x ?? 0);
}
interface One { fig: Figure; act: string; mirror?: boolean; at: number; x: number; z: number; h: number }

const FOV = 22, SIDE = Math.PI / 2;
/** seconds until the class photo is taken; the wave has gone through the class by then */
export const SHUTTER = 2.25;

export class MomentScene implements Scene<MomentState> {
  private ones: One[] = [];
  private discs = new ContactShadows(120);
  private clock = new Clock();
  private t = 0;
  private s: MomentState | null = null;
  private take: Take | null = null;
  private shutter = false;
  private v = new THREE.Vector3();

  constructor(private c: Ctx) {
    c.stage.scene.add(this.discs.mesh);
    c.stage.director.drift = 0;
  }
  async ahead(_: MomentState, pace: Pace) {
    this.take = await Take.load("moments");
    await pace.breathe(true);
  }

  set(s: MomentState) {
    if (this.s) return;
    this.s = s;
    const { f, stage } = this.c, crowd = s.who.length > 6;
    s.who.forEach((p, i) => {
      const av = f.spawn(p.code, p.name, { id: p.id }), o: One = { fig: new Figure(av, { plain: crowd }), act: "ola", at: 0, x: 0, z: 0, h: 0 };
      stage.scene.add(av.root);
      switch (s.id) {
        case "solo": case "streak": case "jump": case "lastUp": o.act = s.id; o.h = s.id === "streak" ? 0.16 : 0; break;
        // back to back, both turned a little to the class so that it sees the faces; brims need more room
        case "close": Object.assign(o, { act: "close", mirror: !i, h: (i ? 1 : -1) * (SIDE - 0.55), at: i * 0.06 }); break;
        case "noneRight": { const w = (i - (s.who.length - 1) / 2) * 0.66; Object.assign(o, { act: i % 2 ? "none.b" : "none.a", x: w, z: -Math.abs(w) * 0.42, h: -w * 0.3, at: -0.1 + ((i * 3) % 5) * 0.07 }); break; }
      }
      this.ones.push(o);
    });
    if (s.id === "close") {
      const back = this.ones.map((o) => behind(o.fig, this.take!, !!o.mirror, o.h, o.at)), n = Math.max(...back.map((b) => b.length));
      let gap = 0.2;
      for (let y = 0; y < n; y++) gap = Math.max(gap, (back[0]?.[y] ?? 0) + (back[1]?.[y] ?? 0) + 0.02);
      this.ones.forEach((o, i) => (o.x = ((i ? 1 : -1) * gap) / 2));
    }
    this.layout();
    // the wave runs from the left to the right
    if (s.id === "allRight") {
      const w = Math.max(0.1, ...this.ones.map((o) => Math.abs(o.x)));
      for (const o of this.ones) o.at = 0.05 + (o.x / w + 1) * 0.42 - 0.3;
    }
    for (const o of this.ones) {
      o.fig.perform(this.take!, o.act, { mirror: o.mirror });
      o.fig.place(o.x, o.z, o.h);
      o.fig.seek(this.c.still ? 2.9 : -o.at);
    }
    stage.mood(this.c.still ? 1 : 0.1);
  }

  layout() {
    const d = this.c.stage.director, { still, k } = this.c, at = (x: number, y: number, z: number) => this.c.vec(x, y, z);
    /** distance at which so many metres fill the height of the frame */
    const far = (m: number, fov = FOV) => m / 2 / Math.tan((fov * Math.PI) / 360);
    const r = this.c.region(), wide = r.w / r.h, hat = Math.max(1.2, ...this.ones.slice(0, 6).map((o) => hatTop(o.fig.av) + 0.68));
    const push = (from: [number, number, number, number], to: [number, number, number, number], fov = FOV) => {
      const shot = ([y, az, el, m]: [number, number, number, number]) => ({ at: at(0, y, 0), az, el, d: far(m, fov), fov });
      if (still || this.t > 0) return d.cut(shot(to));
      d.cut(shot(from));
      d.move(shot(to), 2.8 * k, (t) => t * t * (3 - 2 * t));
    };
    switch (this.s!.id) {
      // from far off, alone in all that room, to close by
      case "solo": return push([0.62, 0, 14, Math.max(2.5, 1.5 / wide)], [hat / 2 + 0.12, -6, 3, Math.max(hat * 0.86, 1.25 / wide)]);
      // looked up at, going round a little with each stroke
      case "streak": return push([0.62, 26, 2, Math.max(1.6, 1.4 / wide)], [hat / 2 + 0.06, -10, -4, Math.max(hat * 1.02, 1.3 / wide)]);
      case "jump": return push([0.72, 14, 24, Math.max(1.95, 1.5 / wide)], [hat / 2, 4, 5, Math.max(hat * 1.12, 1.35 / wide)]);
      // the lower edge of the picture is the edge they come over
      case "lastUp": { const m = Math.max(hat * 1.1, 1.3 / wide); return push([m / 2 - 0.02, 7, 0, m], [m / 2 - 0.03, -3, 0, m * 1.03]); }
      case "close": { const m = Math.max(hat * 0.98, (1.33 + 2 * Math.abs(this.ones[0]!.x)) / wide); return push([hat / 2 - 0.02, 9, 2, m * 1.06], [hat / 2, 0, 5, m]); }
      case "noneRight": { const m = Math.max(hat * 1.08, 3.7 / wide); return push([0.6, -7, 38, m * 1.12], [0.62, 0, 24, m], 12); }
      case "allRight": {
        const n = this.ones.length;
        let best: { spots: { x: number; z: number }[]; shot: ReturnType<typeof d.fit> } | null = null;
        for (let rows = 1; rows <= 5 && rows <= n; rows++) {
          const spots = places(n, rows, 0.7), x = Math.max(...spots.map((p) => Math.abs(p.x))) + 0.45;
          const shot = d.fit(-x, x, spots[spots.length - 1]!.z, 0, 1.5, rows > 1 ? 26 : 8, FOV, 1.02);
          if (!best || shot.d < best.shot.d) best = { spots, shot };
        }
        this.ones.forEach((o, i) => { o.x = best!.spots[i]!.x; o.z = best!.spots[i]!.z; o.fig.place(o.x, o.z, 0); });
        if (still || this.t > 0) return d.cut(best!.shot);
        d.cut({ ...best!.shot, d: best!.shot.d * 1.05 });
        return d.move(best!.shot, SHUTTER * k, (t) => t * t * (3 - 2 * t));
      }
    }
  }

  update(dt: number) {
    const { still, say, fx, calm, k, stage } = this.c, s = this.s!, was = this.t;
    if (was === 0 && dt > 0) {
      if (s.id === "noneRight") say("moment.none", null, { delay: 0.25 });
      if (s.id === "solo" || s.id === "streak") say("board.lead", null, { delay: s.id === "solo" ? 1.5 : 1.9 });
    }
    this.t += still ? dt : this.clock.step(dt) / k;
    const t = this.t;
    if (!still) {
      stage.mood(Math.min(1, 0.1 + 0.9 * Math.min(1, t / 0.75) ** 2));
      // the photo holds the class where it is
      const now = s.id === "allRight" ? Math.min(t, SHUTTER) : t;
      for (const o of this.ones) o.fig.seek(now - o.at);
      if (s.id === "allRight" && !this.shutter && t > SHUTTER) (this.shutter = true), say("ui.press");
      const hit = this.ones[0]?.fig.act?.marks.hit;
      if (hit && was < hit && t >= hit) {
        say("lobby.land", this.v.set(0, 0, 0));
        say("board.lead", null, { delay: 0.12 });
        if (!calm) fx.confetti(0, 1.7, -0.3, 0, 90);
      }
    }
    this.discs.begin();
    for (const o of this.ones) {
      const p = o.fig.av.bone("hips").getWorldPosition(this.v), up = Math.max(0, p.y - 0.24);
      if (p.y > 0.05) this.discs.put(p.x, 0, p.z, 0.85, up);
    }
    this.discs.end();
  }
  people = () => this.ones.map((o) => o.fig.av);
  /** for smooth.mjs */
  hero = () => (this.s?.id === "allRight" && this.t > SHUTTER ? null : (this.ones[0]?.fig.av ?? null));
  get fast() { const o = this.ones[0]; return !!o?.fig.act?.fast?.some(([a, b]) => this.t - o.at >= a && this.t - o.at <= b); }
  dispose() {
    for (const o of this.ones) o.fig.dispose(), o.fig.av.dispose();
  }
}
