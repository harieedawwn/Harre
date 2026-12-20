/** Phone for the group splitter: waiting, then only the own team name on its colour. */
import type { SplitPlayerView } from "@harre/core";

/** same slots as core teamColorVar; not imported so the phone bundle stays free of zod */
const teamColorVar = (i: number) => `var(--c${(i % 6) + 1})`;
import { t } from "../../text/t";
import ps from "../play.module.css";
import s from "./split.module.css";

export function SplitPlay({ view }: { view: SplitPlayerView }) {
  if (view.phase === "lobby") return <div className={ps.mid}><p className={ps.big}>{t("lobby.phoneWaiting")}</p></div>;
  if (view.team === null) return <div className={ps.mid}><p className={ps.big}>{view.phase === "ended" ? t("podium.phoneEnded") : t("split.phoneOut")}</p></div>;
  return (
    <div className={s.team} data-team={view.team} style={{ ["--tc" as string]: teamColorVar(view.team) }} data-testid="team">
      <p className={s.name}>{t("team.name", { n: view.team + 1 })}</p>
    </div>
  );
}
