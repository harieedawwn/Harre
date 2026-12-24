/** The flame of a pupil who has been right three times or more in a row, with "+n". Three painted layers moved by the compositor. */
import { useState, type CSSProperties } from "react";
import s from "./flame.module.css";

export const FLAME_FROM = 3;
const heat = (n: number) => (n >= 8 ? 3 : n >= 5 ? 2 : 1);

/** `was` = the streak before this question: higher now = it flares up, 0 now = it goes out once and is gone. */
export function Flame({ n, was = n, i = 0 }: { n: number; was?: number; /** its place in a list, so that neighbours don't sway together */ i?: number }) {
  const out = n < FLAME_FROM && was >= FLAME_FROM;
  const [gone, setGone] = useState(false);
  const shown = out ? was : n;
  if (gone || shown < FLAME_FROM) return null;
  return (
    <span className={s.fl} data-flame={shown} data-heat={heat(shown)} data-do={out ? "out" : n > was ? (was < FLAME_FROM ? "light" : "flare") : undefined} style={{ "--d": `${-((i * 0.37) % 2.6)}s` } as CSSProperties}
      onAnimationEnd={(e) => out && e.target === e.currentTarget && setGone(true)}>
      <span className={s.fire} aria-hidden="true"><i /><i /><i />{shown >= 8 && <><b /><b /></>}</span>+{shown}
    </span>
  );
}
