/** Moments at the board and awards after the podium (docs/spec/modes.md). Pure readers of the classic state. */
import type { AwardId, HostView, Moment } from "../../protocol.js";
import { ranking, scored, type ClassicState, type Player } from "./reducer.js";

type S = ClassicState;
/** a streak fills the screen at 5, 10, 15 …, and only for the first one to get that far in this game */
export const streakMark = (n: number) => n - (n % 5);
export const MAX_AWARDS = 6;

/** What the scores did on this question; `ranks` = the mode is won by these scores and the board is open, so places may be told. */
export interface Turn {
  ranks: boolean;
  /** new sole leader, if the lead changed and may be told */
  lead: Player | null;
}
/**
 * Rarest first. Rare ones fill the screen before the board: at most one per question and never on two questions in a row;
 * common ones are a line on the board. The kind of the previous board is skipped. Reads `boardRank` = places before this question.
 */
export function pickMoment(s: S, turn: Turn): Moment | null {
  const got = Object.entries(s.answers);
  const right = got.filter(([, a]) => a.correct).sort((a, b) => a[1].elapsed - b[1].elapsed);
  const who = (id: string) => s.players.find((p) => p.id === id);
  const rare: Moment[] = [];
  const common: Moment[] = [];
  const first = right[0] && who(right[0][0]);
  if (turn.ranks) {
    const now = ranking(s.players);
    const [a, b] = now;
    if (a && b && !s.quiz.questions.slice(s.qi + 1).some(scored) && b.p.score > 0 && a.p.score > b.p.score && a.p.score - b.p.score < 50)
      rare.push({ id: "close", playerId: a.p.id, name: a.p.name, rivalId: b.p.id, rival: b.p.name, n: a.p.score - b.p.score });
    const up = now.filter(({ p, rank }) => p.boardRank > rank).sort((x, y) => y.p.boardRank - y.rank - (x.p.boardRank - x.rank));
    const last = Math.max(0, ...s.players.map((p) => p.boardRank));
    const rise = up.find(({ p, rank }) => p.boardRank === last && last - rank >= 10);
    if (rise) rare.push({ id: "lastUp", playerId: rise.p.id, name: rise.p.name, n: last - rise.rank });
    const jump = up.find(({ p, rank }) => p.boardRank > 10 && rank <= 3);
    if (jump) rare.push({ id: "jump", playerId: jump.p.id, name: jump.p.name, n: jump.rank });
  }
  if (right.length === 1 && got.length >= 8 && first) rare.push({ id: "solo", playerId: first.id, name: first.name });
  if (got.length > 0 && right.length === 0) rare.push({ id: "noneRight" });
  if (got.length >= 8 && right.length === got.length) rare.push({ id: "allRight" });
  const hot = right.flatMap(([id]) => who(id) ?? []).sort((a, b) => b.streak - a.streak);
  const long = hot.find((p) => p.streak % 5 === 0 && p.streak > s.topMark);
  if (long) rare.push({ id: "streak", playerId: long.id, name: long.name, n: long.streak });
  if (turn.lead) common.push({ id: "leadChange", playerId: turn.lead.id, name: turn.lead.name });
  const warm = hot.find((p) => p.streak >= 3);
  if (warm) common.push({ id: "streak", playerId: warm.id, name: warm.name, n: warm.streak });
  if (right.length >= 2 && first) common.push({ id: "fastest", playerId: first.id, name: first.name, n: Math.round(right[0]![1].elapsed) });
  const fresh = (m: Moment) => m.id !== s.lastMoment;
  // the kind seen least this game goes first (the sort keeps "rarest first" among equals)
  const times = (m: Moment) => s.rareShown.filter((id) => id === m.id).length;
  const big = s.lastRare ? undefined : [...rare].sort((a, b) => times(a) - times(b))[0];
  return big ? { ...big, rare: true } : (common.find(fresh) ?? null);
}

/** Higher v is better; `value` is what the screen may show. */
export interface Candidate {
  id: string;
  v: number;
  value: number;
}
type Row = NonNullable<HostView["awards"]>[number];

/**
 * At most 6, each person once: an award goes to its best candidate who has none yet, among the top 3.
 * `extra` = awards only a mode can judge (pillar); they go first among the additions.
 */
export function computeAwards(s: S, extra: Partial<Record<AwardId, Candidate[]>> = {}): Row[] {
  const solo = s.players.length === 1; // alone in the room: "once" would leave a single award
  const final = new Map(ranking(s.players).map(({ p, rank }) => [p.id, rank]));
  const by = (f: (p: Player) => [v: number, value: number] | null): Candidate[] =>
    s.players.flatMap((p) => {
      const r = f(p);
      return r ? [{ id: p.id, v: r[0], value: Math.round(r[1]) }] : [];
    });
  const avg = (p: Player) => p.fastSum / p.correct;
  const lists: [AwardId, Candidate[]][] = [
    ["fastest", by((p) => (p.correct > 0 ? [-avg(p), avg(p)] : null))],
    ["streak", by((p) => (p.bestStreak >= 2 ? [p.bestStreak, p.bestStreak] : null))],
    ["comeback", by((p) => (p.worstRank > final.get(p.id)! ? [p.worstRank - final.get(p.id)!, p.worstRank - final.get(p.id)!] : null))],
    ["accurate", by((p) => (p.answerable > 0 && p.correct > 0 ? [p.correct / p.answerable, (100 * p.correct) / p.answerable] : null))],
  ];
  if (!solo) {
    const hard = s.hardest;
    lists.push(
      ["pillar", extra.pillar ?? []],
      ["hardest", hard ? hard.ids.map((id, i) => ({ id, v: -i, value: hard.n })) : []],
      ["lastSprint", by((p) => (p.lastClimb >= 2 ? [p.lastClimb, p.lastClimb] : null))],
      ["guesser", by((p) => (p.guessN >= 2 ? [-p.guessErr / p.guessN, p.guessErr / p.guessN] : null))],
      ["steady", by((p) => (p.answerable >= 4 && p.correct > 0 ? [-p.swing, p.swing] : null))],
      ["calm", by((p) => (p.correct >= 3 && p.correct / p.answerable >= 0.7 ? [avg(p), avg(p)] : null))],
      ["allAnswered", by((p) => (p.answerable >= 3 && p.answered === p.answerable ? [p.answered, p.answered] : null))],
    );
  }
  const score = new Map(s.players.map((p) => [p.id, p]));
  const has = new Set<string>();
  const out: Row[] = [];
  for (const [id, list] of lists) {
    if (out.length >= MAX_AWARDS) break;
    const win = list
      .filter((c) => score.has(c.id))
      .sort((a, b) => b.v - a.v || score.get(b.id)!.score - score.get(a.id)!.score)
      .slice(0, 3)
      .find((c) => solo || !has.has(c.id));
    if (!win) continue;
    has.add(win.id);
    out.push({ id, playerId: win.id, name: score.get(win.id)!.name, value: win.value });
  }
  return out;
}
