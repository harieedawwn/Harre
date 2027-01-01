/**
 * When the stage looks over somebody's shoulder ("Góc nhìn người chơi"), and whose. Only the clock of the match and the two shops decide; no pictures here.
 * docs/spec/tea.md has the rules; tools/3d/tea/pov.mjs plays them over recorded matches.
 */
import type { TeaShop } from "@harre/core";
import { sameDrink, TEA_DECIDER_MS } from "@harre/core/modes/tea/rules.js";

export const POV = { /** nobody of the class at a counter for so long */ quiet: 3000, /** not before, and over by so long before the gong */ from: 15_000, till: 30_000, /** from the end of one to the next */ apart: 20_000, most: 3, /** it lasts from … to: it goes when the hands have nothing in them */ min: 7000, max: 9000, /** one who does nothing for so long lets the next one go first */ patience: 15_000 };
export interface Worker { id: string; /** a real person at this station, and online */ on: boolean }
export interface Who { side: 0 | 1; k: 0 | 1 | 2; id: string }
type Shops = readonly [TeaShop, TeaShop];

/** somebody of the class stands at a counter or is on the way to it */
export const pupilAt = (shops: Shops) => shops.some((s) => s.seats.some((g) => g?.who));
/** something begins that is worth a look: the hose moves, a cup is begun, a bag can be handed over */
export function begins(k: number, was: TeaShop, now: TeaShop, ms: number): boolean {
  if (k === 0) return now.plug !== null && now.plug !== was.plug;
  if (k === 1) return now.brew !== null && now.brew !== was.brew;
  const ripe = (s: TeaShop) => s.cups.filter((c) => c.at === "bag" && s.seats.some((g) => g && g.sat !== null && g.sat <= ms && sameDrink(g, c))).map((c) => c.id), old = ripe(was);
  return ripe(now).some((id) => !old.includes(id)) || (was === now && old.length > 0);
}

export class Pov {
  /** who is next: their room is built ahead */
  next: Who | null = null;
  /** who is seen now, and since when (match time) */
  now: (Who & { at: number }) | null = null;
  private seen = new Map<string, number>();
  private shown = 0;
  private side: 0 | 1 = 0;
  private free = 0;
  private ended = -Infinity;
  private waits = 0;
  private passed = new Set<string>();
  /** the next match; who has been seen stays known for the whole tournament */
  match(side: 0 | 1) { this.next = this.now = null; this.shown = 0; this.side = side; this.free = 0; this.ended = -Infinity; this.waits = 0; this.passed.clear(); }
  private pick(people: readonly (readonly Worker[])[]): Who | null {
    const all = [0, 1].flatMap((side) => people[side]!.flatMap((p, k) => (p.on ? [{ side: side as 0 | 1, k: k as 0 | 1 | 2, id: p.id, n: this.seen.get(p.id) ?? 0 }] : [])));
    // never the same one twice before the others; of those the shop whose turn it is, and there the one who begins things most often
    for (const side of [this.side, (1 - this.side) as 0 | 1]) {
      const here = all.filter((p) => p.side === side), least = Math.min(...here.map((p) => p.n)), list = here.filter((p) => p.n === least), fresh = list.filter((p) => !this.passed.has(p.id));
      if (!fresh.length) list.forEach((p) => this.passed.delete(p.id));
      const one = [1, 2, 0].map((k) => (fresh.length ? fresh : list).find((p) => p.k === k)).find(Boolean);
      if (one) return { side: one.side, k: one.k, id: one.id };
    }
    return null;
  }
  /** one picture later: `was` and `shops` are the shops before and now, `ready` = the room of `next` stands, `idle` = the hands hold nothing */
  tick(ms: number, len: number, was: Shops, shops: Shops, people: readonly (readonly Worker[])[], ready: boolean, idle: boolean): "in" | "out" | null {
    const busy = pupilAt(shops);
    if (busy) this.free = ms;
    if (this.now) {
      const t = ms - this.now.at, on = people[this.now.side]![this.now.k]!;
      if (!busy && on.on && on.id === this.now.id && t < POV.max && !(t >= POV.min && idle)) return null;
      this.ended = ms; this.side = (1 - this.now.side) as 0 | 1; this.now = null; this.passed.clear();
      return "out";
    }
    if (len <= TEA_DECIDER_MS || this.shown >= POV.most || ms > len - POV.till - POV.max) { this.next = null; return null; }
    const gone = this.next && (!people[this.next.side]![this.next.k]!.on || people[this.next.side]![this.next.k]!.id !== this.next.id);
    if (!this.next || gone || (this.waits && ms - this.waits > POV.patience)) { if (this.next && !gone) this.passed.add(this.next.id); this.waits = 0; this.next = this.pick(people); }
    const n = this.next;
    if (!n || ms < POV.from || ms - this.ended < POV.apart || ms - this.free < POV.quiet || !ready) return null;
    this.waits ||= ms;
    if (!begins(n.k, was[n.side], shops[n.side], ms)) return null;
    this.now = { ...n, at: ms }; this.next = null; this.waits = 0; this.shown++; this.seen.set(n.id, (this.seen.get(n.id) ?? 0) + 1);
    return "in";
  }
}
