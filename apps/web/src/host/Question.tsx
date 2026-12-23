import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { HostView } from "@harre/core";
import { t, type TextKey } from "../text/t";
import { QImage } from "../ui/QImage";
import { Rich } from "../ui/Rich";
import { Answered, Counter, Header, Stage, Tile, Timer, TimerTrack } from "../ui/base";
import { fitText, useRefit } from "./fit";
import { kOf, level, loadGsap, playIntro, playReveal } from "./motion";
import { PinStage } from "./Pin";
import { Words } from "./Words";
import s from "./host.module.css";

type Gsap = Awaited<ReturnType<typeof loadGsap>>;
/** how to answer, said once on the projector; phones carry no helper sentences */
const HINT: Partial<Record<string, TextKey>> = { multi: "q.multiHint", order: "q.orderHint", pinpoint: "q.pinHint" };
const HIT = { high: 90, medium: 60, low: 0, off: 0 } as const;
const [cwRaw = "", cofRaw = ""] = t("q.counter", { i: "\u0000", n: "\u0001" }).split("\u0000");
const cw = cwRaw.trim(), cof = cofRaw.replace("\u0001", "{n}");

export function Question({ v, left, frac, answered, connected, scale }: { v: HostView; left: number; frac: number; answered: number; connected: number; scale: number }) {
  const q = v.question!;
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<HTMLSpanElement>(null);
  const tl = useRef<{ kill(): void } | null>(null);
  const [rv, setRv] = useState(v.phase === "reveal");
  const animReveal = useRef(false);
  const seenLive = useRef(v.phase !== "reveal");
  const frozen = useRef(frac);
  const frozenLeft = useRef(left);
  if (v.phase === "open") { frozen.current = frac; frozenLeft.current = left; }
  const winIdx = new Set(q.choices.map((c, i) => (v.reveal?.correct.includes(c.id) ? i : -1)).filter((i) => i >= 0));
  const lvl = level();

  // intro: once per question, only when we see it start
  useLayoutEffect(() => {
    const root = rootRef.current, stage = stageRef.current;
    if (!root || !stage || v.phase !== "intro" || q.type === "info" || lvl === "low" || lvl === "off") return;
    // the timeline outlives the intro phase (it ends a little after the server opens the question)
    let dead = false;
    root.style.visibility = "hidden";
    void loadGsap().then((g) => {
      if (dead) return;
      root.style.visibility = "";
      tl.current = playIntro(g, { stage, root, K: kOf(lvl) });
    });
    return () => { dead = true; root.style.visibility = ""; tl.current?.kill(); tl.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.qid]);

  // reveal: hitstop, then states + timeline
  useEffect(() => {
    if (v.phase !== "reveal") { setRv(false); animReveal.current = false; return; }
    if (!seenLive.current || lvl === "low" || lvl === "off") { setRv(true); return; }
    animReveal.current = true;
    const id = window.setTimeout(() => setRv(true), HIT[lvl]);
    return () => clearTimeout(id);
  }, [q.qid, v.phase, lvl]);
  useEffect(() => { if (v.phase !== "reveal") seenLive.current = true; }, [v.phase, q.qid]);

  useLayoutEffect(() => {
    const root = rootRef.current, stage = stageRef.current;
    if (!rv || !animReveal.current || !root || !stage) return;
    animReveal.current = false;
    let dead = false;
    void loadGsap().then((g: Gsap) => {
      if (dead) return;
      tl.current = playReveal(g, { stage, root, K: kOf(lvl), winIdx, shake: shakeRef.current, high: lvl === "high" });
    });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rv]);

  // last 5 seconds: pulse the number
  useEffect(() => {
    if (v.phase !== "open" || left > 5 || left <= 0 || (lvl !== "high" && lvl !== "medium")) return;
    void loadGsap().then((g) => timerRef.current && g.fromTo(timerRef.current, { scale: 1.25 }, { scale: 1, duration: 0.45, ease: "expo.out" }));
  }, [left, v.phase, lvl]);

  // text fit: prompt and tiles shrink with long Vietnamese / formulas, never overflow
  useRefit(rootRef, () => {
    const root = rootRef.current!;
    const p = root.querySelector<HTMLElement>("[data-prompt]");
    if (p) fitText(p, p.parentElement!.clientHeight, 54 * scale, 24);
    const tx = [...root.querySelectorAll<HTMLElement>("[data-tx]")];
    if (!tx.length) return;
    const sizes = tx.map((el) => fitText(el, (el.closest<HTMLElement>("[data-tile]")?.clientHeight ?? 200) - 64, 32 * scale, 16));
    const m = Math.min(...sizes);
    tx.forEach((el) => (el.style.fontSize = `${m}px`));
    const b = root.querySelector<HTMLElement>("[data-body]");
    if (b) fitText(b, b.clientHeight, 40 * scale, 20);
  }, [q.qid, q.type, q.prompt, q.body, q.choices.length, scale, v.phase === "reveal"]);

  const open = v.phase === "open";
  const closing = v.phase === "closed" || v.phase === "reveal";
  const info = q.type === "info";
  const showTiles = q.choices.length > 0;
  return (
    <Stage fluid stageRef={stageRef} shakeRef={shakeRef}>
      <div ref={rootRef} className={s.q} data-qtype={q.type}>
        <Header>
          {!info && <span data-hd><Counter word={cw} i={v.qi + 1} of={cof.replace("{n}", String(v.total))} numRef={undefined} /></span>}
          <span className={s.title} data-hd style={{ color: "var(--muted)" }}>{info ? v.title : v.reveal?.guess ? t("guess.result", { guess: Math.round(v.reveal.guess.avg), real: Math.round(v.reveal.guess.real) }) : HINT[q.type] ? t(HINT[q.type]!) : ""}</span>
          {!info && <span data-hd style={{ marginLeft: "auto" }}><Answered html={<>{t("q.answeredCount", { answered: "\u0001", connected }).split("\u0001").flatMap((p, i) => (i === 0 ? [p] : [<b key="b">{answered}</b>, p]))}</>} /></span>}
          {!info && <span data-hd><Timer value={open ? left : closing ? frozenLeft.current : Math.ceil(q.timeMs / 1000)} low={open && left <= 5} timerRef={timerRef} /></span>}
        </Header>
        {!info && <TimerTrack frac={open ? frac : v.phase === "intro" ? 1 : frozen.current} low={open && left <= 5} paused={!open} />}
        <div className={s.qt}>
          <div className={s.qtext} data-prompt data-fit><Words text={q.prompt} /></div>
          {q.type !== "pinpoint" && <QImage pack={v.pack} path={q.media} className={s.qimg} max="100%" />}
        </div>
        {q.type === "pinpoint" && <PinStage pack={v.pack} path={q.media} reveal={v.reveal} />}
        {info && q.body && <div className={s.body} data-body data-fit><Rich text={q.body} /></div>}
        {showTiles && (
          <div className={s.chs} data-n={q.choices.length > 6 ? 6 : q.choices.length}>
            {q.choices.map((c, i) => {
              const win = rv && winIdx.has(i);
              return (
                <Tile
                  key={c.id}
                  i={i}
                  lit={v.phase === "open" || v.phase === "closed" || (rv && win)}
                  out={rv && !win}
                  win={win}
                  rv={rv}
                  tag={rv && q.type === "order" ? String((v.reveal?.correct.indexOf(c.id) ?? 0) + 1) : win ? t("q.revealCorrect") : undefined}
                  count={v.reveal?.distribution[c.id] ?? 0}
                  p={Math.max(0, (v.reveal?.distribution[c.id] ?? 0) / Math.max(1, ...Object.values(v.reveal?.distribution ?? {})))}
                  extra={c.image ? <QImage pack={v.pack} path={c.image} className={s.cimg} max="120px" /> : null}
                >
                  <Rich text={c.text} />
                </Tile>
              );
            })}
          </div>
        )}
        {v.reveal && q.type === "text" && (
          <div className={s.textans}><small>{t("q.revealCorrect")} ({v.reveal.correctCount}/{v.reveal.answered})</small>{v.reveal.accept.join(" / ")}</div>
        )}
        <div className={s.intro} data-intro>
          <div className={s.pools} data-pools><i data-pool /><i data-pool /><i data-pool /><i data-pool /></div>
          <svg width="0" height="0" aria-hidden style={{ position: "absolute" }}>
            <filter id="numOutline" x="-10%" y="-10%" width="120%" height="120%">
              <feMorphology in="SourceGraphic" operator="dilate" radius="4" result="d" />
              <feComposite in="d" in2="SourceAlpha" operator="out" />
            </filter>
          </svg>
          <div className={s.gnum} data-gnum><span>{v.qi + 1}</span><span>{v.qi + 1}</span></div>
        </div>
      </div>
    </Stage>
  );
}
