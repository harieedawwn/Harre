import type { CSSProperties } from "react";
import type { BoostX } from "@harre/core";
import { t } from "../text/t";
import s from "./boost.module.css";

export const boostClass = (x: BoostX) => ({ 2: s.b2, 3: s.b3, 4: s.b4 })[x]!;
/** seconds already gone, so a reload in the middle joins in at the right frame */
export const startAt = (secs: number) => ({ "--at": `${secs.toFixed(3)}s` }) as CSSProperties;

export const BoostTitle = ({ x }: { x: BoostX }) => (
  <div className={s.title}>{t(`boost.${x}`).split(" ").map((w, i) => <span key={i} style={{ "--i": i } as CSSProperties}>{w}</span>)}</div>
);

/** Coloured light on the frame of the screen for as long as the question is worth more. Keep it mounted from boost to explain; `off` fades it out. */
export const Aura = ({ x, off }: { x: BoostX; off?: boolean }) => <div className={`${s.aura} ${boostClass(x)}`} data-off={off || undefined} />;

/** Player: the same card as two pictures. `quiet` = low motion. */
export function PlayBoost({ x, at, quiet }: { x: BoostX; at: number; quiet?: boolean }) {
  return (
    <div className={`${s.play} ${boostClass(x)} ${quiet ? s.quiet : ""}`} style={startAt(at)}>
      <div className={s.shade} />
      <div className={s.fly}><div className={s.flip}><img src={`/3d/cut/x${x}.webp`} alt="" /><img src={`/3d/cut/x${x}-b.webp`} alt="" /></div></div>
      <BoostTitle x={x} />
    </div>
  );
}
