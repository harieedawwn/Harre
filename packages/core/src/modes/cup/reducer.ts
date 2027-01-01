/**
 * Duels (docs/spec/modes.md "cup"): the host draws a line of fighters, the tree (`tree.ts`) stands from the first moment, its duels go
 * on stage one after another, everybody else watches and backs one of the two. A question is one phase whose steps are times (`ask`), so a step costs no save.
 * Every deadline is `until` or `closeAt`; a pause stops the clock and moves all of them on when it ends.
 */
import { CupConfig as CupConfigSchema, DEFAULT_CUP_CONFIG, type CupAsk, type CupConfig, type CupHostView, type CupMatch, type CupPhase, type CupPlayerView, type CupSide, type HostCmd } from "../../protocol.js";
import type { ChoiceQuestion, Question, Quiz } from "../../quiz/schema.js";
import { seededRng } from "../../teams.js";
import { hash32 } from "../picker/logic.js";
import { seedQuiz } from "../../quiz/order.js";
import { acceptedElapsed, lateGrace, type AnswerValue } from "../../scoring.js";
import { resolveTheme } from "../../theme.js";
import { isActivity, joinPlayer, kickPlayer, roster, type BasePlayer } from "../poll/common.js";
import { cleanAvatar } from "../../avatar.js";
import { cloneState, type InitParams, type Mode, type Out, type RestoredAnswer, type RoomEvent, type Soft, type Step } from "../types.js";
import { deal, dealt, duelsLeft, keeps, levelsIn, pick, shareOut, stageOf, type Level, type Share, type Shown } from "./pick.js";
import { CUP_MIN_QUESTIONS, enough } from "./plan.js";
import { duelAt, duelOrder, plant } from "./tree.js";
import { ABSENT_MS, ADVANCE_LATE_MS, ADVANCE_MS, ANSWERS_MS, BRACKET_MS, DRAW_MS, ENTER_MS, GAP_MS, readMs, RESULT_MS, ringMs, speedPoints, tieWinner, TIE_MISS_MS, TIE_MS, TIE_RESULT_MS, TIES, TURN_MS } from "./timing.js";

export const CUP_MAX = 32;
const DEFAULT_RTT = 200;
/** a phone's clock may run this much ahead when its pads open */
const EARLY_MS = 250;
/** after a server restart an open question waits at least this long for the phones */
const RECOVER_MS = 8000;
const HOLD_MS = 2500, HOLD_MAX_MS = 15_000;
const TOP_FANS = 5;
/** points of who watches: backed the winner, answered right */
const FAN_BACK = 3, FAN_RIGHT = 1;

type Slot = 0 | 1;
interface Player extends BasePlayer {
  rtt: number;
  /** came in before the roster was closed (switch) */
  picked: boolean;
}
/** a duel whose two are known */
type Pair = CupMatch & { a: CupSide; b: CupSide };
interface Duel {
  n: number;
  endsAt: number | null;
  turn: Slot | null;
  ties: number;
  share: Share;
}
interface Answer extends RestoredAnswer {
  correct: boolean;
  at: number;
}
export interface CupState {
  mode: "cup";
  code: string;
  quiz: Quiz;
  cfg: CupConfig;
  phase: CupPhase;
  at: number;
  until: number | null;
  pausedAt: number | null;
  locked: boolean;
  /** set by `switchRoom` when the host brings a list of people: they are the line */
  roster: boolean;
  players: Player[];
  banned: string[];
  line: string[];
  rounds: { matches: CupMatch[] }[];
  third: CupMatch | null;
  /** index in `duelOrder` */
  cur: number;
  duel: Duel | null;
  /** questions asked in this room so far, over all tournaments: makes their ids unique */
  qi: number;
  /** per usable question: what it is kept for in this room, and how often and when it was shown, over all tournaments */
  levels: Level[];
  shown: Shown[];
  /** the stage that is played, and `qi` when it began */
  stage: { is: number; qi: number };
  question: number | null;
  /** its answers as they stand now: place → the question's own letter */
  letters: string[] | null;
  ask: (CupAsk & { closeAt: number }) | null;
  answers: Record<string, Answer>;
  result: CupHostView["result"];
  back: Record<string, Slot>;
  fan: Record<string, number>;
  champions: string[];
  lastActivity: number;
}
type S = CupState;

// ---------- helpers ----------
const usable = (q: Question): q is ChoiceQuestion => q.type === "choice";
const pool = (quiz: Quiz): ChoiceQuestion[] => quiz.questions.filter(usable);
const order = (s: S) => duelOrder(s, s.cfg);
/** the running, next or last duel: its two are always known */
const match = (s: S): Pair | null => duelAt(s, order(s)[s.cur]) as Pair | null;
/** duels that have not been decided yet, from this one on */
const ahead = (s: S): CupMatch[] => order(s).slice(s.cur).map((p) => duelAt(s, p)!).filter((m) => m.winner === null);
const has = (m: CupMatch, id: string) => m.a?.id === id || m.b?.id === id;
/** what somebody had at the end of the last duel they fought */
function lastPoints(s: S, id: string): number | null {
  const m = order(s).map((p) => duelAt(s, p)!).filter((x) => x.winner !== null && x.by !== "bye" && has(x, id)).at(-1);
  return m ? (m.a?.id === id ? m.a : m.b)!.score : null;
}
const sides = (m: Pair): [CupSide, CupSide] => [m.a, m.b];
const sideOf = (s: S, id: string): Slot | null => {
  const m = match(s);
  return !m ? null : m.a.id === id ? 0 : m.b.id === id ? 1 : null;
};
const online = (s: S, id: string) => s.players.some((p) => p.id === id && p.connected);
const absent = (s: S) => { const m = match(s); return m ? sides(m).map((x) => x.id).filter((id) => !online(s, id)) : []; };
/** as it is shown: letters and answers are the ones on the projector and the pads */
const question = (s: S): ChoiceQuestion | null => { const q = s.question === null ? null : pool(s.quiz)[s.question]; return q ? dealt(q, s.letters) : null; };
const rng = (s: S, what: string) => seededRng(hash32(`${s.code}:${s.qi}:${what}`));
const qid = (s: S) => `d${s.qi}`;
const asked = (s: S): Slot[] => (s.duel?.turn == null ? [0, 1] : [s.duel.turn]);
const fresh = (x: { id: string; name: string }): CupSide => ({ id: x.id, name: x.name, score: 0, time: 0 });
const views: Out = { to: "views" };
/** the clock of the game: it stands still in a pause */
const clock = (s: S, now: number) => s.pausedAt ?? now;
const inLobby = (s: S) => s.phase === "lobby";

function enter(s: S, phase: CupPhase, now: number, ms: number | null, out: Out[]) {
  s.phase = phase;
  s.at = now;
  s.until = ms === null ? null : now + ms;
  out.push(views);
}

// ---------- from the lobby to the last duel ----------
function start(s: S, now: number, out: Out[]) {
  if (!canStart(s)) return;
  const by = new Map(s.players.map((p) => [p.id, p]));
  s.fan = {};
  s.champions = [];
  // `qi` goes on: an id of the last tournament must not name a question of this one
  s.stage = { is: -1, qi: s.qi };
  s.rounds = plant(s.line.map((id) => fresh(by.get(id)!))).map((matches) => ({ matches }));
  s.third = null;
  s.third = order({ ...s, third: null }).some((p) => p.r === s.rounds.length) ? { a: null, b: null, winner: null, by: null } : null;
  s.cur = 0;
  toBracket(s, now, out, DRAW_MS);
}
const canStart = (s: S) => inLobby(s) && s.line.length >= 2 && pool(s.quiz).length >= CUP_MIN_QUESTIONS && enough(s.levels, s.line.length, s.cfg);

function toBracket(s: S, now: number, out: Out[], more = 0) {
  s.duel = null;
  s.question = null;
  s.ask = null;
  s.answers = {};
  s.result = null;
  s.back = {};
  enter(s, "bracket", now, s.cfg.auto ? BRACKET_MS + more : null, out);
}
function begin(s: S, now: number, out: Out[]) {
  const all = order(s), of = s.rounds.length, stage = stageOf(all[s.cur]!, of);
  if (s.stage.is !== stage) s.stage = { is: stage, qi: s.qi };
  s.duel = { n: 0, endsAt: null, turn: null, ties: 0, share: shareOut(levelsIn(s.levels, s.cfg), s.shown, stage, duelsLeft(all, s.cur, of), s.stage.qi, keeps(s.cfg), rng(s, "share")) };
  if (absent(s).length) enter(s, "wait", now, ABSENT_MS, out);
  else enter(s, "enter", now, ENTER_MS, out);
}
/** both are here now: no more waiting */
function come(s: S, now: number, out: Out[]) {
  if (s.phase === "wait" && s.pausedAt === null && !absent(s).length) begin(s, now, out);
}
/** nobody came for one of the places: the other one goes on; both away: who stands first in the line */
function walkover(s: S, now: number, out: Out[]) {
  const gone = absent(s), m = match(s)!;
  finish(s, gone.includes(m.a.id) && !gone.includes(m.b.id) ? 1 : 0, "absent", now, out);
}

const cheer = (s: S, id: string, n: number) => { s.fan[id] = (s.fan[id] ?? 0) + n; };
function finish(s: S, winner: Slot, by: NonNullable<CupMatch["by"]>, now: number, out: Out[]) {
  const m = match(s)!;
  m.winner = winner;
  m.by = by;
  s.ask = null;
  s.answers = {};
  s.question = null;
  for (const [id, side] of Object.entries(s.back)) if (side === winner) cheer(s, id, FAN_BACK);
  const at = order(s)[s.cur]!, last = s.rounds.length - 1;
  if (at.r < last) s.rounds[at.r + 1]!.matches[at.i >> 1]![at.i % 2 ? "b" : "a"] = fresh(sides(m)[winner]);
  if (at.r === last - 1 && s.third) s.third[at.i ? "b" : "a"] = fresh(sides(m)[1 - winner]!);
  enter(s, "advance", now, s.cfg.champion && at.r >= last - 1 ? ADVANCE_LATE_MS : ADVANCE_MS, out);
}
/** after a duel: the next pair, or the end */
function onward(s: S, now: number, out: Out[]) {
  const all = order(s);
  if (s.cur + 1 < all.length) {
    s.cur++;
    return toBracket(s, now, out);
  }
  const won = (m: CupMatch) => (m.winner ? m.b : m.a)!.id;
  s.champions = s.cfg.champion ? [won(match(s)!)] : all.map((p) => won(duelAt(s, p)!));
  s.duel = null;
  enter(s, "podium", now, null, out);
}

// ---------- a duel ----------
const clockMs = (s: S) => s.cfg.clock * 1000;
function onStage(s: S, now: number, out: Out[]) {
  if (!s.cfg.turns) return ask(s, now, out);
  s.duel!.turn = 0;
  enter(s, "turn", now, TURN_MS, out);
}
function ask(s: S, now: number, out: Out[]) {
  const d = s.duel!;
  d.endsAt ??= now + clockMs(s);
  d.n++;
  s.qi++;
  s.question = pick(levelsIn(s.levels, s.cfg), s.shown, d.share, d.ties > 0, rng(s, "pick"));
  d.share.used.push(s.question);
  s.shown[s.question] = { n: s.shown[s.question]!.n + 1, at: s.qi };
  s.letters = deal(pool(s.quiz)[s.question]!, rng(s, "letters"));
  const q = question(s)!;
  const ansAt = now + readMs(q.prompt, !!q.image, s.cfg.pace), standAt = ansAt + ANSWERS_MS;
  const ringAt = standAt + ringMs(q.choices.map((c) => c.text)), closesAt = ringAt + s.cfg.answer * 1000;
  const rtt = Math.max(0, ...asked(s).map((i) => s.players.find((p) => p.id === sides(match(s)!)[i].id)?.rtt ?? 0));
  s.answers = {};
  s.result = null;
  s.ask = { at: now, ansAt, standAt, ringAt, closesAt, closeAt: closesAt + lateGrace(rtt) };
  enter(s, "open", now, null, out);
}
/** both have answered: at once, only never on top of the first one's lock */
function maybeClose(s: S, now: number, out: Out[]) {
  const m = match(s)!, got = asked(s).map((i) => s.answers[sides(m)[i].id]);
  if (got.some((a) => !a)) return;
  const at = got.length > 1 ? Math.min(...got.map((a) => a!.at)) + GAP_MS : now;
  // without the projector (modes/host.ts) nobody would see the result: it comes when it is back
  if (now < at || (s as { away?: unknown }).away) s.ask!.closeAt = Math.max(now, at);
  else close(s, now, out);
}
function close(s: S, now: number, out: Out[]) {
  const m = match(s)!, q = question(s)!, a = s.ask!, tie = s.duel!.ties > 0;
  const res: NonNullable<S["result"]> = { correct: q.choices.find((c) => c.correct)!.id, picks: [null, null], right: [null, null], gain: [0, 0], tie: null, crowd: null };
  for (const i of asked(s)) {
    const x = sides(m)[i], got = s.answers[x.id];
    const gain = tie ? 0 : got?.correct ? speedPoints(got.elapsed - (a.ringAt - a.standAt), s.cfg.answer) : s.cfg.minus ? -1 : 0;
    x.score += gain;
    x.time += got ? got.elapsed : a.closesAt - a.standAt;
    res.picks[i] = got ? String(got.value) : null;
    res.right[i] = !!got?.correct;
    res.gain[i] = gain;
  }
  if (tie) {
    const got = sides(m).map((x) => s.answers[x.id]), ms = (f: (g: Answer) => boolean) => got.map((g) => (g && f(g) ? g.elapsed : null)) as [number | null, number | null];
    res.tie = { ms: ms(() => true), win: tieWinner(ms((g) => g.correct)) };
  }
  const crowd = Object.entries(s.answers).filter(([id]) => !has(m, id));
  if (crowd.length) res.crowd = { n: crowd.length, right: crowd.filter(([, x]) => x.correct).length };
  for (const [id, x] of crowd) if (x.correct) cheer(s, id, FAN_RIGHT);
  s.result = res;
  enter(s, "result", now, !tie ? RESULT_MS : res.right.some(Boolean) ? TIE_RESULT_MS : TIE_MISS_MS, out);
}
/** a question is over (`counted`) or was dropped by the host */
function after(s: S, now: number, out: Out[], counted = true) {
  const d = s.duel!, m = match(s)!, won = s.result?.tie?.win ?? null;
  s.answers = {};
  if (d.ties) {
    if (counted && won !== null) return finish(s, won, "tie", now, out);
    if (!counted) return ask(s, now, out);
    if (d.ties >= TIES) return decide(s, now, out);
    d.ties++;
    return ask(s, now, out);
  }
  if (now < d.endsAt!) return ask(s, now, out);
  if (d.turn === 0) {
    d.turn = 1;
    d.endsAt = null;
    return enter(s, "turn", now, TURN_MS, out);
  }
  if (m.a.score !== m.b.score) return decide(s, now, out);
  d.turn = null;
  enter(s, "tie", now, TIE_MS, out);
}
function decide(s: S, now: number, out: Out[]) {
  const { a, b } = match(s)!;
  if (a.score !== b.score) return finish(s, a.score > b.score ? 0 : 1, "score", now, out);
  finish(s, b.time < a.time ? 1 : 0, "time", now, out);
}

/** what happens when the time of a phase is up, or the host does not want to wait for it */
function advance(s: S, now: number, out: Out[]) {
  switch (s.phase) {
    case "bracket": return begin(s, now, out);
    case "wait": return walkover(s, now, out);
    case "enter": return onStage(s, now, out);
    case "turn": return ask(s, now, out);
    case "result": return after(s, now, out);
    case "tie":
      s.duel!.ties = 1;
      return ask(s, now, out);
    case "advance": return onward(s, now, out);
  }
}

// ---------- the host ----------
const BY_HAND: ReadonlySet<CupPhase> = new Set(["bracket", "wait", "enter", "advance"]);
/** every clock of the game moves by `d` ms */
function shift(s: S, d: number): S {
  s.at += d;
  if (s.until !== null) s.until += d;
  if (s.pausedAt !== null) s.pausedAt += d;
  if (s.duel?.endsAt != null) s.duel.endsAt += d;
  if (s.ask) for (const k of Object.keys(s.ask) as (keyof typeof s.ask)[]) s.ask[k] += d;
  for (const a of Object.values(s.answers)) a.at += d;
  return s;
}
function pause(s: S, on: boolean, now: number): boolean {
  if (on === (s.pausedAt !== null) || ["lobby", "podium", "ended"].includes(s.phase)) return false;
  if (on) s.pausedAt = now;
  else {
    const d = now - s.pausedAt!;
    s.pausedAt = null;
    shift(s, d);
  }
  return true;
}
/** somebody else takes the place of one who has not begun their next duel; whoever is still in the tournament cannot stand in it twice */
function swap(s: S, out: string, into: string): boolean {
  const p = s.players.find((x) => x.id === into), open = ahead(s), m = open.find((x) => has(x, out));
  if (inLobby(s) || !p || !m || open.some((x) => has(x, into))) return false;
  if (m === match(s) && s.phase !== "bracket" && s.phase !== "wait") return false;
  const k = m.a?.id === out ? "a" : "b";
  m[k] = fresh(p);
  // who has a bye is written down twice
  for (const x of s.rounds[0]!.matches) if (x.by === "bye" && x.a!.id === out) x.a = fresh(p);
  if (m === match(s)) s.back = {};
  return true;
}
function toLobby(s: S, now: number, out: Out[]) {
  Object.assign(s, { rounds: [], third: null, cur: 0, duel: null, question: null, ask: null, answers: {}, result: null, back: {}, champions: [], pausedAt: null });
  s.line = s.line.filter((id) => s.players.some((p) => p.id === id));
  enter(s, "lobby", now, null, out);
}

/** returns whether something is worth saving */
function hostCmd(s: S, cmd: HostCmd, now: number, out: Out[]): boolean {
  switch (cmd.t) {
    case "cupSettings": {
      const cfg = CupConfigSchema.safeParse({ ...s.cfg, ...cmd.settings });
      if (!inLobby(s) || !cfg.success) return false;
      s.cfg = cfg.data;
      out.push({ to: "hostView" });
      return true;
    }
    case "cupKeep":
      if (!inLobby(s) || cmd.levels.length !== s.levels.length) return false;
      s.levels = cmd.levels;
      out.push({ to: "hostView" });
      return true;
    case "cupLine": {
      if (!inLobby(s)) return false;
      s.line = [...new Set(cmd.ids)].filter((id) => s.players.some((p) => p.id === id)).slice(0, CUP_MAX);
      out.push(views);
      return true;
    }
    case "start":
      start(s, now, out);
      return true;
    case "cupPause":
      if (!pause(s, cmd.on, now)) return false;
      out.push(views);
      come(s, now, out);
      return true;
    case "cupHold":
      if (s.phase !== "bracket" || s.until === null || s.pausedAt !== null) return false;
      s.until = Math.max(s.until, Math.min(now + HOLD_MS, s.at + HOLD_MAX_MS));
      out.push({ to: "hostView" });
      return true;
    case "cupSwap":
      if (!swap(s, cmd.out, cmd.in)) return false;
      out.push(views);
      come(s, now, out);
      return true;
    case "next":
      if (s.pausedAt !== null || !BY_HAND.has(s.phase)) return false;
      advance(s, now, out);
      return true;
    case "skip":
      if (s.phase !== "open") return false;
      pause(s, false, now);
      after(s, now, out, false);
      return true;
    case "cupStop":
      if (inLobby(s) || s.phase === "ended") return false;
      toLobby(s, now, out);
      return true;
    case "end":
      if (s.phase === "ended") return false;
      s.pausedAt = null;
      enter(s, "ended", now, null, out);
      return true;
    case "lockRoom":
      s.locked = cmd.on;
      out.push({ to: "hostView" });
      return true;
    case "kick": {
      kickPlayer(s, cmd.playerId, out);
      s.line = inLobby(s) ? s.line.filter((id) => id !== cmd.playerId) : s.line;
      delete s.back[cmd.playerId];
      delete s.fan[cmd.playerId];
      if (sideOf(s, cmd.playerId) === null) delete s.answers[cmd.playerId];
      const side = sideOf(s, cmd.playerId);
      if (side !== null && s.duel && ["enter", "turn", "open", "result", "tie"].includes(s.phase)) {
        pause(s, false, now);
        finish(s, side ? 0 : 1, "absent", now, out);
      }
      return true;
    }
    default:
      return false;
  }
}

// ---------- the phones ----------
/** the fighters whose question it is, and with `all` everybody who only watches */
const mayAnswer = (s: S, side: Slot | null) => (side === null ? s.cfg.all : asked(s).includes(side));
function answer(s: S, ev: Extract<RoomEvent, { e: "answer" }>, now: number, out: Out[]): Step<S>["persist"] {
  const reject = (reason: "closed" | "stale" | "late" | "dup" | "invalid" | "lateJoin") => {
    out.push({ to: "self", msg: { t: "rejected", qid: ev.qid, reason } });
    return false;
  };
  const p = s.players.find((x) => x.id === ev.playerId), side = sideOf(s, ev.playerId);
  if (!p) return false;
  if (!mayAnswer(s, side)) return reject("lateJoin");
  if (ev.qid !== qid(s)) return reject("stale");
  const a = s.ask;
  if (s.phase !== "open" || !a || s.pausedAt !== null || now < a.standAt - EARLY_MS) return reject("closed");
  if (s.answers[p.id]) return reject("dup");
  if (now > a.closesAt + lateGrace(p.rtt)) return reject("late");
  if (!put(s, p.id, ev.value, acceptedElapsed(ev.elapsed, now, a.standAt, p.rtt, a.closesAt - a.standAt), now)) return reject("invalid");
  out.push({ to: "self", msg: { t: "locked", qid: ev.qid } });
  // the duel neither waits for the class nor hears of it
  if (side !== null) {
    out.push({ to: "hostView" });
    maybeClose(s, now, out);
  }
  return "soft";
}
function put(s: S, id: string, value: AnswerValue, elapsed: number, now: number): boolean {
  const c = question(s)?.choices.find((x) => x.id === value);
  if (!c) return false;
  s.answers[id] = { qid: qid(s), value, elapsed, correct: c.correct, at: now };
  return true;
}
/** an answer that was already acked: no clock checks */
function restore(s: S, id: string, a: RestoredAnswer, now: number) {
  const side = sideOf(s, id);
  if (s.phase === "open" && a.qid === qid(s) && mayAnswer(s, side) && !s.answers[id]) put(s, id, a.value, a.elapsed, now);
}

const firstAsk = (s: S) => s.phase === "open" && s.duel?.n === 1;
/** until the first answers of the duel appear */
function canBack(s: S, id: string, now: number): boolean {
  if (sideOf(s, id) !== null || !match(s) || !s.players.some((p) => p.id === id)) return false;
  return s.phase === "bracket" || s.phase === "wait" || s.phase === "enter" || (s.phase === "turn" && s.duel?.n === 0) || (firstAsk(s) && clock(s, now) < s.ask!.ansAt);
}

function join(s: S, ev: Extract<RoomEvent, { e: "join" }>, now: number, out: Out[]): Step<S>["persist"] {
  // in the lobby a phone may keep the token of a join that was lost with a server restart
  const keep = inLobby(s) && /^[0-9a-f]{32}$/.test(ev.token ?? "") ? ev.token! : ev.newToken;
  const known = s.players.some((p) => ev.token && p.token === ev.token);
  const p = joinPlayer(s, { ...ev, newToken: keep }, out, (b) => ({ ...b, rtt: DEFAULT_RTT, picked: !s.roster }));
  if (!p) return false;
  if (known && ev.last) restore(s, p.id, ev.last, now);
  out.push({ to: "self", msg: { t: "welcome", playerId: p.id, token: p.token, view: playerView(s, p.id)! } }, { to: "hostView" });
  come(s, now, out);
  return known || inLobby(s) ? "soft" : true;
}

function wake(s: S, ev: Extract<RoomEvent, { e: "wake" }>, now: number) {
  // a tournament saved by the version before the duels: the same people in a fresh lobby
  if (!s.line) Object.assign(s, { ...init({ code: s.code, quiz: s.quiz, now }), players: s.players.map((p) => ({ ...p, rtt: DEFAULT_RTT, picked: true })), banned: s.banned, locked: s.locked });
  // … or by the version before the tree, which had no `third`: its people, its line, the lobby
  else if (s.cfg.third === undefined) {
    s.cfg = { ...DEFAULT_CUP_CONFIG, ...s.cfg };
    if (s.phase !== "ended") toLobby(s, now, []);
    else Object.assign(s, { rounds: [], third: null, cur: 0 });
  }
  // … or by the version that went through the quiz in a circle: the tournament goes on
  if (!s.shown) fromCircle(s);
  for (const x of ev.soft) {
    const kept = x.p as Player | undefined, p = s.players.find((y) => y.id === x.id);
    if (kept && inLobby(s) && !s.banned.includes(kept.token)) {
      if (p) p.avatar = kept.avatar;
      else s.players.push(kept);
    }
    if (x.a) restore(s, x.id, x.a as RestoredAnswer, now);
    const b = x.b as { k: string; side: Slot } | undefined;
    if (b && b.k === duelKey(s) && sideOf(s, x.id) === null) s.back[x.id] ??= b.side;
  }
  if (!ev.restarted) for (const p of s.players) p.connected = ev.online.includes(p.id);
  else if (s.phase === "open") s.ask!.closeAt = Math.max(s.ask!.closeAt, now + RECOVER_MS);
}
const marks = (quiz: Quiz): Level[] => pool(quiz).map((q) => q.keep ?? null);
const unseen = (quiz: Quiz): Shown[] => pool(quiz).map(() => ({ n: 0, at: 0 }));
function fromCircle(s: S) {
  const { next = 0 } = s as S & { next?: number };
  delete (s as { next?: number }).next;
  s.cfg = { ...DEFAULT_CUP_CONFIG, ...s.cfg };
  s.levels = marks(s.quiz);
  s.shown = unseen(s.quiz).map((x, i) => (i < next ? { n: 1, at: i + 1 - next } : x));
  s.stage = { is: -1, qi: s.qi };
  s.letters = null;
  if (s.result) s.result = { ...s.result, tie: null, crowd: null };
  if (s.duel) s.duel.share = { stage: stageOf(order(s)[s.cur]!, s.rounds.length), own: [], held: [], told: [], used: s.question === null ? [] : [s.question] };
}
const duelKey = (s: S) => `t${s.cur}`;

function deadline(s: S): number | null {
  if (s.pausedAt !== null) return null;
  return s.phase === "open" ? s.ask!.closeAt : s.until;
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = cloneState(state);
  const out: Out[] = [];
  let persist: Step<S>["persist"] = false;
  switch (ev.e) {
    case "join":
      persist = join(s, ev, now, out);
      break;
    case "leave": {
      const p = s.players.find((x) => x.id === ev.playerId);
      if (p) {
        p.connected = false;
        out.push({ to: "hostView" });
      }
      break;
    }
    case "rtt": {
      const p = s.players.find((x) => x.id === ev.playerId);
      if (p) p.rtt = Math.round(Math.min(Math.max(ev.rtt, 0), 5000));
      break;
    }
    case "avatar": {
      const p = inLobby(s) ? s.players.find((x) => x.id === ev.playerId) : undefined;
      if (p) {
        p.avatar = cleanAvatar(ev.avatar);
        out.push({ to: "self", msg: { t: "view", view: playerView(s, p.id)! } }, { to: "hostView" });
        persist = "soft";
      }
      break;
    }
    case "answer":
      persist = answer(s, ev, now, out);
      break;
    case "back":
      if (canBack(s, ev.playerId, now) && s.back[ev.playerId] !== ev.side) {
        s.back[ev.playerId] = ev.side;
        out.push({ to: "self", msg: { t: "view", view: playerView(s, ev.playerId)! } }, { to: "hostView" });
        persist = "soft";
      }
      break;
    case "wake":
      wake(s, ev, now);
      break;
    case "presence":
      for (const p of s.players) p.connected = ev.online.includes(p.id);
      out.push({ to: "hostView" });
      break;
    case "host":
      persist = hostCmd(s, ev.cmd, now, out);
      break;
    case "tick": {
      const at = deadline(s);
      if (at === null || now < at) break;
      if (s.phase === "open") close(s, now, out);
      else advance(s, now, out);
      break;
    }
  }
  if (s.phase !== state.phase || s.qi !== state.qi || s.cur !== state.cur) persist = true; // every transition is saved
  if (isActivity(ev)) s.lastActivity = now;
  return { state: s, out, alarmAt: deadline(s), persist };
}

// ---------- views ----------
const theme = (s: S) => resolveTheme(s.quiz.theme, s.quiz.title);
function hostView(s: S): CupHostView {
  const q = question(s), m = match(s), name = new Map(s.players.map((p) => [p.id, p.name]));
  const fans: [string[], string[]] = [[], []];
  for (const [id, side] of Object.entries(s.back)) fans[side].push(id);
  const live = q && (s.phase === "open" || s.phase === "result");
  const { closeAt: _, ...ask } = s.ask ?? { closeAt: 0 };
  return {
    role: "host",
    mode: "cup",
    phase: s.phase,
    code: s.code,
    title: s.quiz.title,
    theme: theme(s),
    pack: s.quiz.pack ?? null,
    locked: s.locked,
    players: roster(s),
    cfg: s.cfg,
    fit: pool(s.quiz).length,
    list: !inLobby(s) ? [] : pool(s.quiz).map((x, i) => ({ k: x.id ?? x.qid, prompt: x.prompt, picture: !!x.image, ring: ringMs(x.choices.map((c) => c.text)), points: x.points, secs: x.timeMs / 1000, level: s.levels[i] ?? null, mark: x.keep ?? null })),
    line: s.line,
    at: s.at,
    until: s.until,
    pausedAt: s.pausedAt,
    rounds: s.rounds,
    third: s.third,
    cur: s.cur,
    absent: s.phase === "wait" ? absent(s) : [],
    duel: m && !["lobby", "podium", "ended"].includes(s.phase) ? { n: s.duel?.n ?? 0, endsAt: s.duel?.endsAt ?? null, turn: s.duel?.turn ?? null, ties: s.duel?.ties ?? 0, fans } : null,
    question: live
      ? { qid: qid(s), type: "choice", prompt: q.prompt, media: q.image, choices: q.choices.map((c) => ({ id: c.id, text: c.text, image: c.image })), timeMs: s.cfg.answer * 1000, points: "standard" }
      : null,
    ask: live && s.ask ? (ask as CupAsk) : null,
    sent: s.phase === "open" && m ? [!!s.answers[m.a.id], !!s.answers[m.b.id]] : [false, false],
    result: s.phase === "result" ? s.result : null,
    champions: s.champions,
    supporters: Object.entries(s.fan)
      .filter(([id]) => name.has(id))
      .sort((a, b) => b[1] - a[1])
      .slice(0, TOP_FANS)
      .map(([id, points]) => ({ id, name: name.get(id)!, points })),
  };
}

/** Whoever is not in this duel hears of it only when a score or the pair changes, and with `all` when there is something to answer. */
const RUNNING: ReadonlySet<CupPhase> = new Set(["turn", "open", "result", "tie"]);
function playerView(s: S, id: string): CupPlayerView | null {
  const p = s.players.find((x) => x.id === id);
  if (!p) return null;
  const m = match(s), side = sideOf(s, id), at = order(s)[s.cur];
  const on = !!m && !["lobby", "podium", "ended"].includes(s.phase);
  const fights = on && side !== null;
  const plays = on && mayAnswer(s, side), mine = plays && s.phase === "open";
  const got = mine ? s.answers[id] : undefined;
  // the time is asked again when the vote arrives
  const back = on && side === null && canBack(s, id, s.at);
  return {
    role: "play",
    mode: "cup",
    phase: !fights && RUNNING.has(s.phase) ? "duel" : s.phase,
    theme: theme(s),
    me: { id: p.id, name: p.name, avatar: p.avatar },
    drawn: inLobby(s) ? s.line.includes(id) : on && ahead(s).some((x) => has(x, id)),
    round: on && s.cfg.champion ? { n: at!.r === s.rounds.length ? 0 : at!.r + 1, of: s.rounds.length } : null,
    pair: on ? [{ name: m.a.name, score: m.a.score }, { name: m.b.name, score: m.b.score }] : null,
    side: fights ? side : null,
    turn: fights ? (s.duel?.turn ?? null) : null,
    won: on ? m.winner : null,
    question: mine ? { qid: qid(s), n: question(s)!.choices.length } : null,
    openAt: mine ? s.ask!.standAt : 0,
    ringAt: mine ? s.ask!.ringAt : 0,
    closesAt: mine ? s.ask!.closesAt : 0,
    paused: (fights || mine) && s.pausedAt !== null,
    answered: !!got,
    myAnswer: got?.value ?? null,
    right: s.phase !== "result" ? null : fights ? s.result!.right[side] : plays ? (s.answers[id]?.correct ?? null) : null,
    ms: fights && s.phase === "result" ? (s.result!.tie?.ms[side] ?? null) : null,
    canBack: back,
    backUntil: back && firstAsk(s) ? s.ask!.ansAt : null,
    backing: on ? (s.back[id] ?? null) : null,
    fanPoints: s.fan[id] ?? 0,
    own: inLobby(s) ? null : lastPoints(s, id),
    champion: s.champions.includes(id),
  };
}

/** Everything about this player that a soft step leaves out of storage. */
function soft(s: S, id: string): Soft | null {
  const p = s.players.find((x) => x.id === id);
  if (!p) return null;
  const a = s.answers[id], b = s.back[id];
  return { id, ...(inLobby(s) ? { p } : {}), ...(a ? { a: { qid: a.qid, value: a.value, elapsed: a.elapsed } } : {}), ...(b !== undefined ? { b: { k: duelKey(s), side: b } } : {}) };
}

/** `switchRoom`: the people the host picked (caught in hide-and-seek, a finished split) are the line */
function seat(s: S) {
  if (s.roster) s.line = s.players.filter((p) => p.picked).slice(0, CUP_MAX).map((p) => p.id);
  s.roster = false;
}

function init(p: InitParams): S {
  const levels = marks(p.quiz), base = { ...DEFAULT_CUP_CONFIG, keep: levels.some(Boolean) };
  const cfg = CupConfigSchema.safeParse({ ...base, ...p.settings });
  return {
    mode: "cup", code: p.code, quiz: seedQuiz(p.quiz, p.code), cfg: cfg.success ? cfg.data : base,
    phase: "lobby", at: p.now, until: null, pausedAt: null, locked: false, roster: false, players: [], banned: [], line: [],
    rounds: [], third: null, cur: 0, duel: null, qi: 0, levels, shown: unseen(p.quiz), stage: { is: -1, qi: 0 }, question: null, letters: null, ask: null, answers: {}, result: null, back: {}, fan: {}, champions: [], lastActivity: p.now,
  };
}

export const cup: Mode<CupState, CupHostView, CupPlayerView> = { id: "cup", init, reduce, hostView, playerView, alarmAt: deadline, soft, seat, shift };
