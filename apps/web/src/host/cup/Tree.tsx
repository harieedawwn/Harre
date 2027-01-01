/** The tree of the duels between two fights: who meets whom, who is out, who goes on (docs/spec/modes.md "cup"; places: layout.ts, motion: tree-motion.ts). */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { duelAt, duelOrder, type CupHostView, type CupMatch } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { shortNames } from "../names";
import { current, points, roundOf, sides, type Now, clockOf } from "./clock";
import { keyOf, plan, type Measure, type Spot } from "./layout";
import { Posed } from "./Posed";
import { play, type Kind } from "./tree-motion";
import s from "./cup.module.css";

let pen: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
const measure: Measure = (w) => {
  let n = widths.get(w);
  if (n === undefined) {
    pen ??= document.createElement("canvas").getContext("2d")!;
    pen.font = '700 100px Archivo,"Archivo Fallback",system-ui,sans-serif';
    widths.set(w, (n = pen.measureText(w).width * 1.03));
  }
  return n;
};

type State = "empty" | "wait" | "next" | "won" | "out" | "champion";
const stateOf = (x: Spot, m: CupMatch, side: 0 | 1, now: boolean): State => (!x.who ? "empty" : m.winner !== null ? (m.winner === side ? "won" : "out") : now ? "next" : "wait");

/** `fresh` = this page has just seen what came before: the change is shown, not only its result */
export function Tree({ v, now, fresh }: { v: CupHostView; now: Now; fresh: boolean }) {
  const root = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ W: number; H: number; min: number } | null>(null);
  const [fonts, setFonts] = useState(0);
  useLayoutEffect(() => {
    const el = world.current!;
    const look = () => {
      const W = el.offsetWidth, H = el.offsetHeight, k = root.current!.getBoundingClientRect().width / root.current!.offsetWidth || 1;
      const min = W < H ? 15 : Math.ceil(Math.max(18, Math.min(22.5, 16.1 / k)) * 4) / 4;
      setBox((b) => (b && b.W === W && b.H === H && b.min === min ? b : { W, H, min }));
    };
    const ro = new ResizeObserver(look);
    ro.observe(el);
    look();
    if (document.fonts?.status !== "loaded") void document.fonts?.ready.then(() => { widths.clear(); setFonts(1); });
    return () => ro.disconnect();
  }, []);

  const order = useMemo(() => duelOrder(v, v.cfg), [v.rounds, v.third, v.cfg]);
  const at = order[v.cur]!, m = current(v)!, R = v.rounds.length, over = v.phase === "advance" || v.phase === "podium" || v.phase === "ended";
  const final = v.rounds[R - 1]!.matches[0]!, champion = final.winner === null ? null : final.winner ? final.b : final.a;
  const everybody = useMemo(() => [...new Map([...v.rounds.flatMap((r) => r.matches), ...(v.third ? [v.third] : [])].flatMap((x) => [x.a, x.b]).flatMap((x) => (x ? [[x.id, x] as const] : []))).values()], [v.rounds, v.third]);
  const p = useMemo(() => box && plan({ rounds: v.rounds, third: v.third, champion, at, names: shortNames(everybody), ...box }, measure), [box, fonts, v.rounds, v.third, at.r]); // eslint-disable-line react-hooks/exhaustive-deps

  const kind: Kind = !fresh ? "still" : v.phase === "advance" ? "advance" : v.phase === "bracket" ? (v.cur ? "next" : "draw") : "still";
  const before = useRef<typeof p>(null), key = `${v.phase}@${v.at}`, shown = useRef({ key: "", since: 0 });
  useLayoutEffect(() => {
    if (!p) return;
    const old = before.current;
    before.current = p;
    // a new size in the first moments (the stage finds its own) begins again, later it only stands
    const again = shown.current.key === key && performance.now() - shown.current.since > 250;
    if (shown.current.key !== key) shown.current = { key, since: performance.now() };
    if (again || kind === "still" || v.pausedAt !== null || clockOf(v, now) - v.at > 1500) return;
    return play(kind, { root: root.current!, world: world.current!, plan: p, old, at, rounds: R, winner: m.winner, late: v.cfg.champion && at.r >= R - 2 });
  }, [key, p]); // eslint-disable-line react-hooks/exhaustive-deps
  // a new mount shows its own change
  useEffect(() => () => { shown.current = { key: "", since: 0 }; }, []);

  // the whole tree first, then a little closer to the next two, until the host begins
  const [close, setClose] = useState(false);
  useEffect(() => {
    if (v.phase !== "bracket") return setClose(false);
    const id = setTimeout(() => setClose(true), kind === "draw" ? 3300 : kind === "next" ? 1300 : 0);
    return () => clearTimeout(id);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const lens = useMemo(() => {
    if (!box || !p || p.spots.size < 4) return undefined;
    const pair = (["a", "b"] as const).flatMap((k) => p.spots.get(keyOf(at, k, R)) ?? []);
    if (!pair.length) return undefined;
    const x0 = Math.min(...pair.map((x) => Math.min(x.x, x.name.x))), x1 = Math.max(...pair.map((x) => Math.max(x.x + x.f, x.name.x + x.name.w)));
    const y0 = Math.min(...pair.map((x) => x.y)), y1 = Math.max(...pair.map((x) => Math.max(x.y + x.f, x.name.y + x.name.h)));
    const z = Math.max(1, Math.min(1.28, (box.W * 0.7) / (x1 - x0), (box.H * 0.8) / (y1 - y0)));
    // most of the way to the middle: the tree around them stays in sight
    const to = (c: number, all: number) => { const mid = all / 2, want = c + (mid - c) * 0.5; return want - c * z; };
    return `translate(${to((x0 + x1) / 2, box.W).toFixed(1)}px,${to((y0 + y1) / 2, box.H).toFixed(1)}px) scale(${z.toFixed(3)})`;
  }, [p, box, at, R]);

  const spot = (x: Spot, st: State, just: boolean) => (
    <div key={x.key} className={s.spot} data-spot={x.key} data-state={st} data-just={just || undefined} style={{ left: x.x, top: x.y, width: x.f, height: x.f, "--b": `${Math.max(3, Math.round(x.f * 0.06))}px` } as CSSProperties}>
      <i className={s.slotFrame}>{x.key === "top" && v.cfg.champion && <b style={{ fontSize: x.f * 0.17 }}>{t("cup.champion")}</b>}</i>
      {x.who && (
        <div className={s.card} data-card key={x.who.id}>
          <div className={s.photo}><Posed ids={[x.who.id]} room={v.code}><Avatar id={x.who.id} small={x.f < 150} mood={st === "champion" ? "laugh" : "smile"} /></Posed></div>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M4 88 96 12" /></svg>
        </div>
      )}
      {x.name.lines.length > 0 && (
        <span className={s.spotName} data-name data-align={x.name.align} style={{ left: x.name.x - x.x, top: x.name.y - x.y, width: x.name.w, height: x.name.h, fontSize: x.name.px }}>
          <span>{x.name.lines.map((l, i) => <span key={i}>{l}{" "}</span>)}</span>
        </span>
      )}
    </div>
  );
  const pairOf = (x: CupMatch, r: number, i: number) => (["a", "b"] as const).map((side, k) => {
    const o = p!.spots.get(keyOf({ r, i }, side, R)), here = r === at.r && i === at.i;
    return o && spot(o, stateOf(o, x, k as 0 | 1, here && !over), here && v.phase === "advance");
  });
  const w = m.winner, two = sides(m), name = (k: 0 | 1) => two[k].name;
  // the line on top has one row between the round and its mirror image
  const letters = (measure(name(0)) + measure(name(1))) * 1.24 / 100, line = box ? Math.max(20, Math.min(46, (box.W - (box.W < box.H ? 60 : 860) - ((m.by === "time" || m.by === "tie") && over ? 560 : 160)) / letters)) : 46;
  return (
    <div ref={root} className={s.tree} data-testid="bracket" data-phase={v.phase} data-close={(close && !!lens) || undefined} data-late={(v.cfg.champion && at.r >= R - 2 && R > 2) || undefined}>
      <header className={s.treeHead}>
        <h1>{roundOf(v)}{order.length > 1 && <small>{t("cup.match", { i: v.cur + 1, n: order.length })}</small>}</h1>
        {w !== null && over ? (
          <p data-line data-testid="won" style={{ fontSize: line }}>{m.by === "absent" ? <><b>{name(w)}</b><small>{t("cup.byAbsent")}</small></> : <><b className={w ? s.lost : undefined}>{name(0)}</b><b className={s.sum}>{points(two[0].score)} : {points(two[1].score)}</b><b className={w ? undefined : s.lost}>{name(1)}</b>{(m.by === "time" || m.by === "tie") && <small>{t(m.by === "tie" ? "cup.byTie" : "cup.byTime")}</small>}</>}</p>
        ) : (
          <p data-line data-testid="next-pair" style={{ fontSize: line }}><b>{name(0)}</b><small>{t("cup.meets")}</small><b>{name(1)}</b></p>
        )}
        {v.pausedAt !== null && <em data-testid="paused">{t("cup.paused")}</em>}
      </header>
      <div className={s.view}><div className={s.lens} style={{ transform: close ? lens : undefined }}><div ref={world} className={s.world}>
        {p && box && (
          <>
            <svg className={s.ways} width={box.W} height={box.H} aria-hidden="true">
              {p.ways.map((x) => <path key={x.key} data-way={x.key} d={`M${x.pts.map((q) => q.join(" ")).join("L")}`} />)}
              {p.ways.map((x) => { const from = p.spots.get(x.from)!, [r, i, side] = x.key.split("."), won = from.who && v.rounds[+r!]!.matches[+i!]!.winner === (side === "a" ? 0 : 1); return won && <path key={`${x.key}+`} data-won={x.key} pathLength={1} d={`M${x.pts.map((q) => q.join(" ")).join("L")}`} />; })}
            </svg>
            {v.rounds.flatMap((r, ri) => r.matches.flatMap((x, i) => (x.by === "bye" ? [] : pairOf(x, ri, i))))}
            {v.third && pairOf(v.third, R, 0)}
            {p.third && <h2 className={s.thirdName} data-just={at.r === R || undefined} style={{ left: p.third.x, top: p.third.y }}>{t("cup.third")}</h2>}
            {spot(p.spots.get("top")!, champion ? "champion" : "empty", false)}
          </>
        )}
      </div></div></div>
    </div>
  );
}
