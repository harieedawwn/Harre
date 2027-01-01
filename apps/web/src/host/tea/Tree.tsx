/** The tree of the tea tournament: the tree of the duels (host/cup/layout.ts, tree-motion.ts) with a shop in every place, three heads and its name. */
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { duelOrder, type CupMatch, type TeaHostView } from "@harre/core";
import { signOf } from "../../play/tea/shop";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Stage } from "../../ui/base";
import { keyOf, plan, type Measure, type Spot } from "../cup/layout";
import { Posed } from "../cup/Posed";
import { play, restAt } from "../cup/tree-motion";
import cup from "../cup/cup.module.css";
import { clockOf, matchOf, placeOf, TREE_CFG, type Now } from "./state";
import s from "./tea.module.css";

let pen: CanvasRenderingContext2D | null = null;
const measure: Measure = (w) => { pen ??= document.createElement("canvas").getContext("2d")!; pen.font = '700 100px Archivo,"Archivo Fallback",system-ui,sans-serif'; return pen.measureText(w).width * 1.03; };
const roundName = (r: number, of: number) => t(r === of - 1 ? "cup.final" : r === of - 2 ? "cup.semi" : r === of - 3 ? "cup.quarter" : "cup.round", { n: r + 1 });
type State = "empty" | "wait" | "next" | "won" | "out" | "champion";

export function TeaTree({ v, now, fresh }: { v: TeaHostView; now: Now; fresh: boolean }) {
  return <div className={s.cover} data-testid="tea-tree"><Stage fluid bg={false}><Inner v={v} now={now} fresh={fresh} /></Stage></div>;
}
function Inner({ v: live, now, fresh }: { v: TeaHostView; now: Now; fresh: boolean }) {
  // every pupil who comes or goes sends the whole room again: the same tree stays the same object, or what runs on it would be cut off
  const same = JSON.stringify(live.rounds), rounds = useMemo(() => live.rounds, [same]), v = { ...live, rounds }; // eslint-disable-line react-hooks/exhaustive-deps
  const root = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), [box, setBox] = useState<{ W: number; H: number; min: number } | null>(null), [fonts, setFonts] = useState(0);
  useLayoutEffect(() => {
    const el = world.current!, look = () => { const W = el.offsetWidth, H = el.offsetHeight, min = W < H ? 17 : 24; setBox((b) => (b && b.W === W && b.H === H ? b : { W, H, min })); }, ro = new ResizeObserver(look);
    ro.observe(el); look();
    if (document.fonts?.status !== "loaded") void document.fonts?.ready.then(() => setFonts(1));
    return () => ro.disconnect();
  }, []);
  // the match before this one has just been decided: its winner goes on before the next two are named
  const [step, setStep] = useState<"advance" | "next">(() => (fresh && v.last !== null && clockOf(v, now) - v.at < 1500 ? "advance" : "next"));
  const cur = step === "advance" ? v.last! : v.cur, at = placeOf(v, cur)!, m = matchOf(v, cur)!, R = v.rounds.length, late = at.r >= R - 2, order = duelOrder({ rounds: v.rounds, third: null }, TREE_CFG);
  useLayoutEffect(() => { if (step !== "advance") return; const id = setTimeout(() => setStep("next"), restAt(late) + 250); return () => clearTimeout(id); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => new Map(v.rounds.flatMap((r) => r.matches).flatMap((x) => [x.a, x.b]).flatMap((x) => (x ? [[x.id, signOf(x.name)] as const] : []))), [v.rounds]);
  const final = v.rounds[R - 1]!.matches[0]!, champion = final.winner === null ? null : final.winner ? final.b : final.a;
  const p = useMemo(() => box && plan({ rounds: v.rounds, third: null, champion, at, names, ...box }, measure), [box, fonts, v.rounds, at.r, names]); // eslint-disable-line react-hooks/exhaustive-deps
  const before = useRef<typeof p>(null), shown = useRef({ key: "", since: 0 });
  useLayoutEffect(() => {
    if (!p) return;
    const old = before.current, key = `${v.at}${step}`;
    before.current = p;
    // a new size in the first moments (the stage finds its own) begins again, later it only stands
    const again = shown.current.key === key && performance.now() - shown.current.since > 250;
    if (shown.current.key !== key) shown.current = { key, since: performance.now() };
    if (!fresh || again || v.pausedAt !== null || (step === "next" && !old && v.last !== null)) return;
    return play(step === "advance" ? "advance" : v.cur ? "next" : "draw", { root: root.current!, world: world.current!, plan: p, old, at, rounds: R, winner: m.winner, late });
  }, [p, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = (id: string) => v.teams[Number(id)]?.ids ?? [];
  const spot = (x: Spot, st: State, just: boolean) => (
    <div key={x.key} className={cup.spot} data-spot={x.key} data-state={st} data-just={just || undefined} style={{ left: x.x, top: x.y, width: x.f, height: x.f, "--b": `${Math.max(3, Math.round(x.f * 0.05))}px` } as CSSProperties}>
      <i className={cup.slotFrame}>{x.key === "top" && <b style={{ fontSize: x.f * 0.15 }}>{t("cup.champion")}</b>}</i>
      {x.who && (
        <div className={cup.card} data-card key={x.who.id}>
          <div className={`${cup.photo} ${s.three}`} data-n={ids(x.who.id).length}><Posed ids={ids(x.who.id)} room={v.code}>{ids(x.who.id).slice(0, 3).map((id) => <Avatar key={id} id={id} small bust />)}</Posed></div>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M4 88 96 12" /></svg>
        </div>
      )}
      {x.name.lines.length > 0 && <span className={cup.spotName} data-name data-align={x.name.align} style={{ left: x.name.x - x.x, top: x.name.y - x.y, width: x.name.w, height: x.name.h, fontSize: x.name.px }}><span>{x.name.lines.map((l, i) => <span key={i}>{l}{" "}</span>)}</span></span>}
    </div>
  );
  const pairOf = (x: CupMatch, r: number, i: number) => (["a", "b"] as const).map((side, k) => {
    const o = p!.spots.get(keyOf({ r, i }, side, R)), here = r === at.r && i === at.i, st: State = !x[side] ? "empty" : x.winner !== null ? (x.winner === k ? "won" : "out") : here ? "next" : "wait";
    return o && spot(o, st, here && step === "advance");
  });
  const [a, b] = [m.a ? signOf(m.a.name) : "", m.b ? signOf(m.b.name) : ""], w = m.winner, letters = ((measure(a) + measure(b)) * 1.24) / 100, line = box ? Math.max(20, Math.min(46, (box.W - (box.W < box.H ? 60 : 900)) / Math.max(1, letters))) : 40;
  return (
    <div ref={root} className={cup.tree} data-phase={step}>
      <header className={cup.treeHead}>
        <h1>{roundName(at.r, R)}<small>{t("tea.match", { i: cur + 1, n: order.length })}</small></h1>
        {w !== null ? <p data-line style={{ fontSize: line }}><b className={w ? cup.lost : undefined}>{a}</b><b className={cup.sum}>{m.a?.score} : {m.b?.score}</b><b className={w ? undefined : cup.lost}>{b}</b></p>
          : <p data-line data-testid="tea-next" style={{ fontSize: line }} aria-label={t("tea.meets", { a, b })}><b>{a}</b><small>{t("cup.meets")}</small><b>{b}</b></p>}
      </header>
      <div className={cup.view}><div className={cup.lens}><div ref={world} className={cup.world}>
        {p && box && (
          <>
            <svg className={cup.ways} width={box.W} height={box.H} aria-hidden="true">
              {p.ways.map((x) => <path key={x.key} data-way={x.key} d={`M${x.pts.map((q) => q.join(" ")).join("L")}`} />)}
              {p.ways.map((x) => { const from = p.spots.get(x.from)!, [r, i, side] = x.key.split("."), won = from.who && v.rounds[+r!]!.matches[+i!]!.winner === (side === "a" ? 0 : 1); return won && <path key={`${x.key}+`} data-won={x.key} pathLength={1} d={`M${x.pts.map((q) => q.join(" ")).join("L")}`} />; })}
            </svg>
            {v.rounds.flatMap((r, ri) => r.matches.flatMap((x, i) => (x.by === "bye" ? [] : pairOf(x, ri, i))))}
            {spot(p.spots.get("top")!, champion ? "champion" : "empty", false)}
          </>
        )}
      </div></div></div>
    </div>
  );
}
