/**
 * The end of a game: three prints on a table, first > second > third, for the phones of the class. After the film the last picture freezes and
 * becomes the first print; everything lies still a moment later and nothing runs behind it. One tiny tab at the right edge holds the rest:
 * play again, home, the ranking with the awards, and the smaller ways on.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { HostView, RaceHostView, TeamHostView, TugHostView } from "@harre/core";
import { sfx } from "../../sound";
import { t, type TextKey } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Icon } from "../../ui/Icon";
import { fitText } from "../fit";
import { Live, can3D } from "../live/Live";
import type { CineState, Print } from "../live/cine";
import { kOf, level } from "../motion";
import { lines } from "../rare/Rare";
import { timeOf } from "../race/result";
import { sideName } from "../tug/state";
import { lay, type Spot } from "./lay";
import type { Story } from "./story";
import s from "./table.module.css";

/** longest wait for the pictures when there was no film, ms */
const WAIT = 7000;
const LAND = "cubic-bezier(.3,0,.25,1)";

type QuizView = HostView | TeamHostView | TugHostView | RaceHostView;
export interface TableProps {
  v: QuizView; story: Story; prints: Print[] | null;
  /** the film has just come to its last picture: it freezes on the screen */
  frozen: boolean;
  /** the prints lie still */
  onStill: () => void;
  onAwards: () => void; onAgain: () => void; onHome: () => void; onMode: () => void; onQuiz: () => void; onKeep?: () => void; busy: boolean;
  /** in place of "Chơi lại": more than one way to go on in this room */
  ways?: readonly (readonly [string, () => void])[] | null;
}

export function Table({ v, story, prints, frozen, onStill, onAwards, onAgain, onHome, onMode, onQuiz, onKeep, busy, ways }: TableProps) {
  const root = useRef<HTMLDivElement>(null);
  const quiet = level() === "low" || level() === "off";
  const [pics, setPics] = useState<Print[] | null>(quiet ? [] : prints);
  const [make] = useState(() => !quiet && !prints && can3D());
  const ready = pics !== null || !make;
  const [still, setStill] = useState(quiet);
  const [open, setOpen] = useState(false), [list, setList] = useState(false);
  const told = useRef(onStill);
  told.current = onStill;
  // place order on the table: second left, first in the middle, third right; ties keep the order of the list
  const acts = useMemo(() => story.acts.slice(0, 3), [story]);
  const [spots, setSpots] = useState<Spot[]>([]);
  useLayoutEffect(() => {
    const el = root.current!;
    const run = () => setSpots(lay(el.clientWidth, el.clientHeight, acts.map((a) => a.place)));
    run();
    const ro = new ResizeObserver(run);
    ro.observe(el);
    return () => ro.disconnect();
  }, [acts]);
  // nothing came: flat portraits
  useEffect(() => {
    if (ready) return;
    const id = setTimeout(() => setPics([]), WAIT);
    return () => clearTimeout(id);
  }, [ready]);
  const maker = useMemo<CineState>(() => ({ story: { ...story, rest: story.rest.slice(0, 14) }, still: true, onPrints: (p) => setPics(p) }), []); // eslint-disable-line react-hooks/exhaustive-deps

  // laid down one after the other, with weight; then nothing moves any more
  useEffect(() => {
    const el = root.current;
    if (!el || !ready || still || !spots.length) return;
    const K = kOf(level()) || 1, all: Animation[] = [], timers: ReturnType<typeof setTimeout>[] = [];
    const go = (n: Element, frames: Keyframe[], ms: number, delay: number, easing = LAND) => { const a = n.animate(frames, { duration: ms * K, delay: delay * K, easing, fill: "backwards" }); all.push(a); return a; };
    const land = (ms: number, gain: number) => timers.push(setTimeout(() => void sfx.play("lobby.land", { gain }), ms * K));
    const W = el.clientWidth, H = el.clientHeight;
    let end = 0;
    if (frozen) void sfx.play("ui.press");
    const order = acts.map((_, i) => i).sort((a, b) => acts[a]!.place - acts[b]!.place || a - b);
    order.forEach((i, k) => {
      const p = el.querySelector(`[data-print='${i}']`)!, q = spots[i]!, shadow = p.querySelector("[data-shadow]")!, turn = `rotate(${q.r}deg)`;
      if (!k && frozen) {
        // the picture fills the screen as the film left it, then gets smaller until it is a print
        const pw = q.w * (1 - 2 * EDGE), ph = pw * 0.75, big = Math.max(W / pw, H / ph);
        const dx = W / 2 - (q.x + q.w / 2), dy = H / 2 - (q.y + q.w * EDGE + ph / 2), from = `translate(${dx}px,${dy}px) scale(${big}) translateY(${q.h / 2 - q.w * EDGE - ph / 2}px)`;
        go(p, [{ transform: from }, { transform: from, offset: 0.24, easing: "cubic-bezier(.6,0,.2,1)" }, { transform: `translate(0,-14px) scale(1.035) ${turn}`, offset: 0.86, easing: "ease-in" }, { transform: turn }], 1700, 0, "linear");
        const photo = p.querySelector("[data-near]");
        if (photo) go(photo, [{ transform: "scale(1)" }, { transform: "scale(1)", offset: 0.24, easing: "cubic-bezier(.6,0,.2,1)" }, { transform: `scale(${NEAR})`, offset: 0.86 }, { transform: `scale(${NEAR})` }], 1700, 0, "linear");
        go(shadow, [{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 0.5, transform: "translate(30px,44px) scale(1.05)", offset: 0.86 }, { opacity: 1, transform: "none" }], 1700, 0, "linear");
        land(1680, 0.9);
        end = 1700;
        return;
      }
      const at = end - (k ? 120 : 0), far = q.x + q.w / 2 < W / 2 ? -1 : 1;
      go(p, [{ transform: `translate(${far * W * 0.42}px,${H * 0.5}px) rotate(${q.r - far * 24}deg) scale(1.14)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(0,-10px) rotate(${q.r - far * 1.2}deg) scale(1.03)`, offset: 0.82, easing: "ease-in" }, { transform: turn }], 760, at);
      go(shadow, [{ opacity: 0.4, transform: "translate(46px,60px) scale(1.06)" }, { opacity: 0.5, transform: "translate(20px,30px) scale(1.03)", offset: 0.82 }, { opacity: 1, transform: "none" }], 760, at);
      land(at + 740, 0.7 - k * 0.12);
      end = at + 760;
    });
    timers.push(setTimeout(() => setStill(true), (end + 250) * K));
    return () => { all.forEach((a) => a.cancel()); timers.forEach(clearTimeout); };
  }, [ready, !!spots.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (still) told.current(); }, [still]);
  useEffect(() => {
    if (!open && !list) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { if (list) setList(false); else setOpen(false); } };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [open, list]);
  // the names as large as their print allows
  useLayoutEffect(() => {
    root.current?.querySelectorAll<HTMLElement>("[data-print] h1").forEach((h) => { const w = h.closest<HTMLElement>("[data-print]")!.offsetWidth; fitText(h, w * 0.13, w * 0.1, 9); });
  }, [spots, ready]);
  const rank = () => { setOpen(false); setList(true); if (!v.awards) onAwards(); };

  return (
    <div ref={root} className={s.table} data-testid="prints" data-still={still || undefined} data-n={acts.length}>
      <div className={s.wood} />
      {make && !pics && <div className={s.maker}><Live kind="cine" state={maker} flat={null} onReady={(ok) => { if (!ok) setPics((p) => p ?? []); }} /></div>}
      {ready && spots.length > 0 && acts.map((a, i) => {
        const q = spots[i]!, tie = story.acts.filter((x) => x.place === a.place).length > 1, team = story.id === "team";
        return (
          <figure key={i} className={s.print} data-print={i} data-place={a.place} style={{ left: q.x, top: q.y, width: q.w, height: q.h, "--w": `${q.w}px`, transform: `rotate(${q.r}deg)`, zIndex: 10 - a.place } as CSSProperties}>
            <i className={s.shadow} data-shadow />
            <div className={s.paper}>
              <div className={s.pic} data-pic><Pic img={pics?.find((p) => p.act === i)?.img} people={a.people} near={!i && story.id !== "none" && !("winner" in v)} /></div>
              <figcaption data-tie={tie || undefined}><h1>{team ? a.name : lines(a.name, v.players).join(" ")}</h1><p>{story.draw ? t("tug.draw") : t(tie ? "film.tie" : "film.place", { n: a.place })}</p></figcaption>
            </div>
          </figure>
        );
      })}
      {frozen && !still && <i className={s.flash} />}
      {still && !list && (
        <>
          {open && <button type="button" className={s.away} aria-label={t("prints.shut")} tabIndex={-1} onClick={() => setOpen(false)} />}
          <button type="button" className={s.tab} data-primary data-open={open || undefined} aria-expanded={open} aria-label={t("prints.menu")} onClick={() => setOpen(!open)}><i /></button>
          <div className={s.menu} data-open={open || undefined} role="menu" aria-hidden={!open} inert={!open}>
            {(ways ?? [[t("end.again"), onAgain] as const]).map(([name, go]) => <button key={name} type="button" role="menuitem" disabled={busy} onClick={go}>{name}</button>)}
            <Home ask={v.players.length > 0} onHome={onHome} />
            <button type="button" role="menuitem" onClick={rank}>{t("board.title")}</button>
            <hr />
            <button type="button" role="menuitem" className={s.small} disabled={busy} onClick={onMode}>{t("end.otherMode")}</button>
            <button type="button" role="menuitem" className={s.small} disabled={busy} onClick={onQuiz}>{t("end.otherQuiz")}</button>
            {onKeep && <button type="button" role="menuitem" className={s.small} disabled={busy} onClick={onKeep}>{t("lib.save")}</button>}
          </div>
        </>
      )}
      {list && <Ranking v={v} onBack={() => setList(false)} />}
    </div>
  );
}
/** white edge of a print, share of its width */
const EDGE = 0.03, NEAR = 1.3;

function Pic({ img, people, near }: { img?: HTMLCanvasElement; people: readonly { id: string; code: string }[]; near: boolean }) {
  const put = useCallback((el: HTMLDivElement | null) => { if (el && img) el.replaceChildren(img); }, [img]);
  return img ? <div ref={put} className={s.photo} data-near={near || undefined} style={{ "--near": NEAR } as CSSProperties} /> : <div className={s.flat} data-n={Math.min(people.length, 4)}>{people.slice(0, 4).map((p) => <Avatar key={p.id} code={p.code} mood="laugh" />)}</div>;
}
/** home closes the room: asks once while people are in it */
function Home({ ask, onHome }: { ask: boolean; onHome: () => void }) {
  const [sure, setSure] = useState(false);
  return sure ? (
    <div className={s.ask} role="alertdialog" aria-label={t("room.leaveAsk")}>
      <p>{t("room.leaveAsk")}</p>
      <button type="button" className={s.shut} onClick={onHome}>{t("end.close")}</button>
      <button type="button" autoFocus onClick={() => setSure(false)}>{t("room.stay")}</button>
    </div>
  ) : <button type="button" role="menuitem" onClick={() => (ask ? setSure(true) : onHome())}>{t("prints.home")}</button>;
}

interface Line { key: string; place: number; name: string; id?: string; score: string; team?: number }
function linesOf(v: QuizView): { teams: Line[]; people: Line[] } {
  const by = <T extends { score: number }>(l: readonly T[], x: T) => 1 + l.filter((y) => y.score > x.score).length;
  if ("runners" in v) return { teams: [], people: (v as RaceHostView).runners.map((r) => ({ key: r.id, id: r.id, place: r.place, name: r.name, score: `${timeOf(v as RaceHostView, r)} · ${t("race.count", { right: r.right, n: r.n })}` })) };
  const people = [...v.players].sort((a, b) => b.score - a.score).map((p) => ({ key: p.id, id: p.id, place: by(v.players, p), name: p.name, score: String(p.score) }));
  if (!("teams" in v)) return { teams: [], people };
  const teams = [...(v as TeamHostView).teams].filter((x) => x.members.length).sort((a, b) => a.rank - b.rank || a.index - b.index).map((x) => ({ key: `t${x.index}`, place: x.rank, name: t("team.name", { n: x.index + 1 }), score: String(x.score), team: x.index }));
  return { teams, people };
}
type Col = "name" | "right" | "answered" | "share";
const COLS: readonly [Col, TextKey][] = [["name", "tug.name"], ["right", "tug.rightCol"], ["answered", "tug.answered"], ["share", "tug.share"]];
/** a tug: every player of both teams in numbers; the head of a column sorts by it */
function Tally({ v }: { v: TugHostView }) {
  const [by, setBy] = useState<Col>("right");
  const did = new Map(v.tally!.map((x) => [x.id, { ...x, share: x.answered ? x.right / x.answered : -1 }]));
  const given = (n: string) => n.trim().split(/\s+/).at(-1)!;
  return (
    <div className={s.list} tabIndex={0}>
      {v.teams.map((x) => {
        const rows = x.members.flatMap((m) => { const d = did.get(m.id); return d ? [{ ...d, name: m.name }] : []; });
        rows.sort((a, b) => (by === "name" ? 0 : b[by] - a[by] || b.right - a.right) || given(a.name).localeCompare(given(b.name), "vi") || a.name.localeCompare(b.name, "vi"));
        return (
          <table key={x.index} className={s.tally} data-tally={x.index}>
            <caption>{sideName(x.index)}</caption>
            <thead><tr>{COLS.map(([c, k]) => <th key={c} scope="col" aria-sort={by === c ? (c === "name" ? "ascending" : "descending") : undefined}><button type="button" onClick={() => setBy(c)}>{t(k)}</button></th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.id}><td>{r.name}</td><td>{r.right}</td><td>{r.answered}</td><td>{r.share < 0 ? "–" : `${Math.round(r.share * 100)}%`}</td></tr>)}</tbody>
          </table>
        );
      })}
    </div>
  );
}
/** how everybody did */
function Ranking({ v, onBack }: { v: QuizView; onBack: () => void }) {
  const tug = "tally" in v ? (v as TugHostView) : null, { teams, people } = tug ? { teams: [], people: [] } : linesOf(v), back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus({ preventScroll: true }), []);
  const row = (x: Line) => <li key={x.key} data-place={x.place} data-team={x.team}><b>{x.place}</b>{x.id && <Avatar id={x.id} small className={s.face} />}<span>{x.name}</span><em>{x.score}</em></li>;
  return (
    <section className={s.board} data-panel data-testid="ranking" aria-label={t("board.title")}>
      <header><button ref={back} type="button" className={s.back} onClick={onBack}><Icon n="back" size={26} />{t("prints.back")}</button><h1>{t("board.title")}</h1></header>
      <div className={s.cols} data-tug={tug ? true : undefined}>
        {tug ? <Tally v={tug} /> : <div className={s.list} tabIndex={0}>{teams.length > 0 && <ol>{teams.map(row)}</ol>}<ol>{people.map(row)}</ol></div>}
        {!!v.awards?.length && (
          <aside><h2>{t("awards.title")}</h2><ul>{v.awards.map((a) => <li key={a.id}><Avatar id={a.playerId} small className={s.face} /><span><small>{t(`awards.${a.id}` as TextKey)}</small><b>{a.name}</b></span></li>)}</ul></aside>
        )}
      </div>
    </section>
  );
}
