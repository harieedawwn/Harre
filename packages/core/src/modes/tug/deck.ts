/** Kéo co: which question a player gets next, and what their phone may see of it. Pure, seeded per player. */
import type { TugAsk, TugKey } from "../../protocol.js";
import { orderCorrect, orderShown } from "../../quiz/order.js";
import { CHOICE_IDS, type Question, type Quiz } from "../../quiz/schema.js";
import type { AnswerValue } from "../../scoring.js";
import { seededRng } from "../../teams.js";
import { hash32 } from "../picker/logic.js";

/** One player's way through the questions. Small: it also lives in the socket attachment. */
export interface Run {
  /** question indexes of this round, in this player's order */
  deck: number[];
  /** place in `deck` */
  i: number;
  /** questions answered so far = number of the current one */
  n: number;
  right: number;
  /** wrong answers in a row up to now */
  miss: number;
  /** what this player did to the rope so far, signed (negative = to the left) */
  pull: number;
  /** when the current question left the server */
  at: number;
  /** the question before, so a phone that lost its line still gets the result */
  was: { q: number; ok: boolean } | null;
}

/** Everything but info pages and questions without points; a quiz with nothing else plays those. */
export function playable(quiz: Quiz): number[] {
  const all = quiz.questions.flatMap((q, i) => (q.type === "info" ? [] : [i]));
  const scored = all.filter((i) => quiz.questions[i]!.points !== "none");
  return scored.length ? scored : all;
}

function shuffled(list: readonly number[], rnd: () => number): number[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
/** @param random every player and every round in an order of its own; off = the order of the quiz for everybody, again and again */
export function newRun(quiz: Quiz, seed: string, now: number, random = true): Run {
  const all = playable(quiz);
  return { deck: random ? shuffled(all, seededRng(hash32(`${seed}:0`))) : all, i: 0, n: 0, right: 0, miss: 0, pull: 0, at: now, was: null };
}
export function advance(r: Run, ok: boolean, seed: string, now: number, random = true) {
  const q = r.deck[r.i]!;
  r.was = { q, ok };
  r.n++;
  r.i++;
  r.at = now;
  r.miss = ok ? 0 : (r.miss ?? 0) + 1;
  if (ok) r.right++;
  if (r.i < r.deck.length) return;
  r.i = 0;
  if (!random || r.deck.length < 2) return;
  // a new order each time: not the one just played, and never the same question twice in a row
  const old = r.deck, rnd = seededRng(hash32(`${seed}:${r.n}`));
  do r.deck = shuffled(old, rnd); while (r.deck[0] === q || (old.length > 2 && r.deck.every((x, i) => x === old[i])));
}

/** How this player sees the choices of their n-th question: place on the phone → the question's own letter. */
function letters(q: Question, seed: string, n: number): string[] {
  const size = q.type === "choice" || q.type === "multi" ? q.choices.length : q.type === "order" ? q.items.length : 0;
  const a = shuffled(Array.from({ length: size }, (_, i) => i), seededRng(hash32(`${seed}:${n}:c`))).map((i) => CHOICE_IDS[i]! as string);
  // an order question must not come already solved
  if (q.type === "order" && orderCorrect(q).every((id, i) => a[i] === id)) a.push(a.shift()!);
  return a;
}
/** the phone's letters → the question's letters; other values pass */
export function toOwn(q: Question, seed: string, n: number, value: AnswerValue): AnswerValue {
  const of = letters(q, seed, n);
  if (!of.length) return value;
  const one = (v: string) => of[CHOICE_IDS.indexOf(v as (typeof CHOICE_IDS)[number])] ?? "?";
  return Array.isArray(value) ? value.map(one) : one(value);
}

/** The right answer in the letters this player saw. Only for a question they have answered. */
export function keyOf(q: Question, seed: string, n: number): TugKey {
  const of = letters(q, seed, n);
  const shown = (id: string) => CHOICE_IDS[of.indexOf(id)]! as string;
  switch (q.type) {
    case "choice":
    case "multi":
      return { ids: q.choices.filter((c) => c.correct).map((c) => shown(c.id)).sort() };
    case "order":
      return { ids: orderCorrect(q).map(shown) };
    case "text":
      return { accept: q.accept.slice(0, 3) };
    case "pinpoint":
      return { regions: q.regions };
    default:
      return {};
  }
}

const pictures = (q: Question): string[] => [q.image, ...(q.type === "choice" || q.type === "multi" ? q.choices.map((c) => c.image) : [])].filter((x): x is string => !!x);

/** The current question as the phone gets it: never the answer. `ahead` = pictures of the one after it. */
export function askOf(quiz: Quiz, r: Run, seed: string): TugAsk {
  const q = quiz.questions[r.deck[r.i]!]!;
  const at = r.deck[r.i + 1];
  const ahead = at === undefined ? [] : pictures(quiz.questions[at]!);
  const text = (own: string) => {
    const k = CHOICE_IDS.indexOf(own as (typeof CHOICE_IDS)[number]);
    if (q.type === "order") return { text: q.items[orderShown(q)[k]!]!, image: null };
    const c = (q as Extract<Question, { type: "choice" | "multi" }>).choices[k]!;
    return { text: c.text, image: c.image };
  };
  return {
    n: r.n,
    type: q.type as TugAsk["type"],
    prompt: q.prompt,
    media: q.image,
    choices: letters(q, seed, r.n).map((own, i) => ({ id: CHOICE_IDS[i]!, ...text(own) })),
    ...(ahead.length ? { ahead } : {}),
  };
}
