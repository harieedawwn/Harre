/** Phone of somebody who watches this game: says so plainly and follows the questions. No pads, no points. */
import type { PlayerView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { TeamChip } from "../team/Team";
import ps from "../play.module.css";
import s from "./watch.module.css";

export function Watch({ view }: { view: PlayerView }) {
  const top = view.watch?.top ?? [], over = view.phase === "podium" || view.phase === "awards" || view.phase === "ended";
  const now = view.phase === "open" ? t("watch.answering") : view.phase === "boost" || (view.phase === "intro" && view.qi === 0) ? t("watch.starting") : t("picker.phoneLookUp");
  return (
    <div className={ps.mid} data-testid="watch">
      <Avatar code={view.me.avatar} className={ps.me3d} />
      <p className={ps.big}>{t("watch.title")}</p>
      {!over && view.total > 0 && (
        <div className={s.way}>
          <p><b>{t("q.counter", { i: view.qi + 1, n: view.total })}</b><span>{top.length ? "" : now}</span></p>
          <i style={{ transform: `scaleX(${(view.qi + (view.phase === "board" ? 1 : 0.5)) / Math.max(1, view.total)})` }} />
        </div>
      )}
      {top.length > 0 ? (
        <ol className={s.top} aria-label={t(over ? "watch.end" : "watch.top")}>
          {top.map((x, i) => <li key={i}>{x.team === undefined ? <span>{x.name}</span> : <TeamChip team={x.team} />}<b>{x.score}</b></li>)}
        </ol>
      ) : over && <p className={ps.sub}>{t("picker.phoneLookUp")}</p>}
    </div>
  );
}
