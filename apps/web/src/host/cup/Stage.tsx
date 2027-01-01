/**
 * The stage of the duels: one 3D scene from the first bracket to the champion (host/live/duel.ts, flat pictures without 3D), and over it
 * everything that is read, in 2D. Each step appears at its server time; nothing is loaded or measured once a question stands.
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ANSWERS_MS, duelOrder, hundredths, quickMs, speedPoints, TIES, type CupHostView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Stage, Tile } from "../../ui/base";
import { Icon } from "../../ui/Icon";
import { packFor, QImage } from "../../ui/QImage";
import { Rich } from "../../ui/Rich";
import { emoteAt } from "../hall/Flat";
import { hallBus } from "../hall/bus";
import { sfx } from "../../sound";
import { fitText, useRefit } from "../fit";
import { can3D, Live, use3D } from "../live/Live";
import { SHOW_B, SHOW_BOTH, type DuelState } from "../live/duel-times";
import { shortNames } from "../names";
import { Words } from "../Words";
import { clockOf, current, points, roundOf, sides, useBeats, useSeconds, useSteps, type Beat, type Now } from "./clock";
import { Tree } from "./Tree";
import { landAt } from "./tree-motion";
import s from "./cup.module.css";

const scale = () => Number(document.documentElement.style.getPropertyValue("--scale")) || 1;

export function DuelStage({ v, now, cmd, look, drawn }: { v: CupHostView; now: Now; cmd: (c: object) => void; /** the tree over a duel that is paused, or over the champion */ look: boolean; /** the lobby was on this page before */ drawn: boolean }) {
  const [three, onReady] = use3D();
  const [ready, setReady] = useState(!can3D());
  const m = current(v);
  const over = v.phase === "podium" || v.phase === "ended";
  const many = over && v.champions.length > 1;
  // all pictures of the quiz are one file: here before the first question
  useEffect(() => { void packFor(v.pack)?.load(); }, [v.pack]);
  // the first duel does not begin on a stage that is still being built
  const first = v.phase === "bracket" && v.cur === 0;
  useEffect(() => {
    if (!first || ready || v.until === null || v.pausedAt !== null) return;
    const id = setTimeout(() => cmd({ t: "cupHold" }), Math.max(0, v.until - now() - 500));
    return () => clearTimeout(id);
  }, [first, ready, v.until, v.pausedAt, cmd, now]);
  // words and picture of the entrance change on the same drawing
  const since = useSteps(v, now, v.phase === "enter" ? [v.at + SHOW_B, v.at + SHOW_BOTH] : []) - v.at;
  const beat = v.phase !== "enter" || since >= SHOW_BOTH ? "both" : since >= SHOW_B ? "b" : "a";
  // what this page has seen before: only then is a change shown, a reload finds the tree as it stands
  const key = `${v.phase}@${v.at}`, was = useRef({ key: "", fresh: false });
  if (was.current.key !== key) was.current = { key, fresh: was.current.key !== "" || drawn };
  // while the tree covers the stage the next two get dressed
  const figs = v.phase === "advance" ? next2(v) ?? m : m;
  const code = (id: string) => v.players.find((p) => p.id === id)?.avatar ?? "00000000";
  const state = useMemo((): DuelState => ({
    figs: figs ? sides(figs).map((x) => ({ id: x.id, name: x.name, code: code(x.id) })) : [],
    phase: v.phase, beat, at: v.at, closesAt: v.ask?.closesAt ?? 0, clock: () => clockOf(v, now), turn: v.duel?.turn ?? null,
    sent: v.sent, right: v.result?.right ?? null, picked: v.result ? [v.result.picks[0] !== null, v.result.picks[1] !== null] : [false, false],
    winner: m?.winner ?? null, solo: over && !many,
  }), [v, beat]); // eslint-disable-line react-hooks/exhaustive-deps
  useBeats(v, now, beatsOf(v));
  if (!m) return null;
  const tree = v.phase === "bracket" || v.phase === "advance" || look;
  return (
    <div className={s.duel} data-phase={v.phase} data-flat={!three || undefined} data-testid="duel">
      <Live kind="duel" state={state} flat={<div className={s.back} data-side={v.phase === "turn" || v.phase === "open" ? (v.duel?.turn ?? undefined) : undefined} />} onReady={(ok) => { onReady(ok); setReady(true); }} />
      <Stage fluid bg={false}>
        {!over && <Hud v={v} now={now} flat={!three} alone={beat !== "both"} />}
        {beat !== "both" && <Enter key={beat} v={v} side={beat === "a" ? 0 : 1} flat={!three} />}
        {over && <Champion v={v} flat={!three} />}
        {(v.phase === "wait" || v.phase === "turn" || v.phase === "tie") && <Say v={v} now={now} />}
        {tree && <Tree v={v} now={now} fresh={!look && was.current.fresh} />}
        {!tree && !over && <Cheers v={v} />}
        {v.pausedAt !== null && !tree && <div className={s.paused} data-testid="paused"><span>{t("cup.paused")}</span></div>}
      </Stage>
    </div>
  );
}

/** the two of the next duel, when both are known */
const next2 = (v: CupHostView) => { const x = current(v, v.cur + 1); return x?.a && x.b ? x : null; };

/** What is heard and when; every sound belongs to one frame of the picture (docs/spec/sound.md "duel"). */
function beatsOf(v: CupHostView): Beat[] {
  const a = v.ask;
  switch (v.phase) {
    case "enter": return [{ at: v.at + 80, id: "duel.start", pan: -0.3 }, { at: v.at + SHOW_B + 80, id: "duel.start", pan: 0.3 }];
    case "open": {
      const n = v.question!.choices.length;
      return [
        { at: a!.at, id: "duel.ask" },
        ...Array.from({ length: n }, (_, i): Beat => ({ at: a!.ansAt + (i * ANSWERS_MS) / n, id: "duel.tick", gain: 0.35, rate: 1 + i * 0.06, pan: i % 2 ? 0.25 : -0.25 })),
        { at: a!.closesAt - 3000, id: "duel.last" },
      ];
    }
    case "result": {
      const r = v.result!, kind = ([0, 1] as const).flatMap((i) => (r.right[i] === null ? [] : [{ id: r.right[i] ? "duel.right" : r.picks[i] === null ? "duel.late" : "duel.wrong", pan: i ? 0.35 : -0.35 } as const]));
      // the good one first; the same for both is heard once, in the middle
      const list = kind.sort((x, y) => Number(y.id === "duel.right") - Number(x.id === "duel.right"));
      const soft = (id: Beat["id"]) => (id === "duel.right" ? { gain: 0.6 } : {});
      return list.length > 1 && list[0]!.id === list[1]!.id ? [{ at: v.at, id: list[0]!.id, ...soft(list[0]!.id) }] : list.map((x, i) => ({ at: v.at + i * 420, ...x, ...soft(x.id) }));
    }
    case "advance": {
      const all = duelOrder(v, v.cfg), r = all[v.cur]!.r, of = v.rounds.length, late = v.cfg.champion && r >= of - 2;
      return [{ at: v.at + landAt(late), id: v.cfg.champion && r === of - 1 ? "duel.champion" : "duel.won" }];
    }
    case "podium": return v.cfg.champion ? [] : [{ at: v.at + 300, id: "duel.champion" }];
    default: return [];
  }
}

function Hud({ v, now, flat, alone }: { v: CupHostView; now: Now; flat: boolean; alone: boolean }) {
  const m = current(v)!, d = v.duel;
  // in the first seconds each has the stage alone
  const quiet = alone || v.phase === "bracket" || v.phase === "advance";
  const n = duelOrder(v, v.cfg).length;
  // the lock is heard and seen once, unless the answer is out already
  const locks = v.phase === "open" ? v.sent : [false, false];
  const some = locks[0] || locks[1], both = locks[0] && locks[1], was = useRef(some);
  useEffect(() => {
    if (some && !was.current && !both) sfx.play("duel.lock", { pan: locks[0] ? -0.35 : 0.35 });
    was.current = some;
  }, [some]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={s.hud} data-quiet={quiet || undefined}>
      <header className={s.head}>
        <span>{roundOf(v)}{n > 1 && <small>{t("cup.match", { i: v.cur + 1, n })}</small>}</span>
        {d?.endsAt != null && <Clock v={v} now={now} />}
        <span className={s.crowd} data-testid="crowd">{v.result?.crowd && t("cup.crowd", { n: Math.round((100 * v.result.crowd.right) / v.result.crowd.n) })}</span>
      </header>
      {sides(m).map((x, i) => {
        const r = v.result?.right[i], tie = v.result?.tie, asleep = d?.turn != null && d.turn !== i;
        return (
          <section key={x.id} className={s.fighter} data-side={i} data-asleep={asleep || undefined} data-right={r ?? undefined} data-lost={tie?.win === 1 - i || undefined}>
            <div className={s.fig} data-fig={i}>{flat && <Avatar id={x.id} mood={r ? "laugh" : "smile"} className={s.figure} />}</div>
            <div className={s.plate}>
              <Name text={x.name} />
              <div className={s.score}>{tie ? <b key="time" className={s.time} data-win={tie.win === i || undefined} data-testid={`time-${i}`}>{tie.ms[i] == null ? "–" : t("cup.tieTime", { n: secs(tie.ms[i]) })}</b> : <b key={x.score} data-testid={`score-${i}`}>{points(x.score)}</b>}
              {!tie && !!d?.fans[i as 0 | 1].length && <i className={s.fans} data-testid={`fans-${i}`}>{t("cup.fans", { n: d.fans[i as 0 | 1].length })}</i>}
              {locks[i] && <i className={s.lock}><Icon n="check" size={30} />{t("cup.locked")}</i>}
              {r != null && <i className={s.gain} data-good={r || undefined}>{v.result!.picks[i] === null ? t("cup.late") : tie && !r ? t("cup.wrong") : ""}{v.result!.gain[i] !== 0 && <b>{v.result!.gain[i]! > 0 ? `+${v.result!.gain[i]}` : `−${-v.result!.gain[i]!}`}</b>}</i>}</div>
            </div>
          </section>
        );
      })}
      {v.question && v.ask && <Ask key={v.question.qid} v={v} now={now} />}
    </div>
  );
}
/** one or two lines, as large as the plate allows */
const Name = memo(function Name({ text }: { text: string }) {
  const el = useRef<HTMLDivElement>(null);
  useRefit(el, () => { const b = el.current!.firstElementChild as HTMLElement; fitText(b, el.current!.clientHeight, 38, 18); }, [text]);
  return <div ref={el} className={s.name}><span data-fit>{text}</span></div>;
});

/** as it is read aloud: 5,12 */
const secs = (ms: number) => (hundredths(ms) / 100).toFixed(2).replace(".", ",");
/** what a deciding question has decided, in one line */
function verdict(v: CupHostView): string {
  const { tie, right } = v.result!, m = sides(current(v)!), { ms, win } = tie!;
  if (win === null) return t(v.duel!.ties >= TIES ? "cup.tieTotal" : right[0] ? "cup.tieClose" : "cup.tieWrong");
  const name = shortNames([...m]).get(m[win].id) ?? m[win].name;
  return right[0] && right[1] ? t("cup.tieFaster", { name, n: secs(10 * Math.abs(hundredths(ms[0]!) - hundredths(ms[1]!))) }) : t("cup.tieRight", { name });
}

function Clock({ v, now }: { v: CupHostView; now: Now }) {
  const left = useSeconds(v, now, v.duel!.endsAt), tie = v.duel!.ties;
  if (tie) return <span className={s.clock} data-tie data-testid="tie">{v.result?.tie ? verdict(v) : t("cup.tieN", { n: tie })}</span>;
  return <span className={s.clock} data-zero={!left || undefined} data-testid="duel-clock">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

function Ask({ v, now }: { v: CupHostView; now: Now }) {
  const q = v.question!, a = v.ask!, n = q.choices.length, gap = ANSWERS_MS / n;
  const c = useSteps(v, now, v.phase === "open" ? [a.ansAt, ...q.choices.map((_, i) => a.ansAt + i * gap), a.ringAt] : []);
  const shown = v.phase === "result" ? n : c < a.ansAt ? 0 : Math.min(n, 1 + Math.floor((c - a.ansAt) / gap + 0.02));
  const root = useRef<HTMLDivElement>(null), size = scale();
  // everything takes its size while the question comes in: later steps only change opacity and transform
  useRefit(root, () => {
    const el = root.current!, p = el.querySelector<HTMLElement>("[data-prompt]")!;
    fitText(p, p.parentElement!.clientHeight - (q.media ? p.parentElement!.clientHeight * 0.5 : 0), 60 * size, 24);
    const tx = [...el.querySelectorAll<HTMLElement>("[data-tx]")];
    const sizes = tx.map((x) => fitText(x, x.closest<HTMLElement>("[data-slot]")!.clientHeight - 12, 40 * size, 13));
    tx.forEach((x) => (x.style.fontSize = `${Math.min(...sizes)}px`));
  }, [size, q.qid, n]);
  const m = current(v)!, r = v.phase === "result" ? v.result : null, names = useMemo(() => shortNames([m.a, m.b]), [m.a.name, m.b.name]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={root} className={s.ask} data-testid="ask" data-step={r ? "result" : c < a.ansAt ? "read" : c < a.ringAt ? "answers" : "ring"}>
      <div className={s.prompt}>
        <div className={s.text} data-prompt data-fit><Words text={q.prompt} /></div>
        {q.media && <QImage pack={v.pack} path={q.media} className={s.image} max="100%" />}
      </div>
      <div className={s.tiles} data-n={n}>
        {q.choices.map((x, i) => {
          const win = r?.correct === x.id;
          return (
            <div key={x.id} className={s.slot} data-slot data-in={i < shown || undefined}>
              <Tile i={i} lit={!r || win} out={!!r && !win} win={win}
                extra={x.image && <QImage pack={v.pack} path={x.image} className={s.choiceImage} max="96px" />}>
                <Rich text={x.text} />
              </Tile>
              {win && <i className={s.tick} role="img" aria-label={t("q.revealCorrect")}><Icon n="check" size={30} /></i>}
              {r && <div className={s.picks} data-both={(r.picks[0] === x.id && r.picks[1] === x.id) || undefined}>{sides(m).map((y, k) => r.picks[k] === x.id && <div key={k} className={s.pick} data-pick={k}><Avatar id={y.id} bust className={s.pickFace} /><span>{names.get(y.id)}</span></div>)}</div>}
            </div>
          );
        })}
        <Ring v={v} now={now} on={!r && c >= a.ansAt} />
      </div>
    </div>
  );
}

/** Two half discs turned by the compositor: no paint while it runs. */
function Ring({ v, now, on }: { v: CupHostView; now: Now; on: boolean }) {
  const a = v.ask!, c = clockOf(v, now), left = Math.min(v.cfg.answer, useSeconds(v, now, a.closesAt));
  // what a right answer is worth now
  const worth = speedPoints(useSteps(v, now, [2, 1].map((n) => a.ringAt + quickMs(v.cfg.answer)[2 - n]! + 1)) - a.ringAt, v.cfg.answer);
  // measured once per plan (question, pause): the animation runs by itself from there
  const delay = useMemo(() => a.ringAt - c, [a.ringAt, v.pausedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div key={`${a.ringAt}.${v.pausedAt}`} className={s.ring} data-on={on || undefined} data-low={left <= 3 || undefined} data-testid="ring" style={{ "--dur": `${a.closesAt - a.ringAt}ms`, "--delay": `${delay}ms`, "--run": v.pausedAt === null ? "running" : "paused" } as CSSProperties}>
      <i><u /></i><i><u /></i>{v.duel?.ties ? <Fine v={v} now={now} /> : <><b>{left}</b><small key={worth} data-testid="worth">+{worth}</small></>}
    </div>
  );
}

/** the hundredths of a deciding question: one text node, written once a frame */
function Fine({ v, now }: { v: CupHostView; now: Now }) {
  const el = useRef<HTMLElement>(null), a = v.ask!;
  useLayoutEffect(() => {
    let id = 0;
    const draw = () => {
      const c = clockOf(v, now), left = Math.max(0, Math.min(a.closesAt - a.ringAt, a.closesAt - c));
      if (el.current) el.current.textContent = secs(left);
      if (v.pausedAt === null && left > 0) id = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(id);
  }, [a.closesAt, a.ringAt, v.pausedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return <b ref={el} data-fine data-testid="fine" />;
}

function Enter({ v, side, flat }: { v: CupHostView; side: 0 | 1; flat: boolean }) {
  const x = sides(current(v)!)[side];
  return <Solo side={side} id={x.id} flat={flat}><Big text={x.name} /></Solo>;
}
/** somebody has the stage alone: they stand on their side, the words on the other */
function Solo({ side, id, flat, laugh, children }: { side: number; id: string; flat: boolean; laugh?: boolean; children: React.ReactNode }) {
  return <div className={s.solo} data-side={side}>{flat && <Avatar id={id} mood={laugh ? "laugh" : "smile"} className={s.soloFig} />}<div className={s.words}>{children}</div></div>;
}
function Big({ text, id }: { text: string; id?: string }) {
  const el = useRef<HTMLHeadingElement>(null);
  useRefit(el, () => fitText(el.current!, el.current!.parentElement!.clientHeight * 0.55, 136, 48), [text]);
  return <h1 ref={el} data-fit data-testid={id}>{text}</h1>;
}

function Champion({ v, flat }: { v: CupHostView; flat: boolean }) {
  const name = (id: string) => v.players.find((p) => p.id === id)?.name ?? v.rounds.flatMap((r) => r.matches.flatMap((m) => [m.a, m.b])).find((x) => x?.id === id)?.name ?? "";
  const short = shortNames(v.supporters);
  const fans = v.supporters.length > 0 && (
    <section className={s.fansTop}>
      <h2>{t("cup.supporters")}</h2>
      <ol>{v.supporters.slice(0, 5).map((x) => <li key={x.id}><Avatar id={x.id} bust className={s.fanFace} /><span>{short.get(x.id)}</span><b>{t("cup.fanPoints", { n: x.points })}</b></li>)}</ol>
    </section>
  );
  if (v.champions.length === 1)
    return (
      <>
        <Solo side={0} id={v.champions[0]!} flat={flat} laugh><p className={s.crown}>{t("cup.champion")}</p><Big id="champion" text={name(v.champions[0]!)} /></Solo>
        {fans}
      </>
    );
  return (
    <div className={s.winners}>
      <h1>{t("cup.winners")}</h1>
      <ul data-n={v.champions.length} data-testid="champions" style={{ "--n": v.champions.length > 5 ? Math.ceil(v.champions.length / 2) : v.champions.length } as CSSProperties}>{v.champions.map((id) => <li key={id}><Avatar id={id} mood="laugh" className={s.winFig} /><span>{name(id)}</span></li>)}</ul>
      {fans}
    </div>
  );
}

/** the few words between two steps */
function Say({ v, now }: { v: CupHostView; now: Now }) {
  const m = current(v)!, left = useSeconds(v, now, v.phase === "wait" ? v.until : null);
  const gone = sides(m).filter((x) => v.absent.includes(x.id)).map((x) => x.name);
  return (
    <div className={s.say} data-testid="say">
      {v.phase === "wait" ? <><h1>{t("cup.waiting", { name: gone.join(", ") })}</h1><b>{left}</b></>
        : v.phase === "turn" ? <h1>{t("cup.turnOf", { name: sides(m)[v.duel!.turn!].name })}</h1>
        : <><h1>{t("cup.tie")}</h1><p>{t("cup.tieNote")}</p></>}
    </div>
  );
}

const CHEER_MS = 2200, CHEERS = 5;
/** Who backs whom, and the last few who cheer, above their fighter: small, at the edge, never near the question. */
function Cheers({ v }: { v: CupHostView }) {
  const [list, setList] = useState<{ k: number; id: string; e: Parameters<typeof emoteAt>[0] }[]>([]);
  const k = useRef(0);
  useEffect(() => {
    const timers = new Set<number>();
    const off = hallBus.on((m) => {
      if (m.t !== "emote") return;
      const n = ++k.current;
      setList((l) => [...l.filter((x) => x.id !== m.id), { k: n, id: m.id, e: m.emote }].slice(-CHEERS * 2));
      const id = window.setTimeout(() => { timers.delete(id); setList((l) => l.filter((x) => x.k !== n)); }, CHEER_MS);
      timers.add(id);
    });
    return () => { off(); timers.forEach(clearTimeout); };
  }, []);
  const fans = v.duel?.fans;
  if (!fans) return null;
  return (
    <>
      {([0, 1] as const).map((i) => (
        <div key={i} className={s.cheer} data-side={i}>
          <div>{list.filter((x) => fans[i].includes(x.id)).slice(-CHEERS).map((x) => <i key={x.k}><Avatar id={x.id} bust mood="laugh" className={s.cheerFace} /><u style={{ backgroundPosition: emoteAt(x.e) }} /></i>)}</div>
        </div>
      ))}
    </>
  );
}
