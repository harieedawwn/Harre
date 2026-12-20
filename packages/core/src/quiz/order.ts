/** `order` questions: the projector shows the items shuffled under letters; the correct answer is the letter sequence. */
import { CHOICE_IDS, type OrderQuestion, type Quiz } from "./schema.js";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Deterministic shuffle of 0..n-1 from a seed string; never the identity (so the board is never already solved). */
export function shuffleFor(n: number, seed: string): number[] {
  let x = hash(seed) || 1;
  const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  if (a.every((v, i) => v === i)) a.push(a.shift()!);
  return a;
}

/** display position → item index */
export function orderShown(q: OrderQuestion): number[] {
  return q.shown && q.shown.length === q.items.length ? q.shown : shuffleFor(q.items.length, q.qid);
}

/** Letter ids ("a".."f") in the correct order: the letter whose displayed item is item 0, then item 1, … */
export function orderCorrect(q: OrderQuestion): string[] {
  const shown = orderShown(q);
  return q.items.map((_, k) => CHOICE_IDS[shown.indexOf(k)]!);
}

/** Copy of the quiz with a fresh shuffle per `order` question (call once per room). */
export function seedQuiz(quiz: Quiz, seed: string): Quiz {
  return {
    ...quiz,
    questions: quiz.questions.map((q) => (q.type === "order" ? { ...q, shown: shuffleFor(q.items.length, `${seed}:${q.qid}`) } : q)),
  };
}

/** Length of the longest run of consecutive positions where `value` matches the correct order. */
export function longestRun(value: readonly string[], correct: readonly string[]): number {
  let best = 0;
  let cur = 0;
  for (let i = 0; i < correct.length; i++) {
    cur = value[i] === correct[i] ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best;
}
