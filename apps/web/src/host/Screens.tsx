import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { HostView } from "@harre/core";
import { t, type TextKey } from "../text/t";
import { Figure } from "../ui/Figure";
import { Rich } from "../ui/Rich";
import { QImage } from "../ui/QImage";
import { Stage } from "../ui/base";
import { fitText, useRefit } from "./fit";
import { Backdrop } from "./home/Cover";
import { confetti, kOf, level, loadGsap, playBoard, playMoment } from "./motion";
import { Qr } from "./Qr";
import s from "./host.module.css";

const scale = () => Number(document.documentElement.style.getPropertyValue("--scale")) || 1;
/** shared element: the same person's row, column and name morph between board, podium and awards */
const who = (id: string): CSSProperties => ({ viewTransitionName: `p-${id.replace(/[^\w-]/g, "")}` });

/** The join card: QR, address and the code as big as it gets. Every lobby (quiz modes and tools) uses it. */
export function JoinCard({ code, count, title, side }: { code: string; count: number; title?: string; side?: ReactNode }) {
  return (
    <div className={s.joinCard} data-side={side ? "" : undefined} data-many={count > 24 || undefined}>
      <div className={s.qr}><Qr text={`${location.origin}/#${code}`} /></div>
      <div className={s.joinText}>
        {title && <p className={s.joinTitle}>{title}</p>}
        <p className={s.join}>{t("lobby.hostJoinAt")} <b>{location.host}</b></p>
        <p className={s.code} data-testid="code" style={{ viewTransitionName: "code" }}>{code}</p>
        <p className={s.count}>{t("lobby.hostPlayerCount", { count })}</p>
      </div>
      {side && <div className={s.joinSide}>{side}</div>}
    </div>
  );
}

/** Everyone in the room, standing on the lawn: figures while there is space, compact name chips for a full class. */
export function Crowd({ players, className }: { players: HostView["players"] | { id: string; name: string; connected: boolean }[]; className?: string }) {
  const list = useRef<HTMLUListElement>(null);
  const few = players.length <= 12;
  useRefit(list, () => {
    const el = list.current!;
    fitText(el, el.clientHeight, (few ? 26 : 28) * scale(), 12);
  }, [players.length, players.map((p) => p.name).join("|"), className]);
  return (
    <ul ref={list} className={`${s.players} ${className ?? ""}`} data-few={few || undefined} data-no-clip data-fit>
      {players.length === 0 && <li className={s.empty}>{t("lobby.hostEmpty")}</li>}
      {players.map((p) => (
        <li key={p.id} className={s.player} data-offline={!p.connected || undefined}>
          <Figure id={p.id} pose={few ? "stand" : "head"} className={s.pfig} /><span>{p.name}</span>
        </li>
      ))}
    </ul>
  );
}

export function Lobby({ v, side }: { v: Pick<HostView, "code" | "title" | "players">; side?: ReactNode; cmd?: (c: object) => void }) {
  return (
    <>
      <div className={s.scene}><Backdrop horizon={0.56} /></div>
      <Stage fluid bg={false}>
        <div className={s.lobby}>
          <JoinCard code={v.code} count={v.players.length} title={v.title} side={side} />
          <Crowd players={v.players} />
        </div>
      </Stage>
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
export interface Moment { id: string; name?: string; n?: number }
const FACE: Record<string, "cheer" | "stand"> = { noneRight: "stand" };
export const momentOf = (v: object): Moment | null => {
  const m = (v as { moment?: Moment | null }).moment;
  return m && ["solo", "noneRight", "allRight", "leadChange", "streak", "fastest"].includes(m.id) ? m : null;
};
export function MomentLine({ m, id }: { m: Moment; id: string }) {
  return (
    <p className={s.moment} data-moment={m.id}>
      <span className={s.mfig}><Figure id={id} pose={FACE[m.id] ?? "cheer"} size={58} /></span>
      <span>{t(`moment.${m.id}` as TextKey, { name: m.name ?? "", n: m.n ?? 0 })}</span>
    </p>
  );
}

export function Board({ v, title }: { v: HostView; title?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const top = v.board?.top.slice(0, 7) ?? [];
  const m = momentOf(v);
  const lead = Math.max(1, ...top.map((r) => r.score));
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
    <Stage fluid>
      <div ref={root} className={s.boardWrap} data-m={m ? "" : undefined}>
        <h1 className={s.h2}>{title ?? t("board.title")}</h1>
        {m && <MomentLine m={m} id={v.players.find((p) => p.name === m.name)?.id ?? m.id} />}
        {v.board?.hidden ? (
          <p className={s.hiddenNote}>{t("board.hidden")}</p>
        ) : (
          <ol className={s.board} data-no-clip style={{ "--n": Math.max(5, top.length) } as CSSProperties}>
            {top.map((r) => {
              const c = v.board?.climbers.find((x) => x.id === r.id);
              return (
                <li key={r.id} className={s.row} data-row data-rank={r.rank} style={r.rank <= 3 ? who(r.id) : undefined}>
                  <i className={s.len} data-len style={{ "--p": r.score / lead } as CSSProperties} />
                  <span className={s.rk}>{r.rank}</span>
                  <Figure id={r.id} pose="head" className={s.bfig} />
                  <span className={s.nm}>{r.name}</span>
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

/** Columns 3 → 2 → 1 rise with whoever stands on them; shared by the single and team podium. */
export function Podiums({ places }: { places: { n: number; rows: { key: string | number; node: ReactNode; top: ReactNode; vt?: string }[] }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const lv = level(), el = ref.current;
    if (!el || lv === "low" || lv === "off") return;
    let dead = false;
    void loadGsap().then((g) => {
      if (dead) return;
      const K = kOf(lv);
      [3, 2, 1].forEach((n, i) => {
        const c = el.querySelector<HTMLElement>(`[data-place="${n}"]`);
        if (!c) return;
        const at = (0.2 + i * 0.75) * K;
        g.from(c.querySelector("[data-plinth]"), { yPercent: 100, duration: 0.7 * K, ease: "expo.out", delay: at });
        g.from(c.querySelectorAll("[data-who]"), { autoAlpha: 0, y: 60, duration: 0.6 * K, ease: "back.out(1.7)", delay: at + 0.25 * K });
      });
      if (lv === "high") g.delayedCall(2.1 * K, () => !dead && paper.current && confetti(g, paper.current));
    });
    return () => { dead = true; };
  }, []);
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

export function Podium({ v, score = String }: { v: HostView; score?: (n: number) => string }) {
  if (v.phase !== "podium" && v.awards) return <Awards v={v} />;
  const places = [2, 1, 3].map((n) => ({
    n,
    rows: (v.podium ?? []).filter((r) => r.rank === n).map((r) => ({
      key: r.id, vt: r.id,
      top: <Figure id={r.id} pose="cheer" className={s.pfigure} />,
      node: <div className={s.plate}><div className={s.pname}>{r.name}</div><div className={s.pscore}>{score(r.score)}</div></div>,
    })),
  }));
  return (
    <>
      <div className={s.scene}><Backdrop horizon={0.66} /></div>
      <Stage fluid bg={false}><h1 className={s.sceneTitle}>{t("podium.title")}</h1><Podiums places={places} /></Stage>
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
      <div className={s.scene}><Backdrop horizon={0.66} /></div>
      <Stage fluid bg={false}>
        <h1 className={s.sceneTitle}>{t("awards.title")}</h1>
        <ul ref={ref} className={s.awards} data-n={list.length} data-no-clip>
          {list.map((a, i) => (
            <li key={a.id} className={s.award} style={{ "--cc": `var(--c${(i % 4) + 1})` } as CSSProperties}>
              <Figure id={a.playerId} pose="cheer" className={s.afig} />
              <span><small>{t(`awards.${a.id}` as TextKey)}</small><b>{a.name}</b></span>
            </li>
          ))}
        </ul>
      </Stage>
    </>
  );
}
