/** A drink, and each of its parts, as flat pictures: the colours and outlines of the prototype, until the pictures of the real cup are there (P14). */
import { t } from "../../text/t";

const TEA = ["#c68a55", "#86b04a", "#a98ad0", "#5d3423"] as const;
const COVER = ["#ffdf7a", "#fff6e6", "#ffffff"] as const;

/** the topping on the floor of the cup */
const Top = ({ k }: { k: number }) => (
  <g>
    {k === 0 && [[17, 56], [25, 58], [33, 57], [41, 56], [21, 50], [29, 51], [37, 50]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill="#1b1210" />)}
    {k === 1 && [[18, 51], [30, 51]].map(([x, y], i) => <g key={i}><rect x={x} y={y} width="11" height="10" rx="2" fill="#ffc93c" /><rect x={x} y={y} width="11" height="3" rx="1.5" fill="#a4551b" /></g>)}
    {k === 2 && ["#ff6f97", "#7bd66a", "#ffa63d"].map((c, i) => <rect key={c} x={15 + i * 10} y={i % 2 ? 48 : 53} width="8" height="8" rx="1" fill={c} />)}
    {k === 3 && [[21, 54], [37, 54]].map(([x, y], i) => <g key={i}><path d={`M${x! - 7} ${y! - 5}q7 -5 14 0q-1 9 -7 12q-6 -3 -7 -12z`} fill="#e5343f" /><path d={`M${x! - 2} ${y! - 2}h4l-2 6z`} fill="#ffd9d6" /></g>)}
  </g>
);
const Cover = ({ k }: { k: number }) => (
  <g>
    {k < 2 && <path d="M8 20q21 -8 42 0l-1 7q-20 5 -40 0z" fill={COVER[k]} />}
    {k === 0 && <><path d="M20 15 42 4v12z" fill="#ffb81f" /><circle cx="36" cy="11" r="2" fill="#d98a06" /></>}
    {k === 1 && <><circle cx="29" cy="10" r="9" fill="#33211c" /><circle cx="29" cy="10" r="3" fill="#fff" /></>}
    {k === 2 && <path d="M8 26q-1 -7 7 -8q0 -7 8 -7q2 -7 7 -8q-1 5 4 8q7 0 7 7q9 1 9 8q-21 6 -42 0z" fill="#fff" />}
  </g>
);

/** `tea` alone is a cup that has only been poured; without it there is an empty cup */
export function Drink({ tea, top, cov, className, label }: { tea?: number | null; top?: number | null; cov?: number | null; className?: string; label?: string }) {
  const name = label ?? [tea, top == null ? null : top + 4, cov == null ? null : cov + 8].flatMap((i) => (i == null ? [] : [t(`tea.item.${i as 0}`)])).join(", ");
  return (
    <svg viewBox="0 0 58 68" className={className} role="img" aria-label={name}>
      <path d="M8 22h42l-5 42q-16 4 -32 0z" fill="oklch(1 0 0/.25)" />
      {tea != null && <path d="M9 26h40l-4.5 37q-15.500 3.500 -31 0z" fill={TEA[tea]} />}
      {top != null && <Top k={top} />}
      {cov != null && <Cover k={cov} />}
      <path d="M8 22h42l-5 42q-16 4 -32 0z" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.500" />
    </svg>
  );
}
/** one of the eleven things in the tanks */
export function Item({ i, className }: { i: number; className?: string }) {
  return (
    <svg viewBox={i < 4 ? "0 0 58 68" : i < 8 ? "10 42 38 24" : "4 0 50 32"} className={className} aria-hidden="true">
      {i < 4 ? <path d="M9 12h40l-4.500 51q-15.500 3.500 -31 0z" fill={TEA[i]} /> : i < 8 ? <Top k={i - 4} /> : <Cover k={i - 8} />}
    </svg>
  );
}
/** packed: nothing tells what is inside */
export const Bag = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 58 68" className={className} aria-hidden="true"><path d="M10 14h38l4 50h-46z" fill="#d9a870" /><path d="M10 14h38l1 9h-40z" fill="#c08e57" /><circle cx="29" cy="42" r="8" fill="#fff" /></svg>
);
