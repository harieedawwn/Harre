/**
 * The projector's ×2 ×3 ×4 moment, laid over whatever screen is there. Pictures of a 3D card on real planes, moved by the compositor:
 * no WebGL, nothing to build when it starts. `at` = seconds since the step began. `<Aura>` is a separate layer, because it outlives this one.
 */
import { useLayoutEffect, useRef, useState } from "react";
import type { BoostX } from "@harre/core";
import { BoostTitle, boostClass, startAt } from "../../ui/BoostParts";
import s from "../../ui/boost.module.css";
import { level, weak } from "../motion";
import { BOOST_SECS, cardFrames, glintFrames, still, veilFrames } from "./pose";

const src = (x: BoostX) => [`/3d/cut/x${x}-l.webp`, `/3d/cut/x${x}-bl.webp`] as const;
const kept = new Map<string, HTMLImageElement>();
/** fetch and decode during the screen before; the pictures stay decoded because they are held here */
export const warmBoost = (x: BoostX) => src(x).forEach((u) => {
  if (kept.has(u)) return;
  const im = new Image();
  im.src = u;
  kept.set(u, im);
  im.decode().catch(() => kept.delete(u));
});
const EDGES = [-2, -1, 0, 1, 2];

export function Boost({ x, at }: { x: BoostX; at: number }) {
  const card = useRef<HTMLDivElement>(null), veil = useRef<HTMLDivElement>(null);
  const [quiet] = useState(() => level() === "low" || level() === "off");
  const [soft] = useState(() => !weak());
  const [from] = useState(at);
  useLayoutEffect(() => {
    if (quiet) return void Object.assign(card.current!.style, still());
    const o: KeyframeAnimationOptions = { duration: BOOST_SECS * 1000, delay: -from * 1000, fill: "both", easing: "linear" };
    const glints = [...card.current!.querySelectorAll("[data-glint]")];
    const all = [card.current!.animate(cardFrames(), o), veil.current!.animate(veilFrames(), o), ...glints.map((g) => g.animate(glintFrames(), o))];
    return () => all.forEach((a) => a.cancel());
  }, [from, quiet]);
  const [front, back] = src(x);
  return (
    <div className={`${boostClass(x)} ${s.room} ${quiet ? s.quiet : ""}`} style={startAt(from)}>
      <div ref={veil} className={s.veil} data-soft={soft || undefined} />
      <div ref={card} className={s.solid}>
        {EDGES.map((i) => <i key={i} className={s.edge} style={{ transform: `translateZ(${i * 0.36}cqh)` }} />)}
        <div className={s.face}><img src={front} alt="" /><i data-glint="" /></div>
        <div className={s.face} data-back=""><img src={back} alt="" /><i data-glint="" /></div>
      </div>
      <BoostTitle x={x} />
    </div>
  );
}
