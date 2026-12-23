/** Flat drawing of the tug: rope, flag, win lines and up to five pullers a side. */
import { useSettle } from "../settle";
import type { RopeState } from "./state";
import s from "./tug.module.css";

const W = 1472, H = 380, Y = 190, REACH = 230;

function Puller({ x, dir }: { x: number; dir: -1 | 1 }) {
  // feet toward the middle, body leaning away from it
  return (
    <g transform={`translate(${x} ${Y}) scale(${dir} 1)`}>
      <g className={s.puller}>
        <path className={s.limb} d="M6 34 L-26 92 M10 34 L-2 96" />
        <path className={s.limb} d="M22 -18 L-22 2 M24 -10 L-2 2" />
        <rect className={s.body} x="-4" y="-32" width="42" height="74" rx="20" transform="rotate(14 16 4)" />
        <circle className={s.head} cx="34" cy="-56" r="25" />
        <circle className={s.eye} cx="22" cy="-58" r="3.4" /><circle className={s.eye} cx="35" cy="-58" r="3.4" />
      </g>
    </g>
  );
}

export function Rope({ r }: { r: RopeState }) {
  const pos = useSettle(r.from, r.to, r.key);
  return (
    <svg className={s.rope} viewBox={`0 0 ${W} ${H}`} data-testid="rope" data-pos={Math.round(r.to)} data-winner={r.winner ?? undefined} aria-hidden>
      <defs>
        <pattern id="strand" width="26" height="22" patternUnits="userSpaceOnUse" y={Y - 11}>
          <rect width="26" height="22" className={s.r1} /><path className={s.r2} d="M-4 24 L12 -2 M9 24 L25 -2 M22 24 L38 -2" />
        </pattern>
      </defs>
      <rect className={s.ground} x="0" y={Y + 94} width={W} height="14" rx="7" />
      <path className={s.mid} d={`M${W / 2} ${Y - 92} V${Y + 94}`} />
      {[0, 1].map((i) => <path key={i} className={s.goal} data-team={i} d={`M${W / 2 + (i ? REACH : -REACH)} ${Y - 92} V${Y + 94}`} />)}
      <g className={s.move} style={{ transform: `translateX(${(pos / 100) * REACH}px)` }}>
        <rect x={W / 2 - 960} y={Y - 11} width="1920" height="22" fill="url(#strand)" />
        <path className={s.flag} d={`M${W / 2 - 17} ${Y - 14} h34 v64 l-17 -15 l-17 15 z`} />
        {r.sides.map((x, i) => (
          <g key={i} className={s.side} data-team={i} data-lost={(r.winner !== null && r.winner !== "draw" && r.winner !== i) || undefined}>
            {Array.from({ length: Math.min(5, x.members.length) }, (_, k) => <Puller key={k} dir={i ? 1 : -1} x={W / 2 + (i ? 1 : -1) * (150 + k * 78)} />)}
          </g>
        ))}
      </g>
    </svg>
  );
}
