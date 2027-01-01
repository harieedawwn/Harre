/**
 * The hands of somebody in a shop, played again from what the shop says: a room without a line, whose ghost (play/station/ghost.ts) does what they have
 * just done. The shop it shows runs a moment behind the real one: first the movement, then what it has changed. No question ever comes up in it.
 */
import type { TeaCup, TeaShop } from "@harre/core";
import type { TeaStation } from "@harre/core/modes/tea/rules.js";
import { Desk, ENOUGH, type RoomEvent, type StationRoom } from "../../play/station/desk";
import type { Brain, Ghost, Move } from "../../play/station/ghost";

/** so far behind, it leaps */
const LATE = 3600;
export interface ReplayOptions { station: TeaStation; clear: boolean; avatar: string; h: number; c: number; ms: () => number }
export class Replay implements StationRoom {
  readonly station: TeaStation; readonly clear: boolean; readonly avatar: string; readonly h: number; readonly c: number; readonly pack = null; readonly len = Infinity;
  readonly desk: Desk;
  private line: { at: number; shop: TeaShop }[] = [];
  private sent = 0;
  private done = 0;
  private ears = new Set<(e: RoomEvent) => void>();
  constructor(private o: ReplayOptions, private shown: TeaShop) {
    this.station = o.station; this.clear = o.clear; this.avatar = o.avatar; this.h = o.h; this.c = o.c;
    this.desk = new Desk(this);
  }
  shop = () => this.shown;
  did = () => this.done;
  now = () => this.o.ms();
  running = () => true;
  ask = () => null;
  send(n: number) { this.sent = n; }
  answer() { /* nobody asks */ }
  on(f: (e: RoomEvent) => void) { this.ears.add(f); return () => void this.ears.delete(f); }
  /** what the shop says now; `quiet` = nobody looks yet, it just is so */
  hear(shop: TeaShop, quiet: boolean) { if (shop === (this.line.at(-1)?.shop ?? this.shown)) return; this.line.push({ at: this.now(), shop }); if (quiet) while (this.line.length) this.apply(); }
  /** one step back: what has just begun is still to come */
  back(shop: TeaShop) { this.line = []; this.shown = shop; this.ears.forEach((f) => f({ t: "shop" })); }
  private apply() {
    const x = this.line.shift(); if (!x) return;
    const was = this.shown, d = this.desk; this.shown = x.shop; this.done = this.sent;
    // the pump and the stamp answer to what has happened
    if (this.station === "kho" && x.shop.tanks.some((n, i) => n > was.tanks[i]! + 1)) { d.pumping = false; d.fx("right"); }
    if (this.station === "giao" && x.shop.cups.some((c) => c.at === "bag" && was.cups.some((y) => y.id === c.id && y.at === "mach"))) d.fx("right");
    this.ears.forEach((f) => f({ t: "shop" }));
  }
  private fresh = (x: TeaShop): TeaCup | undefined => x.cups.find((c) => !this.shown.cups.some((y) => y.id === c.id));
  /** the hands: what this station has done between what is shown and what comes next */
  readonly brain: Brain = (g) => {
    const me = this, d = this.desk, was = this.shown;
    if (this.line[0] && this.now() - this.line[0].at > LATE) { while (this.line[0] && this.now() - this.line[0].at > LATE / 2) this.apply(); d.make.tea = null; d.make.top = d.make.cov = null; d.make.level = d.make.covered = 0; return null; }
    const x = this.line[0]?.shop, then = function* (m: Move): Move { yield* m; me.apply(); };
    if (this.station === "pha") {
      const m = d.make, cup = x && this.fresh(x);
      if (x && cup) return then(this.finish(g, cup));
      if (x && x.bin && x.bin.at !== was.bin?.at) return then(m.tea === null ? still() : g.trash());
      if (x && was.cups.some((c) => c.at === "tray" && x.cups.some((y) => y.id === c.id && y.at === "belt"))) return then(g.lever());
      if (x && x.brew === null && was.brew !== null && m.tea !== null) return then(g.trash());
      if (x) { const pour = x.brew !== null && x.brew !== was.brew; if (pour && (m.tea === null || m.tea === x.brew)) { this.apply(); return g.pour(x.brew!); } this.apply(); return null; }
      // the topping is clear as soon as one order alone has this tea
      const open = m.tea === null || m.done ? [] : d.orders().filter((o) => o.tea === m.tea);
      return m.level >= ENOUGH && m.top === null && open.length === 1 && d.stock(4 + open[0]!.top) >= 1 ? g.drop(open[0]!.top) : null;
    }
    if (!x) return null;
    if (this.station === "kho") {
      if (x.plug !== null && x.plug !== was.plug) return then(g.plug(x.plug));
      if (x.tanks.some((n, i) => n > was.tanks[i]! + 1) && !d.pumping) return then(g.pump());
    } else {
      const at = (id: number) => was.cups.find((c) => c.id === id)?.at, packed = x.cups.find((c) => c.at === "mach" && at(c.id) === "belt"), bagged = x.cups.find((c) => c.at === "bag" && at(c.id) === "mach"), sold = x.left && x.left.at !== was.left?.at ? x.left : null;
      if (sold) { const c = was.cups.find((y) => y.at === "bag" && !x.cups.some((z) => z.id === y.id)); if (c && was.seats[sold.seat]?.id === sold.guest.id) return then(g.give(c, sold.seat)); }
      if (packed) return then(g.pack(was.cups.find((c) => c.id === packed.id)!));
      if (bagged) return then(g.button());
    }
    this.apply();
    return null;
  };
  private *finish(g: Ghost, c: TeaCup): Move {
    const m = this.desk.make;
    if (m.tea !== null && (m.tea !== c.tea || (m.top !== null && m.top !== c.top))) yield* g.trash();
    if (this.desk.make.level < ENOUGH) yield* g.pour(c.tea);
    if (this.desk.make.top === null) yield* g.drop(c.top);
    yield* g.cover(c.cov);
  }
}
function* still(): Move { yield 0.05; }
