/** Phone bits for Kéo co: own side and who is ahead on the rope. */
import type { TugPlayerView } from "@harre/core";
import { t } from "../../text/t";
import ps from "../play.module.css";
import ts from "../team/team.module.css";
import s from "./tug.module.css";

const side = (i: number) => t(i === 0 ? "tug.left" : "tug.right");

export function TugChip({ view }: { view: TugPlayerView }) {
  return view.team === null ? <span /> : <span className={ts.chip} style={{ ["--tc" as string]: `var(--c${view.team + 1})` }} data-team={view.team} data-testid="team">{side(view.team)}</span>;
}
export function TugLine({ view }: { view: TugPlayerView }) {
  if (view.phase === "lobby") return view.team === null ? null : <p className={ps.big} data-testid="tug-side">{t("tug.phoneSide", { team: side(view.team) })}</p>;
  const w = view.winner;
  const text = w === "draw" ? t("tug.draw") : w !== null ? t("tug.win", { team: side(w) }) : view.pos === 0 ? t("tug.phoneEven") : t("tug.phoneAhead", { team: side(view.pos < 0 ? 0 : 1) });
  return (
    <div className={s.box} data-testid="tug-line">
      <p>{text}</p>
      <div className={s.bar}><i style={{ transform: `translateX(${view.pos / 2}%)` }}><b /></i></div>
    </div>
  );
}
