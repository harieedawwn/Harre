/** Kho: eleven tanks, one hose, a pump. */
import * as THREE from "three";
import { TANK_FULL } from "@harre/core/modes/tea/rules.js";
import { HOSE, NOZZLE, PUMP, TANK, TANKS } from "../../three/tea/place";
import { CREAM_COLORS, FLOOR, ING_COLORS, SPAN, TEA_COLORS } from "../../three/tea/shape";
import type { Kit } from "../../three/tea/kit";
import type { Desk, Fx } from "./desk";
import { clamp, ease, Spring, World, type Lesson, type Options, type P3, type Touch } from "./world";

const SYRUP = [["#3a1a0c", "#5b2c14", "#7a4322"], ["#e8a51f", "#ffcf57", "#ffe08a"], ["#bfe6ef", "#d9f2f5", "#eefafa"], ["#c81f2e", "#e8505a", "#f58a8c"]] as const;
/** a tube through four points, its numbers rewritten in place */
class Hose {
  readonly mesh: THREE.Mesh;
  private g = new THREE.BufferGeometry();
  private c = new THREE.CatmullRomCurve3(Array.from({ length: 8 }, () => new THREE.Vector3()), false, "centripetal");
  private last = "";
  constructor(mat: THREE.Material, readonly rows = 64, readonly seg = 9, readonly r = 0.06) {
    const n = (rows + 1) * (seg + 1), idx: number[] = [], col = new Uint8Array(n * 4), m = new Uint8Array(n * 4);
    for (const k of ["position", "normal"]) this.g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n; i++) { const rib = Math.floor(i / (seg + 1)) % 2; col.set(rib ? [66, 66, 74, 255] : [84, 84, 94, 255], i * 4); m.set([0, 150, 0, 255], i * 4); }
    this.g.setAttribute("aCol", new THREE.BufferAttribute(col, 4, true)); this.g.setAttribute("aMat", new THREE.BufferAttribute(m, 4, true));
    for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    this.g.setIndex(idx); this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false;
  }
  /** `pulse` 0 … 1 = a swelling that travels to the tank */
  through(p: P3[], pulse: number | null) {
    const key = p.flat().map((v) => v.toFixed(3)).join() + (pulse === null ? "" : pulse.toFixed(2)); if (key === this.last) return; this.last = key;
    p.forEach((v, i) => this.c.points[i]!.set(...v));
    const P = this.g.getAttribute("position") as THREE.BufferAttribute, N = this.g.getAttribute("normal") as THREE.BufferAttribute, side = new THREE.Vector3(0, 0, 1), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i <= this.rows; i++) {
      const t = i / this.rows, o = this.c.getPoint(t), d = this.c.getTangent(t); a.crossVectors(d, side).normalize(); b.crossVectors(a, d).normalize(); side.copy(b);
      const r = this.r * (1 + (pulse === null ? 0 : 0.32 * Math.exp(-(((t + pulse * 1.3 - 1.15) * 12) ** 2))));
      for (let j = 0; j <= this.seg; j++) { const w = (j / this.seg) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), n = i * (this.seg + 1) + j, nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s; P.setXYZ(n, o.x + nx * r, o.y + ny * r, o.z + nz * r); N.setXYZ(n, nx, ny, nz); }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
  dispose() { this.g.dispose(); }
}

export class Kho extends World {
  private tanks: { mesh: THREE.Mesh; m: ReturnType<Kit["filled"]>; v: Spring }[];
  private arm: THREE.Mesh;
  private nozzle: THREE.Mesh;
  private hose: Hose;
  private tip = NOZZLE.map((v) => new Spring(v, 0.1)) as [Spring, Spring, Spring];
  private stroke = new Spring(0, 0.06);
  private auto = 0;
  private plugged = new Spring(0, 0.1);
  private gap = new Spring(0.6, 0.11);
  constructor(box: HTMLElement, kit: Kit, desk: Desk, o: Options) {
    super(box, kit, desk, o);
    this.mesh("room_kho", [0, 0, 0], kit.room);
    this.tanks = TANKS.map((p, i) => {
      const m = kit.filled(), u = m.u, c = i < 4 ? TEA_COLORS[i]! : i < 8 ? SYRUP[i - 4]! : (i === 9 ? ["#b79d8c", "#d3bfb0", "#e4d5c8"] /* crumbs all through it */ : [0, 1, 2].map(() => CREAM_COLORS[i - 8]!) as unknown as readonly [string, string, string]);
      c.forEach((x, k) => u.uTea.value[k]!.set(x));
      u.uShape.value.set(TANK.r - 0.008, TANK.r - 0.008, TANK.h);
      u.uTopping.value.set(i - 4, 1, i > 3 && i < 8 ? 1 : 0, SPAN / (2 * Math.PI * TANK.r));
      const mesh = new THREE.Mesh(kit.geo.body, m); mesh.frustumCulled = false; mesh.position.set(p[0], p[1] + TANK.foot - 0.02, p[2]); mesh.rotation.y = i * 0.7; this.scene.add(mesh);
      return { mesh, m, v: new Spring(desk.stock(i), 0.22) };
    });
    const glass = new THREE.InstancedMesh(kit.geo.tank_glass, kit.clear, TANKS.length), q = new THREE.Matrix4();
    TANKS.forEach((p, i) => glass.setMatrixAt(i, q.makeTranslation(p[0], p[1] + TANK.foot, p[2]))); glass.renderOrder = 2; glass.frustumCulled = false; this.scene.add(glass);
    this.arm = this.mesh("pump_arm"); this.nozzle = this.mesh("nozzle"); this.hose = new Hose(kit.solid); this.scene.add(this.hose.mesh);
    this.look = [0, 0.02, 0]; this.idle = [0.75, 0.22, 1.9];
    this.spots = [...TANKS.map((p, i) => ({ act: "tank", i, x: p[0], y: p[1] + 0.52, z: 0.25, w: 0.76, h: 1.32 })), { act: "pump", i: 0, x: PUMP[0], y: PUMP[1] + 0.62, z: PUMP[2], w: 0.86, h: 1.35 }];
  }
  override dispose() { super.dispose(); this.tanks.forEach((t) => t.m.dispose()); this.hose.dispose(); }
  protected press(t: Touch) { if (t.act === "tank") { this.desk.plug(t.i); this.learned("plug"); } }
  protected override drag(t: Touch) { if (t.act === "pump" && !t.used && this.at(t.from, 0)[1] - this.at(t.now, 0)[1] > 0.3) this.go(t); }
  protected drop(t: Touch) { if (t.act === "pump" && !t.used && !t.moved) this.go(t); }
  private go(t: Touch) { t.used = true; this.auto = this.t + 0.16; if (this.desk.pull()) this.learned("pump"); }
  protected fx(f: Fx) { if (f === "right") this.auto = this.t + 0.2; }
  protected override lessonNow(): Lesson | null {
    const s = this.desk.shop();
    if (s.plug === null) { const i = [4, 5, 6, 0, 1].find((k) => s.tanks[k]! < TANK_FULL) ?? 4, p = TANKS[i]!; return { id: "plug", pose: "press", from: [0.4, -2.6, 1.2], to: [p[0], p[1] + 0.6, 0.45] }; }
    return s.tanks[s.plug]! < TANK_FULL ? { id: "pump", pose: "grip", from: [PUMP[0], PUMP[1] + 1.08, PUMP[2] + 0.1], to: [PUMP[0], PUMP[1] + 0.78, PUMP[2] + 0.1] } : null;
  }
  protected frame(dt: number) {
    const d = this.desk, s = d.shop(), plug = s.plug, jam = d.jammed(), work = d.pumping || !!d.gate, p = plug === null ? null : TANKS[plug]!;
    this.asked = [p ? p[0] * 0.1 : 0, p ? p[1] + 0.62 : 0, 0];
    this.tanks.forEach((t, i) => {
      const v = clamp(t.v.to(s.tanks[i]!, dt) / TANK_FULL, 0, 1), y = FLOOR + 0.012 + v * (TANK.h - FLOOR - 0.05);
      t.m.u.uTop.value = y; t.m.u.uLevel.value = Math.max(y, 0.1); t.mesh.visible = v > 0.01;
      // a tank shakes when nothing comes any more, and breathes while it is filled
      t.mesh.position.x = TANKS[i]![0] + (i === plug && jam ? Math.sin(this.t * 60) * 0.012 : 0);
    });
    const far = p ? Math.hypot(this.tip[0].x - p[0], this.tip[1].x - (p[1] + 1.1)) : 0, goal: P3 = p ? [p[0], p[1] + TANK.foot + TANK.h + 0.06 + Math.min(0.5, far * 0.45), p[2] + Math.min(1, far * 1.6)] : NOZZLE;
    this.tip.forEach((q, i) => q.to(goal[i]!, dt));
    const [x, y, z] = this.tip.map((q) => q.x) as [number, number, number], lie = p ? 0 : -0.45;
    this.nozzle.position.set(x, y, z); this.nozzle.rotation.z += (lie - this.nozzle.rotation.z) * (1 - Math.exp(-12 * dt));
    // plugged, it goes over the lid's edge, hangs down in the gap beside the tanks and lies on the floor in front of the pump
    const b = ease(this.plugged.to(p ? 1 : 0, dt)), gx = this.gap.to(p ? p[0] + 0.385 : 0.6, dt), up = y + 0.35, [hx, hy, hz] = HOSE, low = -2.72, mix = (q: P3, r: P3): P3 => [q[0] + (r[0] - q[0]) * b, q[1] + (r[1] - q[1]) * b, q[2] + (r[2] - q[2]) * b];
    this.hose.through([
      [x + (1 - b) * 0.16, up - 0.03 - (1 - b) * 0.05, z],
      mix([x + 0.3, up + 0.06, z - 0.05], [x + 0.14, up + 0.15, z + 0.12]),
      mix([x + 0.52, y + 0.1, z - 0.1], [gx, up - 0.14, Math.max(0.45, z)]),
      mix([x + 0.7, y + 0.02, z - 0.2], [gx, Math.max(low + 0.3, (up + low) / 2), 0.47]),
      mix([x + 0.85, y + 0.12, z - 0.3], [gx + (gx < hx ? 0.06 : -0.05), low + 0.1, 0.62]),
      mix([hx - 0.06, (y + hy) / 2 - 0.05, 0.75], [(gx + hx) / 2, low - 0.02, 0.76]),
      mix([hx, hy - 0.25, 0.64], [hx - 0.02, low + 0.2, 0.68]), [hx, hy, hz]], work && !jam && p ? (this.t * 0.9) % 1 : null);
    const held = this.touch?.act === "pump" ? clamp((this.at(this.touch.from, 0)[1] - this.at(this.touch.now, 0)[1]) / 0.34) : 0, k = this.stroke.to(this.touch?.act === "pump" && !this.touch.used ? held : this.t < this.auto ? 1 : work && !jam ? 0.5 - 0.5 * Math.cos(this.t * 6.5) : 0, dt), rattle = jam ? Math.sin(this.t * 52) * 0.018 : 0;
    this.arm.position.set(PUMP[0] + rattle, PUMP[1] + 0.56 - 0.3 * k, PUMP[2]);
    const t = this.touch;
    if (t?.act === "pump" || (this.t < this.auto && !d.gate)) this.hold = { pose: "grip", at: [PUMP[0], this.arm.position.y + 0.53, PUMP[2] + 0.06] };
    else if (t?.act === "tank" || far > 0.25) this.hold = { pose: "grip", at: [x, y + 0.16, z + 0.12] };
    this.cough(jam ? (p ? [p[0], p[1] + 1.1, 0.3] : [PUMP[0], PUMP[1] + 0.7, 0.4]) : null);
    this.shade(PUMP[0], PUMP[1], PUMP[2], 0.42);
  }
}
