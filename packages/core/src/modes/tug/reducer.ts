/**
 * Kéo co (docs/spec/modes.md "tug"): one match with a clock. Everybody answers question after question on their own phone,
 * every right answer pulls the rope and every wrong one lets it go the other way. People, teams, lobby and the end come from the team battle; between `start` and
 * `podium` the phases `intro` (ready) and `open` (the match) are this file's own, and the classic engine asks nothing.
 * pos −100 … 100: team 0 pulls left (negative), team 1 right. It is the sum of what every player did (`Run.pull`), so
 * whatever the sockets kept over a sleep puts it back exactly.
 */
import { TUG_MINUTES, tugLate, type HostView, type ServerMsg, type TugHostView, type TugMinutes, type TugPlayerView } from "../../protocol.js";
import { judge } from "../../scoring.js";
import { patchOut } from "../classic/extend.js";
import { classic, enterPodium, type ClassicState } from "../classic/reducer.js";
import { team, type TeamState } from "../team/reducer.js";
import { cloneState, type InitParams, type Mode, type Out, type RoomEvent, type Soft, type Step } from "../types.js";
import { advance, askOf, keyOf, newRun, playable, toOwn, type Run } from "./deck.js";

/** a team that is right once per head moves the rope this far early in the match (tuned in tug.test.ts) */
export const TUG_STEP = 14;
/** share of a step the rope goes the other way: first wrong answer, second in a row, third and later */
const WRONG = [0.6, 0.8, 1] as const;
export const TUG_END = 100;
/** ms of the match after which a phone that has never answered is no member (until it answers), and ms without an answer after which a member counts less */
export const TUG_NEVER_MS = 30_000, TUG_SILENT_MS = 45_000;
/** what a silent member still counts. At a half a team would pull harder once its weaker half stops (tug.test.ts) */
export const TUG_SILENT = 0.8;
export const READY_MS = 3000;
/** an answer sooner than this after its question is a double tap */
export const TOO_FAST_MS = 350;
/** the rope goes to the projector at most 5 times a second, to the phones once */
export const ROPE_HOST_MS = 200;
export const ROPE_PHONE_MS = 1000;
/** a rope that was held back normally travels with the next answer; only when none comes for this long the projector asks for it (a billed message) */
const ROPE_LULL_MS = 500;
export const TUG_SAVE_MS = 2000;
const MIN_ANSWERS = 5;

/** `seen` = ms of the match at the last answer; the clock of the match, so a pause is no silence */
export type TugRun = Run & { seen?: number };
export interface TugState extends Omit<TeamState, "mode"> {
  mode: "tug";
  minutes: TugMinutes;
  /** every player in an order of their own; off = the order of the quiz */
  shuffle: boolean;
  runs: Record<string, TugRun>;
  /** pull and right answers of people who were kicked */
  gone: { pull: number; right: [number, number] };
  winner: 0 | 1 | "draw" | null;
  hostAt: number;
  phoneAt: number;
  dirty: boolean;
}
type S = TugState;
const asTeam = (s: S) => s as unknown as TeamState;
const asClassic = (s: S) => s as unknown as ClassicState;
const views: Out = { to: "views" };

const live = (s: S) => s.phase === "intro" || s.phase === "open";
const seedOf = (s: S, id: string) => `${s.seed}:${id}`;
/** phones of a team that can answer now */
const pullers = (s: S, side: number) => s.players.filter((p) => p.connected && s.teamOf[p.id] === side).length;
/** ms of the match so far; pauses do not count */
const played = (s: S, now: number) => s.minutes * 60_000 - (s.closesAt - (s.pausedAt ?? now));
/** how much of a member a phone that is there is, `t` ms into the match; `seen` = when it last answered */
export const tugHead = (seen: number | undefined, t: number) => (seen === undefined ? (t < TUG_NEVER_MS ? 1 : 0) : t - seen < TUG_SILENT_MS ? 1 : TUG_SILENT);
/** members of a team at the moment one of them answers; that one is there in full */
function heads(s: S, side: number, me: string, t: number): number {
  return s.players.reduce((n, p) => (p.connected && s.teamOf[p.id] === side ? n + (p.id === me ? 1 : tugHead(s.runs[p.id]?.seen, t)) : n), 0);
}

export function posOf(s: Pick<S, "gone" | "runs">): number {
  const sum = Object.values(s.runs).reduce((a, r) => a + r.pull, s.gone.pull);
  return Math.max(-TUG_END, Math.min(TUG_END, Math.round(sum * 1000) / 1000));
}
function rights(s: S): [number, number] {
  const n: [number, number] = [...s.gone.right];
  for (const [id, r] of Object.entries(s.runs)) if (s.teamOf[id] !== undefined) n[s.teamOf[id] as 0 | 1] += r.right;
  return n;
}
/** what one answer does to the rope, in the direction of the player's own team; `miss` = wrong answers in a row before this one */
export function tugPull(ok: boolean, members: number, miss: number, late: number): number {
  const step = (TUG_STEP / Math.max(1, members)) * late;
  return ok ? step : -step * WRONG[Math.min(miss, WRONG.length - 1)]!;
}

function start(s: S, now: number, out: Out[]) {
  if (s.phase !== "lobby" || !pullers(s, 0) || !pullers(s, 1) || !playable(s.quiz).length) return;
  s.phase = "intro";
  s.phaseAt = now;
  s.openAt = now + READY_MS;
  s.closesAt = s.openAt + s.minutes * 60_000;
  out.push(views);
}
function finish(s: S, now: number, out: Out[]) {
  const pos = posOf(s);
  s.winner = pos < 0 ? 0 : pos > 0 ? 1 : "draw";
  s.pausedAt = null;
  s.dirty = false;
  enterPodium(asClassic(s), now, out);
}
const ropeMsg = (s: S): ServerMsg => ({ t: "rope", pos: posOf(s), right: rights(s) });

function answer(s: S, ev: Extract<RoomEvent, { e: "answer" }>, now: number, out: Out[]): boolean {
  const r = s.runs[ev.playerId], p = s.players.find((x) => x.id === ev.playerId);
  if (!r || !p) return false;
  const no = (reason: "closed" | "stale" | "early" | "invalid") => (out.push({ to: "self", msg: { t: "rejected", qid: ev.qid, reason } }), false);
  if (s.phase !== "open" || s.pausedAt !== null || now >= s.closesAt) return no("closed");
  if (ev.qid !== String(r.n)) return no("stale");
  if (ev.elapsed < TOO_FAST_MS || now - Math.max(r.at, s.openAt) < TOO_FAST_MS) return no("early");
  const seed = seedOf(s, p.id), n = r.n, q = s.quiz.questions[r.deck[r.i]!]!;
  const j = judge(q, toOwn(q, seed, n, ev.value), 0, { ignoreDiacritics: s.settings.ignoreDiacritics });
  if (!j) return no("invalid");
  const side = s.teamOf[p.id]!, t = played(s, now);
  r.pull += (side ? 1 : -1) * tugPull(j.correct, heads(s, side, p.id, t), r.miss ?? 0, tugLate(s.minutes, s.closesAt - now));
  r.seen = t;
  advance(r, j.correct, seed, now, s.shuffle);
  p.score = r.right;
  out.push({ to: "self", msg: { t: "judged", n, ok: j.correct, ...(j.correct ? {} : { key: keyOf(q, seed, n) }), right: r.right, next: askOf(s.quiz, r, seed) } });
  if (Math.abs(posOf(s)) >= TUG_END) finish(s, now, out);
  else {
    s.dirty = true;
    tellRope(s, now, out);
  }
  return true;
}
function tellRope(s: S, now: number, out: Out[]) {
  if (!s.dirty) return;
  if (now - s.hostAt >= ROPE_HOST_MS) {
    s.hostAt = now;
    s.dirty = false;
    out.push({ to: "host", msg: ropeMsg(s) });
  }
  if (now - s.phoneAt >= ROPE_PHONE_MS) {
    s.phoneAt = now;
    out.push({ to: "players", msg: ropeMsg(s) });
  }
}

/** Commands of the match. true = handled here. */
function command(s: S, cmd: Extract<RoomEvent, { e: "host" }>["cmd"], now: number, out: Out[]): boolean {
  switch (cmd.t) {
    case "tugSettings":
      if (s.phase === "lobby") {
        s.minutes = cmd.minutes ?? s.minutes;
        s.shuffle = cmd.shuffle ?? s.shuffle;
        out.push(views);
      }
      return true;
    case "start":
      start(s, now, out);
      return true;
    case "pause":
      if (!live(s) || cmd.on === (s.pausedAt !== null)) return true;
      if (cmd.on) s.pausedAt = now;
      else {
        const ms = now - s.pausedAt!;
        s.pausedAt = null;
        classic.shift!(asClassic(s), ms);
        for (const r of Object.values(s.runs)) r.at += ms;
      }
      out.push(views);
      return true;
    case "endQuestion":
      if (live(s)) finish(s, now, out);
      return true;
    case "next":
    case "skip":
      return live(s) || s.phase === "lobby";
    case "kick": {
      const r = s.runs[cmd.playerId], side = s.teamOf[cmd.playerId];
      if (r && side !== undefined) {
        s.gone.pull += r.pull;
        s.gone.right[side as 0 | 1] += r.right;
        delete s.runs[cmd.playerId];
      }
      return false;
    }
    default:
      return false;
  }
}

/** Most right answers, best share of right answers; two different people when there are two. */
function awards(s: S): NonNullable<HostView["awards"]> {
  const all = s.players.flatMap((p) => { const r = s.runs[p.id]; return r?.right ? [{ p, r, share: r.right / r.n }] : []; });
  const most = [...all].sort((a, b) => b.r.right - a.r.right || b.share - a.share)[0];
  const sure = all.filter((x) => x !== most && x.r.n >= MIN_ANSWERS).sort((a, b) => b.share - a.share || b.r.right - a.r.right)[0];
  return [
    ...(most ? [{ id: "mostRight" as const, playerId: most.p.id, name: most.p.name, value: most.r.right }] : []),
    ...(sure ? [{ id: "accurate" as const, playerId: sure.p.id, name: sure.p.name, value: Math.round(100 * sure.share) }] : []),
  ];
}

function deadline(s: S): number | null {
  if (live(s) && s.pausedAt !== null) return null;
  if (s.phase === "intro") return s.openAt;
  if (s.phase === "open") return s.closesAt;
  return team.alarmAt(asTeam(s));
}
const alarmAt = (s: S) => (s.phase === "open" && s.pausedAt === null && s.dirty ? Math.min(deadline(s) ?? Infinity, s.hostAt + ROPE_LULL_MS) : deadline(s));

/** A room saved while the rope still followed the class's questions: back to its lobby. */
const fromOld = (s: S): S => ({ ...s, ...FRESH(), minutes: 3, shuffle: true, ...(["podium", "awards", "ended"].includes(s.phase) ? {} : { phase: "lobby" as const, qi: -1 }) });

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  let s = cloneState(state);
  const out: Out[] = [];
  if (!s.runs) s = fromOld(s);
  s.shuffle ??= true;
  let persist: Step<S>["persist"] = true;
  // people who left between two equal teams are dealt with before the match, as in the team battle
  if (ev.e === "host" && ev.cmd.t === "start" && s.phase === "lobby" && s.cfg.device === "person" && !s.custom)
    s = team.reduce(asTeam(s), { e: "host", cmd: { t: "teamEven" } }, now).state as unknown as S;
  if (ev.e === "answer") {
    persist = answer(s, ev, now, out) && "soft";
    s.lastActivity = now;
  } else if (ev.e === "tick" && live(s)) {
    if (s.pausedAt !== null) persist = false;
    else if (s.phase === "intro" && now >= s.openAt) {
      s.phase = "open";
      s.phaseAt = now;
      out.push(views);
    } else if (s.phase === "open" && now >= s.closesAt) finish(s, now, out);
    else tellRope(s, now, out);
    persist = false;
  } else if (ev.e === "guess" || (ev.e === "host" && command(s, ev.cmd, now, out))) {
    persist = ev.e === "host";
    s.lastActivity = now;
  } else {
    // always two teams, whatever the host sends
    const e: RoomEvent = ev.e === "host" && ev.cmd.t === "teamSettings" ? { e: "host", cmd: { t: "teamSettings", settings: { ...ev.cmd.settings, count: 2 } } } : ev;
    const step = team.reduce(asTeam(s), e, now) as unknown as Step<S>;
    s = step.state;
    persist = step.persist;
    if (ev.e === "wake")
      for (const x of ev.soft) {
        const kept = x.run as TugRun | undefined;
        if (kept && live(s) && s.teamOf[x.id] !== undefined && kept.n >= (s.runs[x.id]?.n ?? 0)) s.runs[x.id] = kept;
      }
    out.push(...step.out.filter((o) => !("msg" in o && o.msg.t === "you"))); // places and points are not part of this game
  }
  if (live(s)) for (const p of s.players) if (s.teamOf[p.id] !== undefined) s.runs[p.id] ??= newRun(s.quiz, seedOf(s, p.id), now, s.shuffle);
  if (s.phase === "awards" && state.phase !== "awards") s.awards = awards(s);
  if (s.phase !== state.phase) persist = true;
  return { state: s, out: patchOut(out, (id) => playerView(s, id)), alarmAt: alarmAt(s), hardAlarmAt: deadline(s), persist };
}

function soft(s: S, id: string): Soft | null {
  const run = live(s) ? s.runs[id] : undefined;
  return run ? { id, run, team: s.teamOf[id] } : team.soft!(asTeam(s), id);
}

function hostView(s: S): TugHostView {
  const v = team.hostView(asTeam(s));
  const on = [0, 1].map((i) => pullers(s, i));
  // what a single player did is nobody's business while the match runs
  const people = live(s) ? { players: v.players.map((p) => ({ ...p, score: 0 })) } : {};
  const tally = s.phase === "podium" || s.phase === "awards" || s.phase === "ended" ? { tally: s.players.flatMap((p) => { const r = s.runs[p.id]; return r ? [{ id: p.id, right: r.right, answered: r.n }] : []; }) } : {};
  return { ...v, ...people, ...tally, mode: "tug", total: playable(s.quiz).length, nextBoost: null, boost: null, connected: on[0]! + on[1]!, minutes: s.minutes, shuffle: s.shuffle ?? true, pos: posOf(s), right: rights(s), winner: s.winner };
}
function playerView(s: S, id: string): TugPlayerView | null {
  const v = team.playerView(asTeam(s), id);
  if (!v) return null;
  const r = s.runs[id], seed = seedOf(s, id);
  const base = { ...v, mode: "tug" as const, total: 0, boosts: [], you: null, canGuess: false, eligible: !v.watch && v.team !== null, pos: posOf(s), winner: v.held ? null : s.winner };
  // the first question comes along with "ready", so that its picture is there when the clock starts
  return r && !v.watch ? { ...base, run: { n: r.n, right: r.right, ...(live(s) ? { ask: askOf(s.quiz, r, seed) } : {}), ...(live(s) && r.was ? { was: { n: r.n - 1, ok: r.was.ok, ...(r.was.ok ? {} : { key: keyOf(s.quiz.questions[r.was.q]!, seed, r.n - 1) }) } } : {}) } } : base;
}
const FRESH = () => ({ runs: {}, gone: { pull: 0, right: [0, 0] as [number, number] }, pausedAt: null, winner: null, hostAt: 0, phoneAt: 0, dirty: false });
function init(p: InitParams): S {
  const { minutes: want, shuffle } = (p.settings ?? {}) as { minutes?: unknown; shuffle?: unknown };
  return {
    ...team.init({ ...p, settings: { ...p.settings, count: 2 } }),
    mode: "tug",
    minutes: TUG_MINUTES.find((m) => m === want) ?? 3,
    shuffle: shuffle !== false,
    ...FRESH(),
  } as unknown as S;
}

export const tug: Mode<TugState, TugHostView, TugPlayerView> = { id: "tug", init, reduce, hostView, playerView, alarmAt, soft, saveMs: TUG_SAVE_MS, seat: (s, teams) => team.seat!(asTeam(s), teams) };
