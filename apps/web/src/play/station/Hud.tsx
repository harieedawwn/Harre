/** What lies over the room, the same in 3D and flat: orders on a string, a clock with hands, the own count, the question, the edge. */
import { useEffect, useRef, useState } from "react";
import type { TeaGuest, TeaShop } from "@harre/core";
import { TEA_TOO_FAST_MS } from "@harre/core/modes/tea/rules.js";
import { t } from "../../text/t";
import { Ask } from "../ask/Ask";
import type { Desk, Fx } from "./desk";
import { CupPic } from "./pics";
import s from "./station.module.css";

/** redraws whenever the desk says that something has changed */
export function useDesk(desk: Desk) { const [, set] = useState(0); useEffect(() => desk.onChange(() => set((n) => n + 1)), [desk]); }

/** orders that still have to be made: the string of Kho and Pha chế */
export function Notes({ desk }: { desk: Desk }) {
  const now = desk.orders(), [shown, setShown] = useState<{ g: TeaGuest; gone: boolean }[]>(() => now.map((g) => ({ g, gone: false }))), key = now.map((g) => g.id).join();
  useEffect(() => {
    setShown((old) => { const ids = new Set(now.map((g) => g.id)), had = new Set(old.map((o) => o.g.id)); return [...old.map((o) => (ids.has(o.g.id) ? o : { ...o, gone: true })), ...now.filter((g) => !had.has(g.id)).map((g) => ({ g, gone: false }))]; });
    const h = setTimeout(() => setShown((old) => old.filter((o) => !o.gone)), 420);
    return () => clearTimeout(h);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={s.string} data-testid="orders" aria-label={t("station.orders")} role="list">
      <svg viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><path d="M0 1Q50 7 100 1" /></svg>
      {shown.map(({ g, gone }, i) => <Note key={g.id} g={g} gone={gone} i={i} />)}
    </div>
  );
}
const Note = ({ g, gone, i }: { g: TeaGuest; gone?: boolean; i: number }) => (
  <div className={s.note} role="listitem" data-id={g.id} data-gone={gone || undefined} style={{ "--i": i, "--r": `${((g.id * 37) % 7) - 3}deg` } as React.CSSProperties}>
    <i className={s.peg} /><CupPic r={g} />
  </div>
);
/** Giao: what the three at the counter want, each over its place */
export function Wishes({ desk, pin }: { desk: Desk; pin: (k: number, el: HTMLElement | null) => void }) {
  return <>{desk.shop().seats.map((g, k) => <div key={k} className={s.pin} ref={(el) => pin(k, el)} data-testid="seat" data-seat={k} data-drink={g ? `${g.tea}${g.top}${g.cov}` : undefined}>{g && g.sat !== null && <Note key={g.id} g={g} i={0} />}{g?.name && g.sat !== null && <small className={s.who}>{g.name}</small>}</div>)}</>;
}

/** 8:00 … 22:00, shaking in the last 16 s */
export function Clock({ desk }: { desk: Desk }) {
  const box = useRef<SVGSVGElement>(null), h = useRef<SVGPathElement>(null), m = useRef<SVGPathElement>(null);
  useEffect(() => {
    const f = () => { if (!h.current || !m.current || !box.current) return; const r = desk.room, k = Math.min(1, Math.max(0, r.now() / r.len)), at = 8 + 14 * k; h.current.style.transform = `rotate(${at * 30}deg)`; m.current.style.transform = `rotate(${at * 360}deg)`; box.current.toggleAttribute("data-late", r.len - r.now() < 16_000 && k < 1 && r.running()); };
    f(); const x = setInterval(f, 100); return () => clearInterval(x);
  }, [desk]);
  return <svg ref={box} className={s.clock} viewBox="-24 -24 48 48" data-testid="clock" aria-hidden="true"><circle r="22" /><circle r="17.5" /><path className={s.ticks} d="M0-15v3M0 15v-3M-15 0h3M15 0h-3" /><path ref={h} d="M0 2V-8" /><path ref={m} d="M0 2.5V-13" /><circle r="1.9" /></svg>;
}
export const Count = ({ shop }: { shop: TeaShop }) => <div className={s.count} data-testid="sold"><CupPic r={{ tea: 0, top: 0, cov: 0 }} /><b key={shop.sold ?? -1}>{shop.sold ?? ""}</b></div>;

/** the question: lower half, there at once */
export function Card({ desk }: { desk: Desk }) {
  const g = desk.gate;
  if (!g) return null;
  return (
    <div className={s.card} data-testid="gate" key={g.ask.n}>
      <Ask ask={g.ask} pack={desk.room.pack} sent={g.picked !== null} result={g.result && { n: g.ask.n, ok: g.result.ok, ...(g.result.key ? { key: g.result.key } : {}) }} off={!desk.room.running()}
        onSend={(v, e) => { if (e >= TEA_TOO_FAST_MS) desk.answer(v); }} onNext={() => undefined} />
    </div>
  );
}
/** green or red along the edge of the screen, for a moment */
export function Edge({ desk }: { desk: Desk }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => desk.onFx((f: Fx) => { const c = f === "right" || f === "sold" ? "good" : f === "wrong" || f === "no" || f === "bin" ? "bad" : null, e = el.current; if (!c || !e) return; e.dataset.c = c; e.getAnimations().forEach((a) => a.cancel()); e.animate([{ opacity: 0 }, { opacity: 1, offset: 0.18 }, { opacity: 0 }], { duration: 620, easing: "ease-out" }); }), [desk]);
  return <div ref={el} className={s.edge} data-testid="edge" aria-hidden="true" />;
}
