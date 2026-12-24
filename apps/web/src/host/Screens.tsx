import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { HostView, Moment } from "@harre/core";
import { t, type TextKey } from "../text/t";
import { Avatar } from "../ui/Avatar";
import { Flame } from "../ui/Flame";
import { Rich } from "../ui/Rich";
import { QImage } from "../ui/QImage";
import { Stage } from "../ui/base";
import { fitText, useRefit } from "./fit";
import { confetti, kOf, level, loadGsap, playBoard, playMoment, weak } from "./motion";
import { HallStage } from "./hall/HallStage";
import { Live, use3D } from "./live/Live";
import { Qr } from "./Qr";
import { Sec } from "./shell/Shell";
import { quiet } from "./shell/vt";
import s from "./host.module.css";

const scale = () => Number(document.documentElement.style.getPropertyValue("--scale")) || 1;
/** shared element: the same person's row, column and name morph between board, podium and awards */
const who = (id: string): CSSProperties => ({ viewTransitionName: `p-${id.replace(/[^\w-]/g, "")}` });

/** The quiz's ground behind lobby, podium and awards, darker toward the bottom where the names are. */
export const Scene = () => <div className={`gr ${s.scene}`}><i /></div>;

const inviteUrl = (code: string) => `${location.origin}/#${code}`;
/** "Chép link mời" in the bar of every lobby: the link opens the name field, no code to type. */
export function Invite({ code }: { code: string }) {
  const [msg, setMsg] = useState<TextKey>("lobby.invite");
  useEffect(() => {
    if (msg === "lobby.invite") return;
    const id = setTimeout(() => setMsg("lobby.invite"), 2500);
    return () => clearTimeout(id);
  }, [msg]);
  return <Sec onClick={() => void navigator.clipboard.writeText(inviteUrl(code)).then(() => setMsg("lobby.inviteCopied"), () => setMsg("editor.copyFailed"))}>{t(msg)}</Sec>;
}

export const headCount = (count: number, watching: number) => (watching ? t("lobby.playWatch", { n: count, m: watching }) : t("lobby.hostPlayerCount", { count }));

/** Address, code as big as it gets, QR. Every lobby (quiz modes and tools) uses it. */
export function JoinCard({ code, count, watching = 0, title, side }: { code: string; count: number; watching?: number; title?: string; side?: ReactNode }) {
  return (
    <div className={s.joinCard} data-side={side ? "" : undefined} data-many={count > 24 || undefined}>
      <div className={s.joinText}>
        <p className={s.join}>{title && <b>{title}</b>}{t("lobby.hostJoinAt", { host: location.host })}</p>
        <p className={s.code} data-testid="code" style={{ viewTransitionName: "code" }}><span>{code.slice(0, 3)}</span><span>{code.slice(3)}</span></p>
        {side && <p className={s.count}>{headCount(count, watching)}</p>}
      </div>
      {side && <div className={s.joinSide}>{side}</div>}
      <div className={s.qr}><Qr text={inviteUrl(code)} /></div>
    </div>
  );
}

/** Everyone in the room: the models in a row while there is space, portraits with names for a full class. */
export function Crowd({ players, className }: { players: HostView["players"] | { id: string; name: string; connected: boolean }[]; className?: string }) {
  const list = useRef<HTMLUListElement>(null);
  const few = players.length <= 12;
  useRefit(list, () => {
    const el = list.current!;
    if (few) el.style.fontSize = ""; else fitText(el, el.clientHeight, 30 * scale(), 12);
  }, [players.length, players.map((p) => p.name).join("|"), className]);
  return (
    <ul ref={list} className={`${s.players} ${className ?? ""}`} data-few={few || undefined} data-no-clip data-fit style={{ "--n": Math.max(1, players.length) } as CSSProperties}>
      {players.length === 0 && <li className={s.empty}>{t("lobby.hostEmpty")}</li>}
      {players.map((p) => (
        <li key={p.id} className={s.player} data-offline={!p.connected || undefined}>
          <Avatar id={p.id} bust={!few} className={s.pfig} /><span>{p.name}</span>
        </li>
      ))}
    </ul>
  );
}

/** The lobby of every mode with a crowd: the code on the wall of the hall, the class below it. */
export function Lobby({ v, title, side, cmd }: { v: Pick<HostView, "code" | "players"> & Partial<Pick<HostView, "watchers" | "hall">>; title?: string; side?: ReactNode; cmd: (c: object) => void }) {
  return (
    <>
      <Scene />
      <HallStage players={v.players} watchers={v.watchers} hall={v.hall} cmd={cmd} card={<JoinCard code={v.code} count={v.players.length} watching={v.watchers?.length} title={title} side={side} />}
        count={side ? null : headCount(v.players.length, v.watchers?.length ?? 0)} />
    </>
  );
}

export function Explain({ v }: { v: HostView }) {
  const body = useRef<HTMLDivElement>(null);
  useRefit(body, () => { fitText(body.current!, body.current!.clientHeight, 44 * scale(), 20); }, [v.explain?.text]);
  return (
    <Stage fluid>
      <div className={s.explain} data-img={v.explain?.image ? "" : undefined}>
        <h1 className={s.h2}>{t("q.explainTitle")}</h1>
        <div ref={body} className={s.explainText} data-fit><div><Rich text={v.explain?.text ?? ""} /></div></div>
        {v.explain?.image && <div className={s.explainImg}><QImage pack={v.pack} path={v.explain.image} max="100%" /></div>}
      </div>
    </Stage>
  );
}

/** What just happened in the class (HostView.moment, modes.md#Moments). At most one per board. */
const LINES = ["leadChange", "streak", "fastest"];
/** the line on the board; a rare moment had the whole screen before it (rare/Rare.tsx) */
export const momentOf = (v: Pick<HostView, "moment">): Moment | null => (v.moment && !v.moment.rare && LINES.includes(v.moment.id) ? v.moment : null);
export function MomentLine({ m, id }: { m: Moment; id: string }) {
  return (
    <p className={s.moment} data-moment={m.id}>
      {m.name && <Avatar id={id} bust className={s.mfig} />}
      <span>{t(`moment.${m.id}` as TextKey, { name: m.name ?? "", n: m.n ?? 0 })}</span>
    </p>
  );
}

/** Rows below the edge come a few at a time once the screen has changed: forty at once would hold up the change itself. */
function useMore(all: number): number {
  const [n, setN] = useState(() => (level() === "low" || level() === "off" ? Infinity : 0));
  useEffect(() => {
    if (n >= all) return;
    let id = 0, dead = false;
    const add = () => { if (!dead) id = window.setTimeout(() => setN(n + 5), n ? 40 : 0); };
    if (n) add();
    else void quiet().then(add);
    return () => { dead = true; clearTimeout(id); };
  }, [n, all]);
  return n;
}

export function Board({ v, title }: { v: HostView; title?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const top = v.board?.top.slice(0, 7) ?? [];
  const m = momentOf(v);
  const rest = v.board?.rest ?? [];
  const more = useMore(rest.length);
  const lead = Math.max(1, ...top.map((r) => r.score));
  const scroller = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const list = scroller.current, dir = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (!dir || !list || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.("[data-panel],input,textarea,select")) return;
      const rows = list.children as HTMLCollectionOf<HTMLElement>;
      e.preventDefault();
      list.scrollBy({ top: dir * (rows.length > 1 ? rows[1]!.offsetTop - rows[0]!.offsetTop : 0), behavior: level() === "low" || level() === "off" ? "auto" : "smooth" });
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    const lv = level(), el = root.current;
    if (lv === "low" || lv === "off" || !el) return;
    let dead = false;
    const list = el.querySelector<HTMLElement>("ol"), line = el.querySelector<HTMLElement>("[data-moment]");
    if (list) list.style.visibility = "hidden";
    void loadGsap().then((g) => {
      if (dead) return;
      const wait = line ? playMoment(g, line, el, kOf(lv)) : 0;
      if (!list) return;
      list.style.visibility = "";
      const before = top.map((r, i) => ({ i, v: r.score - r.delta })).sort((a, b) => b.v - a.v || a.i - b.i);
      playBoard(g, list, top.map((_, i) => before.findIndex((b) => b.i === i)), top.map((r) => r.delta), kOf(lv), wait);
    });
    return () => { dead = true; if (list) list.style.visibility = ""; };
  }, [v.qi]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Stage fluid soft>
      <div ref={root} className={s.boardWrap} data-m={m ? "" : undefined}>
        <h1 className={s.h2}>{title ?? t("board.title")}</h1>
        {m && <MomentLine m={m} id={v.players.find((p) => p.name === m.name)?.id ?? m.id} />}
        {v.board?.hidden ? (
          <p className={s.hiddenNote}>{t("board.hidden")}</p>
        ) : (
          <ol ref={scroller} className={s.board} tabIndex={rest.length ? 0 : undefined} aria-label={t("board.title")} data-no-clip style={{ "--n": Math.max(5, top.length), "--flare": `${(1.9 * kOf(level()) + (m ? 2.1 : 0)).toFixed(2)}s` } as CSSProperties}>
            {[...top, ...rest.slice(0, more)].map((r, i) => {
              const c = v.board?.climbers.find((x) => x.id === r.id);
              return (
                <li key={r.id} className={s.row} data-row={i < top.length || undefined} data-rest={i >= top.length || undefined} data-rank={r.rank} style={i < top.length && r.rank <= 3 ? who(r.id) : undefined}>
                  <i className={s.len} data-len style={{ "--p": r.score / lead } as CSSProperties} />
                  <span className={s.rk}>{r.rank}</span>
                  <span className={s.bfig}><Avatar id={r.id} bust /></span>
                  <span className={s.nmBox}><span className={s.nm}>{r.name}</span>{r.streak !== undefined && <Flame key={v.qi} n={r.streak} was={r.was} i={i} />}</span>
                  {c && <span className={s.up} data-gain>{t("board.climber", { n: c.from - c.to })}</span>}
                  <span className={s.sc} data-score={r.score}>{r.score}</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </Stage>
  );
}

/** Columns 3 → 2 → 1 rise with whoever stands on them; shared by the single and team podium. `settled` = after the film: all is in place. */
export function Podiums({ places, settled, go = true }: { settled?: boolean; /** false = the people are not there yet: the blocks wait below */ go?: boolean; places: { n: number; rows: { key: string | number; node: ReactNode; top: ReactNode; vt?: string }[] }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const rise = useRef<{ play(): unknown } | null>(null), now = useRef(go);
  now.current = go;
  useEffect(() => {
    const lv = level(), el = ref.current;
    if (!el || settled || lv === "low" || lv === "off") return;
    let dead = false;
    void loadGsap().then((g) => {
      if (dead) return;
      const K = kOf(lv), tl = (rise.current = g.timeline({ paused: true }));
      [3, 2, 1].forEach((n, i) => {
        const c = el.querySelector<HTMLElement>(`[data-place="${n}"]`);
        if (!c) return;
        const at = (0.2 + i * 0.75) * K;
        tl.from(c.querySelector("[data-plinth]"), { yPercent: 100, duration: 0.7 * K, ease: "expo.out", immediateRender: true }, at);
        tl.from(c.querySelectorAll("[data-who]"), { autoAlpha: 0, y: 60, duration: 0.6 * K, ease: "back.out(1.7)", immediateRender: true }, at + 0.25 * K);
      });
      if (lv === "high" && !weak()) tl.call(() => { if (!dead && paper.current) confetti(g, paper.current); }, [], 2.1 * K);
      if (now.current) tl.play();
    });
    return () => { dead = true; rise.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (go) rise.current?.play(); }, [go]);
  return (
    <>
      <div ref={paper} className={s.paper} aria-hidden="true" />
      <div ref={ref} className={s.podium} data-tie={places.some((p) => p.rows.length > 1) || undefined} data-no-clip>
        {places.map(({ n, rows }) => (
          <div key={n} className={s.col} data-place={n} data-empty={rows.length === 0 || undefined}>
            <div className={s.stand}>
              {rows.slice(0, 4).map((r) => (
                <div key={r.key} data-who className={s.who} style={r.vt ? who(r.vt) : undefined}>{r.top}{r.node}</div>
              ))}
            </div>
            <div className={s.plinthBox}><div className={s.plinth} data-plinth>{n}</div></div>
          </div>
        ))}
      </div>
    </>
  );
}

export function Podium({ v, score = String, settled }: { v: HostView; settled?: boolean; score?: (n: number) => string }) {
  const [three, onReady] = use3D();
  const [here, setHere] = useState(false);
  const figs = useMemo(() => ({ settled, figs: (v.podium ?? []).filter((r) => r.rank <= 3).map((r) => ({ id: r.id, code: v.players.find((p) => p.id === r.id)?.avatar ?? "", place: r.rank as 1 | 2 | 3 })) }), [v.podium, settled]); // eslint-disable-line react-hooks/exhaustive-deps
  if (v.phase !== "podium" && v.awards) return <Awards v={v} />;
  const places = [2, 1, 3].map((n) => ({
    n,
    rows: (v.podium ?? []).filter((r) => r.rank === n).map((r) => ({
      key: r.id, vt: r.id,
      top: three ? <div data-fig={r.id} className={s.fig3d} /> : <Avatar id={r.id} className={s.pfigure} />,
      node: <div className={s.plate}><div className={s.pname}>{r.name}</div><div className={s.pscore}>{score(r.score)}</div></div>,
    })),
  }));
  return (
    <>
      <Scene />
      {three && <Live kind="podium" state={figs} flat={null} onReady={(ok) => { onReady(ok); setHere(true); }} />}
      <Stage fluid bg={false}><h1 className={s.sceneTitle}>{t("podium.title")}</h1><Podiums places={places} settled={settled} go={!three || here} /></Stage>
    </>
  );
}

function Awards({ v }: { v: HostView }) {
  const ref = useRef<HTMLUListElement>(null);
  const list = v.awards!.slice(0, 6);
  useEffect(() => {
    const lv = level();
    if (lv === "low" || lv === "off" || !ref.current) return;
    let dead = false;
    void loadGsap().then((g) => {
      if (!dead && ref.current) g.from(ref.current.children, { autoAlpha: 0, y: 40, duration: 0.6 * kOf(lv), ease: "back.out(1.4)", stagger: 0.14 * kOf(lv) });
    });
    return () => { dead = true; };
  }, []);
  return (
    <>
      <Scene />
      <Stage fluid bg={false}>
        <h1 className={s.sceneTitle}>{t("awards.title")}</h1>
        <ul ref={ref} className={s.awards} data-n={list.length} data-no-clip>
          {list.map((a) => (
            <li key={a.id} className={s.award}>
              <Avatar id={a.playerId} className={s.afig} />
              <span><small>{t(`awards.${a.id}` as TextKey)}</small><b>{a.name}</b></span>
            </li>
          ))}
        </ul>
      </Stage>
    </>
  );
}
