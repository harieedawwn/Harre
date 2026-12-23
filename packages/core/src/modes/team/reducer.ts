/**
 * Team battle = the classic flow (same engine, same secrecy) plus teams.
 * Team score per question = average points of the team's members present when the question opened (a miss = 0).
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
import { assignTeams, rankScores, rebalance, seededRng, smallestTeam, teamAverage, teamSizes } from "../../teams.js";
import { cloneState, type InitParams, type Mode, type Out, type RoomEvent, type Soft, type Step } from "../types.js";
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
}
type S = TeamState;
const asClassic = (s: S) => s as unknown as ClassicState;
const views: Out = { to: "views" };

const ids = (s: S) => s.players.map((p) => p.id);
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
    members: s.players.filter((p) => s.teamOf[p.id] === index).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected })),
  }));
};

function resetTeams(s: S) {
  s.teamScore = Array<number>(s.cfg.count).fill(0);
  s.teamDelta = Array<number>(s.cfg.count).fill(0);
}

/** Lobby: (re)deal everyone to balanced teams. Per-team device starts empty. */
function deal(s: S) {
  resetTeams(s);
  s.teamOf = s.cfg.device === "person" ? assignTeams(ids(s), s.cfg.count, s.seed) : {};
}

function adopt(s: S) {
  // new players: person mode joins the smallest team, device mode waits for pickTeam
  if (s.cfg.device !== "person") return;
  for (const p of s.players) {
    if (s.teamOf[p.id] !== undefined) continue;
    const sizes = teamSizes(s.teamOf, ids(s), s.cfg.count);
    s.teamOf[p.id] = smallestTeam(sizes, seededRng(s.seed + s.players.length));
  }
}

function forget(s: S) {
  const live = new Set(ids(s));
  for (const id of Object.keys(s.teamOf)) if (!live.has(id)) delete s.teamOf[id];
}

function teamCmd(s: S, cmd: HostCmd, out: Out[]): boolean {
  if (cmd.t === "teamSettings") {
    if (s.phase !== "lobby") return true;
    const merged = TeamConfigSchema.safeParse({ ...s.cfg, ...cmd.settings });
    if (merged.success) {
      s.cfg = merged.data;
      s.seed = (s.seed * 1664525 + 1013904223) >>> 0;
      deal(s);
    }
    out.push(views);
    return true;
  }
  if (cmd.t === "reshuffle") {
    if (s.phase === "lobby" && s.cfg.device === "person") {
      s.seed = (s.seed * 1664525 + 1013904223) >>> 0;
      deal(s);
      out.push(views);
    }
    return true;
  }
  return false;
}

function pickTeam(s: S, ev: Extract<RoomEvent, { e: "team" }>, out: Out[]) {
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
    const pts = s.present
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
    if (s.cfg.device === "person") rebalance(s.teamOf, ids(s), s.cfg.count);
  }
  if (ev.e === "wake") for (const x of ev.soft) if (typeof x.team === "number") s.teamOf[x.id] ??= x.team;
  const before = s.phase;
  const step = classic.reduce(asClassic(s), ev, now);
  const n = step.state as unknown as S;
  forget(n);
  adopt(n);
  if (n.phase === "open" && before !== "open") n.present = n.players.filter((p) => p.connected && p.fromQi <= n.qi && n.teamOf[p.id] !== undefined).map((p) => p.id);
  if (before === "open" && n.phase === "closed") scoreTeams(n);
  if (ev.e === "host" && ev.cmd.t === "kick" && n.phase === "lobby" && n.cfg.device === "person") rebalance(n.teamOf, ids(n), n.cfg.count);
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
  return { ...v, you, mode: "team", cfg: s.cfg, team, taken: s.cfg.device === "team" ? taken : [] };
}

function init(p: InitParams): S {
  const base = classic.init(p) as unknown as Omit<S, "mode" | "cfg" | "seed" | "teamOf" | "teamScore" | "teamDelta" | "present"> & { mode: string };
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
};
