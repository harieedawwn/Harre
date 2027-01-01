/**
 * The bubble tea shops on their way from the socket to the screen, past the page: the page is drawn anew only for a view. The projector hears of both
 * shops, a player of the own one, the class of free places.
 */
import { useEffect, useState } from "react";
import type { ServerMsg, TeaShop } from "@harre/core";

export type TeaMsg = Extract<ServerMsg, { t: "shop" | "free" }>;
const ears = new Set<(m: TeaMsg) => void>();
/** the last word since the last view: what comes while the page still draws that view is not lost */
const since = new Map<string, TeaMsg>();
export const teaBus = {
  push(m: TeaMsg) { since.set(m.t === "shop" ? `shop${m.side}` : "free", m); ears.forEach((f) => f(m)); },
  /** a view has come: it knows everything before it */
  view: () => since.clear(),
  on(f: (m: TeaMsg) => void) { ears.add(f); return () => void ears.delete(f); },
  since: () => [...since.values()],
};

/** both shops of the projector as they are now */
export function useShops(v: { shops: [TeaShop, TeaShop] | null }): [TeaShop, TeaShop] | null {
  const [now, set] = useState({ v, shops: v.shops });
  useEffect(() => {
    const put = (l: TeaMsg[]) => set((x) => {
      let shops = x.v === v ? x.shops : v.shops;
      for (const m of l) if (m.t === "shop" && shops) shops = m.side ? [shops[0], m.shop] : [m.shop, shops[1]];
      return { v, shops };
    });
    put(teaBus.since());
    return teaBus.on((m) => put([m]));
  }, [v]);
  return now.v === v ? now.shops : v.shops;
}
