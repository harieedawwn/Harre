/**
 * Tournament: qualifying for everyone, then a knockout bracket whose matches all play on the same questions, with the
 * others as supporters (docs/spec/modes.md "cup"). Points of a question reach the bracket when it is left behind.
 */
import { CupConfig as CupConfigSchema, DEFAULT_CUP_CONFIG, type CupConfig, type CupHostView, type CupPlayerView } from "../../protocol.js";
import { leftQuestion, patchOut, stopIfFinished } from "../classic/extend.js";
import { computeAwards } from "../classic/fun.js";
import { classic, ranking, scored, type ClassicState } from "../classic/reducer.js";
import { cloneState, type InitParams, type Mode, type Out, type RoomEvent, type Soft, type Step } from "../types.js";

export const CUP_MAX = 32;
const FAN_POINTS = 100;
const TOP_FANS = 5;

interface Side {
  id: string;
  name: string;
  seed: number;
  pts: number;
  time: number;
  /** was online at some moment of a question of this round */
  seen: boolean;
}
interface Match {
  a: Side | null;
  b: Side | null;
  winner: string | null;
}
interface Round {
  size: number;
  matches: Match[];
}
export interface CupState extends Omit<ClassicState, "mode"> {
  mode: "cup";
  cfg: CupConfig;
  stage: "qual" | "round" | "over";
  /** scored questions played in this stage or round */
  asked: number;
  rounds: Round[];
  /** ids by qualifying result */
  seeds: string[];
  /** supporter → id of the player they back this round */
  back: Record<string, string>;
  /** supporter points: final, and earned in the running round */
  fan: Record<string, number>;
  fanNow: Record<string, number>;
}
type S = CupState;
const asClassic = (s: S) => s as unknown as ClassicState;

const total = (s: S) => s.quiz.questions.filter(scored).length;
/** a very short quiz still leaves one question for the final */
const qualCount = (s: S) => Math.min(s.cfg.qual, Math.max(1, total(s) - 1));

/** Largest power of two ≤ min(32, players) whose rounds fit into the quiz; at least 2. */
export function bracketSize(players: number, questions: number, qual: number, per: number): number {
  let b = 2;
  while (b * 2 <= Math.min(CUP_MAX, players) && qual + Math.log2(b * 2) * per <= questions) b *= 2;
  return b;
}
/** Seeds in bracket order: 1 v B, … placed so that 1 and 2 can only meet in the final. */
export function bracketOrder(size: number): number[] {
  let o = [1];
  while (o.length < size) o = o.flatMap((x) => [x, o.length * 2 + 1 - x]);
  return o;
}

const current = (s: S): Round | null => (s.stage === "round" ? s.rounds[s.rounds.length - 1]! : null);
const sides = (r: Round | null): Side[] => (r ? r.matches.flatMap((m) => [m.a, m.b].filter((x): x is Side => !!x)) : []);
const fresh = (x: Side): Side => ({ ...x, pts: 0, time: 0, seen: false });

function open(s: S, list: (Side | null)[]) {
  const matches: Match[] = [];
  for (let i = 0; i < list.length; i += 2) matches.push({ a: list[i] ?? null, b: list[i + 1] ?? null, winner: null });
  s.rounds.push({ size: list.length, matches });
  s.stage = "round";
  s.asked = 0;
  const still = new Set(list.flatMap((x) => (x ? [x.id] : [])));
  for (const [fan, id] of Object.entries(s.back)) if (!still.has(id) || still.has(fan)) delete s.back[fan];
  watchers(s);
}
/** losers "out": whoever is not in the round only watches and is not waited for */
function watchers(s: S) {
  if (s.cfg.losers !== "out" || s.stage !== "round") return;
  const still = new Set(sides(current(s)).map((x) => x.id));
  for (const p of s.players) p.out = !still.has(p.id);
}

function seed(s: S) {
  // more points, then lower total time, then who joined first
  const order = [...s.players].sort((a, b) => b.score - a.score || a.timeSum - b.timeSum);
  s.seeds = order.map((p) => p.id);
  const size = bracketSize(order.length, total(s), qualCount(s), s.cfg.per);
  open(s, bracketOrder(size).map((n) => {
    const p = order[n - 1];
    return p ? { id: p.id, name: p.name, seed: n, pts: 0, time: 0, seen: false } : null;
  }));
}

function winnerOf(s: S, m: Match): Side | null {
  const { a, b } = m;
  if (!a || !b) return a ?? b;
  const here = (x: Side) => x.seen && s.players.some((p) => p.id === x.id);
  const better = a.seed < b.seed ? a : b;
  if (here(a) !== here(b)) return here(a) ? a : b;
  if (!here(a)) return better;
  if (a.pts !== b.pts) return a.pts > b.pts ? a : b;
  if (a.time !== b.time) return a.time < b.time ? a : b;
  return better;
}

function resolve(s: S) {
  const r = current(s)!;
  const won = r.matches.map((m) => {
    const w = winnerOf(s, m);
    m.winner = w?.id ?? null;
    return w;
  });
  const winners = new Set(won.flatMap((w) => (w ? [w.id] : [])));
  for (const [id, pts] of Object.entries(s.fanNow)) s.fan[id] = (s.fan[id] ?? 0) + pts * (winners.has(s.back[id] ?? "") ? 2 : 1);
  s.fanNow = {};
  if (won.length > 1) return open(s, won.map((w) => w && fresh(w)));
  s.stage = "over";
  s.finish = true;
}

function settle(n: S, prev: S, qid: string, timeMs: number) {
  if (n.stage === "round") {
    const inside = new Map(sides(current(n)).map((x) => [x.id, x]));
    for (const p of n.players) {
      const a = prev.answers[p.id];
      const side = inside.get(p.id);
      if (side) {
        side.pts += p.you?.qid === qid ? p.you.points : 0;
        side.time += a ? a.elapsed : timeMs;
      } else if (a?.correct) n.fanNow[p.id] = (n.fanNow[p.id] ?? 0) + FAN_POINTS;
    }
  }
  n.asked++;
  if (n.stage === "qual" && n.asked >= qualCount(n)) seed(n);
  else if (n.stage === "round" && n.asked >= n.cfg.per) resolve(n);
}

/** No questions left (or the host ended early): decide what is still open with what was played. */
function closeOut(s: S) {
  if (!s.players.length) return;
  if (s.stage === "qual") seed(s);
  while (s.stage === "round") resolve(s);
}

function pickBack(s: S, ev: Extract<RoomEvent, { e: "back" }>, out: Out[]): boolean {
  const list = sides(current(s));
  const to = list.find((x) => x.seed === ev.seed);
  if (!to || !canBack(s, ev.playerId)) return false;
  s.back[ev.playerId] = to.id;
  out.push({ to: "self", msg: { t: "view", view: playerView(s, ev.playerId)! } }, { to: "hostView" });
  return true;
}
const canBack = (s: S, id: string) =>
  s.cfg.losers === "cheer" && s.stage === "round" && s.asked === 0 && (s.phase === "board" || s.phase === "boost" || s.phase === "intro") && s.players.some((p) => p.id === id) && !sides(current(s)).some((x) => x.id === id);

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  if (ev.e === "back" || (ev.e === "host" && ev.cmd.t === "cupSettings")) {
    const s: S = cloneState(state);
    const out: Out[] = [];
    let persist: Step<S>["persist"] = false;
    if (ev.e === "back") persist = pickBack(s, ev, out) ? "soft" : false;
    else if (ev.cmd.t === "cupSettings" && s.phase === "lobby") {
      const cfg = CupConfigSchema.safeParse({ ...s.cfg, ...ev.cmd.settings });
      if (cfg.success) s.cfg = cfg.data;
      out.push({ to: "views" });
      persist = true;
    }
    s.lastActivity = now;
    return { state: s, out, alarmAt: classic.alarmAt(asClassic(s)), persist };
  }
  let step = classic.reduce(asClassic(state), ev, now) as unknown as Step<S>;
  const n = step.state;
  if (ev.e === "wake") for (const x of ev.soft) if (typeof x.b === "string" && canBack(n, x.id)) n.back[x.id] ??= x.b;
  if (ev.e === "join") watchers(n);
  if (n.phase === "open" || n.phase === "closed") {
    const on = new Set(n.players.filter((p) => p.connected).map((p) => p.id));
    for (const x of sides(current(n))) x.seen ||= on.has(x.id);
  }
  const qq = leftQuestion(asClassic(state), asClassic(n));
  if (qq) settle(n, state, qq.qid, qq.timeMs);
  const more = n.quiz.questions.slice(n.qi + (n.phase === "intro" || n.phase === "boost" ? 0 : 1)).some(scored);
  if (n.stage !== "over" && n.qi >= 0 && ((qq && !more) || ["podium", "awards", "ended"].includes(n.phase))) closeOut(n);
  step = stopIfFinished(asClassic(n), step as unknown as Step<ClassicState>, now) as unknown as Step<S>;
  if (n.phase === "awards" && state.phase !== "awards")
    n.awards = computeAwards(asClassic(n), { supporter: Object.entries(n.fan).filter(([, v]) => v > 0).map(([id, v]) => ({ id, v, value: v })) });
  return { ...step, out: patchOut(step.out, (id) => playerView(n, id)) };
}

/** Everyone from champion down: by round reached, then that round's points, time and seed; the rest by qualifying. */
export function standing(s: S): string[] {
  const out: string[] = [];
  const last = s.rounds[s.rounds.length - 1]?.matches[0];
  if (s.stage === "over" && last?.winner) out.push(last.winner);
  for (const r of [...s.rounds].reverse())
    out.push(
      ...r.matches
        .flatMap((m) => (m.winner ? [m.a, m.b] : []))
        .filter((x): x is Side => !!x && !r.matches.some((m) => m.winner === x.id))
        .sort((a, b) => b.pts - a.pts || a.time - b.time || a.seed - b.seed)
        .map((x) => x.id),
    );
  const rest = s.seeds.length ? s.seeds : ranking(s.players).map(({ p }) => p.id);
  const seen = new Set(out);
  for (const id of [...rest, ...s.players.map((p) => p.id)]) if (!seen.has(id)) (seen.add(id), out.push(id));
  const live = new Set(s.players.map((p) => p.id));
  return out.filter((id) => live.has(id));
}

function hostView(s: S): CupHostView {
  const v = classic.hostView(asClassic(s));
  const fans: Record<string, number> = {};
  for (const id of Object.values(s.back)) fans[id] = (fans[id] ?? 0) + 1;
  const side = (x: Side | null) => x && { id: x.id, name: x.name, seed: x.seed, pts: x.pts, fans: s.stage === "round" ? (fans[x.id] ?? 0) : 0 };
  const name = new Map(s.players.map((p) => [p.id, p]));
  return {
    ...v,
    mode: "cup",
    cfg: s.cfg,
    stage: s.stage,
    asked: s.asked,
    of: s.stage === "qual" ? qualCount(s) : s.cfg.per,
    size: s.rounds[0]?.size ?? bracketSize(s.players.length, total(s), qualCount(s), s.cfg.per),
    rounds: s.rounds.map((r) => ({ size: r.size, matches: r.matches.map((m) => ({ a: side(m.a), b: side(m.b), winner: m.winner })) })),
    champion: s.stage === "over" ? (s.rounds[s.rounds.length - 1]?.matches[0]?.winner ?? null) : null,
    supporters: Object.entries(s.fan)
      .filter(([id, n]) => n > 0 && name.has(id))
      .sort((a, b) => b[1] - a[1])
      .slice(0, TOP_FANS)
      .map(([id, points]) => ({ id, name: name.get(id)!.name, points })),
    podium: v.podium && standing(s).slice(0, 3).map((id, i) => ({ id, name: name.get(id)!.name, score: name.get(id)!.score, rank: i + 1, delta: 0 })),
  };
}

/** A phone frame stays under 1 KB: in big rounds a name is its last word (what a class calls people), with the number that tells namesakes apart. */
function shortName(name: string, many: boolean): string {
  if (!many) return name;
  const m = /(\S+)( \d+)?$/.exec(name)!;
  return [...m[1]!].slice(0, 8).join("") + (m[2] ?? "");
}

function playerView(s: S, id: string): CupPlayerView | null {
  const v = classic.playerView(asClassic(s), id);
  if (!v) return null;
  const r = current(s) ?? (s.stage === "over" ? s.rounds[s.rounds.length - 1]! : null);
  const m = r?.matches.find((x) => x.a?.id === id || x.b?.id === id);
  const rival = m ? (m.a?.id === id ? m.b : m.a) : null;
  const list = sides(current(s));
  const backed = list.find((x) => x.id === s.back[id]);
  const over = v.phase === "podium" || v.phase === "awards" || v.phase === "ended";
  return {
    ...v,
    you: v.you && { ...v.you, rank: over ? standing(s).indexOf(id) + 1 : s.stage === "qual" ? v.you.rank : null },
    mode: "cup",
    stage: s.stage,
    size: r?.size ?? 0,
    // from the first round on the bracket decides, not the points
    ...(v.watch && s.stage !== "qual" ? { watch: { top: over && !v.held ? standing(s).slice(0, 3).map((x) => { const p = s.players.find((y) => y.id === x)!; return { name: p.name, score: p.score }; }) : [] } } : {}),
    status: v.watch ? "out" : s.stage === "qual" ? "qual" : s.stage === "over" && m?.winner === id && !v.held ? "champion" : m && s.stage === "round" ? "in" : s.cfg.losers === "out" ? "out" : "fan",
    rival: rival && { name: rival.name, seed: rival.seed },
    backing: backed ? { name: backed.name, seed: backed.seed } : null,
    options: canBack(s, id) ? list.sort((a, b) => a.seed - b.seed).map((x) => `${x.seed} ${shortName(x.name, list.length > 8)}`) : [],
    fanPoints: s.fan[id] ?? 0,
  };
}

function soft(s: S, id: string): Soft | null {
  const x = classic.soft!(asClassic(s), id);
  return x && s.back[id] ? { ...x, b: s.back[id] } : x;
}

function init(p: InitParams): S {
  const cfg = CupConfigSchema.safeParse({ ...DEFAULT_CUP_CONFIG, ...p.settings });
  return { ...classic.init(p), mode: "cup", cfg: cfg.success ? cfg.data : DEFAULT_CUP_CONFIG, stage: "qual", asked: 0, rounds: [], seeds: [], back: {}, fan: {}, fanNow: {} } as unknown as S;
}

export const cup: Mode<CupState, CupHostView, CupPlayerView> = { id: "cup", init, reduce, hostView, playerView, alarmAt: (s) => classic.alarmAt(asClassic(s)), soft };
