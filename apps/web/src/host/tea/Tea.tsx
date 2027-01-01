/** The bubble tea tournament on the projector, as plain screens (docs/spec/tea.md): from the draw to the champion. P15 makes the stage. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { duelAt, duelOrder, TEA_STATIONS, type CupMatch, type TeaGuest, type TeaHostView, type TeaShop } from "@harre/core";
import { useShops } from "../../net/shops";
import { Drink } from "../../play/tea/Drink";
import { dong, mmss, signOf } from "../../play/tea/shop";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { emoteAt } from "../hall/Flat";
import { hallBus } from "../hall/bus";
import type { ModeScreenProps } from "../modes";
import { Invite } from "../Screens";
import { Ctl, Need, Sec } from "../shell/Shell";
import { TeaLobby } from "./Lobby";
import s from "./tea.module.css";

type P = Omit<ModeScreenProps, "v"> & { v: TeaHostView };
type Now = () => number;
/** the time of the room, drawn again four times a second while something runs */
function useClock(v: TeaHostView, now: Now, on: boolean): number {
  const [, again] = useState(0);
  const runs = on && v.pausedAt === null;
  useEffect(() => {
    if (!runs) return;
    const id = setInterval(() => again((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [runs]);
  return v.pausedAt ?? now();
}
const nameOf = (v: TeaHostView, id: string | null) => v.players.find((p) => p.id === id)?.name ?? "";

export default function Tea(p: P) {
  const { v, cmd } = p;
  if (v.phase === "lobby") {
    const ready = v.teams.filter((x) => x.ids.some((id) => v.players.find((q) => q.id === id)?.connected)).length, why = !v.fit ? t("tea.fitLow") : ready < 2 ? t("tea.needTeams") : null;
    return (
      <>
        <TeaLobby v={v} cmd={cmd} />
        <Ctl primary={{ label: t("tea.start"), onClick: () => cmd({ t: "start" }), disabled: !!why }}><Invite code={v.code} />{why && <Need text={why} />}</Ctl>
      </>
    );
  }
  return <Running {...p} />;
}

function Running({ v, cmd, now, onAgain, onMode, onQuiz, onKeep }: P) {
  const [names, setNames] = useState(false);
  const early = v.phase === "setup" || v.phase === "tree", over = v.phase === "podium" || v.phase === "ended", paused = v.pausedAt !== null;
  useEffect(() => { if (!early) setNames(false); }, [early]);
  const next = () => cmd({ t: "next" }), pause = (on: boolean) => cmd({ t: "pause", on });
  const stop = <Stop cmd={cmd} />, see = <Sec onClick={() => setNames(!names)}>{t(names ? "tea.hideNames" : "tea.seeNames")}</Sec>;
  let ctl: ReactNode, body: ReactNode;
  if (over) {
    body = <Champion v={v} />;
    ctl = <Ctl primary={{ label: t("end.again"), onClick: onAgain }}><Sec onClick={onMode}>{t("end.otherMode")}</Sec><Sec onClick={onQuiz}>{t("end.otherQuiz")}</Sec>{onKeep && <Sec onClick={onKeep}>{t("lib.save")}</Sec>}</Ctl>;
  } else if (v.phase === "setup") {
    body = <Setup v={v} now={now} />;
    ctl = <Ctl primary={{ label: t("tea.done"), onClick: next }}>{see}{stop}</Ctl>;
  } else if (v.phase === "tree") {
    body = <Tree v={v} />;
    ctl = <Ctl primary={{ label: t("tea.go"), onClick: next }}>{see}{stop}</Ctl>;
  } else if (v.phase === "count") {
    body = <Count v={v} />;
    ctl = <Ctl primary={{ label: t(v.winner === null ? "tea.more" : "q.hostNext"), onClick: next }}>{stop}</Ctl>;
  } else {
    body = <Street v={v} now={now} />;
    ctl = paused ? <Ctl primary={{ label: t("tea.resume"), onClick: () => pause(false) }}>{stop}</Ctl>
      : v.phase === "enter" ? <Ctl primary={{ label: t("tea.opening"), onClick: next }}><Sec onClick={() => pause(true)}>{t("tea.pause")}</Sec>{stop}</Ctl>
      : <Ctl primary={v.phase === "closing" ? { label: t("q.hostNext"), onClick: next } : { label: t("tea.pause"), onClick: () => pause(true) }}>{v.phase === "open" && <Twice label={t("tea.closeNow")} sure={t("tea.stopSure")} go={() => cmd({ t: "endQuestion" })} />}{stop}</Ctl>;
  }
  return <>{body}{names && <Names v={v} cmd={cmd} />}{ctl}</>;
}

/** asks once more in the same place */
function Twice({ label, sure, go }: { label: string; sure: string; go: () => void }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!ask) return;
    const id = setTimeout(() => setAsk(false), 3000);
    return () => clearTimeout(id);
  }, [ask]);
  return <Sec onClick={() => (ask ? go() : setAsk(true))}>{ask ? sure : label}</Sec>;
}
const Stop = ({ cmd }: { cmd: (c: object) => void }) => <Twice label={t("tea.stop")} sure={t("tea.stopSure")} go={() => cmd({ t: "teaStop" })} />;

/** What the teams have typed is on the TV only when the host asks for it; one press replaces it */
function Names({ v, cmd }: { v: TeaHostView; cmd: (c: object) => void }) {
  return (
    <section className={s.names} data-testid="tea-names" aria-label={t("tea.seeNames")}>
      {v.teams.map((x, i) => <p key={i}><b>{x.name === null ? t("tea.unnamed") : signOf(x.name)}</b><small>{x.ids.map((id) => nameOf(v, id)).join(", ")}</small><button type="button" onClick={() => cmd({ t: "teaRename", team: i })}>{t("tea.rename")}</button></p>)}
    </section>
  );
}

function Setup({ v, now }: { v: TeaHostView; now: Now }) {
  const c = useClock(v, now, true);
  return (
    <main className={`gr ${s.page}`} data-testid="tea-setup">
      <header className={s.head}><h1>{t("tea.settle")}</h1><b data-testid="tea-clock">{mmss((v.until ?? c) - c)}</b></header>
      <div className={s.teams} data-n={v.teams.length}>
        {v.teams.map((x, i) => (
          <section key={i} data-team={i}>
            <h2>{t("tea.team", { n: i + 1 })}<small>{t(x.name ? "tea.named" : "tea.unnamed")}</small></h2>
            <ul>
              {TEA_STATIONS.map((st, k) => <li key={st}><b>{t(`tea.st.${st}`)}</b>{x.seats[k] ? <><Avatar id={x.seats[k]!} bust className={s.face} /><span>{nameOf(v, x.seats[k]!)}</span></> : <span className={s.none}>{t("tea.free")}</span>}</li>)}
            </ul>
            <p>{x.ids.filter((id) => !x.seats.includes(id)).map((id) => nameOf(v, id)).join(", ")}</p>
          </section>
        ))}
      </div>
    </main>
  );
}

const roundName = (r: number, of: number) => t(r === of - 1 ? "cup.final" : r === of - 2 ? "cup.semi" : r === of - 3 ? "cup.quarter" : "cup.round", { n: r + 1 });
function Tree({ v }: { v: TeaHostView }) {
  const order = useMemo(() => duelOrder({ rounds: v.rounds, third: null }, { champion: true, third: false }), [v.rounds]);
  const here = order[v.cur], m = duelAt({ rounds: v.rounds, third: null }, here);
  const side = (x: CupMatch, k: "a" | "b") => { const y = x[k]; return <p data-won={(x.winner !== null && (x.winner ? "b" : "a") === k) || undefined} data-out={(x.winner !== null && (x.winner ? "b" : "a") !== k) || undefined}><span>{y ? signOf(y.name) : ""}</span>{x.winner !== null && x.by !== "bye" && y && <b>{y.score}</b>}</p>; };
  return (
    <main className={`gr ${s.page}`} data-testid="tea-tree">
      <header className={s.head}><h1>{here ? roundName(here.r, v.rounds.length) : ""}</h1><small>{t("tea.match", { i: v.cur + 1, n: order.length })}</small>{m?.a && m.b && <p data-testid="tea-next">{t("tea.meets", { a: signOf(m.a.name), b: signOf(m.b.name) })}</p>}</header>
      <div className={s.tree}>
        {v.rounds.map((r, ri) => (
          <section key={ri} aria-label={roundName(ri, v.rounds.length)}>
            {r.matches.map((x, i) => <div key={i} data-match={`${ri}.${i}`} data-now={(here?.r === ri && here.i === i) || undefined}>{side(x, "a")}{x.by === "bye" ? <small>{t("tea.bye")}</small> : side(x, "b")}</div>)}
          </section>
        ))}
      </div>
    </main>
  );
}

/** both shops side by side: how many are sold, who waits for what, which station stands still */
function Street({ v, now }: { v: TeaHostView; now: Now }) {
  const c = useClock(v, now, true), shops = useShops(v);
  const does = useEmotes();
  if (!shops || !v.pair) return null;
  const len = v.closesAt - v.openAt, time = c - v.openAt, closed = v.phase === "closing";
  return (
    <main className={`gr ${s.page}`} data-testid="tea-street" data-phase={v.phase}>
      <header className={s.head}>
        <h1>{v.pausedAt !== null ? t("tea.paused") : closed ? t("tea.closed") : v.decider ? t("tea.decider") : v.phase === "enter" ? t("tea.soon") : v.title}</h1>
        <b data-testid="tea-clock" data-low={(v.phase === "open" && len - time <= 16_000) || undefined}>{mmss(v.phase === "enter" ? len : closed ? 0 : len - time)}</b>
      </header>
      <div className={s.street}>{([0, 1] as const).map((i) => <ShopBox key={i} v={v} side={i} shop={shops[i]} time={time} does={does} />)}</div>
    </main>
  );
}
function ShopBox({ v, side, shop, time, does }: { v: TeaHostView; side: 0 | 1; shop: TeaShop; time: number; does: ReadonlyMap<string, string> }) {
  const team = v.teams[v.pair![side]]!;
  const guest = (g: TeaGuest | null, i: number) => (
    <li key={i} data-guest={g?.id} data-who={g?.who ?? undefined}>{g && <>{g.who && does.has(g.who) && <i className={s.emote} style={{ backgroundPosition: does.get(g.who) }} />}<Avatar code={g.avatar} bust className={s.face} /><Drink tea={g.tea} top={g.top} cov={g.cov} className={s.drink} /><span>{g.name}</span></>}</li>
  );
  return (
    <section className={s.shop} data-side={side} data-testid={`tea-shop-${side}`}>
      <h2>{signOf(team.name)}</h2>
      <p className={s.sold} data-testid={`tea-sold-${side}`}>{shop.sold === null ? <small>{t("tea.hidden")}</small> : shop.sold}</p>
      <ul className={s.crew}>
        {TEA_STATIONS.map((st, k) => <li key={st} data-jam={shop.jam[k]! > time || undefined} data-help={shop.help[k] || undefined}><b>{t(`tea.st.${st}`)}</b>{team.seats[k] && <Avatar id={team.seats[k]!} bust className={s.face} />}<span>{shop.jam[k]! > time ? t("tea.jam") : shop.help[k] ? t("tea.help") : nameOf(v, team.seats[k]!)}</span></li>)}
      </ul>
      <ul className={s.seats} aria-label={t("tea.orders")}>{shop.seats.map(guest)}</ul>
      <ul className={s.queue} aria-label={t("tea.waiting")}>{shop.queue.map(guest)}</ul>
    </section>
  );
}
/** who does what right now, as the place in emotes.webp */
function useEmotes(): ReadonlyMap<string, string> {
  const [list, set] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    const timers = new Map<string, number>();
    const off = hallBus.on((m) => {
      if (m.t !== "emote") return;
      set((l) => new Map(l).set(m.id, emoteAt(m.emote)));
      clearTimeout(timers.get(m.id));
      timers.set(m.id, window.setTimeout(() => set((l) => { const n = new Map(l); n.delete(m.id); return n; }), 2200));
    });
    return () => { off(); timers.forEach((x) => clearTimeout(x)); };
  }, []);
  return list;
}

function Count({ v }: { v: TeaHostView }) {
  const w = v.winner, [a, b] = v.shops!, by = v.decider ? "tea.byDecider" : a.sold === b.sold ? "tea.byTips" : null;
  return (
    <main className={`gr ${s.page}`} data-testid="tea-count" data-winner={w ?? undefined}>
      <header className={s.head}><h1>{w === null ? t("tea.equal") : t("tea.won", { name: signOf(v.teams[v.pair![w]]!.name) })}</h1>{w !== null && by && <small>{t(by)}</small>}</header>
      <div className={s.street}>
        {v.shops!.map((x, i) => <section key={i} className={s.shop} data-won={w === i || undefined}><h2>{signOf(v.teams[v.pair![i]!]!.name)}</h2><p className={s.sold} data-testid={`tea-sold-${i}`}>{x.sold}</p><p>{t("tea.sold")}</p><p className={s.money}>{t("tea.money", { n: dong(x.money ?? 0) })}</p></section>)}
      </div>
    </main>
  );
}

function Champion({ v }: { v: TeaHostView }) {
  const team = v.champion === null ? null : v.teams[v.champion];
  return (
    <main className={`gr ${s.page} ${s.end}`} data-testid="tea-champion">
      {team && <><p>{t("tea.champion")}</p><h1>{signOf(team.name)}</h1><ul>{team.ids.map((id) => <li key={id}><Avatar id={id} mood="laugh" className={s.hero} /><span>{nameOf(v, id)}</span></li>)}</ul></>}
    </main>
  );
}
