/** What a player's hand does in the shop: it is there at once, the room hears of it, and when the room refuses it, it is gone again. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TeaDo, TeaNo, TeaPlayerView, TeaShop } from "@harre/core";
import { PACK_MS, sameDrink, tanksOf } from "@harre/core/modes/tea/rules.js";
import { teaBus } from "../../net/shops";

/** the shop after this, as the room will most likely say; only what one sees */
export function ahead(s: TeaShop, d: TeaDo, t: number): TeaShop {
  const less = (used: number[]) => s.tanks.map((n, i) => (used.includes(i) ? Math.max(0, n - 1) : n));
  switch (d.a) {
    case "plug": return { ...s, plug: d.tank };
    case "pour": return { ...s, brew: d.tea };
    case "trash": return { ...s, brew: null, tanks: less([d.tea, ...(d.top === undefined ? [] : [4 + d.top]), ...(d.cov === undefined ? [] : [8 + d.cov])]) };
    case "cup": {
      const wanted = [...s.seats, ...s.queue].some((g) => g && g.made === null && sameDrink(g, d)), id = -1 - s.cups.length;
      return { ...s, brew: null, tanks: less(tanksOf(d)), cups: wanted ? [...s.cups, { id, tea: d.tea, top: d.top, cov: d.cov, at: "tray", slot: 0 }] : s.cups };
    }
    case "pack": return { ...s, readyAt: t + PACK_MS, cups: s.cups.map((c) => (c.id === d.cup ? { ...c, at: "mach" } : c)) };
    case "give": return { ...s, cups: s.cups.filter((c) => c.id !== d.cup) };
  }
}

interface Mine { n: number; do: TeaDo; t: number }
/** @param t match time now */
export function useHand(view: TeaPlayerView, send: (m: object) => void, t: () => number): { shop: TeaShop; act: (d: TeaDo) => void; no: { n: number; why: TeaNo } | null } {
  const [base, setBase] = useState(view.shop!);
  const [mine, setMine] = useState<Mine[]>([]);
  const [no, setNo] = useState<{ n: number; why: TeaNo } | null>(null);
  const list = useRef(mine), did = useRef(view.did);
  const put = (l: Mine[]) => { list.current = l; setMine(l); };
  useEffect(() => {
    const hear = (x: { shop: TeaShop; did?: number; no?: TeaNo }) => {
      setBase(x.shop);
      if (x.did === undefined) return;
      did.current = x.did;
      // refused because the clock stood still: it was not counted, and it is given up here too
      put(x.no === "closed" ? [] : list.current.filter((m) => m.n > x.did!));
      if (x.no) setNo({ n: x.did, why: x.no });
    };
    if (!view.shop) return;
    // a new match counts from 1 again
    if (view.phase === "enter") list.current = [];
    hear({ shop: view.shop, did: view.did });
    // a view comes after the line was lost: what the room has not dealt with is sent again
    if (view.phase === "open" && view.pausedAt === null) for (const m of list.current) send({ t: "tea", n: m.n, do: m.do });
    const one = (m: ReturnType<typeof teaBus.since>[number]) => { if (m.t === "shop") hear(m); };
    teaBus.since().forEach(one);
    return teaBus.on(one);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = useCallback((d: TeaDo) => {
    const n = Math.max(did.current, list.current.at(-1)?.n ?? 0) + 1;
    put([...list.current, { n, do: d, t: t() }]);
    send({ t: "tea", n, do: d });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const shop = useMemo(() => mine.reduce((s, m) => ahead(s, m.do, m.t), base), [base, mine]);
  return { shop, act, no };
}
