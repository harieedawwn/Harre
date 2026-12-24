/** Between two duels: the next pair as large as it gets, and the whole round with its results. */
import type { CSSProperties } from "react";
import type { CupHostView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { shortNames } from "../names";
import { points, roundName, sides } from "./clock";
import s from "./cup.module.css";

export function Bracket({ v }: { v: CupHostView }) {
  const r = v.rounds[v.rounds.length - 1]!, all = r.matches, m = all[v.cur]!, back = all.flatMap((x) => sides(x)).find((x) => x.id === r.back);
  const short = shortNames(all.flatMap((x) => [...sides(x)]));
  const cols = all.length > 8 ? 4 : all.length > 3 ? 2 : 1;
  return (
    <div className={s.bracket} data-testid="bracket">
      <header><h1>{roundName(v)}</h1>{all.length > 1 && <span>{t("cup.match", { i: v.cur + 1, n: all.length })}</span>}</header>
      <div className={s.nextPair}>
        {sides(m).map((x, i) => <figure key={x.id} data-side={i}><Avatar id={x.id} className={s.nextFig} /><figcaption>{x.name}</figcaption></figure>)}
      </div>
      {all.length > 1 && (
        <ol className={s.matches} data-cols={cols} style={{ "--cols": cols, "--rows": Math.ceil(all.length / cols) } as CSSProperties}>
          {all.map((x, i) => (
            <li key={i} data-now={i === v.cur || undefined} data-done={x.winner !== null || undefined}>
              {sides(x).map((y, k) => <span key={y.id} data-won={x.winner === k || undefined} data-lost={(x.winner !== null && x.winner !== k) || undefined}>{short.get(y.id)}</span>)}
              <b>{x.winner === null ? "–" : `${points(x.a.score)} : ${points(x.b.score)}`}</b>
            </li>
          ))}
        </ol>
      )}
      {back && v.cur === 0 && <p>{t("cup.backed", { name: back.name })}</p>}
    </div>
  );
}
