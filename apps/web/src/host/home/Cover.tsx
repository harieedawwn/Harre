/**
 * Pictures of the toy town, drawn flat from tokens. `<Cover id>` is a mode or quiz cover, `<Backdrop>` the ground
 * behind the lobby and podium. P16 replaces the drawings with avatar cut-outs on the one-hue ground (docs/DESIGN.md).
 */
import type { CSSProperties, ReactNode } from "react";
import { Figure } from "../../ui/Figure";

const c = (i: number) => `var(--t${(((i % 4) + 4) % 4) + 1})`;
const hash = (s: string) => { let h = 7; for (const x of s) h = Math.imul(h ^ x.codePointAt(0)!, 16777619); return h >>> 0; };

const House = ({ x, w, h, i, y = 142 }: { x: number; w: number; h: number; i: number; y?: number }) => {
  const kind = i % 3, top = y - h;
  const cols = Math.max(1, Math.floor((w - 10) / 16)), rows = Math.max(1, Math.floor((h - 28) / 19));
  const gx = (w - cols * 9 - (cols - 1) * 7) / 2;
  return (
    <g>
      <rect x={x} y={top} width={w} height={h} fill={i % 2 ? "var(--wall)" : c(i)} />
      {kind === 0 && <path d={`M${x - 5} ${top + 1}h${w + 10}l-${w * 0.24} -${w * 0.42}h-${w * 0.52 + 10}z`} fill={c(i + 1)} />}
      {kind === 1 && <path d={`M${x - 5} ${top + 1}L${x + w / 2} ${top - w * 0.48} ${x + w + 5} ${top + 1}z`} fill={c(i)} />}
      {kind === 2 && <rect x={x - 3} y={top - 6} width={w + 6} height="9" rx="2.5" fill={c(i + 2)} />}
      {Array.from({ length: rows * cols }, (_, k) => (
        <rect key={k} x={x + gx + (k % cols) * 16} y={top + 9 + Math.floor(k / cols) * 19} width="9" height="11" rx="1.5" fill="var(--pane)" />
      ))}
      <path d={`M${x + w / 2 - 6} ${y}v-11a6 6 0 0 1 12 0v11z`} fill="var(--wood)" />
    </g>
  );
};
const Tree = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g>
    <rect x={x - r * 0.13} y={y - r * 1.1} width={r * 0.26} height={r * 1.1} fill="var(--wood)" />
    <circle cx={x} cy={y - r * 1.75} r={r} fill="var(--leaf)" />
    <path d={`M${x - r} ${y - r * 1.75}a${r} ${r} 0 0 0 ${r * 2} 0 ${r * 1.2} ${r * 0.7} 0 0 1 -${r * 2} 0z`} fill="black" opacity=".1" />
  </g>
);
const Cloud = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <path transform={`translate(${x} ${y}) scale(${k})`} d="M8 20a8 8 0 0 1 1-16 11 11 0 0 1 20-1 9 9 0 0 1 14 6 6 6 0 0 1-1 11z" fill="var(--cloud)" />
);
const Fig = ({ id, x, y, h, pose, color }: { id: string; x: number; y: number; h: number; pose?: "stand" | "cheer"; color?: string }) => (
  <svg x={x - h / 3} y={y - h} width={(h * 2) / 3} height={h} viewBox="0 0 64 96" overflow="visible"><Figure id={id} pose={pose} color={color} size={64} /></svg>
);
const Ground = ({ y = 134 }: { y?: number }) => (
  <>
    <path d={`M0 ${y}q80 -14 170 -4t150 -4v90H0z`} fill="var(--grass)" />
    <path d={`M0 ${y + 24}q110 -12 200 0t120 -4v70H0z`} fill="var(--grass-2)" />
  </>
);

/** Hide-and-seek, tug and the rest: one clear action per picture, readable at 160px wide. */
const SCENES: Record<string, () => ReactNode> = {
  classic: () => (
    <>
      <Cloud x={24} y={20} /><Cloud x={250} y={34} k={0.8} /><Ground y={140} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={64 + (i % 2) * 100} y={26 + (i >> 1) * 52} width="92" height="44" rx="9" fill={`var(--c${i + 1})`} />
          <rect x={64 + (i % 2) * 100} y={63 + (i >> 1) * 52} width="92" height="7" rx="3.5" fill="black" opacity=".16" />
          <text x={110 + (i % 2) * 100} y={56 + (i >> 1) * 52} textAnchor="middle" fontFamily="Unbounded" fontWeight="800" fontSize="22" fill={i === 2 ? "var(--on3)" : i === 3 ? "var(--on4)" : "white"}>{"ABCD"[i]}</text>
        </g>
      ))}
      <Fig id="b2" x={34} y={172} h={74} pose="cheer" color={c(1)} /><Fig id="k9" x={286} y={172} h={74} color={c(0)} />
    </>
  ),
  team: () => (
    <>
      <Cloud x={140} y={16} /><Ground y={118} />
      <path d="M36 110V36M284 110V36" stroke="var(--wood)" strokeWidth="5" strokeLinecap="round" />
      <path d="M38 38q24 -10 46 2t38 0v34q-20 10 -40 0t-44 0z" fill="var(--c1)" /><path d="M282 38q-24 -10 -46 2t-38 0v34q20 10 40 0t44 0z" fill="var(--c2)" />
      <Fig id="a1" x={48} y={160} h={78} color={c(0)} /><Fig id="q7" x={90} y={170} h={82} pose="cheer" color={c(0)} /><Fig id="z3" x={132} y={160} h={76} color={c(0)} />
      <Fig id="m5" x={192} y={160} h={76} color={c(1)} /><Fig id="u8" x={232} y={170} h={82} pose="cheer" color={c(1)} /><Fig id="x2" x={274} y={160} h={78} color={c(1)} />
    </>
  ),
  tug: () => (
    <>
      <Cloud x={130} y={22} /><Ground y={122} />
      <path d="M160 178V140" stroke="var(--cloud)" strokeWidth="5" strokeDasharray="7 5" />
      <g transform="rotate(-11 60 160)"><Fig id="a1" x={48} y={164} h={86} color={c(0)} /><Fig id="q7" x={96} y={168} h={86} color={c(0)} /></g>
      <g transform="rotate(11 260 160)"><Fig id="m5" x={272} y={164} h={86} color={c(1)} /><Fig id="u8" x={224} y={168} h={86} color={c(1)} /></g>
      <path d="M14 142q146 -14 292 0" stroke="var(--wood)" strokeWidth="7" fill="none" strokeLinecap="round" /><path d="M154 134h14v26l-7 -7 -7 7z" fill="var(--c3)" />
    </>
  ),
  race: () => (
    <>
      <Cloud x={40} y={18} /><rect y="86" width="320" height="94" fill="var(--grass)" />
      <path d="M0 98h320v74H0z" fill="var(--t1)" /><path d="M0 122h320M0 147h320" stroke="var(--wall)" strokeWidth="2.5" />
      {Array.from({ length: 18 }, (_, k) => <rect key={k} x={262 + (k % 2) * 8} y={98 + (k >> 1) * 8.22} width="8" height="8.22" fill={(k + (k >> 1)) % 2 ? "var(--wall)" : "oklch(.28 .03 275)"} />)}
      <Fig id="u8" x={196} y={120} h={72} pose="cheer" color={c(2)} /><Fig id="q7" x={120} y={144} h={74} color={c(1)} /><Fig id="m5" x={58} y={169} h={76} color={c(3)} />
    </>
  ),
  cup: () => (
    <>
      <Ground y={138} />
      <path d="M20 40h36v32h30M20 104h36V72M300 40h-36v32h-30M300 104h-36V72" fill="none" stroke="var(--ink-2)" strokeWidth="4" strokeLinejoin="round" />
      {[40, 104].flatMap((y) => [20, 300].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="11" fill={c(y + x)} />))}
      <path d="M126 34h68v24c0 24 -14 38 -34 38s-34 -14 -34 -38z" fill="var(--c3)" /><path d="M126 42h-14c-2 20 6 30 20 32M194 42h14c2 20 -6 30 -20 32" fill="none" stroke="var(--c3)" strokeWidth="7" />
      <path d="M153 94h14v18h-14z" fill="var(--c3)" /><rect x="134" y="110" width="52" height="34" rx="5" fill="var(--wood)" /><path d="M136 40c0 22 6 36 16 42" fill="none" stroke="white" strokeWidth="5" strokeLinecap="round" opacity=".45" />
      <Fig id="b2" x={92} y={172} h={66} pose="cheer" color={c(1)} /><Fig id="k9" x={228} y={172} h={66} pose="cheer" color={c(0)} />
    </>
  ),
  picker: () => (
    <>
      <Cloud x={210} y={18} /><Ground y={120} />
      <House x={18} w={46} h={56} i={1} y={126} /><Tree x={284} y={136} r={26} />
      <Fig id="q7" x={136} y={150} h={66} color={c(2)} /><Fig id="a1" x={244} y={146} h={56} color={c(0)} />
      <path d="M96 164c-4 -22 14 -30 24 -24 6 -14 28 -12 32 2 14 -4 26 8 22 22z" fill="var(--leaf)" /><rect x="222" y="122" width="44" height="42" rx="4" fill="var(--wood)" /><path d="M222 136h44M222 150h44" stroke="black" strokeWidth="3" opacity=".16" />
      <Fig id="k9" x={56} y={176} h={86} color={c(1)} /><circle cx="84" cy="138" r="13" fill="var(--pane)" opacity=".8" /><circle cx="84" cy="138" r="13" fill="none" stroke="var(--wood)" strokeWidth="5" />
    </>
  ),
  poll: () => (
    <>
      <Ground y={146} />
      {[62, 104, 40, 78].map((h, i) => <g key={i}><rect x={62 + i * 52} y={152 - h} width="40" height={h} rx="7" fill={`var(--c${i + 1})`} /><rect x={62 + i * 52} y={145} width="40" height="7" rx="3" fill="black" opacity=".16" /></g>)}
      <Fig id="m5" x={134} y={50} h={46} pose="cheer" color={c(0)} /><Fig id="z3" x={30} y={172} h={62} color={c(2)} /><Fig id="u8" x={290} y={172} h={62} color={c(1)} />
    </>
  ),
  wall: () => (
    <>
      <Ground y={146} />
      <rect x="40" y="18" width="240" height="118" rx="8" fill="var(--wood)" /><rect x="48" y="26" width="224" height="102" rx="4" fill="var(--wall)" /><path d="M70 136v26M250 136v26" stroke="var(--wood)" strokeWidth="8" />
      {[[60, 36, -4], [116, 40, 3], [172, 34, -2], [222, 42, 5], [70, 82, 3], [130, 86, -3], [190, 80, 2]].map(([x, y, r], i) => (
        <g key={i} transform={`rotate(${r} ${x! + 20} ${y! + 17})`}><rect x={x} y={y} width="42" height="34" rx="4" fill={c(i)} /><path d={`M${x! + 8} ${y! + 13}h26M${x! + 8} ${y! + 22}h${14 + (i % 3) * 5}`} stroke="white" strokeWidth="3" strokeLinecap="round" opacity=".85" /></g>
      ))}
      <Fig id="b2" x={290} y={174} h={72} color={c(1)} />
    </>
  ),
  split: () => (
    <>
      <rect width="320" height="180" fill="var(--grass)" /><path d="M0 0h320v46q-150 22 -320 0z" fill="var(--sky)" />
      {[[62, 0], [160, 1], [258, 3]].map(([x, k]) => <ellipse key={x} cx={x} cy="138" rx="46" ry="26" fill={c(k!)} />)}
      {[["a1", 44, 0], ["q7", 82, 0], ["m5", 142, 1], ["u8", 180, 1], ["x2", 240, 3], ["b2", 278, 3]].map(([id, x, k]) => <Fig key={id} id={String(id)} x={Number(x)} y={150} h={72} color={`color-mix(in oklch,${c(Number(k))} 72%,var(--ink))`} />)}
    </>
  ),
};

/** A quiz without its own picture gets a street of its own, always the same one for the same id. */
const street = (id: string) => {
  const h = hash(id), out: ReactNode[] = [];
  let x = -6 + (h % 14), k = h >>> 4;
  for (let i = 0; x < 316; i++) {
    const w = 34 + (k % 4) * 9, ht = 40 + ((k >>> 2) % 5) * 13;
    if (i % 3 === 2) { out.push(<Tree key={i} x={x + 14} y={146} r={15 + (k % 3) * 3} />); x += 32; }
    else { out.push(<House key={i} x={x} w={w} h={ht} i={(k % 6) + i} y={146} />); x += w + 12; }
    k = (Math.imul(k + 11, 1103515245) >>> 7) + i;
  }
  return <><Cloud x={30 + (h % 90)} y={14} /><Cloud x={190 + (h % 70)} y={26} k={0.8} />{out}<path d="M0 142q160 -8 320 0v40H0z" fill="var(--grass)" /><path d="M0 158q160 -7 320 0v10q-160 -7 -320 0z" fill="var(--path)" /></>;
};

/** `id`: a mode id (`classic`, `poll`…) or `quiz:<id>`. Fills its box, 16:9 picture cropped as needed. */
export function Cover({ id, className, style }: { id: string; className?: string; style?: CSSProperties }) {
  const scene = SCENES[id];
  return (
    <svg className={className} style={{ display: "block", width: "100%", height: "100%", background: "var(--sky)", ...style }} viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" data-cover={id}>
      {scene ? scene() : street(id)}
    </svg>
  );
}

/** Ground of the lobby and podium: a row of houses on the horizon, lawn in front. Sits behind everything. */
export function Backdrop({ horizon = 0.44 }: { horizon?: number }) {
  const row: ReactNode[] = [];
  [[6, 58, 74, 1], [76, 44, 52, 3], [132, 62, 92, 4], [246, 50, 60, 8], [306, 56, 84, 7], [420, 60, 70, 6], [492, 44, 96, 5], [548, 58, 56, 9], [660, 50, 80, 10], [722, 64, 62, 4], [838, 46, 90, 1], [896, 58, 58, 6]].forEach(([x, w, h, i]) => row.push(<House key={x} x={x!} w={w!} h={h!} i={i!} y={200} />));
  return (
    <div aria-hidden="true" data-backdrop style={{ position: "absolute", inset: 0, overflow: "hidden", background: "var(--sky)" }}>
      <svg style={{ position: "absolute", left: 0, right: 0, width: "100%", bottom: `${(1 - horizon) * 100}%`, height: 330, marginBottom: -30 }} viewBox="0 0 960 200" preserveAspectRatio="xMidYMax slice">
        <Cloud x={90} y={40} k={1.3} /><Cloud x={560} y={24} k={1.6} /><Cloud x={820} y={58} />
        {row}
        {[222, 390, 634, 812].map((x) => <Tree key={x} x={x} y={200} r={19} />)}
      </svg>
      <svg style={{ position: "absolute", left: 0, width: "100%", bottom: 0, height: `${(1 - horizon) * 100}%` }} viewBox="0 0 960 300" preserveAspectRatio="none">
        <path d="M0 14q240 -22 480 -6t480 -2V300H0z" fill="var(--grass)" /><path d="M0 170q260 -40 500 -10t460 -10V300H0z" fill="var(--grass-2)" />
      </svg>
    </div>
  );
}
