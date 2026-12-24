/** Flat drawing of the tug: rope, flag, win lines and up to five pullers a side, who lean as hard as their team pulls. */
import type { CSSProperties } from "react";
import { Avatar } from "../../ui/Avatar";
import type { RopeState } from "./state";
import s from "./tug.module.css";

const W = 1472, H = 380, Y = 190, REACH = 150, ON = 5;

export function Rope({ r }: { r: RopeState }) {
  return (
    <svg className={s.rope} viewBox={`0 0 ${W} ${H}`} data-testid="rope" data-pos={Math.round(r.pos)} data-winner={r.winner ?? undefined} aria-hidden>
      <defs>
        <pattern id="strand" width="26" height="22" patternUnits="userSpaceOnUse" y={Y + 9}>
          <rect width="26" height="22" className={s.r1} /><path className={s.r2} d="M-4 24 L12 -2 M9 24 L25 -2 M22 24 L38 -2" />
        </pattern>
      </defs>
      <rect className={s.ground} x="0" y={Y + 94} width={W} height="14" rx="7" />
      <path className={s.mid} d={`M${W / 2} ${Y - 92} V${Y + 94}`} />
      {[0, 1].map((i) => <path key={i} className={s.goal} data-team={i} d={`M${W / 2 + (i ? REACH : -REACH)} ${Y - 92} V${Y + 94}`} />)}
      <g className={s.move} style={{ transform: `translateX(${(r.pos / 100) * REACH}px)` }}>
        {r.sides.map((x, i) => (
          <g key={i} className={s.side} data-team={i} data-lost={(r.winner !== null && r.winner !== "draw" && r.winner !== i) || undefined}>
            {/* the last one still stands in the picture when the rope has gone all the way: 736 − 150 − 66 */}
            {x.members.slice(0, ON).map((m, k) => (
              <g key={m.id} transform={`translate(${W / 2 + (i ? 1 : -1) * (120 + k * 100)} ${Y + 94})`}>
                <g className={s.puller} style={{ "--lean": `${(i ? 1 : -1) * (10 + 16 * r.force[i]!)}deg` } as CSSProperties}>
                  <foreignObject x="-70" y="-190" width="140" height="196"><Avatar id={m.id} small className={s.fig} /></foreignObject>
                </g>
              </g>
            ))}
          </g>
        ))}
        <rect x={W / 2 - 960} y={Y + 9} width="1920" height="22" fill="url(#strand)" />
        <path className={s.flag} d={`M${W / 2 - 17} ${Y + 6} h34 v64 l-17 -15 l-17 15 z`} />
      </g>
    </svg>
  );
}
