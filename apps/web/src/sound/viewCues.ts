/** Phase changes → cues: compares the previous view with the next one. No audio here, so it can be tested alone. */
import type { AnyHostView, CupHostView, HostView, RaceHostView, TeamHostView, TugHostView, You, AnyPlayerView } from "@harre/core";
import type { CueId, PlayOpts } from "./engine";

export type Cue = PlayOpts & { id: CueId };
type Quiz = HostView | TeamHostView | TugHostView | RaceHostView | CupHostView;
const QUIZ = new Set(["team", "tug", "race", "cup"]);
/** seconds of hitstop before the reveal animation (HIT in host/Question.tsx) */
const HITSTOP = 0.09;

/** a stable number 0..1 per player: each one lands in their own place */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function landings(p: AnyHostView, n: AnyHostView): Cue[] {
  const had = new Set(p.players.map((x) => x.id));
  return n.players.filter((x) => !had.has(x.id)).slice(0, 4).map((x, i) => {
    return { id: "lobby.land", pan: ((hash(x.id) * 7919) % 1) * 1.2 - 0.6, delay: i * 0.11 };
  });
}

const several = (id: CueId, n: number, max: number, gap: number): Cue[] => Array.from({ length: Math.min(n, max) }, (_, i) => ({ id, delay: i * gap, pan: (i % 2 ? 1 : -1) * 0.12 * i }));

/** @param k motion factor of the host animations: 1 high, 0.85 medium, 0 low/off (everything appears at once) */
export function hostCues(p: AnyHostView | null, n: AnyHostView, k: number): Cue[] {
  if (!p || p.code !== n.code || ("mode" in p ? p.mode : "") !== ("mode" in n ? n.mode : "")) return []; // first view, reload, new room: nothing happened
  if ("mode" in n && !QUIZ.has(n.mode)) {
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
    case "boost": // air as the card swings in, a soft contact, a tick per word of the title, air as it is thrown out (ui/boost.module.css)
      return k ? [{ id: "q.open" }, { id: "lobby.land", delay: 0.8 }, ...[1.02, 1.12, 1.22].map((delay): Cue => ({ id: "ui.press", delay })), { id: "q.open", delay: 2.35 }] : [{ id: "lobby.land" }];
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
      return n.moment?.rare ? rare(n) : boardCues(n, k);
    case "podium": {
      if ("winner" in n) return n.winner === "draw" || n.winner === null ? [] : [{ id: "tug.strain" }, { id: "tug.tumble", delay: 1.2 * k, pan: n.winner ? -0.4 : 0.4 }, { id: "end.winner", delay: 1.5 * k }];
      if ("rounds" in n && n.rounds.length) return [{ id: "cup.win", delay: 0.2 * k }];
      const has = (r: number) => (n.podium ?? []).some((x) => Math.min(x.rank, 3) === r);
      if (!k) return [{ id: "end.winner" }];
      return [
        ...(has(3) ? [{ id: "end.place3" as const, pan: 0.35 }] : []),
        ...(has(2) ? [{ id: "end.place2" as const, delay: 0.7 * k, pan: -0.35 }] : []),
        { id: "end.place1", delay: 1.4 * k },
        { id: "end.winner", delay: 1.65 * k },
      ];
    }
    case "awards":
      return [{ id: "end.award", delay: 0.2 }];
    default:
      return [];
  }
}

/** Rare moments have the screen to themselves; the cues of the board wait until it is there (Game in host/App.tsx). */
const rare = (n: Quiz): Cue[] => (n.moment!.id === "allRight" ? [{ id: "ui.press", delay: 1.15 }] : [{ id: n.moment!.id === "noneRight" ? "moment.none" : "board.lead", delay: 0.3 }]);

/** Times are those of the flat screens (host/settle.ts: 0.35 s, then the move); a 3D scene owns its cues and plays them on contact. */
export function boardCues(n: Quiz, k: number): Cue[] {
  const go = k ? 0.35 : 0;
  if ("winner" in n) return n.move ? [{ id: "tug.strain", delay: go }, { id: "tug.creak", delay: go + 0.8 * k, pan: Math.sign(n.move) * 0.3 }] : [];
  if ("runners" in n) {
    const all = n.runners.some((r) => r.pos > r.from);
    return [...(all ? [{ id: "race.run" as const, delay: go }] : []), ...(n.runners.some((r) => r.done && r.from < 100) ? [{ id: "race.finish" as const, delay: go + 1.1 * k }] : [])];
  }
  if ("rounds" in n && n.stage !== "qual") return n.stage === "round" && n.asked > 0 ? [] : several("cup.flip", n.rounds[n.rounds.length - 1]?.matches.length ?? 0, 3, 0.12);
  if (n.board?.hidden) return [];
  return [{ id: "board.shuffle" }, ...(n.moment?.id === "leadChange" ? [{ id: "board.lead" as const, delay: 1.2 }] : [])];
}

/** Phone: only the own result, never a "wrong" sound. */
export function phoneCues(p: AnyPlayerView | null, n: AnyPlayerView, you: You | null): Cue[] {
  if (!p || p.phase === n.phase || n.phase !== "board" || !("you" in n)) return [];
  const y = you ?? n.you;
  return y ? [{ id: y.points > 0 ? "ph.good" : "ph.ok" }] : [];
}
