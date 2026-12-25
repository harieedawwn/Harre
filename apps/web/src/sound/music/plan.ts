/**
 * Which countdown track plays for which question, and how it is cut. Pure, no audio here.
 * The user made the ten tracks (public/music, untouched originals). Measured 2026-12-25: they form four families by theme and key,
 * and all end with the same closing hit, so a track can be entered late and still close exactly when the time is up.
 */
export type Family = "A" | "B" | "C" | "D";
export interface Track {
  id: string;
  family: Family;
  /** second of the closing hit */
  hit: number;
  /** dB that bring it to -16 LUFS. Only turned down, never compressed or boosted: the files stay as the user made them */
  gain: number;
  /** a passage that is louder or softer than the rest of the same track: [until second, extra dB], glides over 1 s */
  ride?: readonly [number, number];
}
export const TRACKS: readonly Track[] = [
  { id: "10-1", family: "A", hit: 8.5, gain: -3.7 },
  { id: "15-1", family: "A", hit: 15.43, gain: -2.1 },
  { id: "25-1", family: "A", hit: 25.33, gain: -2.2, ride: [8.6, -2] },
  { id: "10-3", family: "B", hit: 9.7, gain: -1.8 },
  { id: "20-2", family: "B", hit: 19.9, gain: -1.6 },
  { id: "10-4", family: "C", hit: 9.1, gain: -0.9 },
  { id: "20-3", family: "C", hit: 19.5, gain: -1.9 },
  { id: "10-2", family: "D", hit: 9.43, gain: -0.9 },
  { id: "15-2", family: "D", hit: 15.4, gain: 0, ride: [6.8, 2] },
  { id: "20-1", family: "D", hit: 19.9, gain: -1.8 },
];
/** below this a track has no room to say anything */
export const MIN_SECS = 8;
/** a track may come in this late after the question opened: the first second belongs to the sound of the answers */
const LATE = 1.6;
const SNIP = 2.8;
/** seconds two pieces overlap */
export const CROSS = 0.5;

/** `at` = second of the question at which the piece starts, `from` = second of the track, `to` = where it is faded into the next (null = plays out, closing hit included) */
export interface Piece { track: Track; at: number; from: number; to: number | null }

const FAMILIES: readonly Family[] = ["A", "B", "C", "D"];
const mix = (seed: number, n: number) => {
  let x = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
  return (x ^ (x >>> 13)) >>> 0;
};

/**
 * The order is composed, not drawn: one theme is the home of the whole game and keeps coming back, the others answer it.
 * 0 = home, 1 and 2 = the two guests of this round of eight; the second guest changes from round to round. The last question comes home.
 */
const FORM = [0, 1, 0, 2, 0, 1, 2, 1] as const;
export function familyFor(seed: number, index: number, count: number): Family {
  const home = mix(seed, 0) % 4;
  const others = FAMILIES.filter((_, i) => i !== home);
  const turn = mix(seed, 1) % 3, round = Math.floor(index / FORM.length);
  const guests = [others[turn]!, others[(turn + 1 + (round % 2)) % 3]!];
  if (index === count - 1) return FAMILIES[home]!;
  // the question before the last leaves home, so that the last one is a return
  const before = FORM[(index + 7) % 8]!, f = index === count - 2 && FORM[index % 8] === 0 ? (before === 1 ? 2 : 1) : FORM[index % 8]!;
  return f === 0 ? FAMILIES[home]! : guests[f - 1]!;
}

/** The pieces for a question of `secs` seconds; the closing hit falls on the last instant. Empty = no music. */
export function piecesFor(family: Family, secs: number): Piece[] {
  if (secs < MIN_SECS) return [];
  const own = TRACKS.filter((t) => t.family === family).sort((a, b) => a.hit - b.hit);
  const long = own[own.length - 1]!;
  // the shortest that fills the time; a little short is fine, it comes in after the answers
  const last = own.find((t) => t.hit >= secs - LATE) ?? long;
  const start = secs - last.hit;
  if (start <= LATE) return [{ track: last, at: Math.max(0, start), from: Math.max(0, -start), to: null }];
  // longer than any track of the theme: earlier pieces lead into the last one, without their closing hit
  const out: Piece[] = [{ track: last, at: start, from: 0, to: null }];
  // a lead-in shorter than SNIP would be a stray sound: better to come in a little later
  for (let end = start + CROSS, i = 0; end > SNIP; i++) {
    const t = own[(own.length - 2 - (i % own.length) + own.length) % own.length]!, body = t.hit - 0.4;
    const from = Math.max(0, body - end), at = Math.max(0, end - body);
    out.unshift({ track: t, at, from, to: body });
    end = at > 0 ? at + CROSS : 0;
  }
  return out;
}
export const musicFor = (seed: number, index: number, count: number, secs: number): Piece[] => piecesFor(familyFor(seed, index, count), secs);
