/** Kéo co: which question a player gets next, and what their phone may see of it. Pure, seeded per player. */
import type { TugAsk, TugKey } from "../../protocol.js";
import { movable } from "../../quiz/movable.js";
import { orderCorrect, orderShown } from "../../quiz/order.js";
import { CHOICE_IDS, type Question, type Quiz } from "../../quiz/schema.js";
import type { AnswerValue } from "../../scoring.js";
import { seededRng } from "../../teams.js";
import { hash32 } from "../picker/logic.js";

/** One player's way through the questions. Small: it also lives in the socket attachment. */
export interface Run {
  /** question indexes, the next ones first: a queue (`i` stays 0). Without shuffling the order of the quiz, and `i` walks through it */
  deck: number[];
  /** place in `deck` of the current one */
  i: number;
  /** answered wrong, on their way back: these keep their place in the queue, the others flow around them */
  back?: number[];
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
  /** tea: answered right at once the last time; and known by heart, with the rounds it still stays away */
  fast?: number[];
  rest?: Record<number, number>;
}

/** Everything but info pages and questions without points; a quiz with nothing else plays those. `types` = only these */
export function playable(quiz: Quiz, types?: readonly Question["type"][]): number[] {
  const all = quiz.questions.flatMap((q, i) => (q.type === "info" || (types && !types.includes(q.type)) ? [] : [i]));
  const scored = all.filter((i) => quiz.questions[i]!.points !== "none");
  return scored.length ? scored : all;
}

/** a wrong one comes back after so many other questions */
const AGAIN = [6, 10] as const;
/** known by heart: it lets this many rounds pass */
const REST = 2;

export function shuffled(list: readonly number[], rnd: () => number): number[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
/** @param random every player in an order of their own, wrong ones come back soon; off = the order of the quiz for everybody, again and again */
export function newRun(quiz: Quiz, seed: string, now: number, random = true, types?: readonly Question["type"][]): Run {
  const all = playable(quiz, types);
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
  if (!random) {
    if (r.i >= r.deck.length) r.i = 0;
    return;
  }
  requeue(r, q, ok, seededRng(hash32(`${seed}:${r.n}`)));
}
/** Answered right at once (`quick`) twice running = known by heart: it stays away for REST rounds, as long as there is anything else to ask. Call it after `advance`. */
export function rest(r: Run, quick: boolean) {
  const { q, ok } = r.was!;
  const known = ok && quick && !!r.fast?.includes(q);
  r.fast = (r.fast ?? []).filter((x) => x !== q);
  r.rest ??= {};
  if (known) r.rest[q] = REST;
  else if (ok && quick) r.fast.push(q);
  if (!ok) delete r.rest[q];
  for (let k = r.deck.length; k > 0 && r.rest[r.deck[0]!] && r.deck.some((x) => x !== q && !r.rest![x]); k--) {
    const first = r.deck.shift()!;
    if (first !== q && !--r.rest[first]!) delete r.rest[first];
    r.deck.push(first);
  }
  if (r.deck[0] === q && r.deck.length > 1) [r.deck[0], r.deck[1]] = [r.deck[1]!, q];
}
/** Wrong: back after 6 to 10 others (a short quiz: after at least half of the others). Right: among the last of the queue, behind everything new, not always the very last, so no round is the one before. */
function requeue(r: Run, q: number, ok: boolean, rnd: () => number) {
  const ahead = [...r.deck.slice(r.i), ...r.deck.slice(0, r.i - 1)], others = ahead.length, size = others + 1;
  r.i = 0;
  if (!others) return;
  const back = new Set((r.back ?? []).filter((x) => x !== q));
  const queue: (number | undefined)[] = Array.from({ length: size }, (_, i) => (back.has(ahead[i]!) ? ahead[i] : undefined));
  const flow = ahead.filter((x) => !back.has(x));
  if (ok) flow.splice(flow.length - Math.floor(rnd() * (Math.min(r.right - 1, flow.length >> 2) + 1)), 0, q);
  else {
    const hi = Math.min(AGAIN[1], others), lo = others >= AGAIN[0] ? AGAIN[0] : Math.ceil(others / 2);
    const free = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((i) => queue[i] === undefined); // the last place always is
    queue[free[Math.floor(rnd() * free.length)] ?? hi] = q;
    back.add(q);
  }
  let k = 0;
  r.deck = queue.map((x) => x ?? flow[k++]!);
  if (r.deck[0] === q) [r.deck[0], r.deck[1]] = [r.deck[1]!, q]; // two left, both coming back: still never twice in a row
  r.back = [...back];
}

/** How this player sees the choices of their n-th question: place on the phone → the question's own letter. */
function letters(q: Question, seed: string, n: number): string[] {
  const size = q.type === "choice" || q.type === "multi" ? q.choices.length : q.type === "order" ? q.items.length : 0;
  const ids = Array.from({ length: size }, (_, i) => i);
  if (q.type !== "order" && !movable(q)) return ids.map((i) => CHOICE_IDS[i]!);
  const a = shuffled(ids, seededRng(hash32(`${seed}:${n}:c`))).map((i) => CHOICE_IDS[i]! as string);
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
