/** The class: three right answers, then a drink at one of the two shops; waiting at the counter, drinking, and from the beginning. */
import { lazy, Suspense, useEffect, useState } from "react";
import type { TeaPlayerView } from "@harre/core";
import { TEA_BAR } from "@harre/core/modes/tea/rules.js";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Ask } from "../ask/Ask";
import { useFlow } from "../ask/flow";
import { Cheer } from "../cup/Cup";
import { teaBus } from "../../net/shops";
import { tugBus } from "../tug/bus";
import ps from "../play.module.css";
import { Drink, Item } from "./Drink";
import { signOf } from "./shop";
import s from "./tea.module.css";

const Sip = lazy(() => import("../station/Drink"));
type Send = (m: object) => void;
/** how many drinks this phone has drunk: also after a reload */
const KEY = "harre.tea.drunk";
const drunk = (id: string) => { try { return sessionStorage.getItem(`${KEY}.${id}`) ?? "0"; } catch { return "0"; } };

export function Guest({ view, send, rej }: { view: TeaPlayerView; send: Send; rej: { qid: string; reason: string } | null }) {
  const g = view.guest!, stop = view.pausedAt !== null || !!view.away, on = view.phase === "open" && !stop;
  // the drink is put together on the screen: its pictures are here before the first tap
  useEffect(() => { for (const n of ["cups", "stages", "things"]) new Image().src = `/3d/tea/${n}.webp`; }, []);
  const [bar, setBar] = useState(g.bar), [free, setFree] = useState({ free: g.free, turn: g.turn });
  useEffect(() => {
    setBar(g.bar);
    setFree({ free: g.free, turn: g.turn });
    const hear = (m: ReturnType<typeof teaBus.since>[number]) => { if (m.t === "free") setFree({ free: m.free, turn: !!m.turn }); };
    teaBus.since().forEach(hear);
    return teaBus.on(hear);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => tugBus.on((m) => { if (m.t === "judged" && m.bar !== undefined) setBar(m.bar); }), []);
  const flow = useFlow(view, view.run, on && bar < TEA_BAR && !g.order, view.pack, send);
  const full = bar >= TEA_BAR;
  useEffect(() => { if (full) flow.next(); }, [full]); // eslint-disable-line react-hooks/exhaustive-deps
  const [had, setHad] = useState(() => drunk(view.me.id));
  const drink = g.drink && String(g.drink.n) !== had ? g.drink : null;
  const empty = () => { const n = String(g.drink!.n); setHad(n); try { sessionStorage.setItem(`${KEY}.${view.me.id}`, n); } catch { /* no storage */ } };

  if (drink)
    return (
      <div className={ps.mid} data-testid="tea-drink">
        <p className={ps.big}>{t("tea.served")}</p>
        <div className={s.big}><Suspense fallback={null}><Sip key={drink.n} drink={{ tea: drink.tea, top: drink.top, cov: drink.cov }} onDone={empty} /></Suspense></div>
        <p className={ps.sub}>{signOf(drink.shop)}</p>
      </div>
    );
  if (g.order)
    return (
      <>
        <div className={ps.mid} data-testid="tea-order" data-sat={g.order.sat !== null || undefined}>
          <div className={s.stand}><Avatar code={view.me.avatar} /><Drink tea={g.order.tea} top={g.order.top} cov={g.order.cov} /></div>
          <p className={ps.big}>{stop ? t("tea.paused") : t(g.order.sat === null ? "tea.queue" : "tea.stand")}</p>
          <p className={ps.sub}>{signOf(view.pair?.[g.order.shop] ?? null)}</p>
        </div>
        {g.order.sat !== null && !stop && <Cheer send={send} turn={t("tea.turn")} />}
      </>
    );
  if (view.phase !== "open")
    return (
      <div className={ps.mid} data-testid="tea-wait">
        <Avatar code={view.me.avatar} className={ps.me3d} />
        <p className={ps.big}>{stop ? t("tea.paused") : t(view.phase === "enter" ? "tea.soon" : "tea.closed")}</p>
        {view.phase === "count" && g.drink && <p className={ps.sub}>{t("tea.drunk", { n: g.drink.n })}</p>}
        {view.phase === "enter" && view.pair && <p className={ps.sub}>{t("tea.meets", { a: signOf(view.pair[0]), b: signOf(view.pair[1]) })}</p>}
      </div>
    );
  return (
    <>
      <div className={s.fill} role="img" aria-label={t("tea.bar", { n: bar })} data-testid="tea-bar" data-n={bar}>{Array.from({ length: TEA_BAR }, (_, i) => <i key={i} data-on={i < bar || undefined} />)}</div>
      {full ? <Choose view={view} free={free.free} turn={free.turn} off={stop} send={send} rej={rej} /> : stop ? <div className={ps.mid}><p className={ps.big}>{t("tea.paused")}</p></div> : null}
      {/* stays mounted while the clock stands still, so that nothing picked is lost */}
      <div className={s.hold} hidden={full || stop}>
        {flow.x && !full && <Ask key={flow.x.ask.n} ask={flow.x.ask} pack={view.pack} off={stop} sent={!!flow.x.sent} result={flow.x.result} onSend={flow.answer} onNext={flow.next} />}
      </div>
    </>
  );
}

/** shop, tea, topping, cover. The drink can be put together while one waits. A fresh place is kept for a moment for who has had none yet, then the first tap has it */
function Choose({ view, free, turn, off, send, rej }: { view: TeaPlayerView; free: readonly [number, number]; /** a place is kept for this phone for a moment */ turn: boolean; off: boolean; send: Send; rej: { qid: string; reason: string } | null }) {
  const [shop, setShop] = useState<0 | 1 | null>(null);
  const [d, setD] = useState<{ tea?: number; top?: number; cov?: number }>({});
  const [sent, setSent] = useState(false);
  useEffect(() => { if (rej?.qid === "order") setSent(false); }, [rej]);
  useEffect(() => setSent(false), [view]); // the room has answered, or the line was lost
  const row = (k: "tea" | "top" | "cov", from: number, n: number) => (
    <div className={s.parts}>{Array.from({ length: n }, (_, i) => <button key={i} type="button" data-part={from + i} aria-pressed={d[k] === i} aria-label={t(`tea.item.${(from + i) as 0}`)} onClick={() => setD({ ...d, [k]: i })}><Item i={from + i} /></button>)}</div>
  );
  const ready = shop !== null && free[shop] > 0 && d.tea !== undefined && d.top !== undefined && d.cov !== undefined;
  return (
    <div className={s.menu} data-testid="tea-menu" data-turn={turn || undefined}>
      <p className={s.yours} role="status">{turn ? t("tea.yours") : ""}</p>
      <div className={s.shops} role="group" aria-label={t("tea.shop")}>
        {([0, 1] as const).map((i) => <button key={i} type="button" data-shop={i} aria-pressed={shop === i} disabled={!free[i]} onClick={() => setShop(i)}><b>{signOf(view.pair?.[i] ?? null)}</b><small>{free[i] ? t("tea.places", { n: free[i] }) : t("tea.full")}</small></button>)}
      </div>
      <div className={s.pickers}>{row("tea", 0, 4)}{row("top", 4, 4)}{row("cov", 8, 3)}</div>
      <div className={s.hand}>
        <span><Drink {...d} label={t("tea.cup")} /></span>
        <button type="button" className={s.go} disabled={!ready || off || sent} onClick={() => { setSent(true); send({ t: "teaOrder", shop, ...d }); }}>{t("tea.order")}</button>
      </div>
    </div>
  );
}
