/** The final film (live/cine.ts) and what lies over it: the thin bars and the names as film titles. Everything moves on the clock of the scenes. Its end is the picture that lies on the table next (Table.tsx). */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Personality } from "../../three/avatars";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { fitLines, useRefit } from "../fit";
import { Live } from "../live/Live";
import type { CineState, Print } from "../live/cine";
import type { Title } from "../live/film/reel";
import { lines } from "../rare/Rare";
import type { Story } from "./story";
import s from "./cine.module.css";

/** longest wait for the first picture, ms */
const WAIT = 12_000;
const OUT = "cubic-bezier(.16,1,.3,1)", SOFT = "cubic-bezier(.45,0,.2,1)";

type Move = [selector: string, from: number, to: number, frames: Keyframe[], easing?: string];
const SLIDE: Keyframe[] = [{ opacity: 0, transform: "translateX(-34px)" }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: "none" }];
const RISE: Keyframe[] = [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }];
const moves = (titles: readonly Title[]): Move[] => [
  ["[data-bar=top]", 0.15, 1.35, [{ transform: "translateY(-100%)" }, { transform: "none" }], SOFT],
  ["[data-bar=low]", 0.15, 1.35, [{ transform: "translateY(100%)" }, { transform: "none" }], SOFT],
  ...titles.flatMap((x, i): Move[] => {
    const q = `[data-t='${i}']`, low = x.side === "low";
    return [
      [`${q} [data-place]`, x.place, x.place + 0.9, low ? RISE : [{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }], OUT],
      ...[0, 1, 2].map((k): Move => [`${q} [data-line='${k}']`, x.from + 0.06 + k * 0.14, x.from + 1.5 + k * 0.14, low ? RISE : SLIDE, OUT]),
      [`${q} [data-why]`, x.place + 0.5, x.place + 1.4, RISE, OUT],
      // a title is never quite still
      [`${q} [data-title]`, x.from, x.to, [{ transform: "scale(.985)" }, { transform: "scale(1.02)" }], "linear"],
      // the dark under a low name comes and goes with it: it must not lie on another name
      [q, x.from - 0.2, x.to, [{ opacity: 0 }, { opacity: 1, offset: 0.2 / (x.to - x.from + 0.2) }, { opacity: 1, offset: 1 - 0.3 / (x.to - x.from + 0.2) }, { opacity: 0 }]],
    ];
  }),
];
interface Go { a: Animation; from: number; to: number; at: number }

export function Cine({ story, all, as, as2, hand, onTime, onPrints, onDone }: { story: Story; all: readonly { name: string }[]; as?: Personality; as2?: Personality; hand?: CineState["hand"]; onTime?: (t: number, secs: number) => void; /** the pictures for the table, long before the end */ onPrints?: (p: Print[]) => void; /** `end` = the film has come to its last picture */ onDone: (end: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null), words = useRef<HTMLDivElement>(null);
  const end = useRef(onDone), give = useRef(onPrints), tell = useRef(onTime), going = useRef<Go[]>([]), secs = useRef(0);
  end.current = onDone;
  give.current = onPrints;
  tell.current = onTime;
  const [on, setOn] = useState(false);
  const [titles, setTitles] = useState<readonly Title[]>([]);
  // names under people: each goes with its person, and none touches the next
  const under = useRef<{ i: number; el: HTMLElement; half: number; x: number }[]>([]);
  const follow = (x: (t: Title) => number, at: number) => {
    const l = under.current.filter((u) => at > titles[u.i]!.from - 0.1 && at < titles[u.i]!.to);
    if (!l.length) return;
    for (const u of l) u.x = Math.min(0.97 - u.half, Math.max(0.03 + u.half, x(titles[u.i]!)));
    l.sort((a, b) => a.x - b.x);
    for (let k = 1; k < l.length; k++) {
      const a = l[k - 1]!, b = l[k]!, lack = a.half + b.half + 0.04 - (b.x - a.x);
      if (lack > 0) (a.x -= lack / 2), (b.x += lack / 2);
    }
    for (const u of l) u.el.style.setProperty("--x", `${(u.x * 100).toFixed(2)}%`);
  };
  const walk = useRef(follow);
  walk.current = follow;
  const state = useMemo<CineState>(() => ({
    story, as, as2, hand,
    onPlan: (x, n) => { secs.current = n; setTitles(x); },
    onPrints: (p) => give.current?.(p),
    onTime: (at, shot, x) => {
      if (box.current && box.current.dataset.shot !== shot) box.current.dataset.shot = shot;
      for (const m of going.current) {
        const v = Math.min(m.to, Math.max(m.from, at));
        if (v !== m.at) m.a.currentTime = ((m.at = v) - m.from) * 1000; // only what moves now is touched
      }
      walk.current(x, at);
      tell.current?.(at, secs.current);
    },
    onEnd: () => end.current(true),
  }), [story, as, as2, hand]);
  useEffect(() => {
    const el = box.current!;
    going.current = moves(titles).flatMap(([q, from, to, frames, easing]) => [...el.querySelectorAll(q)].map((n) => {
      const a = n.animate(frames, { duration: (to - from) * 1000, fill: "both", easing: easing ?? "linear" });
      a.pause();
      return { a, from, to, at: from };
    }));
    return () => { for (const m of going.current) m.a.cancel(); going.current = []; };
  }, [titles]);
  useEffect(() => {
    if (on) return;
    const id = setTimeout(() => end.current(false), WAIT);
    return () => clearTimeout(id);
  }, [on]);
  useRefit(words, () => {
    words.current?.querySelectorAll<HTMLElement>("[data-big]").forEach(fitLines);
    under.current = titles.flatMap((x, i) => { const el = x.of && words.current?.querySelector<HTMLElement>(`[data-t='${i}']`), b = el && el.querySelector<HTMLElement>("[data-title]")!; return b ? [{ i, el, half: b.offsetWidth / 2 / words.current!.clientWidth, x: 0.5 }] : []; });
  }, [titles]);
  const ready = useCallback((ok: boolean) => (ok ? setOn(true) : end.current(false)), []);
  return (
    <div ref={box} className={s.cine} data-testid="film" data-story={story.id}>
      <Live kind="cine" state={state} flat={null} onReady={ready} />
      <i className={s.bar} data-bar="top" /><i className={s.bar} data-bar="low" />
      <Stage fluid bg={false}>
        <div ref={words} className={s.box} data-no-clip>
          {titles.map((x, i) => {
            const act = story.acts[x.act]!, tie = story.acts.filter((a) => a.place === act.place).length > 1, team = act.people.length > 1 || story.id === "team";
            const name = team ? [act.name] : lines(act.name, all);
            return (
              <div key={i} className={s.one} data-t={i} data-side={x.side} style={{ "--x": "50%" } as CSSProperties}>
                <div className={s.title} data-title data-name>
                  <p className={s.place} data-place>{team && act.place === 1 && !tie ? t("film.team") : t(tie ? "film.tie" : "film.place", { n: act.place })}</p>
                  <h1 data-big={x.side === "low" ? undefined : true} data-fit>{(x.side === "low" ? [name.join(" ")] : name).map((w, k) => <span key={k} data-line={Math.min(k, 2)}>{w}</span>)}</h1>
                  {x.line && story.line && <p className={s.why} data-why>{story.line}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </Stage>
    </div>
  );
}
