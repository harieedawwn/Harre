/** Phone bits for Đường đua: own place and the distance left. */
import type { RacePlayerView } from "@harre/core";
import { t } from "../../text/t";
import s from "./race.module.css";

export function RaceLine({ view }: { view: RacePlayerView }) {
  return (
    <div className={s.box} data-testid="race-line">
      <p>{view.done ? t("race.finish") : t("race.toGo", { n: Math.max(1, Math.ceil(100 - view.pos)) })}</p>
      <div className={s.bar}><i style={{ transform: `scaleX(${view.pos / 100})` }} /></div>
    </div>
  );
}
