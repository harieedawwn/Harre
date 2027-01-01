/** Giao: three people at the counter, the packing machine, its button, the belt, a ledge for the bags. */
import * as THREE from "three";
import type { TeaCup, TeaGuest } from "@harre/core";
import { BAGS as ROOM_FOR, PACK_MS, WALK_MS } from "@harre/core/modes/tea/rules.js";
import { AvatarFactory, loadIfPresent, type Avatar } from "../../three/avatars";
import { lights } from "../../three/look";
import { BagGeometry, SEAL_AT } from "../../three/tea/bag";
import type { Kit } from "../../three/tea/kit";
import { solid } from "../../three/tea/look";
import { BAG, BAG_S, BAGS, BELT, BELT_S, BUTTON, COUNTER, GUEST, MACHINE as M, SEATS_X } from "../../three/tea/place";
import type { Desk, Fx } from "./desk";
import { clamp, ease, Spring, World, type Lesson, type Options, type P3, type Touch } from "./world";

const DECK = M.y + M.h, FLOOR = M.y + M.floor + 0.012, FRONT = M.z + M.d / 2, LAMPS = 5, OFF = new THREE.Color("#3a3433"), WARM = new THREE.Color("#ffb54a"), GREEN = new THREE.Color("#4be07c");
interface Person { a: Avatar; id: number; seat: number; gone: boolean; no: number }
export class Giao extends World {
  /** the cup inside and how far the machine has got with it, 0 … 1 */
  private inside: { c: TeaCup; w: number } | null = null;
  private stamped = -9;
  private ready = new Spring(0, 0.1);
  private bag: BagGeometry;
  private bagMesh: THREE.Mesh;
  private paper: THREE.Material | null = null;
  private bagIn = new Spring(1, 0.1);
  private last = "";
  private lift: THREE.Mesh;
  private grips: THREE.Mesh[];
  private stamp: THREE.Mesh;
  private pane: THREE.Mesh;
  private paneY = new Spring(0, 0.08);
  private bulbs: THREE.InstancedMesh;
  private bulbM = solid();
  private cap: THREE.Mesh;
  private capM = solid();
  private pushed = new Spring(0, 0.05);
  private auto = 0;
  private people: Person[] = [];
  private factory: AvatarFactory | null = null;
  /** ids somebody was made for, and who waits outside already dressed */
  private known = new Set<number>();
  private dressed = new Map<number, Avatar>();
  private sewing = false;
  private given = new Map<number, { seat: number; t: number }>();
  /** a bag that was tapped waits for a tap on somebody */
  private chosen: number | null = null;
  private dead = false;
  constructor(box: HTMLElement, kit: Kit, desk: Desk, o: Options) {
    super(box, kit, desk, o);
    this.mesh("room_giao", [0, 0, 0], kit.room);
    this.bag = new BagGeometry({ shut: 0, fold: 0, seal: 0 }, desk.room.clear);
    this.bagMesh = new THREE.Mesh(this.bag, desk.room.clear ? [this.film(), kit.solid] : (this.paper = solid(false, true))); this.bagMesh.renderOrder = desk.room.clear ? 3 : 0; this.bagMesh.frustumCulled = false; this.scene.add(this.bagMesh);
    this.lift = this.mesh("lift"); this.grips = [this.mesh("grip"), this.mesh("grip")]; this.grips[0]!.rotation.y = Math.PI; this.stamp = this.mesh("stamp");
    this.pane = new THREE.Mesh(new THREE.PlaneGeometry(M.w - 0.36, M.h - 0.3), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }", fragmentShader: "varying vec2 u; void main(){ float d = u.x*1.05 - u.y*.5, e = min(min(u.x, 1. - u.x), min(u.y, 1. - u.y)); float a = smoothstep(.0, .02, d)*smoothstep(.17, .15, d)*.2 + smoothstep(.2, .22, d)*smoothstep(.27, .25, d)*.13 + smoothstep(.018, .008, e)*.3; gl_FragColor = vec4(1., 1., 1., a + .03); }" }));
    this.pane.renderOrder = 5; this.scene.add(this.pane);
    this.bulbs = new THREE.InstancedMesh(kit.geo.lamp, this.bulbM, LAMPS); this.bulbs.frustumCulled = false; const q = new THREE.Matrix4();
    for (let i = 0; i < LAMPS; i++) { this.bulbs.setMatrixAt(i, q.makeTranslation(M.x - 0.28 + i * 0.14, DECK - 0.06, FRONT + 0.008)); this.bulbs.setColorAt(i, OFF); } this.scene.add(this.bulbs);
    this.cap = this.mesh("cap", [0, 0, 0], this.capM); this.cap.rotation.x = 1.12;
    this.look = [0, 0, 0]; this.asked = [-0.1, -0.85, 0]; this.idle = [1.34, 0.16, 2];
    const { sun, fill } = lights(6, 0, 0); sun.castShadow = false; this.scene.add(sun, sun.target, fill);
  }
  override dispose() { this.dead = true; for (const a of [...this.people.map((p) => p.a), ...this.dressed.values()]) { a.root.removeFromParent(); a.dispose(); } if (!this.o.guest) this.factory?.release(); super.dispose(); this.bag.dispose(); this.paper?.dispose(); this.pane.geometry.dispose(); (this.pane.material as THREE.Material).dispose(); this.bulbM.dispose(); this.capM.dispose(); }

  // ---------- people
  protected override async prepare() {
    const host = this.o.guest?.people;
    if (host) { this.factory = host; for (const g of this.desk.shop().seats) if (g) await this.dress(g); return this.crowd(0); }
    try {
      const [f, more] = await Promise.all([AvatarFactory.light(), loadIfPresent("/3d/avatar/moves.glb")]);
      // the dressing room's light set knows no walking
      for (const clip of more?.animations ?? []) { const x = clip.userData as { speed?: number; loop?: boolean }; f.clips.set(clip.name, { clip, speed: x.speed ?? 0, loop: !!x.loop }); }
      if (this.dead || !f.clips.has("Walk")) return;
      this.factory = f;
      for (const g of this.desk.shop().seats) if (g) await this.dress(g);
      this.crowd(0);
    } catch { /* the notes alone say who wants what */ }
  }
  private async dress(g: TeaGuest) {
    const f = this.factory; if (!f || this.known.has(g.id)) return; this.known.add(g.id); this.sewing = true;
    try { if (!this.o.guest) await f.need(g.avatar); if (this.dead) return; const a = f.spawn(g.avatar, g.name ?? "", { scale: GUEST.s, id: `g${g.id}` }); a.onGround = () => GUEST.y; a.mesh.castShadow = false; a.root.visible = false; this.scene.add(a.root); this.dressed.set(g.id, a); } catch { /* without a figure */ } finally { this.sewing = false; }
  }
  private welcome(g: TeaGuest, seat: number) {
    const a = this.dressed.get(g.id); if (!a) return; this.dressed.delete(g.id); a.root.visible = true;
    const x = SEATS_X[seat]!, side = seat === 0 ? -1 : 1, late = this.desk.room.now() - (g.sat ?? 0);
    if (late > 400 || g.sat === 0) a.place(x, GUEST.z, 0); else { const from = { x: side * 2.5, z: GUEST.z - 0.28 }; a.place(from.x, from.z, -side * Math.PI / 2); a.moveTo([from, { x: x + side * 0.35, z: GUEST.z - 0.2 }, { x, z: GUEST.z }], Math.abs(from.x - x) / (WALK_MS / 1000) * 1.25, () => a.face3(0)); }
    this.people.push({ a, id: g.id, seat, gone: false, no: -9 });
  }
  private crowd(dt: number) {
    const s = this.desk.shop();
    s.seats.forEach((g, k) => { if (g && g.sat !== null) this.welcome(g, k); });
    if (this.factory && !this.sewing) { const g = [...s.seats, ...s.queue.slice(0, 2)].find((q) => q && !this.known.has(q.id)); if (g) void this.dress(g); }
    for (const p of this.people) {
      if (!p.gone && s.seats[p.seat]?.id !== p.id) { p.gone = true; const side = p.seat === 0 ? -1 : 1, r = p.a.root.position; p.a.play("Cheer", { fade: 0.1 }); setTimeout(() => { if (!this.dead) p.a.moveTo([{ x: r.x, z: r.z }, { x: r.x + side * 0.3, z: GUEST.z - 0.24 }, { x: side * 2.7, z: GUEST.z - 0.3 }], 2.1, () => { p.seat = -1; }); }, 420); }
      p.a.update(dt);
      const t = this.t - p.no; if (t < 0.7) p.a.root.rotation.y += Math.sin(t * 24) * 0.38 * (1 - t / 0.7);
    }
    this.people = this.people.filter((p) => { if (p.seat >= 0) return true; p.a.root.removeFromParent(); p.a.dispose(); return false; });
  }

  // ---------- fingers
  private seatAt(t: Touch): number | null { const [x, y] = this.at(t.now, GUEST.z + 0.3); if (y < COUNTER - 0.35 || y > 3) return null; let b = 0; SEATS_X.forEach((s, i) => { if (Math.abs(x - s) < Math.abs(x - SEATS_X[b]!)) b = i; }); return Math.abs(x - SEATS_X[b]!) < 0.6 ? b : null; }
  private overMachine(t: Touch) { const [x, y] = this.at(t.now, M.z); return Math.abs(x - M.x) < M.w / 2 + 0.15 && y > M.y && y < DECK + 0.95; }
  private cup(id: number) { return this.desk.shop().cups.find((c) => c.id === id); }
  protected press(t: Touch) { if (t.act === "button") this.go(); if (t.act === "seat" && this.chosen !== null) { const c = this.cup(this.chosen); this.chosen = null; if (c) this.hand2(c, t.i); } }
  protected drop(t: Touch) {
    const c = this.cup(t.i);
    if (t.act === "cup" && c && (!t.moved || this.overMachine(t))) { if (this.desk.put(c)) this.learned("cup"); }
    if (t.act === "bag" && c) { if (!t.moved) this.chosen = this.chosen === c.id ? null : c.id; else { const k = this.seatAt(t); if (k !== null) this.hand2(c, k); } }
  }
  private hand2(c: TeaCup, seat: number) { this.chosen = null; if (this.desk.give(c, seat)) { this.given.set(c.id, { seat, t: this.t }); this.learned("bag"); } }
  private go() { this.auto = this.t + 0.16; if (this.desk.pull()) this.learned("button"); }
  protected fx(f: Fx, x?: number) { if (f === "right") this.stamped = this.t; if (f === "no") { const p = this.people.find((q) => q.seat === x && !q.gone); if (p) p.no = this.t; } }
  protected override lessonNow(): Lesson | null {
    const d = this.desk, top: P3 = [M.x, DECK + 0.5, M.z + 0.3], b = d.cups("bag")[0], c = d.cups("belt")[0];
    if (d.ready()) return { id: "button", pose: "press", from: [BUTTON[0], BUTTON[1] - 0.3, 1.5], to: [BUTTON[0], BUTTON[1] + 0.05, BUTTON[2] + 0.05] };
    if (b) { const k = d.shop().seats.findIndex((g) => g?.tea === b.tea && g.top === b.top && g.cov === b.cov), p = BAGS[b.slot]!; return k < 0 ? null : { id: "bag", pose: "hold", from: [p[0], p[1] + 0.3, p[2] + 0.2], to: [SEATS_X[k]!, 0.9, -0.4] }; }
    return c && !d.cups("mach").length ? { id: "cup", pose: "hold", from: [BELT[0]![0], BELT[0]![1] + 0.3, BELT[0]![2] + 0.2], to: top } : null;
  }

  protected frame(dt: number) {
    const d = this.desk, s = d.shop(), t = this.touch, jam = d.jammed(), shake = jam ? Math.sin(this.t * 58) * 0.014 : 0;
    this.crowd(dt);
    // ---------- what is inside
    const mach = d.cups("mach")[0], sealing = this.t - this.stamped < 0.26;
    if (mach && this.inside?.c.id !== mach.id && !sealing) { if (this.inside) { /* the one before has left */ } this.inside = { c: mach, w: 0 }; }
    const q = this.inside, still = q && (mach?.id === q.c.id || sealing);
    if (q && still) { const g = this.things.get(q.c.id)?.thing, near = !g || q.w > 0 || g.far([M.x, DECK + 0.02, M.z]) < 0.09; if (near) q.w = Math.min(1, q.w + dt / (PACK_MS * 0.00078)); }
    else if (q && s.cups.some((c) => c.id === q.c.id && c.at === "belt")) { q.w -= dt / 0.55; if (q.w <= 0) this.inside = null; }
    else if (q) { this.inside = null; this.bagIn.set(0); this.last = ""; }
    const w = this.inside?.w ?? 0, down = ease(w / 0.5), fold = clamp((w - 0.55) / 0.38), pressT = this.t - this.stamped, seal = sealing ? clamp((pressT - 0.09) / 0.07) : 0;
    const key = `${fold.toFixed(3)},${seal.toFixed(2)}`; if (key !== this.last) { this.last = key; this.bag.shape({ shut: clamp(fold / 0.5), fold: clamp((fold - 0.42) / 0.58), seal }); }
    this.bagMesh.position.set(M.x + shake, FLOOR, M.z); this.bagMesh.scale.setScalar(Math.max(0.001, M.s * this.bagIn.to(1, dt)));
    const low = DECK + 0.02 + (FLOOR + 0.02 - DECK - 0.02) * down;
    this.lift.position.set(M.x + shake, low - 0.004, M.z - ease((w - 0.46) / 0.07) * 0.34);
    const hug = ease((w - 0.5) / 0.14) * (sealing ? 1 - ease((pressT - 0.12) / 0.12) : 1), gy = FLOOR + (BAG.pinch + 0.16 - 0.12 * ease(fold)) * M.s;
    this.grips.forEach((g, i) => { const side = i ? 1 : -1; g.position.set(M.x + shake + side * (0.4 - 0.125 * hug), gy, M.z); });
    const hit = sealing ? Math.sin(clamp(pressT / 0.24) * Math.PI) : 0;
    this.stamp.position.set(M.x + shake, FLOOR + SEAL_AT.y * M.s + 0.5 * (1 - Math.min(1, hit * 1.6)), M.z + BAG.d * M.s + 0.014 + 0.1 * (1 - hit));
    const open = [...this.things.values()].some((g) => g.bag && Math.abs(g.thing.x.x - M.x) < 0.5 && g.thing.y.x < DECK - 0.1 && g.thing.z.x < 0.9);
    this.pane.position.set(M.x + shake, M.y + M.h / 2 - 0.01 - 0.98 * this.paneY.to(open ? 1 : 0, dt), FRONT - 0.02); this.pane.scale.y = 1;
    this.pane.visible = this.paneY.x < 0.92;
    // ---------- lamps and the button
    const ready = d.ready() && w > 0.98, lit = ready || sealing ? LAMPS : Math.floor(w * LAMPS + 0.02);
    for (let i = 0; i < LAMPS; i++) this.bulbs.setColorAt(i, i >= lit || jam ? OFF : ready || sealing ? GREEN : WARM); this.bulbs.instanceColor!.needsUpdate = true;
    const full = d.cups("bag").length >= ROOM_FOR, on = this.ready.to(ready && !full && !d.gate ? 1 : 0, dt), glow = on * (1 + 0.16 * Math.sin(this.t * 5));
    (this.capM.uniforms.uTint!.value as THREE.Color).setRGB(0.03 + 0.1 * glow, 0.13 + 1.0 * glow, 0.06 + 0.26 * glow, THREE.LinearSRGBColorSpace);
    const push = this.pushed.to(t?.act === "button" || this.t < this.auto || d.gate ? 1 : 0, dt), out = 0.2 - 0.06 * push; this.cap.position.set(BUTTON[0], BUTTON[1] + 0.436 * out, BUTTON[2] - 0.14 + 0.9 * out);
    if (t?.act === "button" || this.t < this.auto) this.hold = { pose: "press", at: [BUTTON[0], BUTTON[1] + 0.12, BUTTON[2] + 0.1 - 0.05 * push] };
    this.cough(jam ? [M.x, DECK - 0.05, M.z + 0.1] : null);
    // ---------- cups and bags
    this.spots = [{ act: "machine", i: 0, x: M.x, y: M.y + M.h / 2, z: M.z, w: 0.01, h: 0.01 }, { act: "button", i: 0, x: BUTTON[0], y: BUTTON[1], z: BUTTON[2], w: 0.95, h: 0.95 }, ...SEATS_X.map((x, i) => ({ act: "seat", i, x, y: 1.1, z: GUEST.z, w: 1, h: 1.9 }))];
    const belt = d.cups("belt"), keep = new Set<number>();
    belt.forEach((c, i) => {
      const b = BELT[Math.min(i, BELT.length - 1)]!, g = this.thing(c, false, [b[0] + 2.4, b[1], b[2]], BELT_S); keep.add(c.id); g.o.visible = this.inside?.c.id !== c.id || d.room.clear || w < 0.56;
      if (this.inside?.c.id === c.id) { g.jump([M.x + shake, low, M.z], M.s); return; }
      if (t?.act === "cup" && t.i === c.id && t.moved) { const p = this.at(t.now, 1.35); g.go([p[0], p[1] - 0.25, 1.35], BELT_S * 1.1, dt, 0.035); this.hold = { pose: "hold", out: 0.17, at: [g.x.x, g.y.x + 0.28, 1.4] }; }
      else { g.go(b, BELT_S, dt); this.shade(g.x.x, b[1], b[2], g.y.x < b[1] + 0.3 ? 0.24 : 0); if (t?.act === "cup" && t.i === c.id) this.hold = { pose: "hold", out: 0.17, at: [b[0], b[1] + 0.28, b[2] + 0.08] }; }
      this.spots.push({ act: "cup", i: c.id, x: b[0], y: b[1] + 0.3, z: b[2], w: 0.5, h: 0.9 });
    });
    if (this.inside && still) {
      const c = this.inside.c, g = this.thing(c, false, BELT[0]!, BELT_S), W = this.inside.w; keep.add(c.id);
      if (W > 0) g.jump([M.x + shake, low, M.z], M.s); else { const far = Math.abs(g.x.x - M.x) + Math.abs(g.z.x - M.z); g.go([M.x, DECK + 0.02 + Math.min(0.7, far * 0.9), M.z], M.s, dt, 0.06); }
      const cup = this.things.get(c.id); if (cup) cup.thing.o.visible = d.room.clear || w < 0.56;
    }
    for (const c of d.cups("bag")) {
      if (this.inside?.c.id === c.id && still) continue;
      const p = BAGS[c.slot] ?? BAGS[0]!, g = this.thing(c, true, [M.x, FLOOR, M.z], M.s); keep.add(c.id); this.things.get(c.id)!.thing.o.visible = true;
      if (t?.act === "bag" && t.i === c.id && t.moved) { const v = this.at(t.now, 0.9), who = this.seatAt(t) !== null; /* in front of somebody it stays below the face */ g.go([v[0], who ? Math.min(v[1] - 0.5, -0.12) : v[1] - 0.5, 0.9], BAG_S * (who ? 0.84 : 1.06), dt, who ? 0.06 : 0.035); this.hold = { pose: "hold", out: who ? 0.16 : 0.2, at: [g.x.x, g.y.x + (who ? 0.32 : 0.4), 1.0] }; }
      else {
        // out through the front, then up to the ledge
        const inM = g.z.x < 0.72 && Math.abs(g.x.x - M.x) < 0.3 && g.y.x < DECK - 0.15;
        g.go(inM ? [M.x, FLOOR + 0.02, 1.0] : [p[0], p[1] + (this.chosen === c.id ? 0.14 : 0) + Math.min(0.3, Math.abs(g.x.x - p[0]) * 0.3), Math.abs(g.x.x - p[0]) > 0.16 || g.y.x < p[1] - 0.05 ? 0.85 : p[2]], BAG_S, dt, inM ? 0.07 : 0.1);
        this.shade(p[0], p[1], p[2], g.far(p) < 0.3 ? 0.26 : 0);
        if (t?.act === "bag" && t.i === c.id) this.hold = { pose: "hold", out: 0.2, at: [p[0], p[1] + 0.4, p[2] + 0.12] };
      }
      this.spots.push({ act: "bag", i: c.id, x: p[0], y: p[1] + 0.36, z: p[2], w: 0.44, h: 0.95 });
    }
    for (const [id, v] of this.given) {
      const g = this.things.get(id)?.thing, who = this.people.find((p) => p.seat === v.seat && p.gone), x = who ? who.a.root.position.x : SEATS_X[v.seat]!; if (!g || this.t - v.t > 2.2 || Math.abs(x) > 2.4) { this.given.delete(id); continue; }
      keep.add(id); g.go([x, GUEST.y + 0.72, (who ? who.a.root.position.z : GUEST.z) + 0.42], BAG_S * 0.86, dt, 0.08);
    }
    this.keep(keep);
    if (this.chosen !== null && !d.cups("bag").some((c) => c.id === this.chosen)) this.chosen = null;
    this.shade(M.x, M.y, M.z, 0.95);
  }
}
