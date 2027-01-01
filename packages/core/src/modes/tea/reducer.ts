/**
 * Tiệm trà sữa số một (docs/spec/tea.md): a tournament of bubble tea shops with three players each, the class are the customers. What happens inside a
 * shop is `shop.ts`; this file is people, teams, phases, questions and who hears of what. The tree is the one of the duels (`cup/tree.ts`): a side is a team.
 *
 * Nobody ticks. Times in a shop count from `openAt`, so a pause or a projector that is away only moves that. The helpers' steps are done when the
 * next event comes, or when the projector asks (`alarmAt` without `hardAlarmAt`); the one real alarm is the end of a phase.
 */
import { cleanAvatar } from "../../avatar.js";
import { DEFAULT_TEA_CONFIG, TeaConfig as TeaConfigSchema, type CupMatch, type HostCmd, type TeaConfig, type TeaHostView, type TeaNo, type TeaPhase, type TeaPlayerView, type TeaShop } from "../../protocol.js";
import { seedQuiz } from "../../quiz/order.js";
import type { Question, Quiz } from "../../quiz/schema.js";
import { judge } from "../../scoring.js";
import { seededRng } from "../../teams.js";
import { resolveTheme } from "../../theme.js";
import { duelAt, duelOrder, plant } from "../cup/tree.js";
import { hash32 } from "../picker/logic.js";
import { isActivity, joinPlayer, kickPlayer, roster, type BasePlayer } from "../poll/common.js";
import { advance, askOf, keyOf, newRun, playable, rest, toOwn, type Run } from "../tug/deck.js";
import { cloneState, type InitParams, type Mode, type Out, type RoomEvent, type Soft, type Step } from "../types.js";
import { cleanShop } from "./names.js";
import { SAFE_NAMES, TEA_BAR, TEA_CLOSING_MS, TEA_DECIDER_MS, TEA_ENTER_MS, TEA_GRACE_MS, TEA_KEEP_MS, TEA_LAST_MS, TEA_LEN_MS, TEA_SETUP_MS, TEA_SKIP_MS, TEA_STATIONS, TEA_TEAM, TEA_TEAMS_MAX, TEA_TOO_FAST_MS, type Drink, type TeaStation } from "./rules.js";
import { advanceShop, doIt, freePlaces, gate, guests, HELP_AFTER_MS, isLate, newShop, nextStep, orderRow, placeOrder, shut, stationOf, untouched, type Rules, type Shop } from "./shop.js";
import { acted, look, newWatch, nextLook, type Watch } from "./watch.js";

const DEFAULT_RTT = 200;
const SAVE_MS = 2000;
/** answered right sooner than this twice = known by heart */
const BY_HEART_MS = 1200;
/** the class hears of free places at most this often */
const FREE_MS = 1000;
/** what was touched this long ago may not be in storage yet */
const UNSAVED_MS = 10_000;
/** the decider needs no walk on stage */
const AGAIN_MS = 3000;
/** what a phone answers with few taps and no keyboard */
const TYPES: readonly Question["type"][] = ["choice", "multi", "order"];
const TREE = { champion: true, third: false };

type Slot = 0 | 1;
interface Player extends BasePlayer {
  rtt: number;
  /** came in before the roster was closed (switch) */
  picked: boolean;
}
interface Team {
  ids: string[];
  /** who has which station, in the order of TEA_STATIONS */
  seats: (string | null)[];
  name: string | null;
  fixed: boolean;
}
interface Match extends Rules {
  openAt: number;
  closesAt: number;
  pair: [number, number];
  shops: [Shop, Shop];
  /** the three of each shop: is the line there, is anything done (watch.ts) */
  watch: [Watch[], Watch[]];
  /** match time since which a place is free, by `side:guest` */
  since: Record<string, number>;
  /** the last seconds have begun */
  late: boolean;
  /** known from `closing` on */
  winner: Slot | null;
  by: CupMatch["by"];
}
export interface TeaState {
  mode: "tea";
  code: string;
  quiz: Quiz;
  /** matches played in this room; its name tells the shell that this mode plays a quiz */
  qi: number;
  cfg: TeaConfig;
  phase: TeaPhase;
  at: number;
  until: number | null;
  pausedAt: number | null;
  locked: boolean;
  roster: boolean;
  players: Player[];
  banned: string[];
  teams: Team[];
  rounds: { matches: CupMatch[] }[];
  cur: number;
  last: number | null;
  match: Match | null;
  runs: Record<string, Run>;
  bar: Record<string, number>;
  /** when somebody's bar became full: who has waited longest is called first */
  full: Record<string, number>;
  drink: Record<string, { n: number; shop: string } & Drink>;
  /** last action dealt with, per player of this match */
  did: Record<string, number>;
  /** what each waiting phone has been told of free places, when, at which match time the places were counted, and whether somebody still has to hear */
  free: { told: Record<string, string>; at: number; t: number; owed: boolean };
  champion: number | null;
  /** when something was last changed that only the next save brings to storage */
  touched: number;
  lastActivity: number;
}
type S = TeaState;
const views: Out = { to: "views" };

// ---------- helpers ----------
const clock = (s: S, now: number) => s.pausedAt ?? now;
const online = (s: S, id: string | null) => id !== null && s.players.some((p) => p.id === id && p.connected);
const order = (s: S) => duelOrder({ rounds: s.rounds, third: null }, TREE);
const node = (s: S): CupMatch | null => duelAt({ rounds: s.rounds, third: null }, order(s)[s.cur]);
const teamOf = (s: S, id: string) => s.teams.findIndex((x) => x.ids.includes(id));
/** the match on stage: a shop can be seen */
const staged = (s: S): Match | null => (["enter", "open", "closing", "count"].includes(s.phase) ? s.match : null);
/** side and station of somebody who plays in the running match */
function place(s: S, id: string): { side: Slot; st: TeaStation } | null {
  const m = staged(s);
  if (!m) return null;
  for (const side of [0, 1] as const) {
    const i = s.teams[m.pair[side]]!.seats.indexOf(id);
    if (i >= 0) return { side, st: TEA_STATIONS[i]! };
  }
  return null;
}
const seedOf = (s: S, id: string) => `${s.code}:tea:${id}`;
const rng = (s: S, what: string) => seededRng(hash32(`${s.code}:${s.qi}:${what}`));
const runOf = (s: S, id: string, now: number): Run => (s.runs[id] ??= newRun(s.quiz, seedOf(s, id), now, true, TYPES));
const shopName = (s: S, i: number) => s.teams[i]?.name ?? "";
/** running and nobody is holding the clock */
const running = (s: S) => s.phase === "open" && s.pausedAt === null && !(s as { away?: unknown }).away;
const orderOf = (s: S, id: string) => {
  const m = staged(s);
  if (!m) return null;
  for (const side of [0, 1] as const) { const g = guests(m.shops[side]).find((x) => x.who === id); if (g) return { side, g }; }
  return null;
};
function enter(s: S, phase: TeaPhase, now: number, ms: number | null, out: Out[]) {
  s.phase = phase;
  s.at = now;
  s.until = ms === null ? null : now + ms;
  out.push(views);
}

// ---------- teams ----------
function setTeams(s: S, teams: readonly (readonly string[])[]) {
  const seen = new Set<string>();
  s.teams = teams.slice(0, TEA_TEAMS_MAX).map((ids) => ({
    ids: ids.filter((id) => s.players.some((p) => p.id === id) && !seen.has(id) && seen.add(id)).slice(0, TEA_TEAM),
    seats: [null, null, null],
    name: null,
    fixed: false,
  }));
}
/** a name of the safe list nobody has */
function safe(s: S, what: string): string {
  const taken = new Set(s.teams.map((x) => x.name)), all = Array.from({ length: SAFE_NAMES }, (_, i) => `#${i}`).filter((x) => !taken.has(x));
  return all[Math.floor(rng(s, what)() * all.length)]!;
}
const fits = (s: S) => playable(s.quiz, TYPES).length;

function start(s: S, now: number, out: Out[]) {
  const teams = s.teams.filter((x) => x.ids.length);
  if (s.phase !== "lobby" || !fits(s) || teams.filter((x) => x.ids.some((id) => online(s, id))).length < 2) return;
  s.teams = teams.map((x) => ({ ids: x.ids, seats: [null, null, null], name: null, fixed: false }));
  s.qi++;
  Object.assign(s, { rounds: [], cur: 0, last: null, match: null, champion: null, bar: {}, full: {}, drink: {} });
  if (!s.cfg.names) s.teams.forEach((x, i) => (x.name = safe(s, `name${i}`)));
  enter(s, "setup", now, TEA_SETUP_MS, out);
}
/** what nobody has taken comes by chance; then the tree stands */
function endSetup(s: S, now: number, out: Out[]) {
  s.teams.forEach((x, i) => {
    const rnd = rng(s, `seat${i}`), free = x.ids.filter((id) => !x.seats.includes(id));
    while (free.length) {
      const open = x.seats.flatMap((id, k) => (id === null ? [k] : []));
      x.seats[open[Math.floor(rnd() * open.length)]!] = free.pop()!;
    }
    x.name ??= safe(s, `name${i}`);
  });
  s.rounds = plant(s.teams.map((x, i) => ({ id: String(i), name: x.name!, score: 0, time: 0 }))).map((matches) => ({ matches }));
  enter(s, "tree", now, null, out);
}
function rename(s: S, i: number, name: string) {
  s.teams[i]!.name = name;
  for (const { matches } of s.rounds) for (const m of matches) for (const x of [m.a, m.b]) if (x?.id === String(i)) x.name = name;
}

// ---------- a match ----------
function toEnter(s: S, now: number, out: Out[], decider = false) {
  const m = node(s)!, pair: [number, number] = [Number(m.a!.id), Number(m.b!.id)];
  const seed = `${s.code}:${s.qi}:${s.cur}:${decider ? "d" : "m"}`, len = decider ? TEA_DECIDER_MS : TEA_LEN_MS, ms = decider ? AGAIN_MS : TEA_ENTER_MS;
  const rules: Rules = { seed, row: orderRow(seed), len, decider };
  s.match = { ...rules, openAt: now + ms, closesAt: now + ms + len, pair, shops: [newShop(rules, 0), newShop(rules, 1)], watch: watches(s, pair), since: {}, late: false, winner: null, by: null };
  s.did = {};
  s.free = { told: {}, at: 0, t: 0, owed: false };
  for (const p of s.players) runOf(s, p.id, now);
  help(s, 0, 1500);
  enter(s, "enter", now, ms, out);
}
const watches = (s: S, pair: readonly [number, number]): [Watch[], Watch[]] => pair.map((i) => s.teams[i]!.seats.map((id) => newWatch(online(s, id)))) as [Watch[], Watch[]];
/** whoever is missing or does nothing has a helper; returns the sides where that changed */
function help(s: S, t: number, wait = HELP_AFTER_MS): Slot[] {
  const m = staged(s);
  return !m ? [] : ([0, 1] as const).filter((side) => s.teams[m.pair[side]]!.seats.map((id, i) => look(m.shops[side], i, m.watch[side][i]!, online(s, id), t, wait)).some(Boolean));
}
/** a room saved by the version before */
function mend(s: S) {
  s.full ??= {};
  if (typeof s.free.told === "string") s.free = { told: {}, at: 0, t: 0, owed: false };
  const m = s.match;
  if (m) (m.since ??= {}), (m.watch ??= watches(s, m.pair));
}
/** cups, then tips, then one decider, whose own ties go to the last cup sold sooner and at last to chance */
function judgeMatch(s: S, m: Match) {
  const [a, b] = m.shops, more = (x: number, y: number): Slot | null => (x === y ? null : x > y ? 0 : 1);
  const cups = more(a.sold, b.sold), tips = more(a.tips, b.tips);
  m.winner = cups ?? tips ?? (m.decider ? (more(b.soldAt, a.soldAt) ?? (rng(s, "coin")() < 0.5 ? 0 : 1)) : null);
  m.by = m.decider ? "tie" : cups !== null ? "score" : tips !== null ? "time" : null;
}
function close(s: S, now: number, out: Out[]) {
  const m = s.match!;
  judgeMatch(s, m);
  // whoever still waits keeps the right to order
  for (const shop of m.shops) for (const g of guests(shop)) if (g.who !== null) (s.bar[g.who] = TEA_BAR), (g.who = null);
  if (!m.decider) m.pair.forEach((_, i) => { const x = i ? node(s)!.b! : node(s)!.a!; x.score = m.shops[i]!.sold; x.time = m.shops[i]!.tips; });
  m.closesAt = Math.min(m.closesAt, now);
  enter(s, "closing", now, TEA_CLOSING_MS, out);
}
/** the host has seen the counts */
function onward(s: S, now: number, out: Out[]) {
  const m = s.match!, n = node(s)!;
  if (m.winner === null) return toEnter(s, now, out, true);
  n.winner = m.winner;
  n.by = m.by;
  const all = order(s), here = all[s.cur]!, won = m.pair[m.winner];
  if (here.r < s.rounds.length - 1) s.rounds[here.r + 1]!.matches[here.i >> 1]![here.i % 2 ? "b" : "a"] = { id: String(won), name: shopName(s, won), score: 0, time: 0 };
  s.last = s.cur;
  s.match = null;
  if (s.cur + 1 < all.length) {
    s.cur++;
    return enter(s, "tree", now, null, out);
  }
  s.champion = won;
  enter(s, "podium", now, null, out);
}
function next(s: S, now: number, out: Out[]): boolean {
  if (s.pausedAt !== null) return false;
  switch (s.phase) {
    case "setup": return endSetup(s, now, out), true;
    case "tree": return toEnter(s, now, out), true;
    case "enter": {
      const m = s.match!, len = m.closesAt - m.openAt;
      if (m.openAt - now <= TEA_SKIP_MS) return false;
      m.openAt = now + TEA_SKIP_MS;
      m.closesAt = m.openAt + len;
      s.until = m.openAt;
      out.push(views);
      return true;
    }
    case "closing": return enter(s, "count", now, null, out), true;
    case "count": return onward(s, now, out), true;
    default: return false;
  }
}

/** every time of the game moves on by `d` ms */
function shift(s: S, d: number): S {
  s.at += d;
  if (s.until !== null) s.until += d;
  if (s.pausedAt !== null) s.pausedAt += d;
  if (s.match && s.phase !== "count") (s.match.openAt += d), (s.match.closesAt += d);
  for (const r of Object.values(s.runs)) r.at += d;
  return s;
}
function pause(s: S, on: boolean, now: number): boolean {
  if (on === (s.pausedAt !== null) || !["enter", "open", "closing"].includes(s.phase)) return false;
  if (on) s.pausedAt = now;
  else {
    const d = now - s.pausedAt!;
    s.pausedAt = null;
    shift(s, d);
  }
  return true;
}
function toLobby(s: S, now: number, out: Out[]) {
  Object.assign(s, { rounds: [], cur: 0, last: null, match: null, champion: null, pausedAt: null, bar: {}, full: {}, drink: {}, did: {} });
  setTeams(s, s.teams.map((x) => x.ids));
  enter(s, "lobby", now, null, out);
}

// ---------- the host ----------
function hostCmd(s: S, cmd: HostCmd, now: number, out: Out[]): boolean {
  switch (cmd.t) {
    case "teaSettings": {
      const cfg = TeaConfigSchema.safeParse({ ...s.cfg, ...cmd.settings });
      if (s.phase !== "lobby" || !cfg.success) return false;
      s.cfg = cfg.data;
      out.push({ to: "hostView" });
      return true;
    }
    case "teaTeams":
      if (s.phase !== "lobby") return false;
      setTeams(s, cmd.teams);
      out.push(views);
      return true;
    case "start":
      start(s, now, out);
      return true;
    case "next":
      return next(s, now, out);
    case "teaRename": {
      const x = s.teams[cmd.team];
      if (!x || (s.phase !== "setup" && s.phase !== "tree")) return false;
      rename(s, cmd.team, safe(s, `again${cmd.team}:${x.name}`));
      x.fixed = true;
      out.push(views);
      return true;
    }
    case "pause":
      if (!pause(s, cmd.on, now)) return false;
      out.push(views);
      return true;
    case "endQuestion":
      if (s.phase !== "open") return false;
      pause(s, false, now);
      close(s, now, out);
      return true;
    case "teaStop":
      if (s.phase === "lobby" || s.phase === "ended") return false;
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
      const id = cmd.playerId;
      kickPlayer(s, id, out);
      for (const x of s.teams) {
        x.ids = x.ids.filter((y) => y !== id);
        x.seats = x.seats.map((y) => (y === id ? null : y));
      }
      // the order stays, without a name: it is part of what both shops have to do
      for (const shop of s.match?.shops ?? []) for (const g of guests(shop)) if (g.who === id) (g.who = null), (g.name = null);
      for (const of of [s.runs, s.bar, s.full, s.drink, s.did]) delete (of as Record<string, unknown>)[id];
      return true;
    }
    default:
      return false;
  }
}

// ---------- the phones ----------
/** what the phones and the projector have to hear of after a step */
interface Told { sides: Set<Slot>; no: { id: string; why: TeaNo } | null; only: string | null }

function answer(s: S, ev: Extract<RoomEvent, { e: "answer" }>, now: number, out: Out[], told: Told): Step<S>["persist"] {
  const no = (reason: "closed" | "stale" | "early" | "invalid") => (out.push({ to: "self", msg: { t: "rejected", qid: ev.qid, reason } }), false);
  const m = s.match, here = place(s, ev.playerId);
  if (!s.players.some((p) => p.id === ev.playerId)) return false;
  if (!m || !running(s)) return no("closed");
  const r = runOf(s, ev.playerId, now), t = now - m.openAt;
  if (ev.qid !== String(r.n)) return no("stale");
  if (ev.elapsed < TEA_TOO_FAST_MS || now - Math.max(r.at, m.openAt) < TEA_TOO_FAST_MS) return no("early");
  const bar = s.bar[ev.playerId] ?? 0;
  if (here) {
    const why = shut(m.shops[here.side], here.st, t);
    if (why) return why === "stale" && acted(...at(m, here), t, false), no(why);
  } else if (bar >= TEA_BAR || orderOf(s, ev.playerId)) return no("closed");
  const seed = seedOf(s, ev.playerId), n = r.n, q = s.quiz.questions[r.deck[r.i]!]!;
  const j = judge(q, toOwn(q, seed, n, ev.value), 0, {});
  if (!j) return no("invalid");
  advance(r, j.correct, seed, now);
  rest(r, ev.elapsed < BY_HEART_MS);
  if (!here && j.correct && (s.bar[ev.playerId] = bar + 1) === TEA_BAR) s.full[ev.playerId] = now;
  out.push({ to: "self", msg: { t: "judged", n, ok: j.correct, ...(j.correct ? {} : { key: keyOf(q, seed, n) }), right: r.right, next: askOf(s.quiz, r, seed), ...(here ? {} : { bar: s.bar[ev.playerId] ?? 0 }) } });
  if (here) {
    // beside a helper a wrong answer shuts nothing: nobody can spoil the work of two
    if (j.correct || !at(m, here)[1].begun) gate(m.shops[here.side], here.st, j.correct, t);
    acted(...at(m, here), t, j.correct, !j.correct);
    told.sides.add(here.side);
  } else if (s.bar[ev.playerId] === TEA_BAR) {
    const x = offer(s, m, t)(ev.playerId);
    s.free.told[ev.playerId] = JSON.stringify(x);
    out.push({ to: "self", msg: { t: "free", ...x } });
  }
  return "soft";
}
/** the helper at this station, if there is one, and how its player is doing */
const at = (m: Match, here: { side: Slot; st: TeaStation }): [Shop["hands"][number], Watch] => { const i = TEA_STATIONS.indexOf(here.st); return [m.shops[here.side].hands[i]!, m.watch[here.side][i]!]; };
const places = (m: Match, t: number): [number, number] => [freePlaces(m.shops[0], m, t), freePlaces(m.shops[1], m, t)];
/** full bar, no order, not at work in this match, and the line is there */
const waits = (s: S, p: Player) => p.connected && (s.bar[p.id] ?? 0) >= TEA_BAR && !place(s, p.id) && !orderOf(s, p.id);
/** places that have been free for less than TEA_KEEP_MS, per shop */
const fresh = (m: Match, t: number) => m.shops.map((shop, side) => (freePlaces(shop, m, t) ? shop.queue.filter((g) => untouched(shop, g) && t < (m.since[`${side}:${g.id}`] ?? t) + TEA_KEEP_MS).length : 0)) as [number, number];
/** Who may take how many places now. A fresh one is kept for somebody without a drink so far, whoever has waited longest first; as many are called as there are places kept. */
function offer(s: S, m: Match, t: number): (id: string) => { free: [number, number]; turn: boolean } {
  const all = places(m, t), young = fresh(m, t), dry = s.players.filter((p) => waits(s, p) && !s.drink[p.id]).sort((a, b) => (s.full[a.id] ?? 0) - (s.full[b.id] ?? 0));
  const called = new Set(dry.slice(0, young[0] + young[1]).map((p) => p.id));
  // fewer called than places kept: the rest is for everybody, where there is most of it
  const rest: [number, number] = [all[0] - young[0], all[1] - young[1]];
  for (let n = young[0] + young[1] - called.size; n > 0; n--) { const k = all[0] - rest[0] >= all[1] - rest[1] ? 0 : 1; rest[k]++; }
  return (id) => (called.has(id) ? { free: all, turn: true } : { free: rest, turn: false });
}

function hand(s: S, ev: Extract<RoomEvent, { e: "tea" }>, now: number, told: Told): Step<S>["persist"] {
  const m = s.match, here = place(s, ev.playerId);
  if (!m || !here) return false;
  told.only = ev.playerId;
  const refuse = (why: TeaNo) => void (told.no = { id: ev.playerId, why });
  if (!running(s)) return refuse("closed"), false; // `did` stays: the phone may send it again when the clock runs
  if (ev.n <= (s.did[ev.playerId] ?? 0)) return false; // sent twice: the answer is the shop as it is
  s.did[ev.playerId] = ev.n;
  const why = stationOf(ev.do) !== here.st ? "station" : doIt(m.shops[here.side], m, ev.do, now - m.openAt);
  if (!why) acted(...at(m, here), now - m.openAt, ev.do.a === "give");
  if (why) refuse(why);
  if (!why || why === "wrong") told.sides.add(here.side);
  return "soft";
}
function wish(s: S, ev: Extract<RoomEvent, { e: "teaOrder" }>, now: number, out: Out[], told: Told): Step<S>["persist"] {
  const m = s.match, p = s.players.find((x) => x.id === ev.playerId);
  const no = (reason: "closed" | "cap") => (out.push({ to: "self", msg: { t: "rejected", qid: "order", reason } }), false);
  if (!p) return false;
  if (!m || !running(s) || place(s, p.id) || (s.bar[p.id] ?? 0) < TEA_BAR || orderOf(s, p.id)) return no("closed");
  if (!offer(s, m, now - m.openAt)(p.id).free[ev.shop] || !placeOrder(m.shops[ev.shop], m, now - m.openAt, p, ev.drink)) return no("cap");
  told.sides.add(ev.shop);
  out.push({ to: "self", msg: { t: "view", view: playerView(s, p.id)! } });
  return "soft";
}
function settle(s: S, ev: Extract<RoomEvent, { e: "teaSeat" | "teaName" }>, out: Out[]): Step<S>["persist"] {
  const i = teamOf(s, ev.playerId), x = s.teams[i];
  const no = (qid: string, reason: "invalid" | "dup" | "closed") => (out.push({ to: "self", msg: { t: "rejected", qid, reason } }), false);
  if (!x || s.phase !== "setup") return no(ev.e === "teaName" ? "name" : "seat", "closed");
  if (ev.e === "teaSeat") {
    const k = TEA_STATIONS.indexOf(ev.station);
    if (x.seats[k] !== null) return x.seats[k] === ev.playerId ? false : no("seat", "dup");
    x.seats = x.seats.map((id) => (id === ev.playerId ? null : id));
    x.seats[k] = ev.playerId;
  } else {
    if (!s.cfg.names || x.fixed) return no("name", "closed");
    const name = cleanShop(ev.name);
    if (!name) return no("name", "invalid");
    if (s.teams.some((y) => y !== x && y.name?.toLocaleLowerCase("vi") === name.toLocaleLowerCase("vi"))) return no("name", "dup");
    x.name = name;
  }
  for (const id of x.ids) out.push({ to: { player: id }, msg: { t: "view", view: playerView(s, id)! } });
  out.push({ to: "hostView" });
  return "soft";
}
function join(s: S, ev: Extract<RoomEvent, { e: "join" }>, now: number, out: Out[]): Step<S>["persist"] {
  // in the lobby a phone may keep the token of a join that was lost with a server restart
  const keep = s.phase === "lobby" && /^[0-9a-f]{32}$/.test(ev.token ?? "") ? ev.token! : ev.newToken;
  const known = s.players.some((p) => ev.token && p.token === ev.token);
  const p = joinPlayer(s, { ...ev, newToken: keep }, out, (b) => ({ ...b, rtt: DEFAULT_RTT, picked: !s.roster }));
  if (!p) return false;
  if (staged(s)) runOf(s, p.id, now);
  return known || s.phase === "lobby" ? "soft" : true;
}

// ---------- one step ----------
const deadline = (s: S): number | null => (s.pausedAt !== null ? null : s.phase === "open" ? s.match!.closesAt + TEA_GRACE_MS : s.until);
/** also what the projector asks for: the next step of a helper, the last seconds, places nobody has heard of */
function alarmAt(s: S): number | null {
  const m = s.match, end = deadline(s);
  if (s.phase !== "open" || !m || end === null) return end;
  const t = Math.min(nextStep(m.shops[0]), nextStep(m.shops[1]), m.late || m.decider ? Infinity : m.len - TEA_LAST_MS, ...m.watch.flatMap((l, side) => l.map((w, i) => nextLook(m.shops[side]!, i, w))), keptTill(s, m));
  return Math.min(end, m.openAt + t, s.free.owed ? s.free.at + FREE_MS : Infinity);
}

/** match time at which a place that is kept for somebody is for everybody */
function keptTill(s: S, m: Match): number {
  const t = s.free.t, till = Object.values(m.since).map((x) => x + TEA_KEEP_MS).filter((x) => x > t);
  return till.length && s.players.some((p) => waits(s, p) && !s.drink[p.id]) ? Math.min(...till) : Infinity;
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = cloneState(state), out: Out[] = [], told: Told = { sides: new Set(), no: null, only: null };
  let persist: Step<S>["persist"] = false;
  mend(s);
  const waiting = before(s);
  // what the helpers did before this event happened before it; never while the object wakes up, because nobody hears what that step says
  if (s.phase === "open" && s.match && ev.e !== "wake") {
    const m = s.match, t = clock(s, now) - m.openAt;
    for (const side of [0, 1] as const) if (advanceShop(m.shops[side], m, t)) told.sides.add(side), (s.touched = now);
    if (!m.late && isLate(m, t)) (m.late = true), told.sides.add(0).add(1);
    for (const side of help(s, t)) told.sides.add(side);
  }
  const helps = () => { if (s.match) for (const side of help(s, Math.max(0, clock(s, now) - s.match.openAt))) told.sides.add(side); };
  switch (ev.e) {
    case "join": {
      persist = join(s, ev, now, out);
      if (persist === false) break;
      helps();
      const p = ev.token ? s.players.find((x) => x.token === ev.token) : undefined, who = p ?? s.players.find((x) => x.id === ev.newId)!;
      out.push({ to: "self", msg: { t: "welcome", playerId: who.id, token: who.token, view: playerView(s, who.id)! } }, { to: "hostView" });
      break;
    }
    case "leave": {
      const p = s.players.find((x) => x.id === ev.playerId);
      if (!p) break;
      p.connected = false;
      helps();
      out.push({ to: "hostView" });
      break;
    }
    case "rtt": {
      const p = s.players.find((x) => x.id === ev.playerId);
      if (p) p.rtt = Math.round(Math.min(Math.max(ev.rtt, 0), 5000));
      break;
    }
    case "avatar": {
      const p = s.phase === "lobby" ? s.players.find((x) => x.id === ev.playerId) : undefined;
      if (!p) break;
      p.avatar = cleanAvatar(ev.avatar);
      out.push({ to: "self", msg: { t: "view", view: playerView(s, p.id)! } }, { to: "hostView" });
      persist = "soft";
      break;
    }
    case "answer": persist = answer(s, ev, now, out, told); break;
    case "tea": persist = hand(s, ev, now, told); break;
    case "teaOrder": persist = wish(s, ev, now, out, told); break;
    case "teaSeat":
    case "teaName": persist = settle(s, ev, out); break;
    case "wake":
      for (const x of ev.soft) {
        const kept = x.p as Player | undefined, p = s.players.find((y) => y.id === x.id);
        if (!kept || s.phase !== "lobby" || s.banned.includes(kept.token)) continue;
        if (p) p.avatar = kept.avatar;
        else s.players.push(kept);
      }
      if (!ev.restarted) for (const p of s.players) p.connected = ev.online.includes(p.id);
      break;
    case "presence":
      for (const p of s.players) p.connected = ev.online.includes(p.id);
      helps();
      out.push({ to: "hostView" });
      break;
    case "host":
      persist = hostCmd(s, ev.cmd, now, out);
      if (ev.cmd.t === "kick") helps();
      break;
    case "tick": {
      const end = deadline(s);
      if (end !== null && now >= end) {
        if (s.phase === "open") close(s, now, out);
        else if (s.phase === "enter") enter(s, "open", now, null, out);
        else next(s, now, out);
      } else if (now - s.touched < UNSAVED_MS) persist = "soft";
      break;
    }
  }
  // what has just been done may let a helper go, or leave nothing to do
  if (s.phase === "open" && ev.e !== "wake") helps();
  if (persist === "soft" && ev.e !== "tick") s.touched = now;
  if (s.phase !== state.phase || s.cur !== state.cur) persist = true;
  if (isActivity(ev)) s.lastActivity = now;
  tell(s, now, out, told, waiting);
  return { state: s, out, alarmAt: alarmAt(s), hardAlarmAt: deadline(s), persist };
}

/** who waits for a drink, and where they stand: when that changes their phone hears of it */
const before = (s: S) => new Map((staged(s)?.shops ?? []).flatMap((shop, side) => guests(shop).flatMap((g) => (g.who === null ? [] : [[g.who, { side: side as Slot, sat: g.sat, g }] as const]))));
function tell(s: S, now: number, out: Out[], told: Told, was: ReturnType<typeof before>) {
  const m = staged(s);
  if (!m) return;
  const is = before(s), all = out.some((o) => o.to === "views");
  for (const [id, x] of was) {
    const y = is.get(id);
    if ((y && y.sat === x.sat) || !s.players.some((p) => p.id === id)) continue;
    if (!y && s.phase === "open") {
      s.bar[id] = 0;
      s.drink[id] = { n: (s.drink[id]?.n ?? 0) + 1, shop: shopName(s, m.pair[x.side]), tea: x.g.tea, top: x.g.top, cov: x.g.cov };
    }
    if (!all) out.push({ to: { player: id }, msg: { t: "view", view: playerView(s, id)! } });
  }
  for (const side of [0, 1] as const) {
    const mates = s.teams[m.pair[side]]!.seats.filter((id) => id !== null), loud = told.sides.has(side) && !all;
    if (loud) out.push({ to: "host", msg: { t: "shop", side, shop: shopView(s, m, side, true) } });
    for (const id of mates)
      if (loud || (told.only === id && !all)) out.push({ to: { player: id }, msg: { t: "shop", side, shop: shopView(s, m, side, false), did: s.did[id] ?? 0, ...(told.no?.id === id ? { no: told.no.why } : {}) } });
  }
  if (s.phase !== "open") return;
  const t = Math.max(0, clock(s, now) - m.openAt), since: Match["since"] = {};
  // a place is as old as the order of the computer's that stands there; what somebody works on for a moment does not make it new again
  m.shops.forEach((shop, side) => shop.queue.forEach((g) => { const k = `${side}:${g.id}`; if (m.since[k] !== undefined) since[k] = m.since[k]!; else if (untouched(shop, g)) since[k] = t; }));
  m.since = since;
  s.free.t = t;
  const mine = offer(s, m, t), early = now - s.free.at < FREE_MS;
  s.free.owed = false;
  let said = false;
  for (const p of s.players) {
    if (!waits(s, p)) { delete s.free.told[p.id]; continue; }
    const x = mine(p.id), key = JSON.stringify(x), had = s.free.told[p.id];
    if (key === had) continue;
    // whose turn it is hears at once, the others at most once a second (`alarmAt` asks for what is held back)
    if (early && !all && !x.turn) { s.free.owed = true; continue; }
    s.free.told[p.id] = key;
    said ||= !x.turn;
    if (!all) out.push({ to: { player: p.id }, msg: { t: "free", ...x } });
  }
  if (said) s.free.at = now;
}

// ---------- views ----------
function shopView(s: S, m: Match, side: Slot, host: boolean): TeaShop {
  const { hands, tips: _, soldAt: _a, next: _b, id: _c, made: _d, packs: _e, dice: _f, side: _g, sold, money, ...x } = m.shops[side];
  const counted = s.phase === "count";
  return { ...x, help: hands.map(Boolean), sold: host && !counted && (m.late || s.phase === "closing") ? null : sold, money: counted ? money : null };
}
const theme = (s: S) => resolveTheme(s.quiz.theme, s.quiz.title);
function hostView(s: S): TeaHostView {
  const m = staged(s), n = node(s);
  const on = n && !["lobby", "setup", "podium", "ended"].includes(s.phase);
  return {
    role: "host",
    mode: "tea",
    phase: s.phase,
    code: s.code,
    title: s.quiz.title,
    theme: theme(s),
    pack: s.quiz.pack ?? null,
    locked: s.locked,
    players: roster(s),
    cfg: s.cfg,
    fit: fits(s),
    teams: s.teams,
    at: s.at,
    until: s.until,
    pausedAt: s.pausedAt,
    openAt: m?.openAt ?? 0,
    closesAt: m?.closesAt ?? 0,
    // the counts of the running match are in the tree once the host has shown them
    rounds: s.rounds.map(({ matches }) => ({ matches: matches.map((x) => (x === n && s.phase === "closing" ? { ...x, a: { ...x.a!, score: 0, time: 0 }, b: { ...x.b!, score: 0, time: 0 } } : x)) })),
    cur: s.cur,
    last: s.phase === "tree" ? s.last : null,
    decider: !!m?.decider,
    pair: on ? [Number(n.a!.id), Number(n.b!.id)] : null,
    shops: m ? [shopView(s, m, 0, true), shopView(s, m, 1, true)] : null,
    winner: s.phase === "count" ? m!.winner : null,
    champion: s.champion,
  };
}
function playerView(s: S, id: string): TeaPlayerView | null {
  const p = s.players.find((x) => x.id === id);
  if (!p) return null;
  const m = staged(s), n = node(s), here = place(s, id), k = teamOf(s, id), team = String(k), x = s.teams[k], r = s.runs[id], seed = seedOf(s, id);
  const on = n && !["lobby", "setup", "podium", "ended"].includes(s.phase), asks = s.phase === "enter" || s.phase === "open";
  const mine = orderOf(s, id), lost = s.rounds.some(({ matches }) => matches.some((y) => y.winner !== null && y.by !== "bye" && (y.winner ? y.a : y.b)?.id === String(k)));
  return {
    role: "play",
    mode: "tea",
    phase: s.phase,
    title: s.quiz.title,
    theme: theme(s),
    pack: s.quiz.pack ?? null,
    me: { id: p.id, name: p.name, avatar: p.avatar },
    cfg: s.cfg,
    until: s.until,
    pausedAt: s.pausedAt,
    openAt: m?.openAt ?? 0,
    closesAt: m?.closesAt ?? 0,
    decider: !!m?.decider,
    pair: on ? [n.a!.name, n.b!.name] : null,
    team: x
      ? {
          name: x.name,
          naming: s.phase === "setup" && s.cfg.names && !x.fixed,
          mates: x.ids.flatMap((y) => { const q = s.players.find((z) => z.id === y), i = x.seats.indexOf(y); return q ? [{ id: q.id, name: q.name, avatar: q.avatar, station: i < 0 ? null : TEA_STATIONS[i]! }] : []; }),
          station: TEA_STATIONS[x.seats.indexOf(id)] ?? null,
          alive: !lost,
          cups: s.phase === "podium" || s.phase === "ended" ? s.rounds.reduce((n, { matches }) => n + matches.reduce((k, y) => k + (y.a?.id === team ? y.a.score : y.b?.id === team ? y.b.score : 0), 0), 0) : null,
        }
      : null,
    side: here?.side ?? null,
    shop: here ? shopView(s, m!, here.side, false) : null,
    did: here ? (s.did[id] ?? 0) : 0,
    run: {
      n: r?.n ?? 0,
      right: r?.right ?? 0,
      ...(r && asks ? { ask: askOf(s.quiz, r, seed) } : {}),
      ...(r?.was && asks ? { was: { n: r.n - 1, ok: r.was.ok, ...(r.was.ok ? {} : { key: keyOf(s.quiz.questions[r.was.q]!, seed, r.n - 1) }) } } : {}),
    },
    guest: here || s.phase === "lobby"
      ? null
      : {
          bar: s.bar[id] ?? 0,
          ...(m && s.phase === "open" && m.since ? offer(s, m, s.free.t)(id) : { free: [0, 0] as [number, number], turn: false }),
          order: mine ? { shop: mine.side, tea: mine.g.tea, top: mine.g.top, cov: mine.g.cov, sat: mine.g.sat } : null,
          drink: s.drink[id] ?? null,
        },
    champion: s.champion !== null && s.champion === k,
  };
}

/** lobby only: in a match the projector's look every 4 s brings everything to storage (`touched`) */
function soft(s: S, id: string): Soft | null {
  const p = s.phase === "lobby" ? s.players.find((x) => x.id === id) : undefined;
  return p ? { id, p } : null;
}

/** `switchRoom`: the people the host picked are the teams, in theirs or in threes; whoever is too many is the class */
function seat(s: S, teams: Record<string, number> | null) {
  if (s.roster) {
    const ids = s.players.filter((p) => p.picked).map((p) => p.id), by: string[][] = [];
    ids.forEach((id, i) => (by[teams ? (teams[id] ?? 0) : Math.floor(i / TEA_TEAM)] ??= []).push(id));
    setTeams(s, by.filter((x) => x?.length));
  }
  s.roster = false;
}

function init(p: InitParams): S {
  const cfg = TeaConfigSchema.safeParse({ ...DEFAULT_TEA_CONFIG, ...p.settings });
  return {
    mode: "tea", code: p.code, quiz: seedQuiz(p.quiz, p.code), qi: 0, cfg: cfg.success ? cfg.data : DEFAULT_TEA_CONFIG,
    phase: "lobby", at: p.now, until: null, pausedAt: null, locked: false, roster: false, players: [], banned: [], teams: [],
    rounds: [], cur: 0, last: null, match: null, runs: {}, bar: {}, drink: {}, did: {}, full: {}, free: { told: {}, at: 0, t: 0, owed: false }, champion: null, touched: 0, lastActivity: p.now,
  };
}

export const tea: Mode<TeaState, TeaHostView, TeaPlayerView> = { id: "tea", init, reduce, hostView, playerView, alarmAt: deadline, soft, seat, shift, saveMs: SAVE_MS };
