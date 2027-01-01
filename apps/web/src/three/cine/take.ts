/**
 * A file of scenes made in Blender (tools/3d/cine): performances (`acts`), and `edits` = who plays which act where, the set-ups of the
 * camera and the lamps. Everything can be read at any second: poses are stored 30 times a second and run through with a curve, so every
 * frame of the screen gets a pose of its own; nothing is allocated while a scene plays.
 */
import * as THREE from "three";
import { loadIfPresent } from "../avatars";

export interface Shot { id: string; from: number; to: number }
export interface Act {
  secs: number;
  /** second and foot of every step */
  steps: [number, "l" | "r"][];
  /** second → what the face says: an expression, or a word whose expression depends on the person (figure.ts) */
  face: [number, string][];
  blink: number[];
  /** seconds in which the eyes stay shut */
  shut?: [number, number][];
  marks: Record<string, number>;
  /** seconds in which somebody runs, jumps or falls (smooth.mjs has other limits there) */
  fast?: [number, number][];
}
export interface Edit {
  secs: number;
  shots: Shot[];
  /** role, act, x, z, heading in degrees, second at which the act begins */
  cast: [string, string, number, number, number, number][];
  marks: Record<string, number>;
  light: string;
}

/** numbers at a steady rate from `start` on; between two of them a Catmull-Rom curve */
class Track {
  constructor(private start: number, private fps: number, private n: number, private v: ArrayLike<number>, private size: number) {}
  read(t: number, out: number[] | Float32Array) {
    const x = Math.min(this.n - 1, Math.max(0, (t - this.start) * this.fps)), i = Math.min(this.n - 2, Math.floor(x)), u = x - i, s = this.size, v = this.v;
    const a = Math.max(0, i - 1) * s, b = i * s, c = (i + 1) * s, d = Math.min(this.n - 1, i + 2) * s, u2 = u * u, u3 = u2 * u;
    for (let k = 0; k < s; k++) {
      const p = v[a + k]!, q = v[b + k]!, r = v[c + k]!, w = v[d + k]!;
      out[k] = q + 0.5 * ((r - p) * u + (2 * p - 5 * q + 4 * r - w) * u2 + (3 * q - p - 3 * r + w) * u3);
    }
    return out;
  }
}
const four = new Float32Array(4), three = new Float32Array(3);

export class Take {
  private constructor(readonly id: string, readonly acts: Record<string, Act>, readonly edits: Record<string, Edit>, private tracks: Map<string, Map<string, Track>>) {}

  private static kept = new Map<string, Promise<Take>>();
  /** one copy for the page: it holds numbers only, nothing of a stage */
  static load(id: string): Promise<Take> {
    let p = Take.kept.get(id);
    if (!p) Take.kept.set(id, (p = Take.fetch(id).catch((e: unknown) => { Take.kept.delete(id); throw e; })));
    return p;
  }
  private static async fetch(id: string, base = "/3d"): Promise<Take> {
    const g = await loadIfPresent(`${base}/cine/${id}.glb`);
    if (!g) throw new Error(`no scene ${id}`);
    const x = g.scene.userData as { fps: number; acts: Record<string, Act>; edits: Record<string, Omit<Edit, "shots"> & { shots: [string, number, number][] }> };
    const all = new Map<string, Map<string, Track>>();
    for (const a of g.animations) all.set(a.name, new Map(a.tracks.map((t) => [t.name, new Track(t.times[0]!, x.fps, t.times.length, t.values, t.getValueSize())])));
    const edits = Object.fromEntries(Object.entries(x.edits).map(([k, e]) => [k, { ...e, shots: e.shots.map(([i, from, to]) => ({ id: i, from, to })) }]));
    return new Take(id, x.acts, edits, all);
  }

  /** the bones of one act, bound to a figure; `mirror` = left and right change places */
  bind(act: string, bone: (n: string) => THREE.Object3D, mirror = false): (t: number) => void {
    const list = [...this.tracks.get(act)!].map(([name, track]) => {
      const [n, path] = name.split(".") as [string, string];
      // the names of the tracks have lost their dots
      const b = mirror && /[lr]$/.test(n) && SIDED.test(n) ? n.slice(0, -1) + (n.endsWith("l") ? "r" : "l") : n;
      return { o: bone(b), turn: path === "quaternion", track };
    });
    return (t) => {
      for (const { o, turn, track } of list) {
        if (turn) {
          const q = track.read(t, four);
          if (mirror) o.quaternion.set(q[0]!, -q[1]!, -q[2]!, q[3]!).normalize();
          else o.quaternion.set(q[0]!, q[1]!, q[2]!, q[3]!).normalize();
        } else {
          const p = track.read(t, three);
          o.position.set(mirror ? -p[0]! : p[0]!, p[1]!, p[2]!);
        }
      }
    };
  }
  shotAt(edit: string, t: number): number {
    const s = this.edits[edit]!.shots;
    let i = s.length - 1;
    while (i > 0 && t < s[i]!.from) i--;
    return i;
  }
  /** puts the camera where the set-up has it; the height of the frame in degrees comes back */
  camera(edit: string, shot: number, t: number, cam: THREE.Camera): number {
    const c = this.tracks.get(`${edit}.cam.${shot}`)!;
    cam.position.fromArray(c.get("cam.position")!.read(t, three) as unknown as number[]);
    cam.quaternion.fromArray(c.get("cam.quaternion")!.read(t, four) as unknown as number[]).normalize();
    return c.get("cam.scale")!.read(t, three)[0]! * 100;
  }
  lamp(edit: string, name: string, t: number): number {
    const l = this.tracks.get(this.edits[edit]!.light)!.get(`lamp_${name}.scale`);
    // `key_x` … are places, which may lie left of the middle
    return l ? (name.includes("_") ? l.read(t, three)[0]! : Math.max(0, l.read(t, three)[0]!)) : 0;
  }
}
const SIDED = /^(upperarm|lowerarm|wrist|hand|upperleg|lowerleg|foot|toes)/;

/** Time for a scene: frames arrive a little early and a little late, the picture must not show it. Steps are whole refreshes of the screen, the rest is caught up unseen. */
export class Clock {
  private seen: number[] = [];
  private period = 1 / 60;
  private owed = 0;
  private i = 0;
  step(dt: number): number {
    if (dt <= 0) return 0;
    if (this.seen.length < 24) this.seen.push(dt);
    else this.seen[this.i++ % 24] = dt;
    // the quickest quarter of the last frames is what the screen can do
    if (this.seen.length < 24 || this.i % 24 === 0) {
      const s = [...this.seen].sort((a, b) => a - b);
      this.period = Math.max(1 / 240, s[s.length >> 2]!);
    }
    const n = Math.max(1, Math.round(dt / this.period));
    let out = n * this.period;
    this.owed += dt - out;
    if (Math.abs(this.owed) > 0.05) (out += this.owed), (this.owed = 0);
    else { const c = this.owed * 0.04; out += c; this.owed -= c; }
    return Math.max(0, out);
  }
}
