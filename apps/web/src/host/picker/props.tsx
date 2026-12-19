/**
 * Placeholder set pieces for hiding spots (until real art): flat shapes in the spot colour,
 * tint fill + solid outline, like the idle answer tiles. viewBox 200×170, ground at y 165.
 */
const P: React.ReactNode[] = [
  // 0 curtain
  <g key="0"><rect x="30" y="8" width="140" height="14" rx="7" /><path d="M40 22h120v143H40z" /><path d="M70 26v135M100 26v135M130 26v135" fill="none" /></g>,
  // 1 crate
  <g key="1"><rect x="35" y="55" width="130" height="110" rx="8" /><path d="M35 55l130 110M165 55L35 165" fill="none" /></g>,
  // 2 plant
  <g key="2"><ellipse cx="80" cy="60" rx="34" ry="48" /><ellipse cx="125" cy="70" rx="30" ry="42" /><ellipse cx="102" cy="40" rx="26" ry="36" /><path d="M65 115h70l-10 50H75z" /></g>,
  // 3 cabinet
  <g key="3"><rect x="45" y="10" width="110" height="155" rx="8" /><path d="M100 14v147" fill="none" /><circle cx="90" cy="90" r="5" /><circle cx="110" cy="90" r="5" /></g>,
  // 4 folding screen
  <g key="4"><path d="M25 30l50 -10v145l-50 -8z" /><path d="M75 20l50 10v135l-50 0z" /><path d="M125 30l50 -10v137l-50 8z" /></g>,
  // 5 armchair
  <g key="5"><rect x="45" y="30" width="110" height="90" rx="26" /><rect x="25" y="80" width="40" height="70" rx="16" /><rect x="135" y="80" width="40" height="70" rx="16" /><rect x="55" y="105" width="90" height="45" rx="10" /></g>,
  // 6 barrel
  <g key="6"><rect x="50" y="25" width="100" height="140" rx="30" /><path d="M52 65h96M52 125h96" fill="none" /></g>,
  // 7 door
  <g key="7"><path d="M50 165V60a50 50 0 0 1 100 0v105z" /><circle cx="130" cy="110" r="6" /></g>,
  // 8 chest
  <g key="8"><path d="M30 95a70 45 0 0 1 140 0z" /><rect x="30" y="95" width="140" height="70" rx="8" /><rect x="90" y="88" width="20" height="26" rx="4" /></g>,
  // 9 bush
  <g key="9"><circle cx="60" cy="110" r="48" /><circle cx="140" cy="110" r="48" /><circle cx="100" cy="72" r="52" /><path d="M20 165h160" fill="none" /></g>,
  // 10 table with cloth
  <g key="10"><path d="M20 70h160l-12 95H32z" /><path d="M20 70h160" fill="none" /><path d="M60 70l-8 95M140 70l8 95" fill="none" /></g>,
  // 11 stacked boxes
  <g key="11"><rect x="25" y="95" width="80" height="70" rx="6" /><rect x="100" y="80" width="75" height="85" rx="6" /><rect x="55" y="25" width="80" height="70" rx="6" /></g>,
];

export function Prop({ k }: { k: number }) {
  return (
    <svg viewBox="0 0 200 170" width="200" height="170" aria-hidden="true">
      {P[k % P.length]}
    </svg>
  );
}
