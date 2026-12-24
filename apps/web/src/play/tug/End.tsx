/** Phone, Kéo co: the rope, and at the end who won and how much of it was yours. Lazy, with the match. */
import { useEffect, useState } from "react";
import type { TugPlayerView } from "@harre/core";
import { t } from "../../text/t";
import ps from "../play.module.css";
import { tugBus } from "./bus";
import { side } from "./Tug";
import s from "./tug.module.css";

/** `live` = follows the rope frames of the running match */
export function RopeBar({ pos, live }: { pos: number; live?: boolean }) {
  const [p, set] = useState(pos);
  useEffect(() => set(pos), [pos]);
  useEffect(() => (live ? tugBus.on((m) => { if (m.t === "rope") set(m.pos); }) : undefined), [live]);
  return <div className={s.bar} data-testid="tug-bar" data-pos={Math.round(p)}><i style={{ transform: `translateX(${p / 2}%)` }}><b /></i></div>;
}
export default function End({ view }: { view: TugPlayerView }) {
  const w = view.winner;
  if (w === null) return null; // the room was closed in the middle
  return (
    <div className={s.box} data-testid="tug-line">
      <p className={ps.big}>{w === "draw" ? t("tug.draw") : t("tug.win", { team: side(w) })}</p>
      <RopeBar pos={view.pos} />
      {view.run && view.run.n > 0 && <p>{t("tug.mine", { right: view.run.right, n: view.run.n })}</p>}
    </div>
  );
}
