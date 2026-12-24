/** The film after the last question: the scene (live/film) acts, this shows the words and the quiz's ground behind it, and leaves at the end. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { largest, useRefit } from "../fit";
import { Live } from "../live/Live";
import type { Shot } from "../live/film/shots";
import type { FilmState } from "../live/film/film";
import { kOf, level, weak } from "../motion";
import { lines } from "../rare/Rare";
import { Scene } from "../Screens";
import type { Story } from "./story";
import s from "./film.module.css";

/** the biggest size at which every line has room; lines may be set flush right, where overflow does not show in scrollWidth */
function fitLines(el: HTMLElement) {
  const fits = (px: number) => {
    el.style.fontSize = `${px}px`;
    const own = [...el.children] as HTMLElement[], row = getComputedStyle(el).flexDirection === "row";
    const w = row ? own.reduce((n, x) => n + x.offsetWidth + px * 0.24, 0) : Math.max(...own.map((x) => x.offsetWidth));
    const h = row ? Math.max(...own.map((x) => x.offsetHeight)) : own.reduce((n, x) => n + x.offsetHeight, 0);
    return w <= el.clientWidth && h <= parseFloat(getComputedStyle(el).maxHeight);
  };
  if (!fits(300)) largest(40, 300, fits, 4);
}

/** longest wait for the first picture, ms: an old laptop needs a few seconds, and without it the film would be lost */
const WAIT = 9000;

export function Film({ story, all, onDone }: { story: Story; all: readonly { name: string }[]; onDone: () => void }) {
  const [shot, setShot] = useState<Shot | null>(null);
  const words = useRef<HTMLDivElement>(null);
  const end = useRef(onDone);
  end.current = onDone;
  const state = useMemo<FilmState>(() => ({ story: story.id, set: story.set, acts: story.acts, rest: story.rest, onShot: setShot, onEnd: () => end.current() }), [story]);
  useEffect(() => {
    if (shot) return;
    const id = setTimeout(() => end.current(), WAIT);
    return () => clearTimeout(id);
  }, [!shot]); // eslint-disable-line react-hooks/exhaustive-deps
  useRefit(words, () => words.current?.querySelectorAll<HTMLElement>("[data-big]").forEach(fitLines), [shot]);

  const k = kOf(level()) || 1;
  const w = shot?.words;
  const act = w?.who ? story.acts[w.who === "top" ? 0 : Number(w.who[1]) - 1] : undefined;
  const ties = story.acts.filter((a) => a.place === act?.place);
  const team = !!act && act.people.length > 1;
  const name = act && (w!.who === "top" && ties.length > 1 ? ties.map((a) => lines(a.name, all).join(" ")) : team ? [act.name] : lines(act.name, all));
  const place = act && !story.draw && (ties.length > 1 ? t("film.tie", { n: act.place }) : team && act.place === 1 ? t("film.team") : t("film.place", { n: act.place }));
  const css = { "--len": `${(shot?.len ?? 1) * k}s`, "--at": `${(w?.t ?? 0) * k}s`, "--blur": `${weak() ? 0 : (shot?.blur ?? 0)}px`, "--dark": shot?.dark ?? 0, "--photo": `${(shot?.photo ?? 0) * k}s` } as CSSProperties;
  return (
    <div className={s.film} data-testid="film" data-story={story.id} data-set={story.set} data-shot={shot?.id} data-side={shot?.side ?? "mid"} style={css}>
      {story.set === "studio" && <div key={`g${shot?.id}`} className={s.ground}><Scene /><i className={s.dark} /></div>}
      <Live kind="film" state={state} flat={null} onReady={(ok) => { if (!ok) end.current(); }} />
      {shot && (
        <Stage fluid bg={false} key={shot.id}>
          <div ref={words} className={s.words} data-low={w?.low || undefined} data-no-clip>
            {w?.versus && story.acts.slice(0, 2).reverse().map((a, i) => <p key={i} className={s.versus} data-name data-side={i ? "b" : "a"}><span>{lines(a.name, all).join(" ")}</span></p>)}
            {act && (
              <div className={s.name} data-name>
                {place && <p className={s.place}>{place}</p>}
                <h1 data-big data-fit data-n={name!.length}>{name!.map((x, i) => <span key={i} style={{ "--i": i } as CSSProperties}>{x}</span>)}</h1>
                {team && <p className={s.members}>{act.people.map((p) => lines(p.name, all).join(" ")).join(", ")}</p>}
              </div>
            )}
            {w?.line && story.line && <p className={s.line}><span>{story.line}</span></p>}
          </div>
        </Stage>
      )}
      {shot?.photo && <><i className={s.frame} /><i className={s.flash} /></>}
    </div>
  );
}
