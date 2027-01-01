/**
 * Which countdown track plays for which question. Pure, no audio here.
 * The user made the tracks (public/music, untouched originals), one length each, all ending in the same gong. His rule: a question gets one
 * whole track made for its length, nothing is joined, looped or cut. The gong falls on zero and is the "time is up" sound; so a track starts
 * up to 0.7 s before or 1.5 s after the answers open. No track for a length = that length is not on offer (`TIMES` in core/quiz/times.ts).
 */
/** lengths with a track, for loading ahead. The same list as `TIMES` in core (a test compares them) */
export const TIMES: readonly number[] = [20, 10, 30, 15, 25];
export type Family = "A" | "B" | "C" | "D" | "E";
export interface Track {
  id: string;
  /** seconds of the question it is made for */
  secs: number;
  /** tracks of one theme and key */
  family: Family;
  /** second of the gong */
  hit: number;
  /** dB that bring it to -16 LUFS. Gain only, never compressed: the files stay as the user made them */
  gain: number;
  /** a passage that is louder or softer than the rest of the same track: [until second, extra dB], glides over 1 s */
  ride?: readonly [number, number];
}
export const TRACKS: readonly Track[] = [
  { id: "10-1", secs: 10, family: "A", hit: 8.5, gain: -3.7 },
  { id: "10-2", secs: 10, family: "D", hit: 9.43, gain: -0.9 },
  { id: "10-3", secs: 10, family: "B", hit: 9.7, gain: -1.8 },
  { id: "10-4", secs: 10, family: "C", hit: 9.1, gain: -0.9 },
  { id: "10-5", secs: 10, family: "E", hit: 10.27, gain: 0.8 },
  { id: "15-1", secs: 15, family: "A", hit: 15.43, gain: -2.1 },
  { id: "15-2", secs: 15, family: "D", hit: 15.4, gain: 0, ride: [6.8, 2] },
  { id: "20-1", secs: 20, family: "D", hit: 19.9, gain: -1.8 },
  { id: "20-2", secs: 20, family: "B", hit: 19.9, gain: -1.6 },
  { id: "20-3", secs: 20, family: "C", hit: 19.5, gain: -1.9 },
  { id: "20-4", secs: 20, family: "E", hit: 20.67, gain: 0.6 },
  { id: "25-1", secs: 25, family: "A", hit: 25.33, gain: -1.7, ride: [8.6, -2] },
  { id: "25-2", secs: 25, family: "A", hit: 24.23, gain: -0.2, ride: [11.5, -2] },
  { id: "30-1", secs: 30, family: "E", hit: 29.47, gain: -2, ride: [20, 2] },
];
/** Music under a whole match. `secs` = where the track starts to die away by itself; -16 LUFS like the others */
export const BEDS = {
  tug: { id: "rope", gain: -1.6, secs: 174 },
  race: { id: "race", gain: -1.5, secs: 173 },
  /** one minute that builds up to a last beat; its end is the end of the duel's clock, so a shorter clock hears the last part and a longer one hears it again */
  cup: { id: "duel", gain: -1.5, secs: 60 },
  /** the gong at 122.2 s is the end of a match (core/modes/tea/rules.ts) */
  tea: { id: "tea", gain: -0.8, secs: 125 },
} as const;

const FAMILIES: readonly Family[] = ["A", "B", "C", "D", "E"];
const mix = (seed: number, n: number) => {
  let x = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
  return (x ^ (x >>> 13)) >>> 0;
};

/**
 * The order is composed, not drawn: one theme is the home of the game and keeps coming back, the others answer it. Counted from the last
 * question backwards, so that the game always ends at home (0). By the number of tracks a length has; neighbours always differ.
 */
const FORMS: Record<number, readonly number[]> = { 1: [0], 2: [0, 1], 3: [0, 1, 0, 2], 4: [0, 1, 2, 0, 3, 1, 0, 2, 3], 5: [0, 1, 2, 0, 3, 4, 0, 1, 3, 0, 2, 4] };

/** The track of question `index` of `count`, or null when this length has none. */
export function trackFor(seed: number, index: number, count: number, secs: number): Track | null {
  // the same line-up of themes for the whole game, home first
  const rank = new Map(FAMILIES.map((f, i) => [f, mix(seed, i)] as const));
  const all = TRACKS.filter((t) => t.secs === secs).sort((a, b) => rank.get(a.family)! - rank.get(b.family)! || mix(seed, a.hit * 100) - mix(seed, b.hit * 100));
  const form = FORMS[Math.min(5, all.length)];
  return form ? all[form[Math.max(0, count - 1 - index) % form.length]!]! : null;
}
