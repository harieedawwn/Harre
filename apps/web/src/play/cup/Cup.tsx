/** The phone in a duel: a fighter has pads and a ring, everybody else backs one of the two, answers too (`cfg.all`) and cheers. No question text anywhere. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { CupPlayerView } from "@harre/core";
import { EMOTES, Pace, TURN, type Emote } from "@harre/core/modes/hall/pace.js";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Pad } from "../../ui/base";
import ps from "../play.module.css";
import { roundName } from "./round";
import s from "./cup.module.css";

type Send = (m: object) => void;
const points = (n: number) => String(n).replace("-", "−");

export function CupPlay({ view, now, rej, send }: { view: CupPlayerView; now: () => number; rej: { qid: string } | null; send: Send }) {
  // without the projector nobody can read the question: like a pause
  if (view.away && !view.paused) view = { ...view, paused: true };
  if (view.phase === "podium" || view.phase === "ended" || !view.pair) return <End view={view} />;
  return view.side === null ? <Watch view={view} now={now} rej={rej} send={send} /> : <Fight view={view} now={now} rej={rej} send={send} />;
}

function Score({ view }: { view: CupPlayerView }) {
  const [a, b] = view.pair!;
  return (
    <header className={s.score} data-testid="cup-score">
      {[a, b].map((x, i) => <div key={i} data-side={i} data-me={view.side === i || undefined}><span>{x.name}</span><b>{points(x.score)}</b></div>)}
    </header>
  );
}

/** the pads and the ring of the question that stands; `head` = what is said beside the ring */
function Pads({ view, now, rej, send, head }: { view: CupPlayerView; now: () => number; rej: { qid: string } | null; send: Send; head: ReactNode }) {
  const q = view.question!;
  const [on, setOn] = useState(false);
  const [mine, setMine] = useState<{ qid: string; id: string } | null>(null);
  const t0 = useRef(0);
  // the pads wake when the answers stand on the projector; a pause moves that moment
  useEffect(() => {
    setOn(false);
    if (view.paused) return;
    const wait = view.openAt - now();
    const id = setTimeout(() => { t0.current = performance.now() + Math.min(0, wait); setOn(true); }, Math.max(0, wait));
    const end = setTimeout(() => setOn(false), Math.max(0, wait, view.closesAt - now())); // the time is up here too, whatever the line does
    return () => { clearTimeout(id); clearTimeout(end); };
  }, [q.qid, view.openAt, view.closesAt, view.paused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (rej && rej.qid === q.qid) setMine(null); }, [rej]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = mine?.qid === q.qid ? mine.id : typeof view.myAnswer === "string" ? view.myAnswer : null, done = view.answered || chosen !== null;
  return (
    <>
      <header className={s.own}>{head}<Ring key={`${q.qid}.${view.ringAt}.${view.paused}`} view={view} now={now} on={on && !done} /></header>
      <div className={ps.pads} data-n={q.n}>
        {Array.from({ length: q.n }, (_, i) => {
          const id = "abcdef"[i]!;
          return <Pad key={id} i={i} label={"ABCDEF"[i]!} disabled={!on || done} off={!on && !done} me={chosen === id} dim={done && chosen !== id}
            onPick={() => { if (done || !on) return; setMine({ qid: q.qid, id }); send({ t: "answer", qid: q.qid, value: id, elapsed: Math.max(0, Math.round(performance.now() - t0.current)) }); }} />;
        })}
      </div>
    </>
  );
}

function Fight({ view, now, rej, send }: { view: CupPlayerView; now: () => number; rej: { qid: string } | null; send: Send }) {
  const me = view.pair![view.side!], rival = view.pair![1 - view.side!]!;
  if (view.question) return <Pads view={view} now={now} rej={rej} send={send} head={<><span>{me!.name}</span><b data-testid="cup-own">{points(me!.score)}</b></>} />;
  const p = view.phase;
  const big = view.paused ? t("cup.paused")
    : p === "result" && view.right !== null ? t(view.right ? "cup.right" : "cup.wrong")
    : p === "turn" || view.turn !== null ? (view.turn === view.side ? t("cup.yourTurn") : t("cup.turnOf", { name: rival.name }))
    : p === "tie" ? t("cup.tie")
    : p === "advance" ? t("cup.fanPoints", { n: points(me!.score) })
    : t("cup.youNext");
  const early = p === "bracket" || p === "wait" || p === "enter";
  return (
    <>
      {p === "result" && view.right ? <i className={ps.wash} /> : null}
      {!early && p !== "advance" && <Score view={view} />}
      <div className={ps.mid} data-testid="cup-fight" data-phase={p}>
        <Avatar code={view.me.avatar} mood={view.right ? "laugh" : "smile"} className={ps.me3d} />
        <p className={ps.pts}>{big}</p>
        {early && <p className={ps.big}>{t("cup.versus", { name: rival.name })}</p>}
        {early && view.round && <p className={ps.sub}>{roundName(view.round)}</p>}
        {p === "result" && view.ms !== null && <p className={ps.big} data-testid="cup-ms">{t("cup.tieTime", { n: (view.ms / 1000).toFixed(2).replace(".", ",") })}</p>}
        {p === "tie" && <p className={ps.big}>{t("cup.tieNote")}</p>}
      </div>
    </>
  );
}

/** the time to answer; full until it starts. Two half discs, turned by the compositor */
function Ring({ view, now, on }: { view: CupPlayerView; now: () => number; on: boolean }) {
  const [, tick] = useState(0);
  const delay = useMemo(() => view.ringAt - now(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const total = view.closesAt - view.ringAt, left = Math.max(0, Math.min(total, view.closesAt - now()));
  useEffect(() => {
    if (view.paused || !left) return;
    const id = setTimeout(() => tick((n) => n + 1), (left % 1000 || 1000) + 5 + Math.max(0, view.ringAt - now()));
    return () => clearTimeout(id);
  });
  const secs = Math.ceil(left / 1000);
  return (
    <div className={s.ring} data-on={on || undefined} data-low={secs <= 3 || undefined} data-testid="cup-ring" style={{ "--dur": `${total}ms`, "--delay": `${delay}ms`, "--run": view.paused ? "paused" : "running" } as CSSProperties}>
      <i><u /></i><i><u /></i><b>{secs}</b>
    </div>
  );
}

function Watch({ view, now, rej, send }: { view: CupPlayerView; now: () => number; rej: { qid: string } | null; send: Send }) {
  const [, again] = useState(0);
  // the vote closes when the first answers appear on the projector
  const left = view.backUntil === null ? 1 : view.backUntil - now(), open = view.canBack && left > 0;
  useEffect(() => {
    if (!view.canBack || view.backUntil === null || left <= 0) return;
    const id = setTimeout(() => again((n) => n + 1), left + 5);
    return () => clearTimeout(id);
  });
  const [mine, setMine] = useState(view.backing);
  useEffect(() => setMine(view.backing), [view.backing, view.pair![0].name, view.pair![1].name]); // eslint-disable-line react-hooks/exhaustive-deps
  const over = view.phase === "advance", name = mine === null ? null : view.pair![mine].name, told = view.right !== null;
  // the answers come right after the vote has closed
  const pads = !open && view.question !== null;
  return (
    <>
      {!pads && !over && <Score view={view} />}
      {pads ? <Pads view={view} now={now} rej={rej} send={send} head={<span>{name ? t("cup.picked", { name }) : view.me.name}</span>} />
      : open ? (
        <div className={s.pick} data-testid="cup-pick">
          <p className={ps.big}>{t("cup.pick")}</p>
          <div>{view.pair!.map((x, i) => <button key={i} type="button" aria-pressed={mine === i} onClick={() => { setMine(i as 0 | 1); send({ t: "back", side: i }); }}>{x.name}</button>)}</div>
        </div>
      ) : (
        <div className={s.now} data-testid="cup-watch">
          <Avatar code={view.me.avatar} mood={view.right || (over && mine !== null && mine === view.won) ? "laugh" : "smile"} className={ps.me3d} />
          {told ? <p className={ps.pts}>{t(view.right ? "cup.right" : "cup.wrong")}</p> : over ? mine !== null && mine === view.won && <p className={ps.pts}>{t("cup.guessRight")}</p> : name && <p className={ps.big}>{t("cup.picked", { name })}</p>}
          {view.drawn && <p className={ps.sub}>{t("cup.again")}</p>}
          {view.fanPoints > 0 && <p className={ps.sub}>{t("cup.yourFans", { n: view.fanPoints })}</p>}
        </div>
      )}
      {mine !== null && !over && <Cheer send={send} />}
    </>
  );
}

/** `turn` = the word on the button that turns the own figure round (tea) */
export function Cheer({ send, turn }: { send: Send; turn?: string }) {
  const pace = useMemo(() => new Pace<{ t: "emote"; id: Emote | typeof TURN }>(), []);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flush = () => {
    clearTimeout(timer.current);
    const { send: out, again } = pace.due(performance.now());
    out.forEach(send);
    if (again !== null) timer.current = window.setTimeout(flush, again + 5);
  };
  const say = (id: Emote | typeof TURN) => { pace.put({ t: "emote", id }); flush(); };
  return (
    <div className={s.emotes} aria-label={t("cup.cheer")} role="group">
      {turn && <button type="button" data-turn className={s.turn} onClick={() => say(TURN)}>{turn}</button>}
      {EMOTES.map((id, i) => <button key={id} type="button" data-emote={id} aria-label={t(`hall.emote.${id}`)} onClick={() => say(id)}><i style={{ backgroundPosition: `${(i / (EMOTES.length - 1)) * 100}% 0` }} /></button>)}
    </div>
  );
}

/** the own points only: who has won is on the TV */
function End({ view }: { view: CupPlayerView }) {
  return (
    <div className={ps.mid} data-testid="cup-end">
      <Avatar code={view.me.avatar} mood={view.champion ? "laugh" : "smile"} className={ps.me3d} />
      {view.own != null && <p className={ps.pts}>{t("cup.fanPoints", { n: points(view.own) })}</p>}
      {view.fanPoints > 0 && <p className={view.own != null ? ps.sub : ps.big}>{t("cup.yourFans", { n: view.fanPoints })}</p>}
      {view.phase === "ended" && <p className={ps.sub}>{t("podium.phoneEnded")}</p>}
    </div>
  );
}
