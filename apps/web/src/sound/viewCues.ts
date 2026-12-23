/** Phase changes → cues: compares the previous view with the next one. No audio here, so it can be tested alone. */
import type { AnyHostView, HostView, TeamHostView, You, AnyPlayerView } from "@harre/core";
import type { CueId, PlayOpts } from "./engine";

export type Cue = PlayOpts & { id: CueId };
type Quiz = HostView | TeamHostView;
/** seconds of hitstop before the reveal animation (HIT in host/Question.tsx) */
const HITSTOP = 0.09;

/** a stable number 0..1 per player: each one lands with their own pitch and place */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function landings(p: AnyHostView, n: AnyHostView): Cue[] {
  const had = new Set(p.players.map((x) => x.id));
  return n.players.filter((x) => !had.has(x.id)).slice(0, 4).map((x, i) => {
    const h = hash(x.id);
    return { id: "lobby.land", rate: 0.88 + h * 0.26, pan: ((h * 7919) % 1) * 1.2 - 0.6, delay: i * 0.11 };
  });
}

const several = (id: CueId, n: number, max: number, gap: number): Cue[] => Array.from({ length: Math.min(n, max) }, (_, i) => ({ id, delay: i * gap, pan: (i % 2 ? 1 : -1) * 0.12 * i }));

/** @param k motion factor of the host animations: 1 high, 0.85 medium, 0 low/off (everything appears at once) */
export function hostCues(p: AnyHostView | null, n: AnyHostView, k: number): Cue[] {
  if (!p || p.code !== n.code || ("mode" in p ? p.mode : "") !== ("mode" in n ? n.mode : "")) return []; // first view, reload, new room: nothing happened
  if ("mode" in n && n.mode !== "team") {
    const out: Cue[] = n.phase === "lobby" ? landings(p, n) : [];
    if (n.mode === "poll" && n.phase === "open" && p.phase === "open") out.push(...several("poll.vote", n.voted - (p as typeof n).voted, 3, 0.09));
    if (n.mode === "wall") {
      const shown = (v: typeof n) => v.posts.filter((x) => x.approved && !x.hidden).length;
      if (n.phase === "open" && p.phase === "open") out.push(...several("wall.pin", shown(n) - shown(p as typeof n), 3, 0.11));
    }
    if (n.mode === "split" && n.phase === "done" && (p.phase !== "done" || n.round !== (p as typeof n).round)) out.push(...several("split.deal", n.teams?.length ?? 0, 6, 0.1));
    return out; // the hide-and-seek scene plays its own sounds
  }
  return quizCues(p as Quiz, n as Quiz, k);
}

function quizCues(p: Quiz, n: Quiz, k: number): Cue[] {
  if (n.phase === "lobby") return p.phase === "lobby" ? landings(p, n) : [];
  if (p.phase === n.phase && p.question?.qid === n.question?.qid) return [];
  const info = n.question?.type === "info";
  switch (n.phase) {
    case "intro":
      if (info) return [{ id: "q.number", delay: 0.4 * k }];
      return k ? [{ id: "q.number", delay: 0.4 * k }, { id: "q.open", delay: 1.9 * k }] : [{ id: "q.open" }]; // q.open peaks 0.47 s in, when the colours are half way
    case "closed":
      return info ? [] : [{ id: "q.timeup" }];
    case "reveal": {
      const at = k ? HITSTOP : 0;
      const bars = k > 0 && (n.question?.choices.length ?? 0) > 0;
      return [{ id: "q.reveal", delay: at }, ...(bars ? [{ id: "q.bars" as const, delay: at + 0.12 }] : [])];
    }
    case "explain":
      return [{ id: "explain.page" }];
    case "board":
      return board(p, n);
    case "podium": {
      const has = (r: number) => (n.podium ?? []).some((x) => Math.min(x.rank, 3) === r);
      if (!k) return [{ id: "end.winner" }, { id: "crowd.cheer", delay: 0.5 }];
      return [
        ...(has(3) ? [{ id: "end.place3" as const, pan: 0.35 }] : []),
        ...(has(2) ? [{ id: "end.place2" as const, delay: 0.7 * k, pan: -0.35 }] : []),
        { id: "end.place1", delay: 1.4 * k },
        { id: "end.winner", delay: 1.65 * k },
        { id: "crowd.cheer", delay: 1.65 * k + 0.5 },
      ];
    }
    case "awards":
      return [{ id: "crowd.clap", delay: 0.2 }];
    default:
      return [];
  }
}

const MOMENT: Record<string, CueId[]> = {
  leadChange: ["board.lead", "crowd.ooh"],
  solo: ["crowd.ooh"],
  noneRight: ["crowd.aww"],
  allRight: ["crowd.cheer"],
  streak: ["board.streak"],
};
/** last leader seen per room, to notice a change of the top place */
let leader: { code: string; id: string } | null = null;
function board(_p: Quiz, n: Quiz): Cue[] {
  const teams = "teams" in n ? n.teams : null;
  const top = teams ? teams.find((x) => x.rank === 1)?.index.toString() : n.board?.top[0]?.id;
  const changed = !!top && leader?.code === n.code && leader.id !== top;
  if (top) leader = { code: n.code, id: top };
  if (n.board?.hidden) return [];
  const moment = (n as { moment?: { id: string } | null }).moment; // the room names the special moment when it knows one
  const ids = moment ? MOMENT[moment.id] ?? [] : changed ? MOMENT.leadChange : [];
  return [{ id: "board.shuffle" }, ...ids.map((id, i) => ({ id, delay: 1.2 + i * 0.35 }))];
}

/** Phone: only the own result, never a "wrong" sound. */
export function phoneCues(p: AnyPlayerView | null, n: AnyPlayerView, you: You | null): Cue[] {
  if (!p || p.phase === n.phase || n.phase !== "board" || !("you" in n)) return [];
  const y = you ?? n.you;
  return y ? [{ id: y.points > 0 ? "ph.good" : "ph.ok" }] : [];
}
