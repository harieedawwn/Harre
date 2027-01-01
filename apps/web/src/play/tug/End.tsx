/** Phone, Kéo co: the rope, and at the end the own answers: who has won is on the TV. Lazy, with the match. */
import { useEffect, useState } from "react";
import type { TugPlayerView } from "@harre/core";
import { t } from "../../text/t";
import ps from "../play.module.css";
import { tugBus } from "./bus";
import s from "./tug.module.css";

/** `live` = follows the rope frames of the running match */
export function RopeBar({ pos, live }: { pos: number; live?: boolean }) {
  const [p, set] = useState(pos);
  useEffect(() => set(pos), [pos]);
  useEffect(() => (live ? tugBus.on((m) => { if (m.t === "rope") set(m.pos); }) : undefined), [live]);
  return <div className={s.bar} data-testid="tug-bar" data-pos={Math.round(p)}><i style={{ transform: `translateX(${p / 2}%)` }}><b /></i></div>;
}
export default function End({ view }: { view: TugPlayerView }) {
  if (!view.run?.n) return null;
  return (
    <div className={s.box} data-testid="tug-line">
      <p className={ps.big}>{t("tug.mine", { right: view.run.right, n: view.run.n })}</p>
    </div>
  );
}
