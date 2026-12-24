/** Rare moments between a question and the board: one short picture each, with its own camera. The words are in host/rare/Rare.tsx. */
import * as THREE from "three";
import type { Avatar } from "../../three/avatars";
import { ContactShadows } from "../../three/fx";
import { pride } from "../../three/habits";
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
    out.push(...line.map((x) => ({ x, z: -r * 2 })));
  }
  return out;
}
interface One { av: Avatar; y: number; v: number; at: number; down: boolean; land?: () => void }

const FOV = 22;
/** seconds until the class photo is taken */
export const SHUTTER = 1.15;

export class MomentScene implements Scene<MomentState> {
  private ones: One[] = [];
  private discs = new ContactShadows(120);
  private t = 0;
  private s: MomentState | null = null;
  private beat = 0;
  private look: THREE.Vector3 | null = null;
  private burst = 0;

  constructor(private c: Ctx) {
    c.stage.scene.add(this.discs.mesh);
    c.stage.director.drift = 0;
  }

  set(s: MomentState) {
    if (this.s) return;
    this.s = s;
    const { f, stage } = this.c;
    for (const p of s.who) {
      const av = f.spawn(p.code, p.name, { id: p.id });
      stage.scene.add(av.root);
      this.ones.push({ av, y: 0, v: 0, at: 0, down: true });
    }
    this.stageIt();
    this.layout();
  }

  private stageIt() {
    const { still, k } = this.c;
    const [a, b] = this.ones;
    if (!a) return;
    const fall = (o: One, from: number, at: number, land: () => void) => {
      if (still) return land();
      o.y = from;
      o.at = at * k;
      o.down = false;
      o.land = land;
      o.av.play("Jump_Air", { fade: 0 });
    };
    switch (this.s!.id) {
      case "solo": // walks into the light and strikes a pose
        a.av.place(0, still ? 0 : -1.5, 0);
        a.av.setExpr("smug");
        if (still) pride(a.av);
        else a.av.moveTo(line(-1.5, 0), 2 / k, () => { pride(a.av); a.av.setExpr("laugh"); });
        break;
      case "streak": // cannot be stopped: runs and runs
        a.av.place(0, 0, 0.45);
        a.av.setExpr("determined");
        a.av.play("Run_Fast", { fade: 0, speed: still ? 0 : 0.95 });
        break;
      case "jump":
        a.av.setExpr("cry_happy");
        fall(a, 3.4, 0.1, () => a.av.play("Victory_Jump", { fade: 0.1, speed: still ? 0 : 1 }));
        break;
      case "lastUp":
        a.av.place(0, 0, -0.25);
        a.av.setExpr("cry_happy");
        fall(a, -2.4, 0.05, () => a.av.play("Pose_Hero", { hold: true }));
        a.v = -8.4; // leaps up from below
        break;
      case "close":
        a.av.place(-0.6, 0, 1);
        b?.av.place(0.6, 0, -1);
        for (const o of [a, b]) {
          if (!o) continue;
          o.av.setExpr("determined");
          fall(o, 3, o === a ? 0.05 : 0.22, () => { o.av.play(o === a ? "Pose_Hero" : "Pose_Cool", { hold: true }); o.av.setExpr("smile"); });
        }
        break;
      case "noneRight": // five heads together over the question, nobody is singled out
        this.ones.forEach((o, i, all) => {
          const w = (i - (all.length - 1) / 2) * 0.62;
          o.av.place(w * 1.5, -Math.abs(w) * 0.55, -w * 0.4);
          o.av.setExpr((["surprised", "worried", "neutral"] as const)[i % 3]!);
          o.av.play((["Idle_Look", "Idle_Stretch", "Idle"] as const)[i % 3]!, { fade: 0 });
        });
        break;
      case "allRight":
        this.ones.forEach((o, i) => {
          o.av.setExpr("laugh");
          if (!still) o.av.play((["Cheer", "Hop", "Clap"] as const)[i % 3]!, { fade: 0, speed: 0.9 + (i % 5) * 0.06 });
        });
        if (still) this.photo();
        break;
    }
  }

  layout() {
    const d = this.c.stage.director;
    const { still, k } = this.c;
    const at = (x: number, y: number, z: number) => this.c.vec(x, y, z);
    /** distance at which so many metres fill the height of the frame */
    const far = (m: number, fov = FOV) => m / 2 / Math.tan((fov * Math.PI) / 360);
    const r = this.c.region();
    const push = (from: [number, number, number, number], to: [number, number, number, number], fov = FOV) => {
      const shot = ([y, az, el, m]: [number, number, number, number]) => ({ at: at(0, y, 0), az, el, d: far(m, fov), fov });
      if (still || this.t > 0) return d.cut(shot(to));
      d.cut(shot(from));
      d.move(shot(to), 2.4 * k, (t) => 1 - (1 - t) ** 3);
    };
    this.look = null;
    switch (this.s!.id) {
      case "solo": return push([0.62, -34, 2, 2], [0.72, -12, -5, 1.18]);
      case "streak": return push([0.6, 38, 3, 1.95], [0.62, 22, 5, 1.5]);
      case "jump": return push([0.85, 0, 9, 2.6], [0.72, 0, 7, 1.62]);
      case "lastUp": return push([0.5, 26, -10, 2.1], [0.82, 14, -17, 1.5]);
      case "close": {
        const m = Math.max(1.55, 2.4 / (r.w / r.h));
        return push([0.7, -10, 4, m * 1.2], [0.66, 0, 6, m]);
      }
      case "noneRight": {
        const m = Math.max(1.5, 4.6 / (r.w / r.h));
        push([0.5, -9, 46, m * 1.25], [0.55, 0, 34, m], 10);
        this.look = at(0, far(m, 10) * 0.56, far(m, 10) * 0.83);
        return;
      }
      case "allRight": {
        const n = this.ones.length;
        let best: { spots: { x: number; z: number }[]; shot: ReturnType<typeof d.fit> } | null = null;
        for (let rows = 1; rows <= 5 && rows <= n; rows++) {
          const spots = places(n, rows, 0.68).map((p) => ({ x: p.x, z: p.z * 0.78 }));
          const x = Math.max(...spots.map((p) => Math.abs(p.x))) + 0.4;
          const shot = d.fit(-x, x, spots[spots.length - 1]!.z, 0, 1.5, rows > 1 ? 26 : 8, FOV, 1.03);
          if (!best || shot.d < best.shot.d) best = { spots, shot };
        }
        this.ones.forEach((o, i) => o.av.place(best!.spots[i]!.x, best!.spots[i]!.z, 0));
        return d.cut(best!.shot);
      }
    }
  }

  update(dt: number) {
    const { still, say, fx, calm } = this.c;
    const s = this.s!;
    const step = still ? 0 : dt;
    if (this.t === 0 && dt > 0) {
      if (s.id === "noneRight") say("moment.none", null, { delay: 0.25 });
      if (s.id === "solo" || s.id === "streak") say("board.lead", null, { delay: 0.3 });
    }
    this.t += dt;
    if (s.id === "allRight" && !still && !this.beat && this.t > SHUTTER) {
      this.beat = 1;
      say("ui.press");
      this.photo();
    }
    this.discs.begin();
    for (const o of this.ones) {
      const a = o.av;
      if (!o.down && this.t > o.at) {
        o.v += 15 * step;
        o.y -= o.v * step;
        if (o.y <= 0 && o.v > 0) {
          o.y = 0;
          o.down = true;
          a.rest(0.04);
          a.play("Jump_Land", { fade: 0.04, speed: 1.4, then: o.land });
          fx.dust(a.x, 0, a.z, 8, 0.08, 0xffffff);
          this.c.stage.director.kick(0.8);
          say("lobby.land", a.root.position);
          if (!this.burst++) say("board.lead", null, { delay: 0.12 });
          if (!calm && s.id !== "close") fx.confetti(a.x, 1.7, -0.3, 0, 90);
        }
      }
      a.lookAt(this.look);
      a.update(step);
      a.root.position.y = o.y;
      this.discs.put(a.x, 0, a.z, 0.85, Math.abs(o.y));
    }
    this.discs.end();
  }
  /** everybody freezes in a pose of their own */
  private photo() {
    const P = ["Pose_Peace", "Pose_Hero", "Pose_Heart", "Pose_Cool", "Pose_Silly", "Pose_Selfie", "Pose_Proud"];
    this.ones.forEach((o, i) => {
      o.av.play(P[(i * 3) % P.length]!, { hold: true, fade: 0.12 });
      o.av.setExpr((["laugh", "smile", "wink", "smug"] as const)[i % 4]!);
    });
  }
  people = () => this.ones.map((o) => o.av);
  dispose() {
    for (const o of this.ones) o.av.dispose();
  }
}
const line = (z0: number, z1: number) => Array.from({ length: 31 }, (_, i) => ({ x: 0, z: z0 + ((z1 - z0) * i) / 30 }));
