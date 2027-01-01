/** What the lobby of the duels says and does before the first one: is the quiz enough, and which questions to keep (docs/spec/modes.md "cup"). */
import type { CupConfig } from "../../protocol.js";
import type { PointsMode } from "../../quiz/schema.js";
import { seededRng } from "../../teams.js";
import { duelsLeft, keeps, levelsIn, pick, shareOut, stageOf, stageOfLevel, type Level, type Shown, type Stage } from "./pick.js";
import { ANSWERS_MS, readMs, RESULT_MS } from "./timing.js";
import { duelOrder, plant } from "./tree.js";

export const CUP_MIN_QUESTIONS = 5;
/** share of the ring that has run when the slower of the two has answered */
const PACE = 0.5;
/** deciding questions worth keeping */
const TIE_KEEP = 3;

/** a question as the lobby knows it: never which answer is right */
export interface CupItem {
  /** stays with the question when the quiz is edited */
  k: string;
  prompt: string;
  picture: boolean;
  /** ms the ring waits for its answers to be read (`ringMs`) */
  ring: number;
  points: PointsMode;
  secs: number;
}
type Timing = Pick<CupConfig, "clock" | "answer" | "pace" | "turns">;
/** questions one duel asks with these settings, from the lengths in timing.ts */
export function duelNeeds(list: readonly Pick<CupItem, "prompt" | "picture" | "ring">[], cfg: Timing): number {
  if (!list.length) return 0;
  const ms = list.reduce((a, q) => a + readMs(q.prompt, q.picture, cfg.pace) + q.ring, 0) / list.length + ANSWERS_MS + cfg.answer * 1000 * PACE + RESULT_MS;
  return Math.ceil((cfg.clock * 1000) / ms) * (cfg.turns ? 2 : 1);
}

const treeOf = (people: number, cfg: CupConfig) => {
  const rounds = plant(Array.from({ length: Math.max(2, people) }, (_, i) => ({ id: String(i), name: "", score: 0, time: 0 }))).map((matches) => ({ matches }));
  return { rounds, order: duelOrder({ rounds, third: null }, cfg) };
};
/** the first round has something to ask */
export function enough(levels: readonly Level[], people: number, cfg: CupConfig): boolean {
  const { rounds, order } = treeOf(people, cfg), first = stageOf(order[0]!, rounds.length);
  return levelsIn(levels, cfg).filter((l) => { const s = stageOfLevel(l); return s !== null && s <= first; }).length >= CUP_MIN_QUESTIONS;
}

export interface Forecast { need: number; final: number; asked: number; /** of these, how many the class has seen before */ again: number; /** the final alone */ finalAgain: number }
/** The whole tournament played through with the real rule. */
export function forecast(list: readonly CupItem[], levels: readonly Level[], people: number, cfg: CupConfig): Forecast {
  const need = duelNeeds(list, cfg), { rounds, order } = treeOf(people, cfg), on = levelsIn(levels, cfg), rnd = seededRng(1), shown: Shown[] = list.map(() => ({ n: 0, at: 0 }));
  const f: Forecast = { need, final: on.filter((l) => l === "final").length, asked: 0, again: 0, finalAgain: 0 };
  if (!list.length) return f;
  let stage = -1, since = 0;
  order.forEach((p, cur) => {
    const now = stageOf(p, rounds.length);
    if (now !== stage) (stage = now), (since = f.asked);
    const d = shareOut(on, shown, now, duelsLeft(order, cur, rounds.length), since, keeps(cfg), rnd);
    f.finalAgain = 0;
    for (let n = 0; n < need; n++) {
      const i = pick(on, shown, d, false, rnd), was = shown[i]!.n;
      d.used.push(i);
      shown[i] = { n: was + 1, at: ++f.asked };
      if (was) f.again++, f.finalAgain++;
    }
  });
  return f;
}

const WEIGHT: Record<PointsMode, number> = { quadruple: 4, triple: 3, double: 2, standard: 1, none: 1 };
/** "Chia giúp tôi": the hardest for the final, then the semi-finals, the deciding questions, the quarter-finals; the first round keeps what one duel needs, and a third of all. */
export function keepFor(list: readonly CupItem[], people: number, cfg: CupConfig): Level[] {
  const { rounds, order } = treeOf(people, { ...cfg, champion: true }), need = duelNeeds(list, cfg), first = stageOf(order[0]!, rounds.length);
  const duels = (s: Stage) => order.filter((p) => stageOf(p, rounds.length) === s).length;
  const hard = list.map((_, i) => i).sort((a, b) => WEIGHT[list[b]!.points] - WEIGHT[list[a]!.points] || list[b]!.secs - list[a]!.secs || b - a);
  let spare = list.length - Math.max(CUP_MIN_QUESTIONS, need, Math.ceil(list.length / 3));
  const out: Level[] = list.map(() => null);
  for (const [level, want] of [["final", need], ["semi", need * duels(2)], ["tie", TIE_KEEP], ["quarter", need * duels(1)]] as const) {
    const s = stageOfLevel(level);
    if (s !== null && s <= first) continue; // everybody is there from the start
    for (let n = Math.min(want, spare); n > 0; n--, spare--) out[hard.shift()!] = level;
  }
  return out;
}
