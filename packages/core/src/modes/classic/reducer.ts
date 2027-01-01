/**
 * Classic quiz mode (docs/spec/protocol.md "Classic phases"):
 * lobby → boost? → intro → open → closed → reveal → explain? → board → (next) … → podium → awards → ended.
 * Pure: (state, event, now) => { state, out, alarmAt }. State is plain JSON (persisted as one row by the shell).
 */
import {
  BOOST_MS,
  DEFAULT_SETTINGS,
  ROOM_CAP,
  Settings as SettingsSchema,
  upgradeSettings,
  type BoostX,
  type HostCmd,
  type HostView,
  type Phase,
  type PlayerView,
  type PublicQuestion,
  type Settings,
  type You,
} from "../../protocol.js";
import { cleanAvatar } from "../../avatar.js";
import { orderCorrect, orderShown, seedQuiz } from "../../quiz/order.js";
import { CHOICE_IDS, hasChoices, type Question, type Quiz } from "../../quiz/schema.js";
import { answerMs, SONG_TAIL_MS } from "../../quiz/song.js";
import { acceptedElapsed, judge, lateGrace, MULT, parsePoint, streakBonus, type AnswerValue } from "../../scoring.js";
import { cleanName, normalizeAnswer, uniqueName } from "../../text-normalize.js";
import { resolveTheme } from "../../theme.js";
import { cloneState, type InitParams, type Mode, type Out, type RestoredAnswer, type RoomEvent, type Soft, type Step, type Typed } from "../types.js";
import { computeAwards, pickMoment, streakMark } from "./fun.js";

/** from this many right answers in a row a name carries a flame */
export const FLAME_FROM = 3;
/** ms between the `open` broadcast and pads enabling, so slow phones get the message in time */
export const OPEN_LEAD_MS = 400;
export const PROGRESS_EVERY_MS = 250;
export const DEFAULT_RTT = 200;
/** after a server restart an open question waits at least this long for phones to come back with their answers */
export const RECOVER_MS = 8000;
/** phones tell their place this long after the last question at the latest, when no host says `told` (rope 5 s, film 20 s, loading) */
export const TELL_MS = 45_000;
const BOARD_TOP = 5;
const CLIMBERS = 3;
const MAX_TAPS = 300;

export interface Player {
  id: string;
  name: string;
  token: string;
  score: number;
  streak: number;
  /** the streak before the latest closed question: the board shows it grow, or go out */
  wasStreak: number;
  bestStreak: number;
  correct: number;
  /** questions this player could have answered (scored) */
  answerable: number;
  answered: number;
  /** sum of elapsed over correct answers */
  fastSum: number;
  connected: boolean;
  rtt: number;
  /** first question index this player may answer (late join) */
  fromQi: number;
  worstRank: number;
  boardRank: number;
  you: You | null;
  avatar: string;
  /** sum of elapsed over every scored question; a miss counts the whole time */
  timeSum: number;
  /** class guesses: summed error in % and how many */
  guessErr: number;
  guessN: number;
  /** sum of rank changes, and places gained on the latest scored question */
  swing: number;
  lastClimb: number;
}
const FRESH = { score: 0, streak: 0, wasStreak: 0, bestStreak: 0, correct: 0, answerable: 0, answered: 0, fastSum: 0, worstRank: 0, boardRank: 0, you: null, avatar: "00000000", timeSum: 0, guessErr: 0, guessN: 0, swing: 0, lastClimb: 0 };

export interface Answer {
  value: AnswerValue;
  elapsed: number;
  correct: boolean;
  points: number;
}

export interface ClassicState {
  mode: "classic";
  code: string;
  quiz: Quiz;
  settings: Settings;
  phase: Phase;
  phaseAt: number;
  qi: number;
  locked: boolean;
  players: Player[];
  /** in the room but not in this game: outside `players`, so no count, ranking or wait ever sees them */
  watchers: Player[];
  /** the host picked who plays: whoever joins now watches */
  roster: boolean;
  /** names without a phone; only team modes show them */
  typed: Typed[];
  /** podium: the projector has shown who won */
  told: boolean;
  banned: string[];
  openAt: number;
  closesAt: number;
  /** when the open question actually closes (closesAt + late grace of the slowest connection) */
  closeAt: number;
  answers: Record<string, Answer>;
  reveal: HostView["reveal"];
  board: Omit<NonNullable<HostView["board"]>, "rest"> | null;
  awards: HostView["awards"];
  /** class guesses for the current question: player id → band 0–4 */
  guesses: Record<string, number>;
  moment: HostView["moment"];
  lastMoment: string | null;
  /** the previous board had a rare one: the next question gets none */
  lastRare: boolean;
  /** kinds of rare scene this game has shown, and the highest streak mark anybody has reached */
  rareShown: string[];
  topMark: number;
  /** sole leader at the previous board */
  leader: string | null;
  /** question the fewest got right: how many, and the quickest of them */
  hardest: { n: number; ids: string[] } | null;
  /** a mode decided the game: the podium comes after this question */
  finish: boolean;
  progressSentAt: number;
  progressDirty: boolean;
  /** the host stopped the clock at this moment: every deadline moves on by the length of the pause when it goes on */
  pausedAt: number | null;
  lastActivity: number;
}

type S = ClassicState;

// ---------- helpers ----------
const q = (s: S): Question | null => s.quiz.questions[s.qi] ?? null;
const isLast = (s: S) => s.finish || s.qi >= s.quiz.questions.length - 1;
const eligible = (s: S, p: Player) => p.fromQi <= s.qi;
export const scored = (qq: Question) => qq.type !== "info" && qq.points !== "none";
const boardHidden = (s: S) => {
  const n = s.quiz.questions.length;
  return s.qi >= n - Math.min(s.settings.hideBoardLast, Math.floor(n / 2));
};
/** ×2, ×3 or ×4 of a scored question, else null */
const boostOf = (qq: Question | null | undefined): BoostX | null => (qq && scored(qq) && MULT[qq.points] > 1 ? (MULT[qq.points] as BoostX) : null);
/** a step that ends by itself; in all others the class waits for the host anyway */
const clocked = (s: S) => s.phase !== "podium" && deadline(s) !== null;
/** before the first pad: nobody has answered yet, whoever joins now plays this question */
const starting = (s: S) => s.phase === "boost" || s.phase === "intro";

/** order: the items shuffled under letters (the shuffle is part of the question, the answer is not) */
function publicChoices(qq: Question): PublicQuestion["choices"] {
  if (hasChoices(qq)) return qq.choices.map((c) => ({ id: c.id, text: c.text, image: c.image }));
  if (qq.type === "order") return orderShown(qq).map((item, i) => ({ id: CHOICE_IDS[i]!, text: qq.items[item]!, image: null }));
  return [];
}

function publicQuestion(qq: Question): PublicQuestion {
  return {
    qid: qq.qid,
    type: qq.type,
    prompt: qq.prompt,
    media: qq.image,
    choices: publicChoices(qq),
    timeMs: qq.timeMs,
    points: qq.points,
    ...(qq.type === "info" ? { body: qq.body } : {}),
    ...(qq.type === "song" ? { audio: qq.audio } : {}),
  };
}

/** What a phone gets: pads only. The prompt, choice text, images and body stay on the projector (screen split). */
function phoneQuestion(qq: Question): PublicQuestion {
  const pq = publicQuestion(qq);
  // pinpoint is the one exception to the screen split: the phone needs the image to tap on
  // a song sounds only at the front: for the phone it is a question with one answer
  return { qid: pq.qid, type: qq.type === "song" ? "choice" : pq.type, prompt: "", media: qq.type === "pinpoint" ? qq.image : null, choices: pq.choices.map((c) => ({ id: c.id, text: "", image: null })), timeMs: answerMs(qq), points: pq.points };
}

/** Competition ranking (1,1,3), ties keep join order. */
export function ranking(players: readonly Player[]): { p: Player; rank: number }[] {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const out: { p: Player; rank: number }[] = [];
  sorted.forEach((p, i) => out.push({ p, rank: i > 0 && sorted[i - 1]!.score === p.score ? out[i - 1]!.rank : i + 1 }));
  return out;
}

const everyone = (s: S) => [...s.players, ...s.watchers];
const held = (s: S) => s.phase === "podium" && !s.told;

function waiting(s: S): Player[] {
  return s.players.filter((p) => p.connected && eligible(s, p) && !s.answers[p.id]);
}
function connectedEligible(s: S): number {
  return s.players.filter((p) => p.connected && eligible(s, p)).length;
}

function progressMsg(s: S): Out {
  return { to: "host", msg: { t: "progress", answered: Object.keys(s.answers).length, connected: connectedEligible(s) } };
}

// ---------- phase entries (mutate the draft s, push to out) ----------
/** A boosted question starts with its card; the intro follows by itself or on `next`. */
function enterQuestion(s: S, qi: number, now: number, out: Out[]) {
  s.qi = qi;
  s.phase = boostOf(q(s)) ? "boost" : "intro";
  s.phaseAt = now;
  s.answers = {};
  s.guesses = {};
  s.moment = null;
  s.reveal = null;
  s.board = null;
  s.openAt = 0;
  s.closesAt = 0;
  s.closeAt = 0;
  out.push({ to: "views" });
}

function nextQuestion(s: S, now: number, out: Out[]) {
  if (isLast(s)) enterPodium(s, now, out);
  else enterQuestion(s, s.qi + 1, now, out);
}

function enterIntro(s: S, now: number, out: Out[]) {
  s.phase = "intro";
  s.phaseAt = now;
  out.push({ to: "views" });
}

function enterOpen(s: S, now: number, out: Out[]) {
  const qq = q(s)!;
  s.phase = "open";
  s.phaseAt = now;
  s.openAt = now + OPEN_LEAD_MS;
  s.closesAt = s.openAt + answerMs(qq);
  const maxRtt = Math.max(0, ...s.players.filter((p) => p.connected && eligible(s, p)).map((p) => p.rtt));
  // a song: gong and answer come 0.5 s after its last note, to the moment; that silence is the grace of slow phones
  s.closeAt = s.closesAt + (qq.type === "song" ? 0 : lateGrace(maxRtt));
  s.progressSentAt = 0;
  s.progressDirty = false;
  out.push({ to: "views" });
}

function enterClosed(s: S, now: number, out: Out[]) {
  const qq = q(s)!;
  s.phase = "closed";
  s.phaseAt = now;
  for (const p of s.players) p.wasStreak = p.streak;
  if (scored(qq)) {
    const before = new Map(ranking(s.players).map(({ p, rank }) => [p.id, rank]));
    for (const p of s.players) {
      if (!eligible(s, p)) continue;
      const a = s.answers[p.id];
      p.answerable++;
      let gained = 0;
      p.timeSum += a ? a.elapsed : answerMs(qq);
      if (a) p.answered++;
      if (a?.correct) {
        p.streak++;
        p.bestStreak = Math.max(p.bestStreak, p.streak);
        p.correct++;
        p.fastSum += a.elapsed;
        gained = a.points + streakBonus(p.streak);
      } else {
        p.streak = 0;
        gained = a?.points ?? 0; // partial credit on checkboxes
      }
      p.score += gained;
      p.you = { qid: qq.qid, correct: a ? a.correct : false, points: gained, total: p.score, rank: null, streak: p.streak };
    }
    for (const { p, rank } of ranking(s.players)) {
      p.worstRank = Math.max(p.worstRank, rank);
      p.lastClimb = before.get(p.id)! - rank;
      p.swing += Math.abs(p.lastClimb);
    }
    const right = Object.entries(s.answers).filter(([, a]) => a.correct).sort((a, b) => a[1].elapsed - b[1].elapsed);
    if (right.length && (!s.hardest || right.length < s.hardest.n)) s.hardest = { n: right.length, ids: right.slice(0, 3).map(([id]) => id) };
  }
  s.reveal = computeReveal(s, qq);
  out.push({ to: "views" }, progressMsg(s));
}

/** The open question ends. A song that has run to its end is revealed at once; one that ends early stays `closed` while the music goes out. */
function endOpen(s: S, now: number, out: Out[]) {
  const over = q(s)!.type === "song" && now >= s.closesAt;
  enterClosed(s, now, out);
  if (over) enterReveal(s, now, out);
}
/** ms from `closed` to the answer, 0 = the host decides. A song that ends early is never later than one that ends by itself */
const closedFor = (s: S) => (q(s)?.type === "song" ? Math.min(SONG_TAIL_MS, Math.max(1, s.closesAt - s.phaseAt)) : s.settings.closedMs);

function computeReveal(s: S, qq: Question): NonNullable<HostView["reveal"]> {
  const answers = Object.values(s.answers);
  let distribution: Record<string, number> = {};
  if (hasChoices(qq)) {
    for (const c of qq.choices) distribution[c.id] = 0;
    for (const a of answers) for (const v of Array.isArray(a.value) ? a.value : [a.value]) distribution[v] = (distribution[v] ?? 0) + 1;
  } else if (qq.type === "text") {
    const counts = new Map<string, number>(); // typed text as a key: "constructor" must not find Object's own
    for (const a of answers) {
      const k = normalizeAnswer(String(a.value));
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    distribution = Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]).slice(0, 8));
  }
  let taps: [number, number][] = [];
  if (qq.type === "order") {
    const right = orderCorrect(qq);
    for (const id of right) distribution[id] = 0;
    for (const a of answers) if (Array.isArray(a.value)) a.value.forEach((v, i) => right[i] === v && (distribution[v] = (distribution[v] ?? 0) + 1));
  } else if (qq.type === "pinpoint") {
    taps = answers.map((a) => parsePoint(a.value)).filter((x): x is [number, number] => !!x).slice(0, MAX_TAPS);
  }
  return {
    correct: hasChoices(qq) ? qq.choices.filter((c) => c.correct).map((c) => c.id) : qq.type === "order" ? orderCorrect(qq) : [],
    accept: qq.type === "text" ? qq.accept : [],
    regions: qq.type === "pinpoint" ? qq.regions : [],
    taps,
    distribution,
    correctCount: answers.filter((a) => a.correct).length,
    answered: answers.length,
    guess: null,
  };
}

/** closed → reveal: the class's guess next to the real share of right answers among those present */
function enterReveal(s: S, now: number, out: Out[]) {
  s.phase = "reveal";
  s.phaseAt = now;
  const bands = Object.entries(s.guesses);
  if (bands.length && s.reveal) {
    const present = s.players.filter((p) => eligible(s, p) && (p.connected || s.answers[p.id])).length;
    const real = (100 * s.reveal.correctCount) / Math.max(1, present, s.reveal.answered);
    for (const [id, band] of bands) {
      const p = s.players.find((x) => x.id === id);
      if (!p) continue;
      p.guessErr += Math.abs(band * 20 + 10 - real);
      p.guessN++;
    }
    s.reveal.guess = { avg: Math.round(bands.reduce((a, [, b]) => a + b * 20 + 10, 0) / bands.length), real: Math.round(real), n: bands.length };
  }
  out.push({ to: "views" });
}

function enterBoard(s: S, now: number, out: Out[]) {
  s.phase = "board";
  s.phaseAt = now;
  const hidden = boardHidden(s);
  const ranked = ranking(s.players);
  const qid = q(s)?.qid ?? null;
  const delta = (p: Player) => (p.you?.qid === qid ? p.you.points : 0);
  const climbers = ranked
    .filter(({ p, rank }) => p.boardRank > 0 && rank < p.boardRank)
    .sort((a, b) => b.p.boardRank - b.rank - (a.p.boardRank - a.rank))
    .slice(0, CLIMBERS)
    .map(({ p, rank }) => ({ id: p.id, name: p.name, from: p.boardRank, to: rank }));
  s.board = {
    hidden,
    top: hidden ? [] : ranked.slice(0, BOARD_TOP).map(({ p, rank }) => ({ id: p.id, name: p.name, score: p.score, rank, delta: delta(p) })),
    climbers: hidden ? [] : climbers,
  };
  const lead = ranked[0] && ranked[0].p.score > 0 && ranked[1]?.rank !== 1 ? ranked[0].p : null;
  // modes with their own ranking, and a hidden board, must not announce the score leader
  const showLead = !hidden && ((s.mode as string) === "classic" || (s.mode as string) === "team");
  s.moment = pickMoment(s, { ranks: !hidden && (s.mode as string) === "classic", lead: showLead && lead && s.leader && lead.id !== s.leader ? lead : null });
  s.lastMoment = s.moment?.id ?? null;
  s.lastRare = !!s.moment?.rare;
  if (s.moment?.rare) s.rareShown.push(s.moment.id);
  for (const p of s.players) s.topMark = Math.max(s.topMark, streakMark(p.streak));
  if (lead) s.leader = lead.id;
  for (const { p, rank } of ranked) {
    p.boardRank = rank;
    if (p.you?.qid === qid) p.you = { ...p.you, rank: hidden ? null : rank, total: p.score };
  }
  out.push({ to: "views" });
  if (s.settings.phoneResult === "atBoard") {
    for (const p of s.players) if (p.you?.qid === qid && p.you) out.push({ to: { player: p.id }, msg: { t: "you", ...p.you } });
  }
}

export function enterPodium(s: S, now: number, out: Out[]) {
  s.phase = "podium";
  s.phaseAt = now;
  s.reveal = null;
  s.board = null;
  s.moment = null;
  s.told = false;
  for (const { p, rank } of ranking(s.players)) p.you = { qid: null, correct: null, points: 0, total: p.score, rank, streak: p.streak };
  out.push({ to: "views" });
}

/** The projector has shown the end (or time is up): now the phones say their place too. */
function tell(s: S, out: Out[]) {
  if (!held(s)) return;
  s.told = true;
  out.push({ to: "views" });
  if (s.settings.phoneResult === "atBoard") for (const p of s.players) if (p.you) out.push({ to: { player: p.id }, msg: { t: "you", ...p.you } });
}

function enterEnded(s: S, now: number, out: Out[]) {
  s.pausedAt = null;
  tell(s, out);
  s.phase = "ended";
  s.phaseAt = now;
  out.push({ to: "views" });
}

// ---------- commands ----------
function pause(s: S, on: boolean, now: number, out: Out[]) {
  if (on === (s.pausedAt !== null) || (on && !clocked(s))) return;
  if (on) {
    s.pausedAt = now;
    s.progressDirty = false; // the view says the same
  } else {
    const ms = now - s.pausedAt!;
    s.pausedAt = null;
    shift(s, ms);
  }
  out.push({ to: "views" });
  if (!on) maybeAllAnswered(s, now, out); // somebody may have left meanwhile
}
function advance(s: S, now: number, out: Out[]) {
  const qq = q(s);
  switch (s.phase) {
    case "lobby":
      return enterQuestion(s, 0, now, out);
    case "boost":
      return enterIntro(s, now, out);
    case "intro":
      return qq!.type === "info" ? nextQuestion(s, now, out) : enterOpen(s, now, out);
    case "open":
      return endOpen(s, now, out);
    case "closed":
      return enterReveal(s, now, out);
    case "reveal":
      if (qq!.explain) {
        s.phase = "explain";
        s.phaseAt = now;
        return void out.push({ to: "views" });
      }
      return enterBoard(s, now, out);
    case "explain":
      return enterBoard(s, now, out);
    case "board":
      return nextQuestion(s, now, out);
    case "podium":
      tell(s, out);
      s.phase = "awards";
      s.phaseAt = now;
      s.awards = computeAwards(s);
      return void out.push({ to: "views" });
    case "awards":
      return enterEnded(s, now, out);
    case "ended":
      return;
  }
}

function hostCmd(s: S, cmd: HostCmd, now: number, out: Out[]) {
  switch (cmd.t) {
    case "start":
      if (s.phase === "lobby") enterQuestion(s, 0, now, out);
      return;
    case "pause":
      return pause(s, cmd.on, now, out);
    case "next":
      return s.pausedAt === null ? advance(s, now, out) : undefined;
    case "told":
      return tell(s, out);
    case "endQuestion":
      if (s.phase === "open") {
        pause(s, false, now, []);
        if (s.phase === "open") endOpen(s, now, out);
      }
      return;
    case "skip":
      pause(s, false, now, []);
      if (starting(s) || s.phase === "open" || s.phase === "closed") {
        // closed already scored: keep scores, just move on; intro/open: discard answers
        s.answers = {};
        nextQuestion(s, now, out);
      }
      return;
    case "lockRoom":
      s.locked = cmd.on;
      return void out.push({ to: "views" });
    case "kick": {
      const p = everyone(s).find((x) => x.id === cmd.playerId);
      if (!p) return;
      s.players = s.players.filter((x) => x !== p);
      s.watchers = s.watchers.filter((x) => x !== p);
      s.banned.push(p.token);
      delete s.answers[p.id];
      delete s.guesses[p.id];
      out.push({ to: { player: p.id }, msg: { t: "kicked" }, close: true }, { to: "views" });
      return maybeAllAnswered(s, now, out);
    }
    case "settings": {
      const merged = SettingsSchema.safeParse({ ...s.settings, ...upgradeSettings(cmd.settings) });
      if (merged.success) s.settings = merged.data;
      return void out.push({ to: "views" });
    }
    case "end":
      if (s.phase !== "ended") enterEnded(s, now, out);
      return;
  }
}

function maybeAllAnswered(s: S, now: number, out: Out[]) {
  if (s.phase !== "open" || s.pausedAt !== null || connectedEligible(s) === 0 || waiting(s).length > 0) return;
  // without the projector (modes/host.ts) nothing closes: it does when it is back
  if ((s as { away?: unknown }).away) s.closeAt = Math.min(s.closeAt, now);
  else endOpen(s, now, out);
}

function join(s: S, ev: Extract<RoomEvent, { e: "join" }>, now: number, out: Out[]): Step<S>["persist"] {
  const err = (code: "locked" | "full" | "kicked" | "ended" | "started" | "name") => {
    out.push({ to: "self", msg: { t: "error", code }, close: code !== "name" });
    return false;
  };
  if (ev.token && s.banned.includes(ev.token)) return err("kicked");
  const known = ev.token ? everyone(s).find((p) => p.token === ev.token) : undefined;
  let p = known;
  if (!p) {
    if (s.phase === "ended") return err("ended");
    if (s.locked) return err("locked");
    if (s.phase !== "lobby" && !s.settings.lateJoin && !s.roster) return err("started");
    if (everyone(s).length >= ROOM_CAP) return err("full");
    const name = cleanName(ev.name);
    if (!name) return err("name");
    p = {
      ...FRESH,
      id: ev.newId,
      name: uniqueName(name, [...everyone(s), ...s.typed].map((x) => x.name)),
      // in the lobby a phone may keep the token of a join that was lost with a server restart
      token: s.phase === "lobby" && /^[0-9a-f]{32}$/.test(ev.token ?? "") ? ev.token! : ev.newToken,
      avatar: cleanAvatar(ev.avatar ?? ""),
      connected: true,
      rtt: DEFAULT_RTT,
      fromQi: s.phase === "lobby" ? 0 : starting(s) ? s.qi : s.qi + 1,
    };
    (s.roster ? s.watchers : s.players).push(p);
  }
  p.connected = true;
  if (known && ev.last) restore(s, p, ev.last);
  out.push({ to: "self", msg: { t: "welcome", playerId: p.id, token: p.token, view: playerView(s, p.id)! } }, { to: "hostView" });
  maybeAllAnswered(s, now, out);
  return known || s.phase === "lobby" ? "soft" : true;
}

const judgeOpts = (s: S) => ({ partial: s.settings.partial, ignoreDiacritics: s.settings.ignoreDiacritics });
/** elapsed used for points: with the speed setting off everyone counts as instant */
const pointsElapsed = (s: S, elapsed: number) => (s.settings.speed ? elapsed : 0);

/** Put back an answer that was already acked (receipt or socket attachment): no clock checks. */
function restore(s: S, p: Player, a: { qid: string; value: AnswerValue; elapsed: number }) {
  const qq = q(s);
  if (!qq || qq.qid !== a.qid || s.phase !== "open" || !eligible(s, p) || s.answers[p.id]) return;
  const j = judge(qq, a.value, pointsElapsed(s, a.elapsed), judgeOpts(s));
  if (j) s.answers[p.id] = { value: a.value, elapsed: a.elapsed, correct: j.correct, points: j.points };
}

function wake(s: S, ev: Extract<RoomEvent, { e: "wake" }>, now: number) {
  // rooms saved by an older version lack newer fields
  s.settings = { ...DEFAULT_SETTINGS, ...upgradeSettings(s.settings) };
  s.guesses ??= {};
  s.moment ??= null;
  s.lastMoment ??= null;
  s.lastRare ??= false;
  s.rareShown ??= [];
  s.topMark ??= 0;
  s.leader ??= null;
  s.hardest ??= null;
  s.finish ??= false;
  s.watchers ??= [];
  s.roster ??= false;
  s.typed ??= [];
  s.told ??= true;
  s.pausedAt ??= null;
  s.players = s.players.map((p) => ({ ...FRESH, ...p }));
  for (const x of ev.soft) {
    const late = x.w as Player | undefined; // joined a game that others play
    if (late && s.phase === "lobby" && !s.banned.includes(late.token)) s.watchers = [...s.watchers.filter((y) => y.id !== late.id), late];
    let p = s.players.find((y) => y.id === x.id);
    const kept = x.p as Player | undefined;
    if (kept && s.phase === "lobby" && !s.banned.includes(kept.token)) {
      if (p) p.avatar = kept.avatar;
      else s.players.push((p = kept));
    }
    if (!p) continue;
    if (x.a) restore(s, p, x.a as RestoredAnswer);
    const g = x.g as { qid: string; band: number } | undefined;
    if (g && g.qid === q(s)?.qid && (s.phase === "open" || s.phase === "closed")) s.guesses[p.id] ??= g.band;
  }
  if (!ev.restarted) presence(s, ev.online);
  else if (s.phase === "open") s.closeAt = Math.max(s.closeAt, (s.pausedAt ?? now) + RECOVER_MS);
}
function presence(s: S, online: readonly string[]) {
  const on = new Set(online);
  for (const p of everyone(s)) p.connected = on.has(p.id);
}

/** Everything about this player that a soft step leaves out of storage. */
function soft(s: S, playerId: string): Soft | null {
  const w = s.watchers.find((x) => x.id === playerId);
  if (w) return { id: w.id, ...(s.phase === "lobby" ? { w } : {}) };
  const p = s.players.find((x) => x.id === playerId);
  if (!p) return null;
  const qid = q(s)?.qid;
  const a = s.answers[p.id];
  const g = s.guesses[p.id];
  return { id: p.id, ...(s.phase === "lobby" ? { p } : {}), ...(a ? { a: { qid, value: a.value, elapsed: a.elapsed } } : {}), ...(g !== undefined ? { g: { qid, band: g } } : {}) };
}

function guess(s: S, ev: Extract<RoomEvent, { e: "guess" }>): boolean {
  if (s.pausedAt !== null || !guessOn(s) || q(s)?.qid !== ev.qid || !s.answers[ev.playerId]) return false;
  s.guesses[ev.playerId] = ev.band;
  return true;
}
const guessOn = (s: S) => s.settings.guess && (s.phase === "open" || s.phase === "closed") && q(s)?.type !== "info";

function answer(s: S, ev: Extract<RoomEvent, { e: "answer" }>, now: number, out: Out[]): Step<S>["persist"] {
  const reject = (reason: "closed" | "stale" | "late" | "dup" | "invalid" | "lateJoin") => {
    out.push({ to: "self", msg: { t: "rejected", qid: ev.qid, reason } });
    return false;
  };
  const p = s.players.find((x) => x.id === ev.playerId);
  const qq = q(s);
  if (!p || !qq) return false;
  if (qq.qid !== ev.qid) return reject("stale");
  if (s.phase !== "open" || s.pausedAt !== null) return reject("closed");
  if (!eligible(s, p)) return reject("lateJoin");
  if (s.answers[p.id]) return reject("dup");
  if (now > s.closesAt + lateGrace(p.rtt)) return reject("late");
  const elapsed = acceptedElapsed(ev.elapsed, now, s.openAt, p.rtt, answerMs(qq));
  const j = judge(qq, ev.value, pointsElapsed(s, elapsed), judgeOpts(s));
  if (!j) return reject("invalid");
  s.answers[p.id] = { value: ev.value, elapsed, correct: j.correct, points: j.points };
  out.push({ to: "self", msg: { t: "locked", qid: qq.qid } });
  s.progressDirty = true;
  if (now - s.progressSentAt >= PROGRESS_EVERY_MS) flushProgress(s, now, out);
  maybeAllAnswered(s, now, out);
  return "soft";
}

function flushProgress(s: S, now: number, out: Out[]) {
  s.progressDirty = false;
  s.progressSentAt = now;
  out.push(progressMsg(s));
}

function tick(s: S, now: number, out: Out[]) {
  if (s.pausedAt !== null) return;
  if (s.phase === "boost" && now >= s.phaseAt + BOOST_MS) enterIntro(s, now, out);
  else if (s.phase === "intro" && s.settings.introMs > 0 && q(s)?.type !== "info" && now >= s.phaseAt + s.settings.introMs) enterOpen(s, now, out);
  else if (s.phase === "open" && now >= s.closeAt) endOpen(s, now, out);
  else if (s.phase === "closed" && closedFor(s) > 0 && now >= s.phaseAt + closedFor(s)) advance(s, now, out);
  else if (held(s) && now >= s.phaseAt + TELL_MS) tell(s, out);
  if (s.phase === "open" && s.progressDirty && now >= s.progressSentAt + PROGRESS_EVERY_MS) flushProgress(s, now, out);
}

// ---------- views ----------
const OVER: ReadonlySet<Phase> = new Set(["podium", "awards", "ended"]);
/** the Worker resolves the colour by quiz id when the room opens; a quiz without an id goes by its title */
const theme = (s: S) => resolveTheme(s.quiz.theme, s.quiz.title);
const boost = (s: S): HostView["boost"] => {
  const x = s.phase === "boost" ? boostOf(q(s)) : null;
  return x && { x, at: s.phaseAt };
};
/** the cut the projector should have before it is needed */
function nextSong(s: S): { nextSong?: string } {
  const n = OVER.has(s.phase) ? null : s.quiz.questions[s.phase === "boost" ? s.qi : s.qi + 1];
  return n?.type === "song" && n.audio ? { nextSong: n.audio } : {};
}
/** The question is scored when it closes; until the reveal the host sees the scores from before it. */
function hostView(s: S): HostView {
  const qq = q(s);
  const flame = (id: string) => {
    const p = s.players.find((x) => x.id === id);
    return p && Math.max(p.streak, p.wasStreak) >= FLAME_FROM ? { streak: p.streak, was: p.wasStreak } : {};
  };
  const top = s.board?.top ?? [];
  const showQ = qq && s.phase !== "lobby" && s.phase !== "boost" && s.phase !== "podium" && s.phase !== "awards" && s.phase !== "ended";
  return {
    role: "host",
    phase: s.phase,
    code: s.code,
    title: s.quiz.title,
    theme: theme(s),
    pack: s.quiz.pack ?? null,
    locked: s.locked,
    settings: s.settings,
    players: s.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, score: p.score - (s.phase === "closed" && p.you?.qid === qq?.qid ? p.you!.points : 0), connected: p.connected })),
    watchers: s.watchers.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected })),
    qi: s.qi,
    total: s.quiz.questions.length,
    question: showQ ? publicQuestion(qq) : null,
    boost: boost(s),
    pausedAt: s.pausedAt,
    nextBoost: OVER.has(s.phase) || isLast(s) ? null : boostOf(s.quiz.questions[s.qi + 1]),
    ...nextSong(s),
    openAt: s.openAt,
    closesAt: s.closesAt,
    answered: Object.keys(s.answers).length,
    connected: connectedEligible(s),
    reveal: s.phase === "reveal" || s.phase === "explain" ? s.reveal : null,
    explain: s.phase === "explain" ? (qq?.explain ?? null) : null,
    board:
      s.phase === "board" && s.board
        ? {
            ...s.board,
            top: top.map((r) => ({ ...r, ...flame(r.id) })),
            rest: s.board.hidden
              ? []
              : ranking(s.players)
                  .filter(({ p }) => !top.some((r) => r.id === p.id))
                  .map(({ p, rank }) => ({ id: p.id, name: p.name, score: p.score, rank, delta: p.you?.qid === qq?.qid ? p.you!.points : 0, ...flame(p.id) })),
          }
        : null,
    moment: s.phase === "board" ? s.moment : null,
    podium:
      s.phase === "podium" || s.phase === "awards" || s.phase === "ended"
        ? ranking(s.players)
            .slice(0, 3)
            .map(({ p, rank }) => ({ id: p.id, name: p.name, score: p.score, rank, delta: 0 }))
        : null,
    awards: s.phase === "awards" || s.phase === "ended" ? s.awards : null,
  };
}

const WATCH_TOP = 3;
/** the projector shows (or has shown) the ranking: a phone that only watches may too */
const topShown = (s: S) => (s.phase === "board" ? !boardHidden(s) : OVER.has(s.phase) && !held(s));

function playerView(s: S, playerId: string): PlayerView | null {
  const p = everyone(s).find((x) => x.id === playerId);
  if (!p) return null;
  const watch = s.watchers.includes(p);
  const qq = q(s);
  const live = s.phase === "intro" || s.phase === "open" || s.phase === "closed";
  const showYou = !watch && !held(s) && s.settings.phoneResult === "atBoard" && (s.phase === "board" || s.phase === "podium" || s.phase === "awards" || s.phase === "ended");
  const mine = live || s.phase === "reveal" || s.phase === "explain" ? s.answers[p.id] : undefined;
  return {
    role: "play",
    phase: s.phase,
    title: [...s.quiz.title].slice(0, 60).join(""),
    theme: theme(s),
    pack: s.quiz.pack ?? null,
    qi: s.qi,
    total: s.quiz.questions.length,
    question: live && qq && !watch ? phoneQuestion(qq) : null,
    boost: boost(s),
    boosts: s.phase === "lobby" ? ([2, 3, 4] as const).filter((x) => s.quiz.questions.some((qq) => boostOf(qq) === x)) : [],
    openAt: s.openAt,
    closesAt: s.closesAt,
    // answers stay in the state until the next intro, so a phone that answered still knows it at reveal/explain
    answered: !!mine,
    myAnswer: mine?.value ?? null,
    canGuess: guessOn(s) && !watch,
    myGuess: s.guesses[p.id] ?? null,
    eligible: !watch && eligible(s, p),
    me: { id: p.id, name: p.name, avatar: p.avatar },
    you: showYou ? p.you : null,
    // left out when they say nothing: a phone frame stays under 1 KB
    ...(s.pausedAt !== null ? { pausedAt: s.pausedAt } : {}),
    ...(held(s) ? { held: true } : {}),
    ...(watch ? { watch: { top: topShown(s) ? ranking(s.players).slice(0, WATCH_TOP).map(({ p: x }) => ({ name: x.name, score: x.score })) : [] } } : {}),
  };
}

/** the real deadlines, without the progress flush */
function deadline(s: S): number | null {
  const qq = q(s);
  const t: number[] = [];
  if (s.phase === "boost") t.push(s.phaseAt + BOOST_MS);
  if (s.phase === "intro" && s.settings.introMs > 0 && qq?.type !== "info") t.push(s.phaseAt + s.settings.introMs);
  if (s.phase === "open") t.push(s.closeAt);
  if (s.phase === "closed" && closedFor(s) > 0) t.push(s.phaseAt + closedFor(s));
  if (held(s)) t.push(s.phaseAt + TELL_MS);
  return t.length ? Math.min(...t) : null;
}
function alarmAt(s: S): number | null {
  if ((s.pausedAt ?? null) !== null) return null;
  const d = deadline(s);
  return s.phase === "open" && s.progressDirty ? Math.min(d!, s.progressSentAt + PROGRESS_EVERY_MS) : d;
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = cloneState(state);
  const out: Out[] = [];
  let persist: Step<S>["persist"] = true;
  switch (ev.e) {
    case "join":
      persist = join(s, ev, now, out);
      break;
    case "leave": {
      const p = everyone(s).find((x) => x.id === ev.playerId);
      if (p) {
        p.connected = false;
        out.push({ to: "hostView" });
        maybeAllAnswered(s, now, out);
      }
      persist = false; // who is online is read from the sockets after a wake

      break;
    }
    case "rtt": {
      const p = s.players.find((x) => x.id === ev.playerId);
      if (p) p.rtt = Math.round(Math.min(Math.max(ev.rtt, 0), 5000));
      persist = false;
      break;
    }
    case "answer":
      persist = answer(s, ev, now, out);
      break;
    case "guess":
      persist = guess(s, ev) ? "soft" : false;
      break;
    case "avatar": {
      const p = s.phase === "lobby" ? everyone(s).find((x) => x.id === ev.playerId) : undefined;
      if (p) {
        p.avatar = cleanAvatar(ev.avatar);
        out.push({ to: "self", msg: { t: "view", view: playerView(s, p.id)! } }, { to: "hostView" });
      }
      persist = p ? "soft" : false;
      break;
    }
    case "wake":
      wake(s, ev, now);
      persist = false;
      break;
    case "presence":
      presence(s, ev.online);
      out.push({ to: "hostView" });
      maybeAllAnswered(s, now, out);
      persist = false;
      break;
    case "host":
      hostCmd(s, ev.cmd, now, out);
      break;
    case "tick":
      tick(s, now, out);
      persist = false;
      break;
    default:
      persist = false;
  }
  if (s.phase !== state.phase || s.qi !== state.qi) persist = true; // every transition is saved
  if (!["tick", "rtt", "wake", "presence"].includes(ev.e)) s.lastActivity = now;
  return { state: s, out, alarmAt: alarmAt(s), hardAlarmAt: s.pausedAt === null ? deadline(s) : null, persist };
}

function init(p: InitParams): S {
  const settings = SettingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...upgradeSettings(p.settings ?? {}) });
  return {
    mode: "classic",
    code: p.code,
    quiz: seedQuiz(p.quiz, p.code),
    settings: settings.success ? settings.data : DEFAULT_SETTINGS,
    phase: "lobby",
    phaseAt: p.now,
    qi: -1,
    locked: false,
    players: [],
    watchers: [],
    roster: false,
    typed: [],
    told: true,
    banned: [],
    openAt: 0,
    closesAt: 0,
    closeAt: 0,
    answers: {},
    reveal: null,
    board: null,
    awards: null,
    guesses: {},
    moment: null,
    lastMoment: null,
    lastRare: false,
    rareShown: [],
    topMark: 0,
    leader: null,
    hardest: null,
    finish: false,
    progressSentAt: 0,
    progressDirty: false,
    pausedAt: null,
    lastActivity: p.now,
  };
}

/** the projector was away: every clock goes on where it stopped */
function shift(s: S, ms: number): S {
  for (const k of ["phaseAt", "openAt", "closesAt", "closeAt", "progressSentAt", "pausedAt"] as const) if (s[k]) s[k] += ms;
  return s;
}

export const classic: Mode<ClassicState, HostView, PlayerView> = { id: "classic", init, reduce, hostView, playerView, alarmAt, soft, shift };
