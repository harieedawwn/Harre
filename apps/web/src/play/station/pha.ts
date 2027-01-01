/** Pha chế: four taps, four bowls, three bottles, a tray, a lever. */
import * as THREE from "three";
import { TANK_FULL } from "@harre/core/modes/tea/rules.js";
import { Cup } from "../../three/tea/cup";
import type { Kit } from "../../three/tea/kit";
import { BOTTLE, BOTTLES, BOWLS, CUP_S, DESK, HATCH, HEAP, LEVER, MAKE, POUR_Z, TAP, TAPS, TRAY, TRAY_S } from "../../three/tea/place";
import { CREAM, CREAM_COLORS, FLOOR, TEA, TEA_COLORS } from "../../three/tea/shape";
import { ENOUGH, type Desk, type Fx } from "./desk";
import { clamp, Spring, Thing, World, type Lesson, type Options, type P3, type Touch } from "./world";

type Filled = ReturnType<Kit["filled"]>;
const BEGIN: P3 = [-2.3, DESK, 0.62];
export class Pha extends World {
  private glasses: { m: Filled; mesh: THREE.Mesh; v: Spring }[];
  private heaps: { g: THREE.BufferGeometry; per: number; v: Spring }[];
  private bottles: { o: THREE.Group; at: Thing; turn: Spring; m: Filled; fill: THREE.Mesh; v: Spring }[];
  private cup: Cup;
  private own: Thing;
  private made = -1;
  private sunk = 0;
  private dropped = -9;
  private lid = 0;
  private stream: ReturnType<World["rod"]>;
  private cream: ReturnType<World["rod"]>;
  private held: THREE.Mesh;
  private heldAt: Thing;
  private toss: { from: P3; t: number } | null = null;
  private arm: THREE.Mesh;
  private pull = new Spring(0, 0.06);
  private auto = 0;
  private door: THREE.Mesh;
  private gateUp = new Spring(0, 0.07);
  private thrown: { cup: Cup; at: P3; v: number; t: number } | null = null;
  constructor(box: HTMLElement, kit: Kit, desk: Desk, o: Options) {
    super(box, kit, desk, o);
    this.mesh("room_pha", [0, 0, 0], kit.room);
    const fill = (r: number, h: number, c: readonly string[]) => { const m = kit.filled(); c.forEach((x, k) => m.u.uTea.value[k]!.set(x)); m.u.uShape.value.set(r - 0.008, r - 0.008, h); const mesh = new THREE.Mesh(kit.geo.body, m); mesh.frustumCulled = false; return { m, mesh }; };
    this.glasses = TAPS.map((x, i) => { const f = fill(TAP.r, TAP.h, TEA_COLORS[i]!); f.mesh.position.set(x, TAP.tank - 0.01, 0); f.mesh.rotation.y = i; this.scene.add(f.mesh); return { ...f, v: new Spring(desk.stock(i), 0.2) }; });
    const glass = new THREE.InstancedMesh(kit.geo.tap_glass, kit.clear, 4), q = new THREE.Matrix4();
    TAPS.forEach((x, i) => glass.setMatrixAt(i, q.makeTranslation(x, TAP.tank, 0))); glass.renderOrder = 2; glass.frustumCulled = false; this.scene.add(glass);
    this.heaps = BOWLS.map((p, i) => { const g = kit.geo[`heap_${i}`]!.clone(); const m = new THREE.Mesh(g, kit.solid); m.position.set(...p); m.frustumCulled = false; this.scene.add(m); return { g, per: g.getIndex()!.count / HEAP[i]!, v: new Spring(desk.stock(4 + i), 0.16) }; });
    this.bottles = BOTTLES.map((p, i) => {
      const o = new THREE.Group(), f = fill(BOTTLE.r, BOTTLE.h, [0, 1, 2].map(() => CREAM_COLORS[i]!)), body = new THREE.Mesh(kit.geo[`bottle_${i}`], kit.solid), g = new THREE.Mesh(kit.geo.bottle_glass, kit.clear);
      g.position.y = 0.06; g.renderOrder = 2; for (const m of [f.mesh, body, g]) { m.frustumCulled = false; o.add(m); } this.scene.add(o);
      return { o, at: new Thing(o, p, 1, 0.07), turn: new Spring(0, 0.07), m: f.m, fill: f.mesh, v: new Spring(desk.stock(8 + i), 0.16) };
    });
    this.cup = new Cup(kit, true); this.scene.add(this.cup.root); this.own = new Thing(this.cup.root, BEGIN, CUP_S, 0.085);
    this.stream = this.rod(); this.cream = this.rod();
    this.held = this.mesh("held_0"); this.held.visible = false; this.heldAt = new Thing(this.held, BOWLS[0]!, 0.001, 0.035);
    this.arm = this.mesh("lever_arm", [LEVER[0], LEVER[1], LEVER[2]]); this.door = this.mesh("door", [HATCH[0], HATCH[1] + 0.01, HATCH[2] + 0.09]);
    this.asked = [0.12, -0.02, 0]; this.idle = [0.72, 0.08, 2.0];
    this.spots = [
      ...TAPS.map((x, i) => ({ act: "tap", i, x, y: 1.12, z: 0.1, w: 0.76, h: 1.62 })),
      ...BOWLS.map((p, i) => ({ act: "bowl", i, x: p[0], y: p[1] + 0.16, z: p[2], w: 0.72, h: 0.86 })),
      ...BOTTLES.map((p, i) => ({ act: "bottle", i, x: p[0], y: p[1] + 0.48, z: p[2], w: 0.64, h: 1.16 })),
      { act: "lever", i: 0, x: LEVER[0] + 0.02, y: LEVER[1] + 0.3, z: LEVER[2], w: 0.72, h: 1.5 }, { act: "cup", i: 0, x: 0, y: DESK + 0.5, z: MAKE[2], w: 0.9, h: 1.2 },
    ];
  }
  override dispose() { super.dispose(); this.cup.dispose(); this.thrown?.cup.dispose(); [...this.glasses, ...this.bottles].forEach((g) => g.m.dispose()); this.heaps.forEach((h) => h.g.dispose()); for (const r of [this.stream, this.cream]) { r.o.geometry.dispose(); r.m.dispose(); } }

  protected press(t: Touch) {
    const d = this.desk;
    if (t.act === "tap") { if (d.pourOn(t.i)) this.learned("tap"); else t.used = true; }
    if (t.act === "bowl") { this.toss = null; this.held.geometry = this.kit.geo[`held_${t.i}`]!; const p = BOWLS[t.i]!; this.heldAt.jump([p[0], p[1] + 0.2, p[2]], 0.3); if (d.stock(4 + t.i) < 1) { d.fx("empty", 4 + t.i); t.used = true; } }
    if (t.act === "bottle") { if (d.squirtOn(t.i)) this.learned("bottle"); else t.used = true; }
  }
  protected override drag(t: Touch) { if (t.act === "lever" && !t.used && this.at(t.from, 1)[1] - this.at(t.now, 1)[1] > 0.28) this.go(t); }
  protected drop(t: Touch) {
    const d = this.desk;
    if (t.act === "tap") d.pourOff();
    if (t.act === "bottle") d.squirtOff();
    if (t.act === "lever" && !t.used && !t.moved) this.go(t);
    if (t.act === "cup" && t.moved && Math.abs(this.at(t.now, MAKE[2])[0]) > 0.75) d.trash();
    if (t.act === "bowl" && !t.used) { const [x, y] = this.at(t.now, MAKE[2]); if (!t.moved || (Math.abs(x) < 0.72 && y > DESK - 0.35)) { if (d.drop(t.i)) { this.learned("bowl"); this.dropped = this.t; this.toss = { from: [this.heldAt.x.x, this.heldAt.y.x, this.heldAt.z.x], t: 0 }; } } }
  }
  private go(t: Touch) { t.used = true; this.auto = this.t + 0.2; if (this.desk.pull()) this.learned("lever"); }
  protected fx(f: Fx) {
    if (f === "bin" && !this.thrown) { const c = new Cup(this.kit), m = this.desk.make; c.set({ tea: m.tea, level: m.level, top: m.top, sunk: 1, cov: m.cov, covered: m.covered, done: false }); c.root.scale.setScalar(CUP_S); this.scene.add(c.root); this.thrown = { cup: c, at: [this.own.x.x, this.own.y.x, this.own.z.x], v: 2.4, t: 0 }; this.own.jump(BEGIN); }
  }
  protected override lessonNow(): Lesson | null {
    const m = this.desk.make, g = this.desk.orders()[0];
    if (m.tea === null || m.level < ENOUGH) { const x = TAPS[m.tea ?? g?.tea ?? 0]!; return this.desk.cups("tray").length && m.tea === null ? { id: "lever", pose: "grip", from: [LEVER[0], LEVER[1] + 0.66, LEVER[2] + 0.1], to: [LEVER[0], LEVER[1] + 0.1, LEVER[2] + 0.66] } : { id: "tap", pose: "press", from: [0.4, -1, 1], to: [x, 1, 0.3] }; }
    if (m.top === null) { const p = BOWLS[g?.top ?? 0]!; return { id: "bowl", pose: "carry", from: [p[0], p[1] + 0.3, p[2]], to: [0, DESK + 1.2, 0.8] }; }
    const p = BOTTLES[g?.cov ?? 0]!; return { id: "bottle", pose: "hold", from: [p[0], p[1] + 0.4, p[2]], to: [0, DESK + 1.5, 0.8] };
  }
  protected frame(dt: number) {
    const d = this.desk, m = d.make, t = this.touch;
    // ---------- amounts
    this.glasses.forEach((g, i) => { const v = clamp(g.v.to(d.stock(i) - (m.tea === i && !m.done ? m.level - 1 : 0), dt) / TANK_FULL), y = FLOOR + v * (TAP.h - 0.06); g.m.u.uTop.value = y; g.m.u.uLevel.value = Math.max(0.1, y); g.mesh.visible = v > 0.01; });
    this.heaps.forEach((h, i) => { const n = Math.ceil((clamp(h.v.to(d.stock(4 + i), dt) / TANK_FULL) - 0.01) * HEAP[i]!); h.g.setDrawRange(0, Math.max(0, n) * h.per); });
    // ---------- the cup in the making
    if (m.id !== this.made) {
      // it has gone to the tray: the next one is already on its way
      const was = this.made; this.made = m.id; this.sunk = 0; this.lid = 0; this.dropped = -9;
      if (was !== -1 && !this.thrown) { const at: P3 = [this.own.x.x, this.own.y.x, this.own.z.x]; for (const c of d.cups("tray")) if (c.id === was) this.thing(c, false, at, this.own.s.x); this.own.jump(BEGIN); }
    }
    const tap = d.pouring, goal: P3 = tap !== null ? [TAPS[tap]!, DESK, POUR_Z] : MAKE, dragged = t?.act === "cup" && t.moved && m.tea !== null;
    if (dragged) { const p = this.at(t.now, MAKE[2]); this.own.go([p[0], Math.max(DESK, p[1] - 0.5), MAKE[2] + 0.1], CUP_S, dt, 0.04); } else this.own.go(goal, CUP_S, dt);
    d.under = tap !== null && Math.abs(this.own.x.x - goal[0]) < 0.06 && Math.abs(this.own.z.x - goal[2]) < 0.12;
    if (m.top !== null) this.sunk = Math.min(1, Math.max(this.sunk, (this.t - this.dropped - 0.12) / 0.42)); else this.sunk = 0;
    this.lid = m.done ? Math.min(1, this.lid + dt / 0.16) : 0;
    this.cup.line.value = m.top === null && !m.done ? TEA : 0;
    this.cup.set({ tea: m.tea, level: m.level, top: this.sunk > 0 ? m.top : null, sunk: this.sunk, cov: m.cov, covered: m.covered, done: m.done }, this.lid);
    this.cup.root.visible = m.bad === null; this.cup.root.rotation.z = clamp(-this.own.x.v * 0.018, -0.12, 0.12);
    this.shade(this.own.x.x, DESK, this.own.z.x, 0.42);
    const top = DESK + CUP_S * (FLOOR + (TEA - FLOOR) * m.level);
    if (tap !== null && d.under) { this.stream.m.uniforms.uTint!.value.set(TEA_COLORS[tap]![1]); this.stream.put(TAPS[tap]!, TAP.y + 0.01, top - 0.02, TAP.z, 0.036 + 0.004 * Math.sin(this.t * 40)); } else this.stream.o.visible = false;
    if (this.thrown) { const q = this.thrown; q.t += dt; q.v -= 13 * dt; q.at = [q.at[0] - 3.2 * dt, q.at[1] + q.v * dt, q.at[2] + 1.5 * dt]; q.cup.root.position.set(...q.at); q.cup.root.rotation.z = q.t * 5; if (q.at[1] < -5) { q.cup.dispose(); this.thrown = null; } }
    // ---------- topping
    const h = this.heldAt;
    if (t?.act === "bowl" && !t.used) { const p = this.at(t.now, 1.5); h.go([p[0], p[1] + 0.14, 1.5], 0.95, dt); this.held.visible = true; this.hold = { pose: "carry", at: [h.x.x, h.y.x - 0.07, 1.5] }; }
    else if (this.toss) { const q = this.toss, k = (q.t += dt) / 0.2, e = Math.min(1, k); h.jump([q.from[0] * (1 - e), q.from[1] + (DESK + 0.8 - q.from[1]) * e + 0.9 * e * (1 - e) * 1.3, q.from[2] + (MAKE[2] - q.from[2]) * e], 0.95 - 0.4 * e); this.held.visible = k < 1; if (k >= 1) this.toss = null; }
    else if (h.s.x > 0.03) { const p = BOWLS[t?.i ?? 0] ?? BOWLS[0]!; h.go([h.x.x, Math.max(p[1], h.y.x - 3 * dt), h.z.x], 0, dt); this.held.visible = h.s.x > 0.03; }
    // ---------- cover
    d.above = false;
    this.bottles.forEach((b, i) => {
      const on = (t?.act === "bottle" && t.i === i && !t.used && !m.done) || d.squirting === i, home = BOTTLES[i]!, tip = BOTTLE.h + 0.44, y = DESK + CUP_S * (TEA + (CREAM - TEA + 0.1) * m.covered) + 0.09, w = d.squirting === i ? this.t * 13 : 0;
      const q: P3 = on ? [Math.sin(w) * 0.05, y + tip, MAKE[2] + Math.cos(w) * 0.05] : home; b.at.go(q, 1, dt);
      b.o.rotation.z = b.turn.to(on ? Math.PI : 0, dt);
      const over = b.turn.x > Math.PI / 2, v = clamp(b.v.to(d.stock(8 + i) - (m.cov === i && !m.done ? m.covered - 1 : 0), dt) / TANK_FULL), l = FLOOR + v * (BOTTLE.h - 0.05);
      b.fill.rotation.z = over ? Math.PI : 0; b.fill.position.y = 0.05 + (over ? BOTTLE.h + 0.02 : 0); b.m.u.uTop.value = l; b.m.u.uLevel.value = Math.max(0.1, l); b.fill.visible = v > 0.01;
      if (d.squirting === i && b.at.far(q) < 0.16 && b.turn.x > 2.8) { d.above = true; this.cream.m.uniforms.uTint!.value.set(CREAM_COLORS[i]!); this.cream.put(b.at.x.x, b.at.y.x - tip + 0.02, y - 0.12, b.at.z.x, 0.032); }
      if (on) this.hold = { pose: "hold", out: 0.2, at: [b.at.x.x, b.at.y.x - 0.34, b.at.z.x + 0.06] };
      else this.shade(home[0], home[1], home[2], 0.24);
    });
    if (!d.above) this.cream.o.visible = false;
    // ---------- tray, hatch, lever
    const tray = d.cups("tray"); this.adopt(tray);
    tray.forEach((c, i) => { const q = TRAY[Math.min(i, TRAY.length - 1)]!; this.thing(c, false, MAKE, CUP_S).go(q, TRAY_S, dt); this.shade(q[0], q[1], q[2], 0.24); });
    const ids = new Set(tray.map((c) => c.id)); let open = false;
    for (const [id, { thing: g }] of this.things) if (!ids.has(id)) {
      const near = Math.abs(g.x.x - HATCH[0]) < 0.25; open = true;
      if (near || this.gateUp.x > 0.5) g.go(near ? [HATCH[0], TRAY[0]![1], -2.6] : [HATCH[0], TRAY[0]![1], -0.92], TRAY_S, dt, 0.1);
      if (g.z.x < -1.85) this.free(id);
    }
    const jam = d.jammed(); this.door.position.y = HATCH[1] + 0.01 + 0.98 * this.gateUp.to(open ? 1 : 0, dt); this.door.position.x = HATCH[0] + (jam ? Math.sin(this.t * 55) * 0.012 : 0);
    this.cough(jam ? [HATCH[0], DESK + 0.5, -1.2] : null);
    const k = t?.act === "lever" && !t.used ? clamp((this.at(t.from, 1)[1] - this.at(t.now, 1)[1]) / 0.34) * 0.8 : this.t < this.auto || (d.gate && !d.gate.result) ? 1 : 0, r = this.pull.to(k, dt) * 1.35;
    this.arm.rotation.x = r;
    if (t?.act === "lever" || this.t < this.auto) this.hold = { pose: "grip", at: [LEVER[0], LEVER[1] + 0.66 * Math.cos(r), LEVER[2] + 0.66 * Math.sin(r) + 0.1] };
    if (t?.act === "tap" && !t.used) this.hold = { pose: "press", at: [TAPS[t.i]!, 1, 0.24] };
    if (dragged) this.hold = { pose: "hold", out: 0.36, at: [this.own.x.x, this.own.y.x + 0.5, MAKE[2] + 0.2] };
  }
}
