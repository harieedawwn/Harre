/** Flat drawing of the tug: rope, flag, win lines and up to five pullers a side. */
import type { CSSProperties } from "react";
import { Avatar } from "../../ui/Avatar";
import { useSettle } from "../settle";
import type { RopeState } from "./state";
import s from "./tug.module.css";

const W = 1472, H = 380, Y = 190, REACH = 230;

/** leaning away from the middle, feet on the ground */
function Puller({ x, dir, id }: { x: number; dir: -1 | 1; id: string }) {
  return (
    <g transform={`translate(${x} ${Y + 94})`}>
      <g className={s.puller} style={{ "--lean": `${dir * 14}deg` } as CSSProperties}>
        <foreignObject x="-70" y="-190" width="140" height="196"><Avatar id={id} small className={s.fig} /></foreignObject>
      </g>
    </g>
  );
}

export function Rope({ r }: { r: RopeState }) {
  const pos = useSettle(r.from, r.to, r.key);
  return (
    <svg className={s.rope} viewBox={`0 0 ${W} ${H}`} data-testid="rope" data-pos={Math.round(r.to)} data-winner={r.winner ?? undefined} aria-hidden>
      <defs>
        <pattern id="strand" width="26" height="22" patternUnits="userSpaceOnUse" y={Y + 9}>
          <rect width="26" height="22" className={s.r1} /><path className={s.r2} d="M-4 24 L12 -2 M9 24 L25 -2 M22 24 L38 -2" />
        </pattern>
      </defs>
      <rect className={s.ground} x="0" y={Y + 94} width={W} height="14" rx="7" />
      <path className={s.mid} d={`M${W / 2} ${Y - 92} V${Y + 94}`} />
      {[0, 1].map((i) => <path key={i} className={s.goal} data-team={i} d={`M${W / 2 + (i ? REACH : -REACH)} ${Y - 92} V${Y + 94}`} />)}
      <g className={s.move} style={{ transform: `translateX(${(pos / 100) * REACH}px)` }}>
        {r.sides.map((x, i) => (
          <g key={i} className={s.side} data-team={i} data-lost={(r.winner !== null && r.winner !== "draw" && r.winner !== i) || undefined}>
            {x.members.slice(0, 5).map((m, k) => <Puller key={m.id} id={m.id} dir={i ? 1 : -1} x={W / 2 + (i ? 1 : -1) * (150 + k * 94)} />)}
          </g>
        ))}
        <rect x={W / 2 - 960} y={Y + 9} width="1920" height="22" fill="url(#strand)" />
        <path className={s.flag} d={`M${W / 2 - 17} ${Y + 6} h34 v64 l-17 -15 l-17 15 z`} />
      </g>
    </svg>
  );
}
