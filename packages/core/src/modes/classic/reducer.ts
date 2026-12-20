/**
 * Classic quiz mode (docs/spec/protocol.md "Classic phases"):
 * lobby → intro → open → closed → reveal → explain? → board → (next) … → podium → awards → ended.
 * Pure: (state, event, now) => { state, out, alarmAt }. State is plain JSON (persisted as one row by the shell).
 */
import {
  DEFAULT_SETTINGS,
  ROOM_CAP,
  Settings as SettingsSchema,
  type HostCmd,
  type HostView,
  type Phase,
  type PlayerView,
  type PublicQuestion,
  type Settings,
  type You,
} from "../../protocol.js";
import { orderCorrect, orderShown, seedQuiz } from "../../quiz/order.js";
import { CHOICE_IDS, type Question, type Quiz } from "../../quiz/schema.js";
import { acceptedElapsed, judge, lateGrace, parsePoint, streakBonus, type AnswerValue } from "../../scoring.js";
import { cleanName, normalizeAnswer, uniqueName } from "../../text-normalize.js";
import type { InitParams, Mode, Out, RoomEvent, Step } from "../types.js";

/** ms between the `open` broadcast and pads enabling, so slow phones get the message in time */
export const OPEN_LEAD_MS = 400;
export const PROGRESS_EVERY_MS = 250;
export const DEFAULT_RTT = 200;
const BOARD_TOP = 5;
const CLIMBERS = 3;
const MAX_TAPS = 300;

export interface Player {
  id: string;
  name: string;
  token: string;
  score: number;
  streak: number;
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
}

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
  banned: string[];
  openAt: number;
  closesAt: number;
  /** when the open question actually closes (closesAt + late grace of the slowest connection) */
  closeAt: number;
  answers: Record<string, Answer>;
  reveal: HostView["reveal"];
  board: HostView["board"];
  awards: HostView["awards"];
  progressSentAt: number;
  progressDirty: boolean;
  lastActivity: number;
}

type S = ClassicState;

// ---------- helpers ----------
const q = (s: S): Question | null => s.quiz.questions[s.qi] ?? null;
const isLast = (s: S) => s.qi >= s.quiz.questions.length - 1;
const eligible = (s: S, p: Player) => p.fromQi <= s.qi;
const scored = (qq: Question) => qq.type !== "info" && qq.points !== "none";
const boardHidden = (s: S) => s.settings.hideBoardBeforeFinal && s.qi >= s.quiz.questions.length - 3;

/** order: the items shuffled under letters (the shuffle is part of the question, the answer is not) */
function publicChoices(qq: Question): PublicQuestion["choices"] {
  if (qq.type === "choice" || qq.type === "multi") return qq.choices.map((c) => ({ id: c.id, text: c.text, image: c.image }));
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
  };
}

/** What a phone gets: pads only. The prompt, choice text, images and body stay on the projector (screen split). */
function phoneQuestion(qq: Question): PublicQuestion {
  const pq = publicQuestion(qq);
  // pinpoint is the one exception to the screen split: the phone needs the image to tap on
  return { qid: pq.qid, type: pq.type, prompt: "", media: qq.type === "pinpoint" ? qq.image : null, choices: pq.choices.map((c) => ({ id: c.id, text: "", image: null })), timeMs: pq.timeMs, points: pq.points };
}

/** Competition ranking (1,1,3), ties keep join order. */
export function ranking(players: readonly Player[]): { p: Player; rank: number }[] {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const out: { p: Player; rank: number }[] = [];
  sorted.forEach((p, i) => out.push({ p, rank: i > 0 && sorted[i - 1]!.score === p.score ? out[i - 1]!.rank : i + 1 }));
  return out;
}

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
function enterIntro(s: S, qi: number, now: number, out: Out[]) {
  s.qi = qi;
  s.phase = "intro";
  s.phaseAt = now;
  s.answers = {};
  s.reveal = null;
  s.board = null;
  s.openAt = 0;
  s.closesAt = 0;
  s.closeAt = 0;
  out.push({ to: "views" });
}

function nextQuestion(s: S, now: number, out: Out[]) {
  if (isLast(s)) enterPodium(s, now, out);
  else enterIntro(s, s.qi + 1, now, out);
}

function enterOpen(s: S, now: number, out: Out[]) {
  const qq = q(s)!;
  s.phase = "open";
  s.phaseAt = now;
  s.openAt = now + OPEN_LEAD_MS;
  s.closesAt = s.openAt + qq.timeMs;
  const maxRtt = Math.max(0, ...s.players.filter((p) => p.connected && eligible(s, p)).map((p) => p.rtt));
  s.closeAt = s.closesAt + lateGrace(maxRtt);
  s.progressSentAt = 0;
  s.progressDirty = false;
  out.push({ to: "views" });
}

function enterClosed(s: S, now: number, out: Out[]) {
  const qq = q(s)!;
  s.phase = "closed";
  s.phaseAt = now;
  if (scored(qq)) {
    for (const p of s.players) {
      if (!eligible(s, p)) continue;
      const a = s.answers[p.id];
      p.answerable++;
      let gained = 0;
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
    for (const { p, rank } of ranking(s.players)) p.worstRank = Math.max(p.worstRank, rank);
  }
  s.reveal = computeReveal(s, qq);
  out.push({ to: "views" }, progressMsg(s));
}

function computeReveal(s: S, qq: Question): NonNullable<HostView["reveal"]> {
  const answers = Object.values(s.answers);
  const distribution: Record<string, number> = {};
  if (qq.type === "choice" || qq.type === "multi") {
    for (const c of qq.choices) distribution[c.id] = 0;
    for (const a of answers) for (const v of Array.isArray(a.value) ? a.value : [a.value]) distribution[v] = (distribution[v] ?? 0) + 1;
  } else if (qq.type === "text") {
    const counts: Record<string, number> = {};
    for (const a of answers) {
      const k = normalizeAnswer(String(a.value));
      counts[k] = (counts[k] ?? 0) + 1;
    }
    for (const [k, n] of Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8)) distribution[k] = n;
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
    correct: qq.type === "choice" || qq.type === "multi" ? qq.choices.filter((c) => c.correct).map((c) => c.id) : qq.type === "order" ? orderCorrect(qq) : [],
    accept: qq.type === "text" ? qq.accept : [],
    regions: qq.type === "pinpoint" ? qq.regions : [],
    taps,
    distribution,
    correctCount: answers.filter((a) => a.correct).length,
    answered: answers.length,
  };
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
  for (const { p, rank } of ranked) {
    p.boardRank = rank;
    if (p.you?.qid === qid) p.you = { ...p.you, rank: hidden ? null : rank, total: p.score };
  }
  out.push({ to: "views" });
  if (s.settings.phoneResult === "atBoard") {
    for (const p of s.players) if (p.you?.qid === qid && p.you) out.push({ to: { player: p.id }, msg: { t: "you", ...p.you } });
  }
}

function enterPodium(s: S, now: number, out: Out[]) {
  s.phase = "podium";
  s.phaseAt = now;
  s.reveal = null;
  s.board = null;
  for (const { p, rank } of ranking(s.players)) {
    p.you = { qid: null, correct: null, points: 0, total: p.score, rank, streak: p.streak };
    if (s.settings.phoneResult === "atBoard") out.push({ to: { player: p.id }, msg: { t: "you", ...p.you } });
  }
  out.unshift({ to: "views" });
}

function computeAwards(s: S): NonNullable<HostView["awards"]> {
  const awards: NonNullable<HostView["awards"]> = [];
  const best = (score: (p: Player) => number | null) => {
    let top: { p: Player; v: number } | null = null;
    for (const p of s.players) {
      const v = score(p);
      if (v !== null && (top === null || v > top.v || (v === top.v && p.score > top.p.score))) top = { p, v };
    }
    return top;
  };
  const final = new Map(ranking(s.players).map(({ p, rank }) => [p.id, rank]));
  const fastest = best((p) => (p.correct > 0 ? -p.fastSum / p.correct : null));
  if (fastest) awards.push({ id: "fastest", playerId: fastest.p.id, name: fastest.p.name, value: Math.round(-fastest.v) });
  const streak = best((p) => (p.bestStreak >= 2 ? p.bestStreak : null));
  if (streak) awards.push({ id: "streak", playerId: streak.p.id, name: streak.p.name, value: streak.v });
  const comeback = best((p) => {
    const d = p.worstRank - (final.get(p.id) ?? p.worstRank);
    return d > 0 ? d : null;
  });
  if (comeback) awards.push({ id: "comeback", playerId: comeback.p.id, name: comeback.p.name, value: comeback.v });
  const accurate = best((p) => (p.answerable > 0 && p.correct > 0 ? Math.round((100 * p.correct) / p.answerable) : null));
  if (accurate) awards.push({ id: "accurate", playerId: accurate.p.id, name: accurate.p.name, value: accurate.v });
  return awards;
}

function enterEnded(s: S, now: number, out: Out[]) {
  s.phase = "ended";
  s.phaseAt = now;
  out.push({ to: "views" });
}

// ---------- commands ----------
function advance(s: S, now: number, out: Out[]) {
  const qq = q(s);
  switch (s.phase) {
    case "lobby":
      return enterIntro(s, 0, now, out);
    case "intro":
      return qq!.type === "info" ? nextQuestion(s, now, out) : enterOpen(s, now, out);
    case "open":
      return enterClosed(s, now, out);
    case "closed":
      s.phase = "reveal";
      s.phaseAt = now;
      return void out.push({ to: "views" });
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
      if (s.phase === "lobby") enterIntro(s, 0, now, out);
      return;
    case "next":
      return advance(s, now, out);
    case "endQuestion":
      if (s.phase === "open") enterClosed(s, now, out);
      return;
    case "skip":
      if (s.phase === "intro" || s.phase === "open" || s.phase === "closed") {
        // closed already scored: keep scores, just move on; intro/open: discard answers
        s.answers = {};
        nextQuestion(s, now, out);
      }
      return;
    case "lockRoom":
      s.locked = cmd.on;
      return void out.push({ to: "views" });
    case "kick": {
      const p = s.players.find((x) => x.id === cmd.playerId);
      if (!p) return;
      s.players = s.players.filter((x) => x !== p);
      s.banned.push(p.token);
      delete s.answers[p.id];
      out.push({ to: { player: p.id }, msg: { t: "kicked" }, close: true }, { to: "views" });
      return maybeAllAnswered(s, now, out);
    }
    case "settings": {
      const merged = SettingsSchema.safeParse({ ...s.settings, ...cmd.settings });
      if (merged.success) s.settings = merged.data;
      return void out.push({ to: "views" });
    }
    case "end":
      if (s.phase !== "ended") enterEnded(s, now, out);
      return;
  }
}

function maybeAllAnswered(s: S, now: number, out: Out[]) {
  if (s.phase === "open" && connectedEligible(s) > 0 && waiting(s).length === 0) enterClosed(s, now, out);
}

function join(s: S, ev: Extract<RoomEvent, { e: "join" }>, out: Out[]) {
  const err = (code: "locked" | "full" | "kicked" | "ended" | "started" | "name") =>
    out.push({ to: "self", msg: { t: "error", code }, close: code !== "name" });
  if (ev.token && s.banned.includes(ev.token)) return err("kicked");
  const known = ev.token ? s.players.find((p) => p.token === ev.token) : undefined;
  let p = known;
  if (!p) {
    if (s.phase === "ended") return err("ended");
    if (s.locked) return err("locked");
    if (s.phase !== "lobby" && !s.settings.lateJoin) return err("started");
    if (s.players.length >= ROOM_CAP) return err("full");
    const name = cleanName(ev.name);
    if (!name) return err("name");
    p = {
      id: ev.newId,
      name: uniqueName(name, s.players.map((x) => x.name)),
      token: ev.newToken,
      score: 0,
      streak: 0,
      bestStreak: 0,
      correct: 0,
      answerable: 0,
      answered: 0,
      fastSum: 0,
      connected: true,
      rtt: DEFAULT_RTT,
      fromQi: s.phase === "lobby" ? 0 : s.phase === "intro" ? s.qi : s.qi + 1,
      worstRank: 0,
      boardRank: 0,
      you: null,
    };
    s.players.push(p);
  }
  p.connected = true;
  out.push({ to: "self", msg: { t: "welcome", playerId: p.id, token: p.token, view: playerView(s, p.id)! } });
  out.push({ to: "views" });
}

function answer(s: S, ev: Extract<RoomEvent, { e: "answer" }>, now: number, out: Out[]) {
  const reject = (reason: "closed" | "stale" | "late" | "dup" | "invalid" | "lateJoin") =>
    out.push({ to: "self", msg: { t: "rejected", qid: ev.qid, reason } });
  const p = s.players.find((x) => x.id === ev.playerId);
  const qq = q(s);
  if (!p || !qq) return;
  if (qq.qid !== ev.qid) return reject("stale");
  if (s.phase !== "open") return reject("closed");
  if (!eligible(s, p)) return reject("lateJoin");
  if (s.answers[p.id]) return reject("dup");
  if (now > s.closesAt + lateGrace(p.rtt)) return reject("late");
  const elapsed = acceptedElapsed(ev.elapsed, now, s.openAt, p.rtt, qq.timeMs);
  const j = judge(qq, ev.value, elapsed, { partial: s.settings.partial, ignoreDiacritics: s.settings.ignoreDiacritics });
  if (!j) return reject("invalid");
  s.answers[p.id] = { value: ev.value, elapsed, correct: j.correct, points: j.points };
  out.push({ to: "self", msg: { t: "locked", qid: qq.qid } });
  s.progressDirty = true;
  if (now - s.progressSentAt >= PROGRESS_EVERY_MS) flushProgress(s, now, out);
  maybeAllAnswered(s, now, out);
}

function flushProgress(s: S, now: number, out: Out[]) {
  s.progressDirty = false;
  s.progressSentAt = now;
  out.push(progressMsg(s));
}

function tick(s: S, now: number, out: Out[]) {
  if (s.phase === "intro" && s.settings.introMs > 0 && q(s)?.type !== "info" && now >= s.phaseAt + s.settings.introMs) enterOpen(s, now, out);
  else if (s.phase === "open" && now >= s.closeAt) enterClosed(s, now, out);
  else if (s.phase === "closed" && s.settings.closedMs > 0 && now >= s.phaseAt + s.settings.closedMs) advance(s, now, out);
  if (s.phase === "open" && s.progressDirty && now >= s.progressSentAt + PROGRESS_EVERY_MS) flushProgress(s, now, out);
}

// ---------- views ----------
function hostView(s: S): HostView {
  const qq = q(s);
  const showQ = qq && s.phase !== "lobby" && s.phase !== "podium" && s.phase !== "awards" && s.phase !== "ended";
  return {
    role: "host",
    phase: s.phase,
    code: s.code,
    title: s.quiz.title,
    pack: s.quiz.pack ?? null,
    locked: s.locked,
    settings: s.settings,
    players: s.players.map((p) => ({ id: p.id, name: p.name, score: p.score, connected: p.connected })),
    qi: s.qi,
    total: s.quiz.questions.length,
    question: showQ ? publicQuestion(qq) : null,
    openAt: s.openAt,
    closesAt: s.closesAt,
    answered: Object.keys(s.answers).length,
    connected: connectedEligible(s),
    reveal: s.phase === "reveal" || s.phase === "explain" ? s.reveal : null,
    explain: s.phase === "explain" ? (qq?.explain ?? null) : null,
    board: s.phase === "board" ? s.board : null,
    podium:
      s.phase === "podium" || s.phase === "awards" || s.phase === "ended"
        ? ranking(s.players)
            .slice(0, 3)
            .map(({ p, rank }) => ({ id: p.id, name: p.name, score: p.score, rank, delta: 0 }))
        : null,
    awards: s.phase === "awards" || s.phase === "ended" ? s.awards : null,
  };
}

function playerView(s: S, playerId: string): PlayerView | null {
  const p = s.players.find((x) => x.id === playerId);
  if (!p) return null;
  const qq = q(s);
  const live = s.phase === "intro" || s.phase === "open" || s.phase === "closed";
  const showYou = s.settings.phoneResult === "atBoard" && (s.phase === "board" || s.phase === "podium" || s.phase === "awards" || s.phase === "ended");
  return {
    role: "play",
    phase: s.phase,
    title: s.quiz.title,
    pack: s.quiz.pack ?? null,
    qi: s.qi,
    total: s.quiz.questions.length,
    question: live && qq ? phoneQuestion(qq) : null,
    openAt: s.openAt,
    closesAt: s.closesAt,
    // answers stay in the state until the next intro, so a phone that answered still knows it at reveal/explain
    answered: (live || s.phase === "reveal" || s.phase === "explain") && !!s.answers[p.id],
    eligible: eligible(s, p),
    me: { id: p.id, name: p.name },
    you: showYou ? p.you : null,
  };
}

function alarmAt(s: S): number | null {
  const qq = q(s);
  const t: number[] = [];
  if (s.phase === "intro" && s.settings.introMs > 0 && qq?.type !== "info") t.push(s.phaseAt + s.settings.introMs);
  if (s.phase === "open") {
    t.push(s.closeAt);
    if (s.progressDirty) t.push(s.progressSentAt + PROGRESS_EVERY_MS);
  }
  if (s.phase === "closed" && s.settings.closedMs > 0) t.push(s.phaseAt + s.settings.closedMs);
  return t.length ? Math.min(...t) : null;
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = structuredClone(state);
  const out: Out[] = [];
  let persist = true;
  switch (ev.e) {
    case "join":
      join(s, ev, out);
      break;
    case "leave": {
      const p = s.players.find((x) => x.id === ev.playerId);
      if (p) {
        p.connected = false;
        out.push({ to: "views" });
        maybeAllAnswered(s, now, out);
      }
      break;
    }
    case "rtt": {
      const p = s.players.find((x) => x.id === ev.playerId);
      if (p) p.rtt = Math.round(Math.min(Math.max(ev.rtt, 0), 5000));
      persist = false;
      break;
    }
    case "answer":
      answer(s, ev, now, out);
      break;
    case "host":
      hostCmd(s, ev.cmd, now, out);
      break;
    case "tick":
      tick(s, now, out);
      break;
  }
  if (ev.e !== "tick" && ev.e !== "rtt") s.lastActivity = now;
  return { state: s, out, alarmAt: alarmAt(s), persist };
}

function init(p: InitParams): S {
  return {
    mode: "classic",
    code: p.code,
    quiz: seedQuiz(p.quiz, p.code),
    settings: SettingsSchema.parse({ ...DEFAULT_SETTINGS, ...p.settings }),
    phase: "lobby",
    phaseAt: p.now,
    qi: -1,
    locked: false,
    players: [],
    banned: [],
    openAt: 0,
    closesAt: 0,
    closeAt: 0,
    answers: {},
    reveal: null,
    board: null,
    awards: null,
    progressSentAt: 0,
    progressDirty: false,
    lastActivity: p.now,
  };
}

export const classic: Mode<ClassicState, HostView, PlayerView> = { id: "classic", init, reduce, hostView, playerView, alarmAt };
