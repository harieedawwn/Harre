/**
 * Somebody who stands turns round: the head first, the shoulders after it, then the feet in two steps. The whole figure goes round the foot that stands,
 * while the other one is in the air, so no foot slides. `step` before `Avatar.update`, `pose` after it.
 */
import * as THREE from "three";
import type { Avatar } from "../../three/avatars";

const clamp = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };
const P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion();
/** parts of the time: both steps */
const ONE = [0.2, 0.6] as const, TWO = [0.6, 1] as const;

export class Spin {
  static secs = 0.62;
  private t = 0;
  private h0: number;
  private by: number;
  private foot: { k: 0 | 1; x: number; z: number; h: number; px: number; pz: number } | null = null;
  /** `to` = heading at the end, `at` = where to stand then (null = where the steps lead) */
  constructor(private av: Avatar, to: number, private at: { x: number; z: number } | null) {
    this.h0 = av.h;
    const full = Math.PI * 2;
    this.by = (((to - av.h) % full) + full) % full;
  }
  /** the foot that stands: 0 left, 1 right, null before the first step */
  get on() { return this.foot?.k ?? null; }
  get over() { return this.t >= Spin.secs; }
  step(dt: number) {
    const { av } = this;
    this.t = Math.min(Spin.secs, this.t + dt);
    const u = this.t / Spin.secs, k = u < TWO[0] ? 0 : 1;
    if (u < ONE[0]) return;
    if (this.foot?.k !== k) {
      // the end of the step before, exactly, then onto the other foot
      if (this.foot) this.turn(0.5);
      av.root.updateWorldMatrix(true, true);
      av.bone(k ? "foot.r" : "foot.l").getWorldPosition(P);
      this.foot = { k: k as 0 | 1, x: P.x, z: P.z, h: av.h, px: av.x, pz: av.z };
    }
    this.turn(0.5 * ease((u - ONE[0]) / (ONE[1] - ONE[0])) + 0.5 * ease((u - TWO[0]) / (TWO[1] - TWO[0])));
    if (this.over && this.at) av.place(this.at.x, this.at.z, av.h);
  }
  private turn(part: number) {
    const f = this.foot!, h = this.h0 + this.by * part, a = h - f.h, x = f.px - f.x, z = f.pz - f.z;
    this.av.place(f.x + x * Math.cos(a) + z * Math.sin(a), f.z - x * Math.sin(a) + z * Math.cos(a), h);
    this.av.root.rotation.y = h;
  }
  pose() {
    const u = this.t / Spin.secs, { av } = this, done = av.h - this.h0, head = this.by * ease(u / 0.55) - done, chest = this.by * ease((u - 0.1) / 0.62) - done;
    const c = Math.max(0, Math.min(0.5, chest)), n = Math.max(0, Math.min(1.25, head) - c);
    av.bone("chest").quaternion.multiply(Q.setFromAxisAngle(Y, c));
    av.bone("head").quaternion.multiply(Q.setFromAxisAngle(Y, n));
    // the foot in the air
    const up = (a: readonly [number, number]) => Math.sin(Math.PI * clamp((u - a[0]) / (a[1] - a[0])));
    for (const [side, k] of [["r", up(ONE)], ["l", up(TWO)]] as const) if (k > 0) { av.bone(`upperleg.${side}`).rotateX(-0.55 * k); av.bone(`lowerleg.${side}`).rotateX(0.9 * k); }
  }
}
