/** A cutscene (live/cine.ts) and what lies over it: the thin bars, the name as a film title, and at the end the quiz's own ground, on which the results will stand. Everything moves on the clock of the scene. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Personality } from "../../three/avatars";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { fitLines, useRefit } from "../fit";
import { Live } from "../live/Live";
import type { CineState } from "../live/cine";
import { lines } from "../rare/Rare";
import { Scene } from "../Screens";
import s from "./cine.module.css";

/** seconds of the scene: tools/3d/cine/winner.py sets the marks */
const SECS = 12.6, NAME = 6.95;
/** longest wait for the first picture, ms */
const WAIT = 9000;
const OUT = "cubic-bezier(.16,1,.3,1)", SOFT = "cubic-bezier(.45,0,.2,1)";

type Move = [selector: string, from: number, to: number, frames: Keyframe[], easing?: string];
const MOVES: Move[] = [
  ["[data-bar=top]", 0.15, 1.35, [{ transform: "translateY(-100%)" }, { transform: "none" }], SOFT],
  ["[data-bar=low]", 0.15, 1.35, [{ transform: "translateY(100%)" }, { transform: "none" }], SOFT],
  ["[data-place]", NAME, NAME + 1.1, [{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }], OUT],
  ["[data-line='0']", NAME + 0.06, NAME + 1.5, [{ opacity: 0, transform: "translateX(-34px)" }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: "none" }], OUT],
  ["[data-line='1']", NAME + 0.2, NAME + 1.7, [{ opacity: 0, transform: "translateX(-34px)" }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: "none" }], OUT],
  ["[data-line='2']", NAME + 0.34, NAME + 1.9, [{ opacity: 0, transform: "translateX(-34px)" }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: "none" }], OUT],
  // a title is never quite still
  ["[data-title]", NAME, SECS, [{ transform: "scale(.985)" }, { transform: "scale(1.02)" }], "linear"],
  ["[data-title-box]", SECS - 0.7, SECS - 0.25, [{ opacity: 1 }, { opacity: 0 }], SOFT],
  ["[data-ground]", SECS - 0.75, SECS - 0.05, [{ opacity: 0 }, { opacity: 1 }], SOFT],
];
interface Go { a: Animation; from: number; to: number; at: number }

export function Cine({ who, all, as, hand, onTime, onDone }: { who: CineState["who"]; all: readonly { name: string }[]; as?: Personality; hand?: CineState["hand"]; onTime?: (t: number) => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null), title = useRef<HTMLDivElement>(null);
  const end = useRef(onDone), tell = useRef(onTime), moves = useRef<Go[]>([]);
  end.current = onDone;
  tell.current = onTime;
  const [on, setOn] = useState(false);
  const name = useMemo(() => lines(who.name, all), [who.name, all]);
  const state = useMemo<CineState>(() => ({
    id: "winner", who, as, hand,
    onTime: (at, shot) => {
      if (box.current && box.current.dataset.shot !== shot) box.current.dataset.shot = shot;
      for (const m of moves.current) {
        const x = Math.min(m.to, Math.max(m.from, at));
        if (x !== m.at) m.a.currentTime = ((m.at = x) - m.from) * 1000; // only what moves now is touched
      }
      tell.current?.(at);
    },
    onEnd: () => end.current(),
  }), [who, as, hand]);
  useEffect(() => {
    const el = box.current!;
    moves.current = MOVES.flatMap(([q, from, to, frames, easing]) => [...el.querySelectorAll(q)].map((n) => {
      const a = n.animate(frames, { duration: (to - from) * 1000, fill: "both", easing: easing ?? "linear" });
      a.pause();
      return { a, from, to, at: from };
    }));
    return () => { for (const m of moves.current) m.a.cancel(); moves.current = []; };
  }, [name]);
  useEffect(() => {
    if (on) return;
    const id = setTimeout(() => end.current(), WAIT);
    return () => clearTimeout(id);
  }, [on]);
  useRefit(title, () => title.current?.querySelectorAll<HTMLElement>("[data-big]").forEach(fitLines), [name]);
  const ready = useCallback((ok: boolean) => (ok ? setOn(true) : end.current()), []);
  return (
    <div ref={box} className={s.cine} data-testid="film" data-story="classic" >
      <Live kind="cine" state={state} flat={null} onReady={ready} />
      <i className={s.bar} data-bar="top" /><i className={s.bar} data-bar="low" />
      <Stage fluid bg={false}>
        <div ref={title} className={s.box} data-title-box data-no-clip>
          <div className={s.title} data-title data-name>
            <p className={s.place} data-place>{t("film.place", { n: 1 })}</p>
            <h1 data-big data-fit>{name.map((x, i) => <span key={i} data-line={Math.min(i, 2)}>{x}</span>)}</h1>
          </div>
        </div>
      </Stage>
      <div className={s.ground} data-ground><Scene /></div>
    </div>
  );
}
