/**
 * Flat stand-in for a player's avatar until the 3D models arrive (P16 replaces the drawing, not the calls).
 * The look comes from the player id, so the phone and the projector show the same little person.
 */
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const SKIN = ["oklch(.88 .055 62)", "oklch(.83 .07 60)", "oklch(.77 .08 58)", "oklch(.68 .085 55)"];
const HAIR = ["oklch(.27 .03 45)", "oklch(.22 .02 275)", "oklch(.4 .07 50)", "oklch(.34 .06 30)"];
const EYE = "oklch(.25 .03 40)";
/** hair behind the head, hair in front */
const CUTS: [string, string][] = [
  ["", "M12 28C10 12 22 5 33 6c12 1 20 9 19 22-3-1-5-5-6-9-8 3-22 3-27 0-1 4-4 8-7 9z"],
  ["M12 26c0-14 9-21 20-21s20 7 20 21v20c0 4-6 5-8 2H20c-2 3-8 2-8-2z", "M13 25C13 12 22 6 32 6s19 6 19 19c-6-1-13-5-16-11-4 6-14 11-22 11z"],
  ["M6 22a7 7 0 1 1 12-6M58 22a7 7 0 1 0-12-6", "M12 27C11 13 21 6 32 6s21 7 20 21c-4-6-6-8-9-11-6 5-21 6-24 2-3 2-5 5-7 9z"],
  ["", "M12 24c-2-5 1-9 4-9 0-5 6-8 9-6 3-4 10-4 12 0 5-2 9 2 9 6 5 1 7 6 5 10-3-1-5-3-6-5-6 2-21 2-26-1-2 2-4 4-7 5z"],
  ["M47 14c9-1 12 9 8 19-2 5-7 5-7 1 2-6 0-12-4-16z", "M12 28C10 13 20 6 32 6s22 7 20 22c-3-4-4-8-5-11-9 1-18-1-23-4-3 6-7 10-12 15z"],
  ["", "M13 21C15 11 23 7 32 7s17 4 19 14c-6-3-12-4-19-4s-13 1-19 4z"],
];
export type Pose = "stand" | "cheer" | "head";

export function Figure({ id, size, pose = "stand", color, className }: { id: string; size?: number | string; pose?: Pose; color?: string; className?: string }) {
  const h = hash(id);
  const skin = SKIN[h % 4]!, hair = HAIR[(h >>> 3) % 4]!, cut = CUTS[(h >>> 6) % CUTS.length]!;
  const cloth = color ?? `var(--t${((h >>> 10) % 4) + 1})`;
  const head = (
    <>
      {cut[0] && <path d={cut[0]} fill={hair} />}
      <circle cx="13" cy="30" r="4" fill={skin} /><circle cx="51" cy="30" r="4" fill={skin} />
      <rect x="13" y="9" width="38" height="38" rx="18" fill={skin} />
      <path d={cut[1]} fill={hair} />
      <ellipse cx="25" cy="31" rx="2.6" ry="3.8" fill={EYE} /><ellipse cx="39" cy="31" rx="2.6" ry="3.8" fill={EYE} />
      <circle cx="26" cy="29.5" r="1" fill="white" /><circle cx="40" cy="29.5" r="1" fill="white" />
      {pose === "cheer" ? <path d="M27.5 37.5h9a4.5 4.5 0 0 1-9 0z" fill={EYE} /> : <path d="M28.5 38q3.5 3 7 0" stroke={EYE} strokeWidth="1.8" strokeLinecap="round" fill="none" />}
      <ellipse cx="19" cy="37" rx="3" ry="1.9" fill="oklch(.7 .15 25)" opacity=".4" /><ellipse cx="45" cy="37" rx="3" ry="1.9" fill="oklch(.7 .15 25)" opacity=".4" />
    </>
  );
  if (pose === "head") return <svg className={className} viewBox="4 3 56 47" width={size} height={size} aria-hidden="true">{head}</svg>;
  const arms = pose === "cheer" ? "M20 57 8 42M44 57 56 42" : "M20 57 13 70M44 57 51 70";
  const hands = pose === "cheer" ? [7, 41, 57, 41] : [12.5, 71, 51.5, 71];
  return (
    <svg className={className} viewBox="0 0 64 96" width={size} aria-hidden="true">
      <path d="M26 80v10M38 80v10" stroke={skin} strokeWidth="7" />
      <path d="M19 95a5.5 5.5 0 0 1 11 0zM34 95a5.5 5.5 0 0 1 11 0z" fill={hair} />
      <path d={arms} stroke={cloth} strokeWidth="8" strokeLinecap="round" />
      <circle cx={hands[0]} cy={hands[1]} r="4.2" fill={skin} /><circle cx={hands[2]} cy={hands[3]} r="4.2" fill={skin} />
      <path d="M18 58c0-8 6-13 14-13s14 5 14 13l2 25c0 2-1 3-3 3H19c-2 0-3-1-3-3z" fill={cloth} />
      <path d="M16.4 78h31.2l.4 5c0 2-1 3-3 3H19c-2 0-3-1-3-3z" fill="black" opacity=".12" />
      {head}
    </svg>
  );
}
