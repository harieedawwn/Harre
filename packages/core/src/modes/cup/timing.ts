/** The rhythm of a duel (docs/spec/modes.md "cup"). No imports: phone code may load this file. */
/** a pair walks into the light, name, a look at each other */
export const ENTER_MS = 3200;
export const TURN_MS = 2000;
export const TIE_MS = 1800;
export const RESULT_MS = 1400;
/** a deciding question: both times are read aloud; nobody was right: nothing to read */
export const TIE_RESULT_MS = 4500;
export const TIE_MISS_MS = 2400;
/** nearer than this two right answers are equally fast */
export const TIE_GAP_MS = 100;
/** after a duel the tree strikes the loser out, stands still for HUSH_MS, then the winner goes on; slower from the semi-finals on */
export const HUSH_MS = 1500;
export const ADVANCE_MS = 5500;
export const ADVANCE_LATE_MS = 6900;
/** the first picture of the tree: the portraits fly to their places */
export const DRAW_MS = 3000;
/** the tree stands still: the next pair */
export const BRACKET_MS = 5000;
/** a fighter whose phone is away gets this long */
export const ABSENT_MS = 20_000;
/** the answers appear one after another within this time, then they stand */
export const ANSWERS_MS = 400;
/** two important things are never closer than this */
export const GAP_MS = 300;
/** deciding questions at most */
export const TIES = 3;

const PACE = { fast: 0.75, mid: 1, slow: 1.35 } as const;
/** what the eye reads: a formula's commands and braces are not letters */
export const readable = (text: string): number => [...text.normalize("NFC").replace(/\\[a-zA-Z]+/g, "x").replace(/[${}^_\\]/g, "").replace(/\s+/g, " ").trim()].length;

/** from the question to the first answer */
export function readMs(prompt: string, picture: boolean, pace: keyof typeof PACE): number {
  const base = Math.min(4400, Math.max(1100, 850 + 40 * readable(prompt)));
  return Math.round((base + (picture ? 1100 : 0)) * PACE[pace]);
}
/** Quick answers are worth more. Seconds on the ring: up to the first +3, up to the second +2, after that +1. */
const QUICK: Record<number, readonly [number, number]> = { 3: [1, 2], 5: [2, 3], 8: [3, 5], 10: [4, 7] };
/** the two moments at which it gets less, ms on the ring */
export const quickMs = (answer: number): readonly [number, number] => { const q = QUICK[answer] ?? [answer * 0.4, answer * 0.65]; return [q[0] * 1000, q[1] * 1000]; };
/** @param ms since the ring began to run (negative = before)  @param answer seconds of the ring */
export function speedPoints(ms: number, answer: number): 1 | 2 | 3 {
  const [three, two] = QUICK[answer] ?? [answer * 0.4, answer * 0.65];
  return ms <= three * 1000 ? 3 : ms <= two * 1000 ? 2 : 1;
}
/** from the moment the answers stand to the start of the ring */
export const ringMs = (answers: readonly string[]): number => Math.min(3000, 500 + 30 * Math.max(0, answers.reduce((n, a) => n + readable(a), 0) - 40));
/** times as they are read aloud, in hundredths: what is shown is what decides */
export const hundredths = (ms: number): number => Math.round(ms / 10);
/** who wins a deciding question; null = another one. @param ms answering time of who was right, null = wrong or too late */
export function tieWinner(ms: readonly [number | null, number | null]): 0 | 1 | null {
  const [a, b] = ms;
  if (a === null || b === null) return a === b ? null : a === null ? 1 : 0;
  const d = hundredths(a) - hundredths(b);
  return Math.abs(d) * 10 < TIE_GAP_MS ? null : d < 0 ? 0 : 1;
}
