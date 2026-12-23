/** Class guess: after locking an answer, one tap on "how many of the class are right". */
import { useState } from "react";
import type { PlayerView } from "@harre/core";
import { t } from "../../text/t";
import s from "./guess.module.css";

const BANDS = ["0–20", "20–40", "40–60", "60–80", "80–100"];

export function Guess({ view, locked, send }: { view: PlayerView; locked: boolean; send: (m: object) => void }) {
  const [mine, setMine] = useState<{ qid: string; band: number } | null>(null);
  const q = view.question;
  if (!q || !locked || !view.canGuess) return null;
  const picked = mine?.qid === q.qid ? mine.band : view.myGuess;
  return (
    <div className={s.guess} role="group" aria-label={t("guess.ask")} data-testid="guess">
      <p>{t("guess.ask")}</p>
      <div>
        {BANDS.map((b, band) => (
          <button key={b} aria-pressed={picked === band} onClick={() => { setMine({ qid: q.qid, band }); send({ t: "guess", qid: q.qid, band }); }}>{b}</button>
        ))}
      </div>
    </div>
  );
}
