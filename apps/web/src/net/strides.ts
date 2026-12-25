/**
 * The race on the projector and on every phone: who runs, and how since when. A stride comes past the page; the page is drawn anew only
 * for a view. Places are computed here, with the same function as in the room, for any moment.
 */
import { useEffect, useMemo } from "react";
import { runAt, standings, type Pace } from "@harre/core/modes/race/pace.js";

export interface Runner { id: string; name: string; k: Pace; done: number | null }
export interface Stride { id: string; k: Pace }
const ears = new Set<(m: Stride) => void>();
/** strides since the last view: one that comes while the page still draws that view is not lost */
const since = new Map<string, Pace>();
export const strideBus = {
  push(m: Stride) { since.set(m.id, m.k); ears.forEach((f) => f(m)); },
  /** a view has come: it knows everything before it */
  view: () => since.clear(),
};

export class Field {
  constructor(readonly list: Runner[], readonly track: number, readonly openAt: number, readonly pausedAt: number | null) {}
  /** the clock of the race */
  at = (now: number) => this.pausedAt ?? now;
  now(now: number) { return standings(this.list, this.at(now)); }
  one(id: string, now: number) { const r = this.list.find((x) => x.id === id); return r && { ...runAt(r.k, this.at(now)), r }; }
  stride(m: Stride) { const r = this.list.find((x) => x.id === m.id); if (r) r.k = m.k; }
}
export function useField(v: { runners: readonly Runner[]; track: number; openAt: number; pausedAt: number | null }): Field {
  const f = useMemo(() => new Field(v.runners.map((r) => ({ id: r.id, name: r.name, done: r.done, k: since.get(r.id) ?? r.k })), v.track, v.openAt, v.pausedAt), [v]);
  useEffect(() => {
    since.forEach((k, id) => f.stride({ id, k }));
    const on = (m: Stride) => f.stride(m);
    ears.add(on);
    return () => void ears.delete(on);
  }, [f]);
  return f;
}
