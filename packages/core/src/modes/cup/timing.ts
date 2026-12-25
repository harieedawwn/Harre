/** The rhythm of a duel (docs/spec/modes.md "cup"). No imports: phone code may load this file. */
/** a pair walks into the light, name, a look at each other */
export const ENTER_MS = 3200;
export const TURN_MS = 2000;
export const TIE_MS = 1800;
export const RESULT_MS = 1400;
/** after a duel the tree shows who is out and who goes on; slower from the semi-finals on */
export const ADVANCE_MS = 4000;
export const ADVANCE_LATE_MS = 5400;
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
  const base = Math.min(6000, Math.max(1500, 1200 + 55 * readable(prompt)));
  return Math.round((base + (picture ? 1500 : 0)) * PACE[pace]);
}
/** from the moment the answers stand to the start of the ring */
export const ringMs = (answers: readonly string[]): number => Math.min(3000, 500 + 30 * Math.max(0, answers.reduce((n, a) => n + readable(a), 0) - 40));
