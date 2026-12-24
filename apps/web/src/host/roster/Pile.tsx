/** Everybody caught since the list was cleared, as portraits, and the way into a game for them. */
import { lazy, Suspense, useState } from "react";
import type { PickerHostView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import type { PickGame } from "./Sheet";
import s from "./roster.module.css";

const Sheet = lazy(() => import("./Sheet"));
const SHOWN = 15;

export function Pile({ v, cmd, quizId, onGame }: { v: PickerHostView; cmd: (c: object) => void; quizId: string; onGame: PickGame }) {
  const [open, setOpen] = useState(false);
  const people = v.bag.flatMap((id) => v.players.find((p) => p.id === id) ?? []);
  if (!people.length) return null;
  const newest = [...people].reverse(), cut = newest.length > SHOWN ? SHOWN - 1 : SHOWN;
  return (
    <>
      <aside className={s.pile} data-testid="pile">
        <header><h2>{t("roster.caught", { n: people.length })}</h2><button type="button" onClick={() => cmd({ t: "bagClear" })}>{t("roster.clear")}</button></header>
        <ul>
          {newest.slice(0, cut).map((p) => <li key={p.id}><span role="img" aria-label={p.name}><Avatar id={p.id} code={p.avatar} bust /></span></li>)}
          {newest.length > SHOWN && <li>+{newest.length - cut}</li>}
        </ul>
        <button type="button" className={s.open} onClick={() => setOpen(true)}>{t("roster.go")}</button>
      </aside>
      {open && <Suspense fallback={null}><Sheet people={people} quizId={quizId} onGame={onGame} close={() => setOpen(false)} /></Suspense>}
    </>
  );
}
