/** Phone bits for Tournament: rival, the player being backed, and the pick list between rounds. */
import type { CupPlayerView } from "@harre/core";
import { t } from "../../text/t";
import ps from "../play.module.css";
import s from "./cup.module.css";

const roundName = (n: number) => (n <= 2 ? t("cup.final") : n === 4 ? t("cup.semi") : n === 8 ? t("cup.quarter") : t("cup.roundOf", { n }));

export function CupChip({ view }: { view: CupPlayerView }) {
  if (view.stage === "over") return <span />;
  if (view.stage === "qual") return <span className={s.chip}>{t("cup.qualify")}</span>;
  const who = view.status === "in" ? view.rival && t("cup.versus", { name: view.rival.name }) : view.backing && t("cup.backing", { name: view.backing.name });
  return <span className={s.chip} data-in={view.status === "in" || undefined} data-testid="cup-chip">{who || roundName(view.size)}</span>;
}
/** true when the list should take the screen: a supporter between two rounds */
export const picking = (view: CupPlayerView) => view.options.length > 0 && (view.phase === "board" || view.backing === null);

/** "3 Quyên 2" → seed 3, "Quyên 2" */
const options = (view: CupPlayerView) => view.options.map((o) => ({ seed: parseInt(o, 10), name: o.slice(o.indexOf(" ") + 1) }));

export function CupPick({ view, send }: { view: CupPlayerView; send: (m: object) => void }) {
  const list = options(view);
  return (
    <div className={s.pick} data-testid="cup-pick">
      <p className={ps.big}>{t("cup.back")}</p>
      <p className={ps.sub}>{t("cup.phoneFan")}</p>
      <div className={s.list} data-many={list.length > 8 || undefined}>
        {list.map((o) => (
          <button key={o.seed} aria-pressed={o.seed === view.backing?.seed} onClick={() => send({ t: "back", seed: o.seed })}><i>{o.seed}</i><span>{o.name}</span></button>
        ))}
      </div>
    </div>
  );
}
export function CupLine({ view }: { view: CupPlayerView }) {
  if (view.phase === "lobby") return null;
  if (view.status === "champion") return <p className={ps.big} data-testid="cup-line">{t("cup.champion")}</p>;
  const fan = view.fanPoints > 0 && <p className={ps.sub}>{t("cup.fanPoints", { n: view.fanPoints })}</p>;
  if (view.stage === "over") return fan || null;
  if (view.stage === "qual") return <p className={ps.sub}>{t("cup.phoneQual")}</p>;
  return (
    <div data-testid="cup-line">
      <p className={ps.big}>{view.status === "in" ? roundName(view.size) : view.status === "out" ? t("cup.outTitle") : roundName(view.size)}</p>
      {view.status === "in" && view.rival && <p className={ps.sub}>{t("cup.versus", { name: view.rival.name })}</p>}
      {view.status === "fan" && view.backing && <p className={ps.sub}>{t("cup.backing", { name: view.backing.name })}</p>}
      {fan}
    </div>
  );
}
