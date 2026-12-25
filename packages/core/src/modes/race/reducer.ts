/**
 * Đường đua (docs/spec/modes.md "race"): up to eight run the whole time, each answering question after question on their own phone; how
 * well they answer is how fast they run (pace.ts). Questions come from the tug's deck. People, lobby and the end come from the classic
 * engine; between `start` and `podium` the phases `intro` (on the marks) and `open` (the run) are this file's own.
 *
 * Nobody ticks: a place is a function of (the last answer, now). The one alarm waits for the next crossing, or for the end.
 * A pause and a projector that is away move every time in the state on (`shift`).
 */
import { DEFAULT_RACE_CONFIG, RaceConfig as RaceConfigSchema, RACE_LANES, type HostCmd, type HostView, type RaceConfig, type RaceHostView, type RacePlayerView } from "../../protocol.js";
import type { Question, Quiz } from "../../quiz/schema.js";
import { judge } from "../../scoring.js";
import { patchOut } from "../classic/extend.js";
import { classic, enterPodium, type ClassicState } from "../classic/reducer.js";
import { readable } from "../cup/timing.js";
import { advance, askOf, keyOf, newRun, playable, toOwn, type Run } from "../tug/deck.js";
import { cloneState, type InitParams, type Mode, type Out, type RoomEvent, type Soft, type Step } from "../types.js";
import { answered, crossing, LENGTHS, setOff, standings, type Pace } from "./pace.js";

/** on the marks */
export const RACE_READY_MS = 4000;
/** an answer sooner than this after its question is a double tap */
const TOO_FAST_MS = 350;
/** the others get this long once the places are given away */
export const RACE_REST_MS = 15_000;
/** the last one over the line is still seen running */
export const RACE_AFTER_MS = 3000;
/** nobody races longer than this many times the length */
const LONGEST = 2.5;
const SAVE_MS = 2000;
/** a place in the first part of the race says nothing yet */
const EARLY = 0.25;
const MIN_ANSWERS = 5;

interface Man {
  k: Pace;
  run: Run;
  /** when they crossed the line */
  done: number | null;
  /** the lowest place after the first part of the race */
  low: number;
}
export interface RaceState extends Omit<ClassicState, "mode"> {
  mode: "race";
  cfg: RaceConfig;
  /** the drawn, in the order of the lanes */
  line: string[];
  men: Record<string, Man>;
  /** heats somebody has run in this room */
  ran: Record<string, number>;
  /** number of this heat: every one has its own order of questions */
  heat: number;
  pausedAt: number | null;
  /** the race was over at this time; whoever was not home is ranked by where they were then */
  overAt: number | null;
}
type S = RaceState;
const asClassic = (s: S) => s as unknown as ClassicState;
const views: Out = { to: "views" };
const live = (s: S) => s.phase === "intro" || s.phase === "open";
const seedOf = (s: S, id: string) => `${s.code}:${s.heat}:${id}`;
const metres = (s: S) => LENGTHS[s.cfg.length].m;
const men = (s: S) => s.line.flatMap((id) => { const m = s.men[id], p = s.players.find((x) => x.id === id); return m && p ? [{ id, name: p.name, ...m }] : []; });

/** what there is to read before one can answer */
function letters(q: Question): number {
  const more = q.type === "choice" || q.type === "multi" ? q.choices.map((c) => c.text) : q.type === "order" ? q.items : [];
  return [q.prompt, ...more].reduce((n, x) => n + readable(x), 0);
}
const lettersNow = (quiz: Quiz, r: Run) => letters(quiz.questions[r.deck[r.i]!]!);

function start(s: S, now: number, out: Out[]) {
  if (s.phase !== "lobby" || !s.line.length || !playable(s.quiz).length) return;
  s.heat++;
  s.phase = "intro";
  s.phaseAt = now;
  s.openAt = now + RACE_READY_MS;
  s.closesAt = s.openAt + LONGEST * LENGTHS[s.cfg.length].s * 1000;
  s.pausedAt = s.overAt = null;
  s.men = Object.fromEntries(s.line.map((id) => {
    const run = newRun(s.quiz, seedOf(s, id), s.openAt, s.cfg.shuffle);
    return [id, { k: setOff(s.openAt, lettersNow(s.quiz, run)), run, done: null, low: 0 } satisfies Man];
  }));
  out.push(views);
}
/** when it is over if nobody else crosses the line */
function endsAt(s: S): number {
  const home = s.line.flatMap((id) => s.men[id]?.done ?? []).sort((a, b) => a - b), n = s.line.length;
  if (home.length === n) return home[n - 1]! + RACE_AFTER_MS;
  const enough = n >= 4 ? 3 : n - 1;
  return Math.min(s.closesAt, enough > 0 && home.length >= enough ? home[enough - 1]! + RACE_REST_MS : Infinity);
}
/** who has crossed the line by now, and whether that was the end */
function settle(s: S, now: number, out: Out[]) {
  if (s.phase !== "open" || s.pausedAt !== null) return;
  let home = false;
  for (const m of Object.values(s.men)) {
    if (m.done !== null) continue;
    const at = crossing(m.k, metres(s));
    if (at <= now) (m.done = at), (home = true);
  }
  const rows = standings(men(s), now);
  if ((rows[0]?.x ?? 0) > EARLY * metres(s)) for (const x of rows) s.men[x.r.id]!.low = Math.max(x.r.low, x.place);
  if (now >= endsAt(s)) finish(s, now, out);
  else if (home) out.push(views);
}
function finish(s: S, now: number, out: Out[]) {
  s.overAt = s.pausedAt ?? now;
  s.pausedAt = null;
  for (const id of s.line) s.ran[id] = (s.ran[id] ?? 0) + 1;
  for (const p of s.players) p.score = s.men[p.id]?.run.right ?? 0;
  enterPodium(asClassic(s), now, out);
}
function toLobby(s: S, ids: readonly string[], now: number, out: Out[]) {
  Object.assign(s, { phase: "lobby", phaseAt: now, qi: -1, men: {}, pausedAt: null, overAt: null, awards: null, told: true, openAt: 0, closesAt: 0 });
  for (const p of s.players) (p.score = 0), (p.you = null);
  setLine(s, ids);
  out.push(views);
}
const setLine = (s: S, ids: readonly string[]) => void (s.line = [...new Set(ids)].filter((id) => s.players.some((p) => p.id === id)).slice(0, RACE_LANES));

function answer(s: S, ev: Extract<RoomEvent, { e: "answer" }>, now: number, out: Out[]): boolean {
  const m = s.men[ev.playerId];
  const no = (reason: "closed" | "stale" | "early" | "invalid" | "lateJoin") => (out.push({ to: "self", msg: { t: "rejected", qid: ev.qid, reason } }), false);
  if (!m) return no("lateJoin");
  if (s.phase !== "open" || s.pausedAt !== null || m.done !== null || (s as { away?: unknown }).away) return no("closed");
  const r = m.run;
  if (ev.qid !== String(r.n)) return no("stale");
  if (ev.elapsed < TOO_FAST_MS || now - Math.max(r.at, s.openAt) < TOO_FAST_MS) return no("early");
  const seed = seedOf(s, ev.playerId), n = r.n, q = s.quiz.questions[r.deck[r.i]!]!;
  const j = judge(q, toOwn(q, seed, n, ev.value), 0, { ignoreDiacritics: s.settings.ignoreDiacritics });
  if (!j) return no("invalid");
  // the phone's clock starts when the question is on its screen; it cannot be longer than the room's
  const elapsed = Math.min(ev.elapsed, now - r.at);
  advance(r, j.correct, seed, now, s.cfg.shuffle);
  m.k = answered(m.k, now, j.correct, elapsed, letters(q), lettersNow(s.quiz, r));
  const stride = { t: "stride" as const, id: ev.playerId, k: m.k };
  out.push({ to: "self", msg: { t: "judged", n, ok: j.correct, ...(j.correct ? {} : { key: keyOf(q, seed, n) }), right: r.right, next: askOf(s.quiz, r, seed) } }, { to: "host", msg: stride }, { to: "players", msg: stride });
  return true;
}

/** Commands of the race. true = handled here. */
function command(s: S, cmd: HostCmd, now: number, out: Out[]): boolean {
  switch (cmd.t) {
    case "raceSettings": {
      const cfg = RaceConfigSchema.safeParse({ ...s.cfg, ...cmd.settings });
      if (s.phase === "lobby" && cfg.success) (s.cfg = cfg.data), out.push({ to: "hostView" });
      return true;
    }
    case "raceLine":
      if (s.phase === "lobby") setLine(s, cmd.ids), out.push(views);
      return true;
    case "raceAgain":
      if (s.phase === "podium" || s.phase === "awards" || s.phase === "ended") toLobby(s, cmd.ids, now, out);
      return true;
    case "start":
      start(s, now, out);
      return true;
    case "pause":
      if (s.phase !== "open" || cmd.on === (s.pausedAt !== null)) return true;
      if (cmd.on) s.pausedAt = now;
      else {
        const ms = now - s.pausedAt!;
        s.pausedAt = null;
        shift(s, ms);
      }
      out.push(views);
      return true;
    case "endQuestion":
      if (live(s)) finish(s, now, out);
      return true;
    case "next":
    case "skip":
      return live(s) || s.phase === "lobby";
    default:
      return false;
  }
}

/** Most right answers, best share of right answers; two different people when there are two. */
function awards(s: S): NonNullable<HostView["awards"]> {
  const all = men(s).filter((m) => m.run.right).map((m) => ({ ...m, share: m.run.right / m.run.n }));
  const most = [...all].sort((a, b) => b.run.right - a.run.right || b.share - a.share)[0];
  const sure = all.filter((x) => x !== most && x.run.n >= MIN_ANSWERS).sort((a, b) => b.share - a.share || b.run.right - a.run.right)[0];
  return [
    ...(most ? [{ id: "mostRight" as const, playerId: most.id, name: most.name, value: most.run.right }] : []),
    ...(sure ? [{ id: "accurate" as const, playerId: sure.id, name: sure.name, value: Math.round(100 * sure.share) }] : []),
  ];
}

function alarmAt(s: S): number | null {
  if (!s.men) return null;
  if (s.phase === "intro") return s.openAt;
  if (s.phase === "open") return s.pausedAt !== null ? null : Math.min(endsAt(s), ...Object.values(s.men).flatMap((m) => (m.done === null ? [crossing(m.k, metres(s))] : [])));
  return classic.alarmAt(asClassic(s));
}

/** A room saved while the race still followed the class's questions: back to its lobby. */
function fromOld(old: S): S {
  const s = { ...old, ...FRESH(), cfg: DEFAULT_RACE_CONFIG };
  delete (s as { runs?: unknown }).runs;
  toLobby(s, [], old.lastActivity, []);
  return s;
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  let s = cloneState(state);
  const out: Out[] = [];
  let persist: Step<S>["persist"] = true;
  if (!s.men) s = fromOld(s);
  const clock = s.pausedAt ?? now;
  // whoever crossed the line before this event did so before it
  // … but never while the object wakes up: nobody hears what that step says. The alarm is due then and rings at once
  if (ev.e !== "wake") settle(s, clock, out);
  if (ev.e === "answer") {
    persist = answer(s, ev, now, out) && "soft";
    s.lastActivity = now;
  } else if (ev.e === "tick" && live(s)) {
    if (s.phase === "intro" && now >= s.openAt) {
      s.phase = "open";
      s.phaseAt = now;
      out.push(views);
    }
    persist = false;
  } else if (ev.e === "guess" || (ev.e === "host" && command(s, ev.cmd, now, out))) {
    persist = ev.e === "host";
    s.lastActivity = now;
  } else {
    const step = classic.reduce(asClassic(s), ev, now) as unknown as Step<S>;
    s = step.state;
    persist = step.persist;
    if (ev.e === "wake" && live(s))
      for (const x of ev.soft) {
        // what the sockets kept is newer than the last save
        const kept = x.man as Man | undefined, m = s.men[x.id];
        if (kept && m && m.done === null && kept.run.n >= m.run.n) s.men[x.id] = kept;
      }
    out.push(...step.out.filter((o) => !("msg" in o && o.msg.t === "you"))); // there are no points
    if (s.line.some((id) => !s.players.some((p) => p.id === id))) {
      // somebody was removed or left for good
      setLine(s, s.line);
      for (const id of Object.keys(s.men)) if (!s.line.includes(id)) delete s.men[id];
      if (live(s) && !s.line.length) toLobby(s, [], now, out);
    }
  }
  if (s.phase === "awards" && state.phase !== "awards") s.awards = awards(s);
  const home = (x: S) => Object.values(x.men ?? {}).filter((m) => m.done !== null).length;
  if (s.phase !== state.phase || home(s) !== home(state)) persist = true;
  return { state: s, out: patchOut(out, (id) => playerView(s, id)), alarmAt: alarmAt(s), persist };
}

function soft(s: S, id: string): Soft | null {
  const man = live(s) ? s.men[id] : undefined;
  return man ? { id, man } : classic.soft!(asClassic(s), id);
}
/** every clock moves on by `ms` */
function shift(s: S, ms: number): S {
  classic.shift!(asClassic(s), ms);
  if (s.pausedAt) s.pausedAt += ms;
  if (s.overAt) s.overAt += ms;
  for (const m of Object.values(s.men ?? {})) {
    m.k.at += ms;
    m.k.idle += ms;
    m.run.at += ms;
    if (m.done !== null) m.done += ms;
  }
  return s;
}

/** the time by which places are told: the end, a pause; for a race that runs the caller's own clock counts */
const ranked = (s: S) => standings(men(s), s.overAt ?? s.pausedAt ?? s.openAt);
function hostView(s: S): RaceHostView {
  const v = classic.hostView(asClassic(s)), rows = s.men ? ranked(s) : [], over = s.overAt !== null;
  const row = ({ r, x, place }: (typeof rows)[number]) => ({ id: r.id, name: r.name, k: r.k, done: r.done, place: over ? place : 0, x: Math.round(x * 100) / 100, right: r.run.right, n: r.run.n, low: r.low });
  const by = new Map(rows.map((x) => [x.r.id, row(x)]));
  return {
    ...v,
    mode: "race",
    total: playable(s.quiz).length,
    nextBoost: null,
    boost: null,
    cfg: s.cfg,
    line: s.line ?? [],
    ran: s.ran ?? {},
    track: metres(s),
    pausedAt: s.pausedAt,
    // in the order of the lanes while they run, by place at the end
    runners: over ? rows.map(row) : (s.line ?? []).flatMap((id) => by.get(id) ?? []),
    podium: v.podium && rows.slice(0, 3).map((x) => ({ id: x.r.id, name: x.r.name, score: x.r.run.right, rank: x.place, delta: 0 })),
  };
}
function playerView(s: S, id: string): RacePlayerView | null {
  const v = classic.playerView(asClassic(s), id);
  if (!v) return null;
  const m = s.men?.[id], on = live(s), told = !v.held && s.overAt !== null, seed = seedOf(s, id), r = m?.run;
  const me = told ? ranked(s).find((x) => x.r.id === id) : undefined;
  return {
    ...v,
    mode: "race",
    total: 0,
    boosts: [],
    boost: null,
    you: null,
    canGuess: false,
    eligible: !!m,
    drawn: (s.line ?? []).includes(id),
    track: metres(s),
    pausedAt: s.pausedAt,
    runners: on ? men(s).map((x) => ({ id: x.id, name: x.name, k: x.k, done: x.done })) : [],
    place: me?.place ?? 0,
    time: me && me.r.done !== null ? me.r.done - s.openAt : null,
    top: told ? ranked(s).slice(0, 3).map((x) => ({ name: x.r.name, place: x.place })) : [],
    // the first question comes along with "ready", so that its picture is there at the start
    ...(m && r ? { run: { n: r.n, right: r.right, ...(on && m.done === null ? { ask: askOf(s.quiz, r, seed) } : {}), ...(on && r.was ? { was: { n: r.n - 1, ok: r.was.ok, ...(r.was.ok ? {} : { key: keyOf(s.quiz.questions[r.was.q]!, seed, r.n - 1) }) } } : {}) } } : {}),
  };
}

const FRESH = () => ({ line: [] as string[], men: {}, ran: {}, heat: 0, pausedAt: null, overAt: null });
function init(p: InitParams): S {
  const cfg = RaceConfigSchema.safeParse({ ...DEFAULT_RACE_CONFIG, ...p.settings });
  return { ...classic.init(p), mode: "race", cfg: cfg.success ? cfg.data : DEFAULT_RACE_CONFIG, ...FRESH() } as unknown as S;
}
/** `switchRoom`: the people the host picked are the first line; the others may be drawn later */
function seat(s: S) {
  if (s.roster) setLine(s, s.players.map((p) => p.id));
  s.players.push(...s.watchers);
  s.watchers = [];
  s.roster = false;
}

export const race: Mode<RaceState, RaceHostView, RacePlayerView> = { id: "race", init, reduce, hostView, playerView, alarmAt, soft, shift, seat, saveMs: SAVE_MS };
