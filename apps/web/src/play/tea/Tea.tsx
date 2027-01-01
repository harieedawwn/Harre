/** The bubble tea shop on the phone (docs/spec/tea.md): getting ready, one of three stations, or the class that orders. Lazy. */
import { useEffect, useState } from "react";
import type { TeaPlayerView } from "@harre/core";
import { SHOP_NAME_MAX, TEA_STATIONS } from "@harre/core/modes/tea/rules.js";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import ps from "../play.module.css";
import { Guest } from "./Guest";
import Live from "../station/Live";
import { warm } from "../station/Station";
import { dong, mmss, signOf } from "./shop";
import s from "./tea.module.css";

interface Props { view: TeaPlayerView; now: () => number; rej: { qid: string; reason: string } | null; send: (m: object) => void }

export default function TeaPlay(p: Props) {
  const { view } = p, team = view.team, plays = !!team, guests = team?.station === "giao";
  // the rooms are fetched while the teams name their shops
  useEffect(() => { if (plays) void warm(guests); }, [plays, guests]);
  if (view.phase === "podium" || view.phase === "ended") return <End view={view} />;
  if (view.phase === "setup") return team ? <Setup {...p} /> : <Wait view={view} text={t("tea.waitSetup")} />;
  if (view.phase === "tree") return <Wait view={view} text={team ? t(team.alive ? "tea.next" : "tea.outNow") : t("tea.soon")} sign={team ? signOf(team.name) : undefined} />;
  if (view.side === null || !view.shop) return view.guest ? <Guest {...p} /> : null;
  if (view.phase === "count" || view.phase === "closing") return <Count view={view} />;
  return <Live {...p} />;
}

const Wait = ({ view, text, sign }: { view: TeaPlayerView; text: string; sign?: string }) => (
  <div className={ps.mid} data-testid="tea-wait"><Avatar code={view.me.avatar} className={ps.me3d} />{sign && <p className={ps.sub}>{sign}</p>}<p className={ps.big}>{text}</p></div>
);

function Setup({ view, now, rej, send }: Props) {
  const team = view.team!, [name, setName] = useState(""), [, tick] = useState(0), [why, setWhy] = useState<string | null>(null);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(id); }, []);
  useEffect(() => { if (rej?.qid === "seat" || rej?.qid === "name") setWhy(rej.qid === "seat" ? "seat" : rej.reason); }, [rej]);
  useEffect(() => setWhy(null), [view]);
  return (
    <div className={s.setup} data-testid="tea-setup">
      <header className={s.top}><span>{team.name ? signOf(team.name) : t("tea.nameLabel")}</span><b data-testid="tea-clock">{mmss((view.until ?? 0) - (view.pausedAt ?? now()))}</b></header>
      {team.naming && (
        <form className={s.name} onSubmit={(e) => { e.preventDefault(); if (name.trim()) send({ t: "teaName", name: name.trim() }); }}>
          <input className={ps.input} aria-label={t("tea.nameLabel")} placeholder={t("tea.nameLabel")} maxLength={SHOP_NAME_MAX} autoComplete="off" enterKeyHint="done" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className={ps.btn} disabled={!name.trim()}>{t("tea.nameSend")}</button>
        </form>
      )}
      {why && <p role="alert" className={ps.err}>{t(why === "seat" ? "tea.seatDup" : why === "dup" ? "tea.nameDup" : "tea.nameBad")}</p>}
      <div className={s.jobs}>
        {TEA_STATIONS.map((st) => {
          const who = team.mates.find((m) => m.station === st);
          return <button key={st} type="button" data-seat={st} aria-pressed={team.station === st} disabled={!!who && who.id !== view.me.id} onClick={() => send({ t: "teaSeat", station: st })}><b>{t(`tea.st.${st}`)}</b><span>{who ? <><Avatar code={who.avatar} bust />{who.name}</> : t("tea.free")}</span></button>;
        })}
      </div>
    </div>
  );
}

/** the own shop only: who has won is on the TV */
function Count({ view }: { view: TeaPlayerView }) {
  const shop = view.shop!;
  return (
    <div className={ps.mid} data-testid="tea-count">
      <Avatar code={view.me.avatar} className={ps.me3d} />
      {view.phase === "closing" ? <p className={ps.big}>{t("tea.closed")}</p> : <><p className={ps.pts}>{t("tea.cups", { n: shop.sold ?? 0 })}</p>{shop.money !== null && <p className={ps.big}>{t("tea.money", { n: dong(shop.money) })}</p>}</>}
    </div>
  );
}

/** the tournament is over: what the own shop has sold in all its matches, or how much one drank */
const End = ({ view }: { view: TeaPlayerView }) => {
  const cups = view.team?.cups, drunk = view.guest?.drink?.n;
  return (
    <div className={ps.mid} data-testid="tea-end">
      <Avatar code={view.me.avatar} mood={view.champion ? "laugh" : "smile"} className={ps.me3d} />
      {cups != null ? <><p className={ps.sub}>{signOf(view.team!.name)}</p><p className={ps.pts}>{t("tea.cups", { n: cups })}</p></> : drunk && <p className={ps.big}>{t("tea.drunk", { n: drunk })}</p>}
      {view.phase === "ended" && <p className={ps.sub}>{t("podium.phoneEnded")}</p>}
    </div>
  );
};
