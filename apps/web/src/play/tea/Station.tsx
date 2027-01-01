/** The three stations as plain pictures (docs/spec/tea.md): everything can be done here, P14 replaces what one sees. */
import { useEffect, useRef, useState } from "react";
import type { TeaPlayerView, TeaShop } from "@harre/core";
import { TANK_FULL, TANKS, tanksOf, TRAY } from "@harre/core/modes/tea/rules.js";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Ask } from "../ask/Ask";
import { useFlow } from "../ask/flow";
import { Bag, Drink, Item } from "./Drink";
import { useHand } from "./hand";
import { mmss } from "./shop";
import s from "./tea.module.css";

type Send = (m: object) => void;
const STATIONS = ["kho", "pha", "giao"] as const;
/** the green of a right answer stays this long before the next question stands there */
const GOOD_MS = 220;

export function Station({ view, now, send }: { view: TeaPlayerView; now: () => number; send: Send }) {
  const st = view.team!.station!, k = STATIONS.indexOf(st), stop = view.pausedAt !== null || !!view.away;
  const last = useRef(view);
  last.current = view;
  const clock = () => (last.current.pausedAt ?? now()) - last.current.openAt;
  const { shop, act, no } = useHand(view, send, clock);
  const flow = useFlow(view, view.run, view.phase === "open" && !stop, view.pack, send, true);
  const [, again] = useState(0);
  useEffect(() => { const id = setInterval(() => again((n) => n + 1), 200); return () => clearInterval(id); }, []);
  const time = clock(), jam = shop.jam[k]! > time, off = view.phase !== "open" || stop;
  const [pulled, pull] = useState(false);
  const x = flow.x, belt = shop.cups.filter((c) => c.at === "mach");
  // what an answer would open now. The pump needs no handle: it asks until the tank is full
  const can = st === "kho" ? shop.plug !== null && shop.tanks[shop.plug]! < TANK_FULL : st === "pha" ? shop.cups.some((c) => c.at === "tray" && c.id > 0) : belt.length > 0 && time >= shop.readyAt!;
  const open = !off && (!!x?.result || !!x?.sent || (can && !jam && (st === "kho" || pulled)));
  // right: on at once. Wrong: the answer stands there as long as the way is shut
  const res = x?.result ?? null;
  const good = res?.ok, n = x?.ask.n;
  useEffect(() => {
    if (!res) return;
    if (st !== "kho") pull(false);
    const id = setTimeout(flow.next, good ? GOOD_MS : Math.max(600, last.current.shop ? [2500, 2500, 1000][k]! : 0));
    return () => clearTimeout(id);
  }, [n, !!res]); // eslint-disable-line react-hooks/exhaustive-deps
  const Room = { kho: Kho, pha: Pha, giao: Giao }[st];
  return (
    <div className={s.station} data-testid="tea-station" data-station={st} data-jam={jam || undefined} data-no={no?.why}>
      <header className={s.top}>
        <b data-testid="tea-clock" data-low={view.closesAt - view.openAt - time < 16_000 || undefined}>{mmss(view.phase === "enter" ? view.closesAt - view.openAt : view.closesAt - view.openAt - time)}</b>
        <span>{t(`tea.st.${st}`)}</span>
        <b data-testid="tea-sold">{t("tea.cups", { n: shop.sold ?? 0 })}</b>
      </header>
      <Orders shop={shop} />
      <div className={s.room} inert={off || undefined}>
        <Room shop={shop} act={act} time={time} clear={view.cfg.clear} no={no} handle={{ can: can && !jam && !open, pull: () => pull(true) }} />
      </div>
      {stop && <p className={s.stop} role="status">{t("tea.paused")}</p>}
      {view.phase === "enter" && !stop && <p className={s.stop} role="status">{t("tea.soon")}</p>}
      {x && open && <div className={s.sheet}><Ask key={x.ask.n} ask={x.ask} pack={view.pack} off={off} sent={!!x.sent} result={x.result} onSend={flow.answer} onNext={flow.next} /></div>}
    </div>
  );
}

/** what has been ordered and is not made yet: everybody sees it */
function Orders({ shop }: { shop: TeaShop }) {
  const list = [...shop.seats.filter((g) => g !== null), ...shop.queue].filter((g) => g.made === null).sort((a, b) => a.id - b.id);
  return <ol className={s.orders} aria-label={t("tea.orders")}>{list.map((g) => <li key={g.id} data-order={tanksOf(g).join()}><Drink tea={g.tea} top={g.top} cov={g.cov} /></li>)}</ol>;
}

interface RoomProps { shop: TeaShop; act: ReturnType<typeof useHand>["act"]; time: number; clear: boolean; no: { n: number } | null; handle: { can: boolean; pull: () => void } }

function Kho({ shop, act }: RoomProps) {
  return (
    <div className={s.tanks}>
      {Array.from({ length: TANKS }, (_, i) => (
        <button key={i} type="button" data-tank={i} aria-pressed={shop.plug === i} aria-label={t("tea.tank", { name: t(`tea.item.${i as 0}`), n: shop.tanks[i]! })} onClick={() => shop.plug !== i && act({ a: "plug", tank: i })}>
          <i style={{ transform: `scaleY(${shop.tanks[i]! / TANK_FULL})` }} />
          <Item i={i} /><b>{shop.tanks[i]}</b>
        </button>
      ))}
    </div>
  );
}

function Pha({ shop, act, no, handle }: RoomProps) {
  const [cup, setCup] = useState<{ tea: number; top?: number } | null>(null);
  const tray = shop.cups.filter((c) => c.at === "tray");
  // the room did not take it: the hand is empty again
  useEffect(() => { if (no) setCup(null); }, [no]);
  const row = (from: number, n: number, on: boolean, pick: (i: number) => void) => (
    <div className={s.parts}>
      {Array.from({ length: n }, (_, i) => <button key={i} type="button" data-part={from + i} disabled={!on || shop.tanks[from + i]! < 1} aria-label={t("tea.tank", { name: t(`tea.item.${(from + i) as 0}`), n: shop.tanks[from + i]! })} onClick={() => pick(i)}><Item i={from + i} /><b>{shop.tanks[from + i]}</b></button>)}
    </div>
  );
  return (
    <div className={s.bar}>
      {row(0, 4, !cup, (tea) => { setCup({ tea }); act({ a: "pour", tea }); })}
      {row(4, 4, !!cup && cup.top === undefined, (top) => setCup({ ...cup!, top }))}
      {row(8, 3, cup?.top !== undefined && tray.length < TRAY, (cov) => { act({ a: "cup", tea: cup!.tea, top: cup!.top!, cov }); setCup(null); })}
      <div className={s.hand}>
        <span><Drink tea={cup?.tea} top={cup?.top} label={t("tea.cup")} /></span>
        <button type="button" disabled={!cup} onClick={() => { act({ a: "trash", tea: cup!.tea, ...(cup!.top === undefined ? {} : { top: cup!.top }) }); setCup(null); }}>{t("tea.trash")}</button>
        <div className={s.tray}>{Array.from({ length: TRAY }, (_, i) => <span key={i} data-cup={tray[i]?.id}>{tray[i] && <Drink tea={tray[i].tea} top={tray[i].top} cov={tray[i].cov} />}</span>)}</div>
        <button type="button" className={s.go} data-testid="tea-lever" disabled={!handle.can} onClick={handle.pull}>{t("tea.lever")}</button>
      </div>
    </div>
  );
}

function Giao({ shop, act, time, clear, handle }: RoomProps) {
  const [held, hold] = useState<number | null>(null);
  const mach = shop.cups.find((c) => c.at === "mach"), bags = shop.cups.filter((c) => c.at === "bag");
  const bag = bags.find((c) => c.id === held);
  return (
    <div className={s.counter}>
      <div className={s.guests}>
        {shop.seats.map((g, i) => (
          <button key={i} type="button" data-guest={i} disabled={!g || !bag} data-wrong={(shop.no?.seat === i && time - shop.no.at < 900) || undefined} aria-label={t("tea.giveTo", { n: i + 1 })}
            onClick={() => { act({ a: "give", cup: bag!.id, guest: g!.id }); hold(null); }}>
            {g && <><Avatar code={g.avatar} bust /><Drink tea={g.tea} top={g.top} cov={g.cov} />{g.name && <small>{g.name}</small>}</>}
          </button>
        ))}
      </div>
      <div className={s.bags}>
        {bags.map((c) => <button key={c.id} type="button" data-bag={c.id} aria-pressed={held === c.id} aria-label={t("tea.bag", { n: c.slot + 1 })} onClick={() => hold(held === c.id ? null : c.id)}>{clear ? <Drink tea={c.tea} top={c.top} cov={c.cov} /> : <Bag />}</button>)}
      </div>
      <div className={s.hand}>
        <span data-mach={mach ? (time >= shop.readyAt! ? "ready" : "runs") : undefined}>{mach && <Drink tea={mach.tea} top={mach.top} cov={mach.cov} />}</span>
        <button type="button" className={s.go} data-testid="tea-pack" disabled={!handle.can} onClick={handle.pull}>{t("tea.pack")}</button>
        <div className={s.belt}>{shop.cups.filter((c) => c.at === "belt").map((c) => <button key={c.id} type="button" data-belt={c.id} disabled={!!mach || shop.jam[2]! > time} onClick={() => act({ a: "pack", cup: c.id })}><Drink tea={c.tea} top={c.top} cov={c.cov} /></button>)}</div>
      </div>
    </div>
  );
}
