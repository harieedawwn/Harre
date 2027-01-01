/**
 * What one player's hands do, without any picture: the 3D room and the flat one both play on this. Everything shows at once; the room
 * hears of it and its shop is the truth (docs/spec/protocol.md "tea"). Times are match time in ms.
 */
import type { TeaCup, TeaDo, TeaGuest, TeaNo, TeaShop, TugAsk, TugKey, TugResult } from "@harre/core";
import { BAGS, PACK_MS, sameDrink, TANK_FULL, TEA_TOO_FAST_MS, TRAY, type Drink, type TeaStation } from "@harre/core/modes/tea/rules.js";

/** `view`: everything anew, after a phase, a pause or a lost line; `was` = the last answer, if its result got lost */
export type RoomEvent = { t: "shop"; no?: TeaNo } | { t: "judged"; n: number; ok: boolean; key?: TugKey } | { t: "rejected"; qid: string } | { t: "view"; was?: TugResult };
/** The line to the room. `TeaPlayerView` and the frames `shop` and `judged` fill it; `fake.ts` is one that needs no server. */
export interface StationRoom {
  station: TeaStation;
  /** bags are clear */
  clear: boolean;
  avatar: string;
  /** hue and chroma of the quiz (ui/tokens.css) */
  h: number;
  c: number;
  pack: string | null;
  /** match time of the gong */
  len: number;
  shop(): TeaShop;
  /** last action the room has dealt with */
  did(): number;
  now(): number;
  /** the match runs and is not paused */
  running(): boolean;
  /** the next question, already here */
  ask(): TugAsk | null;
  send(n: number, d: TeaDo): void;
  answer(n: number, value: string | string[], elapsed: number): void;
  on(f: (e: RoomEvent) => void): () => void;
}
/** the cup in the hands of Pha chế */
export interface Making { id: number; tea: number | null; level: number; top: number | null; cov: number | null; covered: number; done: boolean; bad: number | null }
export interface Gate { ask: TugAsk; at: number; picked: string | string[] | null; took: number; result: { ok: boolean; key?: TugKey } | null }
export type Fx = "right" | "wrong" | "touch" | "plug" | "pour" | "stop" | "drop" | "squirt" | "lid" | "bin" | "empty" | "shut" | "slide" | "pack" | "ready" | "no" | "sold" | "ask" | "end";

/** tea up to the line, and the cream, by holding */
export const POUR_S = 1.05, SQUIRT_S = 0.65, ENOUGH = 0.85;
/** how long the right answer stays to be read after a wrong one */
const READ_MS = 1500;

export class Desk {
  readonly st: TeaStation;
  make: Making = { id: -1, tea: null, level: 0, top: null, cov: null, covered: 0, done: false, bad: null };
  pouring: number | null = null;
  squirting: number | null = null;
  /** the cup stands under the tap: pictures say when it has got there, without them it is always so */
  under = true;
  /** the same for the bottle over the cup */
  above = true;
  gate: Gate | null = null;
  /** Kho: the pump goes on by itself until the tank is full */
  pumping = false;
  /** who has just said no: seat and when */
  refused: { seat: number; at: number } | null = null;
  private pending: { n: number; d: TeaDo; id: number }[] = [];
  private next = 0;
  private cupNo = -2;
  private view: TeaShop | null = null;
  private rang = false;
  private wasReady = false;
  private over = false;
  private off: () => void;
  private fxs = new Set<(f: Fx, x?: number) => void>();
  private changes = new Set<() => void>();
  constructor(readonly room: StationRoom) {
    this.st = room.station;
    this.off = room.on((e) => this.heard(e));
  }
  dispose() { this.off(); this.fxs.clear(); this.changes.clear(); }
  onFx(f: (f: Fx, x?: number) => void) { this.fxs.add(f); return () => void this.fxs.delete(f); }
  /** orders, cups, tanks or the question have changed */
  onChange(f: () => void) { this.changes.add(f); return () => void this.changes.delete(f); }
  fx(f: Fx, x?: number) { this.fxs.forEach((g) => g(f, x)); }
  private changed() { this.view = null; this.changes.forEach((g) => g()); }

  /** the shop as this player sees it: the room's, and on top what it has not heard of yet */
  shop(): TeaShop {
    if (this.view) return this.view;
    const s = structuredClone(this.room.shop());
    this.pending = this.pending.filter((p) => p.n > this.room.did());
    for (const { d, id } of this.pending) {
      if (d.a === "plug") s.plug = d.tank;
      else if (d.a === "cup" || d.a === "trash") {
        for (const i of [d.tea, d.top === undefined ? -1 : 4 + d.top, d.cov === undefined ? -1 : 8 + d.cov]) if (i >= 0) s.tanks[i] = Math.max(0, s.tanks[i]! - 1);
        if (d.a === "cup") { const g = this.wants(s, d); if (g) { g.made = id; s.cups.push({ id, tea: d.tea, top: d.top, cov: d.cov, at: "tray", slot: 0 }); } }
      } else if (d.a === "pack") { const c = s.cups.find((x) => x.id === d.cup); if (c && c.at === "belt") { c.at = "mach"; s.readyAt = id; } }
      else if (d.a === "give") { const k = s.seats.findIndex((g) => g?.id === d.guest), c = s.cups.find((x) => x.id === d.cup), g = s.seats[k]; if (c && g && sameDrink(c, g)) { s.cups = s.cups.filter((x) => x !== c); s.seats[k] = null; s.left = { seat: k, at: id, guest: g, tip: 0 }; if (s.sold !== null) s.sold++; } }
    }
    return (this.view = s);
  }
  private wants = (s: TeaShop, d: Drink): TeaGuest | undefined => [...s.seats, ...s.queue].find((g): g is TeaGuest => !!g && g.made === null && sameDrink(g, d));
  /** orders nobody has made yet, oldest first */
  orders(): TeaGuest[] { const s = this.shop(); return [...s.seats.filter((g): g is TeaGuest => !!g), ...s.queue].filter((g) => g.made === null).sort((a, b) => a.id - b.id); }
  cups(at: TeaCup["at"]): TeaCup[] { return this.shop().cups.filter((c) => c.at === at); }
  /** portions, the cup in the hand counted in */
  stock(i: number): number { const m = this.make; return this.shop().tanks[i]! - (m.done ? 0 : +(m.tea === i) + +(m.top !== null && 4 + m.top === i) + +(m.cov !== null && 8 + m.cov === i)); }
  jammed(): boolean { return (this.shop().jam[["kho", "pha", "giao"].indexOf(this.st)] ?? 0) > this.room.now(); }
  ready(): boolean { const s = this.shop(); return s.readyAt !== null && this.room.now() >= s.readyAt && this.cups("mach").length > 0; }
  private act(d: TeaDo, id = 0) { const n = Math.max(this.room.did(), this.pending.at(-1)?.n ?? 0) + 1; this.pending.push({ n, d, id }); this.room.send(n, d); this.changed(); }
  private heard(e: RoomEvent): void {
    if (e.t === "view") {
      this.pending = this.pending.filter((p) => p.n > this.room.did());
      const g = this.gate, ask = this.room.ask();
      // what the room has not dealt with is sent again; a second one changes nothing
      if (this.can()) for (const p of this.pending) this.room.send(p.n, p.d);
      if (g && !g.result && ask?.n !== g.ask.n) { if (e.was?.n === g.ask.n) return this.heard({ t: "judged", ...e.was }); this.gate = null; this.pumping = false; }
      else if (g?.picked && !g.result && this.can()) this.room.answer(g.ask.n, g.picked, g.took);
    } else if (e.t === "rejected") {
      // nothing to open any more, or the clock stood still: the question waits for the next pull
      if (this.gate && !this.gate.result && e.qid === String(this.gate.ask.n)) { this.gate = null; this.pumping = false; this.fx("shut"); }
    } else if (e.t === "judged") {
      const g = this.gate;
      if (g && g.ask.n !== e.n) return;
      if (g) { g.result = { ok: e.ok, ...(e.key ? { key: e.key } : {}) }; this.fx(e.ok ? "right" : "wrong"); }
      const now = this.room.now();
      if (e.ok) { this.gate = null; if (this.st === "kho" && this.pumping) this.next = now + 300; if (this.st === "pha") this.fx("slide"); }
      else { this.pumping = false; this.next = now + READ_MS; }
    } else if (e.no) {
      // refused because the clock stood still: it was not counted, and it is given up here too
      if (e.no === "closed") this.pending = [];
      this.fx("shut");
    }
    this.changed();
  }
  private can() { return this.room.running(); }

  // ---------- the handles
  /** pump, lever or button; false = it does not give way */
  pull(): boolean {
    if (!this.can() || this.gate) return false;
    const s = this.shop();
    if (this.jammed()) { this.fx("shut"); return false; }
    if (this.st === "kho" && (s.plug === null || s.tanks[s.plug]! >= TANK_FULL)) { this.fx("shut"); return false; }
    if (this.st === "pha" && !this.cups("tray").length) { this.fx("shut"); return false; }
    if (this.st === "giao" && (!this.ready() || this.cups("bag").length >= BAGS)) { this.fx("shut"); return false; }
    this.pumping = this.st === "kho";
    return this.question();
  }
  private question(): boolean {
    const ask = this.room.ask();
    if (!ask) return false;
    this.gate = { ask, at: performance.now(), picked: null, took: 0, result: null };
    this.fx("ask"); this.changed();
    return true;
  }
  answer(id: string | string[]): void {
    const g = this.gate, elapsed = g ? performance.now() - g.at : 0;
    if (!g || g.picked || elapsed < TEA_TOO_FAST_MS) return;
    g.picked = id; g.took = Math.round(elapsed);
    this.room.answer(g.ask.n, id, g.took);
    this.changed();
  }

  // ---------- Kho
  plug(i: number) { if (!this.can() || this.shop().plug === i) return; this.fx("plug"); this.act({ a: "plug", tank: i }); if (!this.gate) { this.pumping = false; this.next = 0; } }

  // ---------- Pha chế
  pourOn(i: number): boolean {
    const m = this.make;
    if (!this.can() || m.done || this.pouring !== null) return false;
    if (m.tea !== null && (m.tea !== i || m.level >= ENOUGH)) { this.fx("shut"); return false; }
    if (m.tea === null) { if (this.stock(i) < 1) { this.fx("empty", i); return false; } m.tea = i; this.act({ a: "pour", tea: i }); }
    this.pouring = i; this.fx("pour");
    return true;
  }
  pourOff() { if (this.pouring !== null) { this.pouring = null; this.fx("stop"); } }
  drop(i: number): boolean {
    const m = this.make;
    if (!this.can() || m.done || m.top !== null || m.level < ENOUGH) { this.fx("shut"); return false; }
    if (this.stock(4 + i) < 1) { this.fx("empty", 4 + i); return false; }
    this.pourOff(); m.top = i; this.fx("drop"); this.changed();
    return true;
  }
  squirtOn(i: number): boolean {
    const m = this.make;
    if (!this.can() || m.done || this.squirting !== null) return false;
    if (m.top === null || (m.cov !== null && m.cov !== i)) { this.fx("shut"); return false; }
    if (m.cov === null) { if (this.stock(8 + i) < 1) { this.fx("empty", 8 + i); return false; } m.cov = i; this.changed(); }
    this.squirting = i; this.fx("squirt");
    return true;
  }
  squirtOff() { this.squirting = null; }
  /** the cup that was begun goes into the bin with what is in it */
  trash(): boolean {
    const m = this.make;
    if (!this.can() || m.tea === null || m.done || m.bad !== null) return false;
    this.pouring = this.squirting = null; this.fx("bin");
    this.act({ a: "trash", tea: m.tea, ...(m.top === null ? {} : { top: m.top }), ...(m.cov === null ? {} : { cov: m.cov }) });
    this.blank();
    return true;
  }
  private blank() { this.make = { id: this.cupNo--, tea: null, level: 0, top: null, cov: null, covered: 0, done: false, bad: null }; }

  // ---------- Giao
  put(c: TeaCup): boolean {
    if (!this.can() || c.at !== "belt" || this.cups("mach").length || this.jammed()) { this.fx("shut"); return false; }
    this.fx("pack"); this.wasReady = false; this.act({ a: "pack", cup: c.id }, this.room.now() + PACK_MS);
    return true;
  }
  give(c: TeaCup, seat: number): boolean {
    const g = this.shop().seats[seat];
    if (!this.can() || !g || g.sat === null || c.at !== "bag") return false;
    const ok = sameDrink(c, g), now = this.room.now();
    if (!ok) { this.refused = { seat, at: now }; this.fx("no", seat); } else this.fx("sold", seat);
    this.act({ a: "give", cup: c.id, guest: g.id }, now);
    return ok;
  }

  // ---------- time; dt in seconds
  tick(dt: number) {
    const now = this.room.now(), m = this.make;
    if (now >= this.room.len && !this.over) { this.over = true; this.pouring = this.squirting = null; this.gate = null; this.pumping = false; this.fx("end"); this.changed(); }
    if (!this.can()) return;
    if (this.pouring !== null && this.under) { m.level = Math.min(1, m.level + dt / POUR_S); if (m.level >= 1) this.pourOff(); }
    if (this.squirting !== null && this.above) { m.covered = Math.min(1, m.covered + dt / SQUIRT_S); if (m.covered >= 1) { this.squirting = null; m.done = true; this.fx("lid"); } }
    if (m.done && m.bad === null) {
      const d = { tea: m.tea!, top: m.top!, cov: m.cov! };
      if (!this.wants(this.shop(), d)) { m.bad = now; this.fx("bin"); this.act({ a: "cup", ...d }, m.id); }
      else if (this.cups("tray").length < TRAY) { this.act({ a: "cup", ...d }, m.id); this.blank(); }
    } else if (m.bad !== null && now - m.bad > 550) this.blank();
    const g = this.gate;
    if (g?.result && now >= this.next) { this.gate = null; this.changed(); }
    if (!this.gate && this.pumping && this.next && now >= this.next) {
      this.next = 0;
      const s = this.shop();
      if (s.plug !== null && s.tanks[s.plug]! < TANK_FULL && !this.jammed()) this.question(); else { this.pumping = false; this.changed(); }
    }
    if (this.st === "giao") { const r = this.ready(); if (r && !this.wasReady) this.fx("ready"); this.wasReady = r; }
    this.rang ||= now >= this.room.len;
  }
}
