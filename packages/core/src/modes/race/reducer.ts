/**
 * Đường đua: right answers carry everyone toward the line at 100, never back (docs/spec/modes.md "race").
 * Positions change when the question is left behind, never earlier.
 */
import type { HostView, RaceHostView, RacePlayerView } from "../../protocol.js";
import type { PointsMode, Question, Quiz } from "../../quiz/schema.js";
import { MULT } from "../../scoring.js";
import { leftQuestion, patchOut, stopIfFinished } from "../classic/extend.js";
import { classic, scored, type ClassicState } from "../classic/reducer.js";
import type { InitParams, Mode, RoomEvent, Step } from "../types.js";

export const RACE_LANES = 12;
export const RACE_END = 100;
const FINISHERS = 3;

interface Run {
  /** exact progress; the overshoot decides between people who finish on the same question */
  pos: number;
  /** position before the latest question, for the animation */
  from: number;
  /** question index of the finish */
  done: number | null;
  time: number;
}
export interface RaceState extends Omit<ClassicState, "mode"> {
  mode: "race";
  runs: Record<string, Run>;
}
type S = RaceState;
const asClassic = (s: S) => s as unknown as ClassicState;
const START: Run = { pos: 0, from: 0, done: null, time: 0 };
const runOf = (s: S, id: string): Run => s.runs[id] ?? START;

export function raceStep(quiz: Quiz): number {
  return RACE_END / Math.max(3, 0.75 * quiz.questions.filter(scored).length);
}
/** what one right answer is worth: speed comes from the points before ×2, ×3 or ×4, then the whole step is multiplied */
export function stride(step: number, points: number, mode: PointsMode = "standard"): number {
  const x = MULT[mode];
  return x * step * (0.7 + 0.3 * Math.max(0, Math.min(1, points / x / 1000)));
}

/** By question of finish, then exact progress, then lower total time; only identical runs share a place. */
export function places(s: S): { id: string; name: string; run: Run; place: number }[] {
  const cmp = (a: Run, b: Run) => (a.done ?? Infinity) - (b.done ?? Infinity) || b.pos - a.pos || a.time - b.time || 0;
  const order = (a: Run, b: Run) => (a.done === null && b.done === null ? b.pos - a.pos || a.time - b.time : cmp(a, b));
  const rows = s.players.map((p) => ({ id: p.id, name: p.name, run: runOf(s, p.id), place: 0 })).sort((a, b) => order(a.run, b.run));
  rows.forEach((r, i) => (r.place = i > 0 && order(rows[i - 1]!.run, r.run) === 0 ? rows[i - 1]!.place : i + 1));
  return rows;
}

function move(n: S, prev: S, qq: Question) {
  const step = raceStep(n.quiz);
  for (const p of n.players) {
    const r = { ...runOf(n, p.id) };
    n.runs[p.id] = r;
    r.from = r.pos;
    if (r.done !== null) continue;
    const a = prev.answers[p.id];
    if (p.fromQi <= prev.qi) r.time += a ? a.elapsed : qq.timeMs;
    if (a?.correct) r.pos += stride(step, a.points, qq.points);
    if (r.pos >= RACE_END - 1e-9) r.done = prev.qi;
  }
  const home = n.players.filter((p) => runOf(n, p.id).done !== null).length;
  if (home > 0 && home >= Math.min(FINISHERS, n.players.length)) n.finish = true;
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  let step = classic.reduce(asClassic(state), ev, now) as unknown as Step<S>;
  const n = step.state;
  const qq = leftQuestion(asClassic(state), asClassic(n));
  if (qq) move(n, state, qq);
  step = stopIfFinished(asClassic(n), step as unknown as Step<ClassicState>, now) as unknown as Step<S>;
  return { ...step, out: patchOut(step.out, (id) => playerView(n, id)) };
}

const shown = (x: number) => Math.round(Math.min(RACE_END, x) * 10) / 10;

function hostView(s: S): RaceHostView {
  const v: HostView = classic.hostView(asClassic(s));
  const rows = places(s);
  const pack = rows.slice(RACE_LANES);
  const mean = (f: (r: Run) => number) => (pack.length ? shown(pack.reduce((a, x) => a + f(x.run), 0) / pack.length) : 0);
  return {
    ...v,
    mode: "race",
    podium: v.podium && rows.slice(0, 3).map((x) => ({ id: x.id, name: x.name, score: Math.round(shown(x.run.pos)), rank: x.place, delta: 0 })),
    // at the end everybody's place counts, not only the lanes
    runners: (v.podium ? rows : rows.slice(0, RACE_LANES)).map((x) => ({ id: x.id, name: x.name, place: x.place, pos: shown(x.run.pos), from: shown(x.run.from), done: x.run.done !== null })),
    crowd: { n: pack.length, pos: mean((r) => r.pos), from: mean((r) => r.from) },
  };
}
function playerView(s: S, id: string): RacePlayerView | null {
  const v = classic.playerView(asClassic(s), id);
  if (!v) return null;
  const rows = places(s);
  const me = rows.find((x) => x.id === id);
  if (!me) return { ...v, watch: { top: v.watch!.top.length ? rows.slice(0, 3).map((x) => ({ name: x.name, score: Math.round(shown(x.run.pos)) })) : [] }, mode: "race", place: 0, pos: 0, done: false };
  return { ...v, you: v.you && { ...v.you, rank: me.place }, mode: "race", place: me.place, pos: shown(me.run.pos), done: me.run.done !== null };
}
function init(p: InitParams): S {
  return { ...classic.init(p), mode: "race", runs: {} } as unknown as S;
}

export const race: Mode<RaceState, RaceHostView, RacePlayerView> = {
  id: "race",
  init,
  reduce,
  hostView,
  playerView,
  alarmAt: (s) => classic.alarmAt(asClassic(s)),
  soft: (s, id) => classic.soft!(asClassic(s), id),
  shift: (s, ms) => classic.shift!(asClassic(s), ms) as unknown as S,
};
