/** Moments at the board and awards after the podium (docs/spec/modes.md). Pure readers of the classic state. */
import type { AwardId, HostView, Moment } from "../../protocol.js";
import { ranking, type ClassicState, type Player } from "./reducer.js";

type S = ClassicState;
const STREAK_MARKS = new Set([5, 8, 12]);
export const MAX_AWARDS = 6;

/** Most surprising first; the kind shown on the previous board is skipped. `lead` = new sole leader, if the lead changed. */
export function pickMoment(s: S, lead: Player | null): Moment | null {
  const got = Object.entries(s.answers);
  const right = got.filter(([, a]) => a.correct).sort((a, b) => a[1].elapsed - b[1].elapsed);
  const who = (id: string) => s.players.find((p) => p.id === id);
  const all: Moment[] = [];
  const first = right[0] && who(right[0][0]);
  if (right.length === 1 && got.length >= 8 && first) all.push({ id: "solo", playerId: first.id, name: first.name });
  if (got.length > 0 && right.length === 0) all.push({ id: "noneRight" });
  if (got.length >= 8 && right.length === got.length) all.push({ id: "allRight" });
  if (lead) all.push({ id: "leadChange", playerId: lead.id, name: lead.name });
  const hot = right.map(([id]) => who(id)).filter((p): p is Player => !!p && STREAK_MARKS.has(p.streak)).sort((a, b) => b.streak - a.streak)[0];
  if (hot) all.push({ id: "streak", playerId: hot.id, name: hot.name, n: hot.streak });
  if (right.length >= 2 && first) all.push({ id: "fastest", playerId: first.id, name: first.name, n: Math.round(right[0]![1].elapsed) });
  return all.find((m) => m.id !== s.lastMoment) ?? null;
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
 * `extra` = awards only a mode can judge (pillar, supporter); they go first among the additions.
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
      ["supporter", extra.supporter ?? []],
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
