/**
 * Everything that is read on the stage of the two shops: how many are sold, how long it still goes, who waits for what. The picture under it is
 * host/live/tea.ts, built under the first tree and there until the last count; without 3D the same is said by pictures and words side by side.
 */
import { useMemo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { shortNames } from "../names";
import { TEA_STATIONS, type TeaGuest, type TeaHostView, type TeaShop } from "@harre/core";
import { useShops } from "../../net/shops";
import { Drink } from "../../play/tea/Drink";
import { dong, mmss, signOf } from "../../play/tea/shop";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { emoteAt } from "../hall/Flat";
import { hallBus } from "../hall/bus";
import { level } from "../motion";
import { Live, use3D } from "../live/Live";
import { clockOf, nameOf, pairOf, useCues, useStage, type Now } from "./state";
import s from "./tea.module.css";

/** the time of the room, drawn again four times a second while something runs */
export function useClock(v: TeaHostView, now: Now, on: boolean, every = 250): number {
  const [, again] = useState(0);
  const runs = on && v.pausedAt === null;
  useEffect(() => {
    if (!runs) return;
    const id = setInterval(() => again((n) => n + 1), every);
    return () => clearInterval(id);
  }, [runs, every]);
  return clockOf(v, now);
}
/** both counts run up together, this long, and then it is said who has won (live/tea.ts `WON_MS`) */
const RUN_FROM = 500, RUN_MS = 1600, SAID = 2300;

/** the counts and the clock light up with the shutters (live/tea.ts `OPEN.shutter`) */
const CLOCK_ON = -2400;

export function TeaStage({ v, now, over }: { v: TeaHostView; now: Now; /** the tree lies over it */ over: boolean }) {
  const shops = useShops(v), [three, onReady] = use3D(), state = useStage(v, shops, now), counting = v.phase === "count";
  const c = useClock(v, now, !over, counting ? 1000 / 30 : 250), does = useEmotes(), quiet = level() === "low" || level() === "off";
  const since = c - v.at, said = counting && (quiet || since >= SAID), low = v.shops && counting ? Math.max(1, ...v.shops.map((x) => x.sold ?? 0)) : 1;
  const run = counting ? (quiet ? 1 : Math.min(1, Math.max(0, (since - RUN_FROM) / RUN_MS))) : 1;
  useCues(v, now, counting && !quiet ? [...Array.from({ length: Math.min(8, low) }, (_, i) => ({ at: v.at + RUN_FROM + (RUN_MS * (i + 1)) / Math.min(8, low), id: "tea.count" as const, gain: 0.5, rate: 1 + i * 0.05 })), ...(v.winner === null ? [] : [{ at: v.at + SAID, id: "tea.won" as const }])] : []);
  const pair = pairOf(v), len = v.closesAt - v.openAt, time = c - v.openAt, closed = v.phase === "closing", soon = v.phase === "enter";
  const title = v.pausedAt !== null ? t("tea.paused") : closed ? t("tea.closed") : v.decider && !counting ? t("tea.decider") : "";
  const count = (x: TeaShop): ReactNode => (x.sold === null || closed ? <i className={s.covered} role="img" aria-label={t("tea.hidden")} /> : <b key={counting ? "run" : x.sold} data-pop={(!counting && x.sold > 0) || undefined}>{counting ? Math.min(x.sold, Math.floor(run * low + 1e-6)) : x.sold}</b>);
  return (
    <main className={`${s.stage} ${three ? "" : "gr"}`} data-testid={counting ? "tea-count" : "tea-street"} data-phase={v.phase} data-look={three ? "3d" : "flat"} data-said={said || undefined} data-winner={said && v.winner !== null ? v.winner : undefined} aria-hidden={over || undefined}>
      <Live kind="tea" state={state} flat={null} onReady={onReady} />
      {shops && pair && !over && (
        <>
          <header className={s.top} data-wait={(three && !v.decider && v.phase === "enter" && v.pausedAt === null && time < CLOCK_ON) || undefined}>
            {([0, 1] as const).map((i) => (
              <div key={i} className={s.sum} data-side={i} data-won={(said && v.winner === i) || undefined} data-lost={(said && v.winner === 1 - i) || undefined}>
                {(!three || counting) && <h2>{signOf(v.teams[pair[i]]!.name)}</h2>}
                <p className={s.sold} data-testid={`tea-sold-${i}`}>{count(shops[i])}</p>
                {counting && <p className={s.money}>{said && t("tea.money", { n: dong(shops[i].money ?? 0) })}</p>}
              </div>
            ))}
            <div className={s.middle}>
              {counting ? said && <h1>{v.winner === null ? t("tea.equal") : t("tea.won", { name: signOf(v.teams[pair[v.winner]]!.name) })}{v.winner !== null && (v.decider || v.shops![0].sold === v.shops![1].sold) && <small>{t(v.decider ? "tea.byDecider" : "tea.byTips")}</small>}</h1>
                : <><b data-testid="tea-clock" data-low={(v.phase === "open" && len - time <= 16_000) || undefined}>{mmss(closed ? 0 : Math.min(Math.floor(len / 1000) * 1000, soon ? len : len - time)) /* 2:02, the gong is at 122.2 s */}</b>{title && <small>{title}</small>}</>}
            </div>
          </header>
          {three && <div className={s.pov} data-pov aria-hidden><b /></div>}
          {([0, 1] as const).map((i) => <ShopBox key={i} v={v} side={i} shop={shops[i]} time={time} team={pair[i]} does={does} flat={!three} />)}
        </>
      )}
    </main>
  );
}
/** who stands there and what they want; on the flat screen also who works, who is held up and who comes next */
function ShopBox({ v, side, shop, time, team, does, flat }: { v: TeaHostView; side: 0 | 1; shop: TeaShop; time: number; team: number; does: ReadonlyMap<string, string>; flat: boolean }) {
  const here = v.phase === "open" || (v.phase === "enter" && time > -400);
  // as the class calls them: the shortest end of the name that only one of them has, so it can be big
  const names = useMemo(() => shortNames(v.players), [v.players]), short = (g: TeaGuest) => { const n = names.get(g.who ?? "") ?? g.name!; return n.length > 11 ? n.trim().split(/\s+/).slice(-2).join(" ") : n; };
  const guest = (g: TeaGuest | null, k: number) => {
    const on = g && here && (flat || time >= (g.sat ?? 0) - 250);
    return (
      <li key={k} className={s.card} data-guest={on ? g.id : undefined} data-who={(on && g.who) || undefined} data-named={(on && !!g.name) || undefined} style={{ "--x": `var(--x${side}${k})` } as CSSProperties}>
        {on && <div key={g.id}>{g.who && does.has(g.who) && <i className={s.emote} style={{ backgroundPosition: does.get(g.who) }} />}{flat && <Avatar code={g.avatar} bust className={s.face} />}<Drink tea={g.tea} top={g.top} cov={g.cov} className={s.drink} />{g.name && <span style={{ "--n": Math.max(5, short(g).length) } as CSSProperties}>{short(g)}</span>}</div>}
      </li>
    );
  };
  const t3 = v.teams[team]!;
  return (
    <section className={s.shop} data-side={side} data-testid={`tea-shop-${side}`}>
      {flat ? (
        <ul className={s.crew}>
          {TEA_STATIONS.map((st, k) => <li key={st} data-jam={(v.phase === "open" && shop.jam[k]! > time) || undefined} data-help={shop.help[k] || undefined}>{t3.seats[k] && <Avatar id={t3.seats[k]!} bust className={s.face} />}<b>{t(`tea.st.${st}`)}</b><span>{v.phase === "open" && shop.jam[k]! > time ? t("tea.jam") : shop.help[k] ? t("tea.help") : nameOf(v, t3.seats[k]!)}</span></li>)}
        </ul>
      ) : null}
      <ul className={s.seats} aria-label={t("tea.orders")}>{shop.seats.map(guest)}</ul>
      {flat && here && <ul className={s.queue} aria-label={t("tea.waiting")}>{shop.queue.map((g, k) => <li key={k}><Drink tea={g.tea} top={g.top} cov={g.cov} className={s.drink} /></li>)}</ul>}
    </section>
  );
}
/** who does what right now, as the place in emotes.webp */
function useEmotes(): ReadonlyMap<string, string> {
  const [list, set] = useState<ReadonlyMap<string, string>>(new Map()), timers = useRef(new Map<string, number>());
  useEffect(() => {
    const all = timers.current, off = hallBus.on((m) => {
      if (m.t !== "emote") return;
      set((l) => new Map(l).set(m.id, emoteAt(m.emote)));
      clearTimeout(all.get(m.id));
      all.set(m.id, window.setTimeout(() => set((l) => { const n = new Map(l); n.delete(m.id); return n; }), 2200));
    });
    return () => { off(); all.forEach((x) => clearTimeout(x)); };
  }, []);
  return list;
}
