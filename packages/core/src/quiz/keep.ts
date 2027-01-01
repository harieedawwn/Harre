/** A question can be kept for a late round of the duels (docs/spec/quiz-format.md "keep"). Every other mode ignores the mark. */
export const KEEPS = ["quarter", "semi", "final", "tie"] as const;
export type Keep = (typeof KEEPS)[number];

const WORDS: Record<string, Keep> = {
  quarter: "quarter", quarterfinal: "quarter", tuket: "quarter",
  semi: "semi", semifinal: "semi", banket: "semi",
  final: "final", chungket: "final",
  tie: "tie", tiebreak: "tie", tiebreaker: "tie", hoa: "tie", cauphu: "tie", cauphukhihoa: "tie",
};
/** what a file says; anything unknown is no mark, never an error */
export const toKeep = (x: unknown): Keep | undefined =>
  typeof x === "string" ? WORDS[x.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase()] : undefined;
