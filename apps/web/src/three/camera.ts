/** Camera director: named framings, cuts and eased moves, a follow shot, a breath of handheld life and an impact kick. */
import * as THREE from "three";

export interface Shot {
  /** point looked at */
  at: THREE.Vector3;
  /** degrees: azimuth (0 = from the audience, + = from the right) and elevation */
  az: number;
  el: number;
  /** metres from the point */
  d: number;
  fov?: number;
}
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const RAD = Math.PI / 180;
export const EASE = {
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  out: (t: number) => 1 - (1 - t) ** 4,
};

export class Director {
  /** what the lens does now */
  readonly now: Required<Shot> = { at: new THREE.Vector3(), az: 0, el: 34, d: 20, fov: 28 };
  /** amount of slow drift; 0 for a locked camera */
  drift = 1;
  /** called at every cut: the moment to change quality or move things unseen */
  onCut: (() => void) | null = null;
  /** how many cuts there have been (tools) */
  cuts = 0;
  private from: Required<Shot> | null = null;
  private to: Required<Shot> | null = null;
  private t = 0;
  private dur = 0;
  private ease = EASE.inOut;
  private track: { f: () => THREE.Vector3; k: number } | null = null;
  private aim: { s: Required<Shot>; time: number; v: number[] } | null = null;
  private clock = 0;
  private kickA = 0;
  private aspect = 16 / 9;
  /** fraction of the picture covered by a panel on the left / right / bottom: the subject is centred in what remains */
  private pad = [0, 0, 0];
  private padTo = [0, 0, 0];

  /** false = a scene with a camera track of its own moves the lens (three/cine) */
  on = true;
  private pic = [1, 1];
  private part: { x: number; y: number; w: number; h: number } | null = null;

  constructor(readonly cam: THREE.PerspectiveCamera) {}

  resize(w: number, h: number) {
    this.pic = [w, h];
    this.window(this.part);
  }
  /** frame inside this part of the picture (px from the top left); what lies around it is still drawn. null = all of it */
  window(p: { x: number; y: number; w: number; h: number } | null) {
    const [w, h] = this.pic as [number, number];
    this.part = p;
    this.aspect = p ? p.w / p.h : w / h;
    this.cam.aspect = this.aspect;
    if (p) this.cam.setViewOffset(p.w, p.h, -p.x, -p.y, w, h);
    else if (this.cam.view) this.cam.clearViewOffset();
    this.apply();
  }
  /** keep the subject clear of UI panels */
  inset(left: number, bottom = 0, now = false) {
    this.padTo = [left, 0, bottom];
    if (now) this.pad = [left, 0, bottom];
  }

  cut(s: Shot) {
    this.cuts++;
    Object.assign(this.now, { ...s, at: s.at.clone(), fov: s.fov ?? this.now.fov });
    this.from = this.to = null;
    this.track = null;
    this.aim = null;
    this.onCut?.();
    this.apply();
  }
  /** the lens is exactly here in this frame: a camera on somebody else's clock */
  put(s: Shot) {
    Object.assign(this.now, { ...s, at: this.now.at.copy(s.at), fov: s.fov ?? this.now.fov });
    this.from = this.to = this.track = this.aim = null;
  }
  move(s: Shot, secs: number, ease = EASE.inOut) {
    this.from = { ...this.now, at: this.now.at.clone() };
    this.to = { ...s, at: s.at.clone(), fov: s.fov ?? this.now.fov };
    this.t = 0;
    this.dur = secs;
    this.ease = ease;
    this.track = null;
    this.aim = null;
  }
  /** Critically damped pursuit of a framing that may change every frame; `time` = seconds to get most of the way. */
  chase(s: Shot, time = 0.7) {
    const to = { ...s, fov: s.fov ?? this.now.fov };
    if (this.aim) (this.aim.s = to), (this.aim.time = time);
    else this.aim = { s: to, time, v: [0, 0, 0, 0, 0, 0, 0] };
    this.from = this.to = null;
    this.track = null;
  }
  /** keep looking at something that moves; k = how tightly */
  follow(f: () => THREE.Vector3, k = 4) {
    this.track = { f, k };
  }
  /** short push on an impact */
  kick(a = 1) {
    this.kickA = a;
  }

  /** distance at which a box (metres, on the floor) fits the free part of the picture */
  fit(x0: number, x1: number, z0: number, z1: number, h: number, el: number, fov: number, margin = 1.04): Shot {
    const free = 1 - this.padTo[0]! - this.padTo[1]!;
    const ty = Math.tan((fov * RAD) / 2);
    const tx = ty * this.aspect * free;
    const s = Math.sin(el * RAD);
    const c = Math.cos(el * RAD);
    const at = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    let d = 1;
    let lift = 0;
    // two passes: centre the picture vertically, then solve the distance
    for (let k = 0; k < 14; k++) {
      let need = 0;
      let up = -Infinity;
      let down = Infinity;
      for (const x of [x0, x1])
        for (const [y, z] of [[0, z1], [h, z0], [0, z0]] as const) {
          const px = x - at.x;
          const py = y - lift;
          const pz = z - at.z;
          const v = py * c - pz * s; // up on screen
          const w = py * s + pz * c; // toward the lens
          need = Math.max(need, (Math.abs(px) / tx) * margin + w, (Math.abs(v) / ty) * margin + w);
          up = Math.max(up, v / (d - w));
          down = Math.min(down, v / (d - w));
        }
      if (k > 0) lift += ((up + down) / 2) * d * c * 0.7;
      d = need;
    }
    at.y = lift;
    return { at, az: 0, el, d, fov };
  }

  update(dt: number) {
    this.clock += dt;
    const n = this.now;
    if (this.to && this.from) {
      this.t += dt;
      const k = this.ease(Math.min(1, this.t / this.dur));
      n.at.lerpVectors(this.from.at, this.to.at, k);
      for (const p of ["az", "el", "d", "fov"] as const) n[p] = this.from[p] + (this.to[p] - this.from[p]) * k;
      if (this.t >= this.dur) this.from = this.to = null;
    }
    if (this.aim && dt > 0) {
      const { s, time, v } = this.aim;
      const w = 2 / time;
      const x = w * dt;
      const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const go = (cur: number, to: number, i: number) => {
        const d = cur - to;
        const q = (v[i]! + w * d) * dt;
        v[i] = (v[i]! - w * q) * e;
        return to + (d + q) * e;
      };
      n.at.set(go(n.at.x, s.at.x, 0), go(n.at.y, s.at.y, 1), go(n.at.z, s.at.z, 2));
      n.az = go(n.az, s.az, 3);
      n.el = go(n.el, s.el, 4);
      n.d = go(n.d, s.d, 5);
      n.fov = go(n.fov, s.fov, 6);
    }
    if (this.track) {
      const q = this.track.f();
      const k = this.track.k * (this.to ? 0.6 : 1);
      n.at.set(damp(n.at.x, q.x, k, dt), damp(n.at.y, q.y, k, dt), damp(n.at.z, q.z, k, dt));
    }
    for (const i of [0, 1, 2]) this.pad[i] = damp(this.pad[i]!, this.padTo[i]!, 5, dt);
    this.kickA = damp(this.kickA, 0, 9, dt);
    this.apply();
  }
  private apply() {
    if (!this.on) return;
    const n = this.now;
    const t = this.clock;
    const w = this.drift;
    const az = (n.az + w * 0.55 * Math.sin(t * 0.21)) * RAD;
    const el = (n.el + w * 0.3 * Math.sin(t * 0.17 + 1)) * RAD;
    const d = n.d * (1 - 0.05 * this.kickA);
    const c = this.cam;
    c.position.set(n.at.x + Math.sin(az) * Math.cos(el) * d, n.at.y + Math.sin(el) * d, n.at.z + Math.cos(az) * Math.cos(el) * d);
    c.lookAt(n.at);
    if (this.kickA > 0.01) c.rotateZ(Math.sin(t * 46) * 0.012 * this.kickA);
    c.fov = n.fov;
    // depth range follows the distance: far/near stays under 1:500
    c.near = Math.max(0.2, n.d * 0.12);
    c.far = c.near * 420;
    const s = (this.pad[0]! - this.pad[1]!) / 2;
    const u = this.pad[2]! / 2;
    c.updateProjectionMatrix();
    // shift the lens, not the camera: perspective stays the same beside a panel
    if (Math.abs(s) + Math.abs(u) > 1e-4) {
      c.projectionMatrix.elements[8] = -2 * s;
      c.projectionMatrix.elements[9] = -2 * u;
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    }
    c.updateMatrixWorld();
  }
}
