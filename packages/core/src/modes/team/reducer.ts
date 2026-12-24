/**
 * Team battle = the classic flow (same engine, same secrecy) plus teams.
 * Team score per question = average points of the members who could answer: online when it opened, or answered it anyway
 * (a miss = 0). Size never matters, and names without a phone are only shown.
 * Sizes: `custom` = the host made them, so nothing levels them again. `picked` = chose the team (or was put there by the
 * host); everyone else fills the places, so a pupil can enter a team until all its places are chosen and sizes never change.
 * Per-team device: a phone picks a team; a second phone for the same team is refused unless the host allows it.
 */
import {
  DEFAULT_TEAM_CONFIG,
  TeamConfig as TeamConfigSchema,
  type HostCmd,
  type PlayerView,
  type TeamConfig,
  type TeamHostView,
  type TeamPlayerView,
} from "../../protocol.js";
import { dealInto, evenSizes, rankScores, rebalance, resizeTeam, seededRng, smallestTeam, teamAverage, teamSizes } from "../../teams.js";
import { cloneState, type InitParams, type Mode, type Out, type RoomEvent, type Soft, type Step } from "../types.js";
import { missingTeams } from "../switch.js";
import { patchOut } from "../classic/extend.js";
import { computeAwards } from "../classic/fun.js";
import { classic, type ClassicState } from "../classic/reducer.js";

export interface TeamState extends Omit<ClassicState, "mode"> {
  mode: "team";
  cfg: TeamConfig;
  seed: number;
  /** player id → team index; absent = not in a team yet */
  teamOf: Record<string, number>;
  teamScore: number[];
  teamDelta: number[];
  /** players who could answer when the current question opened */
  present: string[];
  custom: boolean;
  picked: string[];
}
type S = TeamState;
const asClassic = (s: S) => s as unknown as ClassicState;
const views: Out = { to: "views" };

const phones = (s: S) => s.players.map((p) => p.id);
const typed = (s: S) => (s.cfg.device === "person" ? s.typed.filter((p) => p.on) : []);
const ids = (s: S) => [...phones(s), ...typed(s).map((p) => p.id)];
const sizes = (s: S) => teamSizes(s.teamOf, ids(s), s.cfg.count);
const kept = (s: S) => (id: string) => s.picked.includes(id);
/** places of a team that nobody has chosen yet */
const free = (s: S) => { const chosen = teamSizes(s.teamOf, s.picked, s.cfg.count); return sizes(s).map((n, i) => n - chosen[i]!); };
const reseed = (s: S) => (s.seed = (s.seed * 1664525 + 1013904223) >>> 0);
const rows = (s: S) => {
  // scored at `closed`, told from the reveal on
  const early = s.phase === "closed";
  const scores = s.teamScore.map((x, i) => (early ? x - (s.teamDelta[i] ?? 0) : x));
  const ranks = rankScores(scores);
  return scores.map((score, index) => ({
    index,
    score,
    delta: early ? 0 : (s.teamDelta[index] ?? 0),
    rank: ranks[index]!,
    members: [
      ...s.players.filter((p) => s.teamOf[p.id] === index).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected })),
      ...typed(s).filter((p) => s.teamOf[p.id] === index).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, connected: true, typed: true })),
    ],
  }));
};

function resetTeams(s: S) {
  s.teamScore = Array<number>(s.cfg.count).fill(0);
  s.teamDelta = Array<number>(s.cfg.count).fill(0);
}

/** Lobby: (re)deal everyone, into equal teams or the given sizes. Per-team device starts empty. */
function deal(s: S, into?: number[]) {
  resetTeams(s);
  s.picked = [];
  s.custom = !!into;
  s.teamOf = s.cfg.device === "person" ? dealInto(phones(s), typed(s).map((p) => p.id), into ?? evenSizes(ids(s).length, s.cfg.count, seededRng(s.seed)), s.seed) : {};
}

function adopt(s: S) {
  // new players: person mode joins the smallest team, device mode waits for pickTeam
  if (s.cfg.device !== "person") return;
  for (const id of ids(s)) if (s.teamOf[id] === undefined) s.teamOf[id] = smallestTeam(sizes(s), seededRng(s.seed + s.players.length));
}

function forget(s: S) {
  const live = new Set(ids(s));
  for (const id of Object.keys(s.teamOf)) if (!live.has(id)) delete s.teamOf[id];
  s.picked = s.picked.filter((id) => live.has(id));
}

function teamCmd(s: S, cmd: HostCmd, out: Out[]): boolean {
  if (cmd.t === "teamSettings") {
    if (s.phase !== "lobby") return true;
    const merged = TeamConfigSchema.safeParse({ ...s.cfg, ...cmd.settings });
    if (merged.success) {
      const old = s.cfg;
      s.cfg = merged.data;
      if (old.count !== s.cfg.count || old.device !== s.cfg.device) {
        reseed(s);
        deal(s);
      }
    }
    out.push(views);
    return true;
  }
  if (cmd.t === "reshuffle") {
    if (s.phase === "lobby" && s.cfg.device === "person") {
      reseed(s);
      deal(s, s.custom ? sizes(s) : undefined);
      out.push(views);
    }
    return true;
  }
  if (cmd.t !== "teamEven" && cmd.t !== "teamSize" && cmd.t !== "teamMove") return false;
  if (s.phase !== "lobby" || s.cfg.device !== "person") return true;
  if (cmd.t === "teamEven") {
    s.custom = false;
    rebalance(s.teamOf, ids(s), s.cfg.count, kept(s));
  } else if (cmd.t === "teamSize") {
    if (cmd.team < s.cfg.count && resizeTeam(s.teamOf, ids(s), s.cfg.count, cmd.team, cmd.by, kept(s))) s.custom = true;
  } else if (cmd.team < s.cfg.count && s.teamOf[cmd.playerId] !== undefined) {
    s.teamOf[cmd.playerId] = cmd.team;
    s.picked = [...s.picked.filter((id) => id !== cmd.playerId), cmd.playerId];
    s.custom = true;
  }
  out.push(views);
  return true;
}

/** `cfg.self`: into a place nobody has chosen; whoever was dealt there takes the place left behind, so sizes stay. */
function changeTeam(s: S, ev: Extract<RoomEvent, { e: "team" }>, out: Out[]) {
  const id = ev.playerId, from = s.teamOf[id];
  if (s.phase !== "lobby" || from === undefined || ev.team >= s.cfg.count) return;
  if (from !== ev.team) {
    if (free(s)[ev.team]! < 1) return void out.push({ to: "self", msg: { t: "error", code: "teamTaken" } });
    const back = ids(s).reverse().find((x) => s.teamOf[x] === ev.team && !s.picked.includes(x))!;
    s.teamOf[back] = from;
    s.teamOf[id] = ev.team;
  }
  if (!s.picked.includes(id)) s.picked.push(id);
  out.push(views);
}

function pickTeam(s: S, ev: Extract<RoomEvent, { e: "team" }>, out: Out[]) {
  if (s.cfg.self && s.cfg.device === "person") return changeTeam(s, ev, out);
  if (s.cfg.device !== "team" || ev.team >= s.cfg.count) return;
  if (!s.players.some((p) => p.id === ev.playerId)) return;
  if (s.phase !== "lobby" && s.teamOf[ev.playerId] !== undefined) return;
  const taken = s.players.some((p) => p.id !== ev.playerId && s.teamOf[p.id] === ev.team);
  if (taken && !s.cfg.allowSecond) return void out.push({ to: "self", msg: { t: "error", code: "teamTaken" } });
  s.teamOf[ev.playerId] = ev.team;
  out.push(views);
}

/** open → closed: add each team's average to its score */
function scoreTeams(s: S) {
  const qq = s.quiz.questions[s.qi];
  if (!qq) return;
  s.teamDelta = Array<number>(s.cfg.count).fill(0);
  for (let t = 0; t < s.cfg.count; t++) {
    const pts = [...new Set([...s.present, ...Object.keys(s.answers)])]
      .filter((id) => s.teamOf[id] === t)
      .flatMap((id) => {
        const p = s.players.find((x) => x.id === id);
        return p ? [p.you?.qid === qq.qid ? p.you.points : 0] : [];
      });
    s.teamDelta[t] = teamAverage(pts);
    s.teamScore[t] = (s.teamScore[t] ?? 0) + s.teamDelta[t]!;
  }
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = cloneState(state);
  const own: Out[] = [];
  if (ev.e === "team") {
    pickTeam(s, ev, own);
    return { state: s, out: own, alarmAt: classic.alarmAt(asClassic(s)) };
  }
  if (ev.e === "host" && teamCmd(s, ev.cmd, own)) return { state: s, out: own, alarmAt: classic.alarmAt(asClassic(s)) };
  if (ev.e === "answer" && s.teamOf[ev.playerId] === undefined)
    return { state: s, out: [{ to: "self", msg: { t: "rejected", qid: ev.qid, reason: "invalid" } }], alarmAt: classic.alarmAt(asClassic(s)), persist: false };
  if (ev.e === "host" && ev.cmd.t === "start") {
    if (s.phase !== "lobby" || Object.keys(s.teamOf).length === 0) return { state: s, out: [], alarmAt: classic.alarmAt(asClassic(s)), persist: false };
    if (s.cfg.device === "person" && !s.custom) rebalance(s.teamOf, ids(s), s.cfg.count, kept(s));
    if (missingTeams(rows(s)) > 0) return { state, out: [], alarmAt: classic.alarmAt(asClassic(s)), persist: false };
  }
  if (ev.e === "wake") for (const x of ev.soft) if (typeof x.team === "number") s.teamOf[x.id] ??= x.team;
  if (ev.e === "wake") {
    // rooms saved by an older version
    s.cfg = { ...DEFAULT_TEAM_CONFIG, ...s.cfg };
    s.custom ??= false;
    s.picked ??= [];
    s.typed ??= [];
  }
  const before = s.phase;
  const step = classic.reduce(asClassic(s), ev, now);
  const n = step.state as unknown as S;
  forget(n);
  adopt(n);
  if (n.phase === "open" && before !== "open") n.present = n.players.filter((p) => p.connected && p.fromQi <= n.qi && n.teamOf[p.id] !== undefined).map((p) => p.id);
  if (before === "open" && n.phase === "closed") scoreTeams(n);
  if (ev.e === "host" && ev.cmd.t === "kick" && n.phase === "lobby" && n.cfg.device === "person" && !n.custom) rebalance(n.teamOf, ids(n), n.cfg.count, kept(n));
  if (n.phase === "awards" && before !== "awards")
    n.awards = computeAwards(asClassic(n), n.cfg.device === "person" ? { pillar: n.players.filter((p) => p.score > 0).map((p) => ({ id: p.id, v: p.score, value: p.score })) } : {});
  // the welcome frame must already carry team + cfg (a plain classic view would flash the wrong screen on a phone)
  return { ...step, state: n, out: patchOut(step.out, (id) => playerView(n, id)) };
}

/** Classic's unsaved data plus the team, so a phone keeps its team when the object sleeps in the lobby. */
function soft(s: S, id: string): Soft | null {
  const x = classic.soft!(asClassic(s), id);
  return x && s.teamOf[id] !== undefined ? { ...x, team: s.teamOf[id] } : x;
}

function hostView(s: S): TeamHostView {
  return { ...classic.hostView(asClassic(s)), mode: "team", cfg: s.cfg, teams: rows(s) };
}

function playerView(s: S, id: string): TeamPlayerView | null {
  const v: PlayerView | null = classic.playerView(asClassic(s), id);
  if (!v) return null;
  const team = s.teamOf[id] ?? null;
  const ranks = rankScores(s.teamScore);
  // the phone shows the team's rank, not the personal one
  const you = v.you && v.you.rank !== null && team !== null ? { ...v.you, rank: ranks[team] ?? v.you.rank } : v.you;
  const taken = [...new Set(s.players.filter((p) => p.id !== id && s.teamOf[p.id] !== undefined).map((p) => s.teamOf[p.id]!))];
  const watch = v.watch && { watch: { top: v.watch.top.length ? rows(s).sort((a, b) => a.rank - b.rank).slice(0, 3).map((x) => ({ name: "", team: x.index, score: x.score })) : [] } };
  return { ...v, you, ...watch, mode: "team", cfg: s.cfg, team, taken: s.cfg.device === "team" ? taken : [], ...(s.cfg.self && s.cfg.device === "person" && s.phase === "lobby" && !watch ? { free: free(s) } : {}) };
}

/** After a switch: the host's teams if they fit, else a fresh deal. */
function seat(s: S, teams: Record<string, number> | null) {
  if (s.cfg.device !== "person" || !teams || Object.values(teams).some((t) => t >= s.cfg.count)) return deal(s);
  const all = new Set(ids(s));
  s.teamOf = Object.fromEntries(Object.entries(teams).filter(([id]) => all.has(id)));
  s.custom = true;
  adopt(s);
}

function init(p: InitParams): S {
  const base = classic.init(p) as unknown as Omit<S, "mode" | "cfg" | "seed" | "teamOf" | "teamScore" | "teamDelta" | "present" | "custom" | "picked"> & { mode: string };
  const cfg = TeamConfigSchema.safeParse({ ...DEFAULT_TEAM_CONFIG, ...(p.settings as Partial<TeamConfig> | undefined) });
  const s = {
    ...base,
    mode: "team" as const,
    cfg: cfg.success ? cfg.data : DEFAULT_TEAM_CONFIG,
    seed: p.now >>> 0,
    teamOf: {},
    teamScore: [] as number[],
    teamDelta: [] as number[],
    present: [] as string[],
    custom: false,
    picked: [] as string[],
  } as unknown as S;
  resetTeams(s);
  return s;
}

export const team: Mode<TeamState, TeamHostView, TeamPlayerView> = {
  id: "team",
  init,
  reduce,
  hostView,
  playerView,
  alarmAt: (s) => classic.alarmAt(asClassic(s)),
  soft,
  seat,
  shift: (s, ms) => classic.shift!(asClassic(s), ms) as unknown as S,
};
