/** The games that lead to each film (host/film/story.ts), as mock rooms: the boards before, then the end. */
import { HOST, pupils } from "./scenes-open.mjs";

/** who stands where at the end, by index of the class list */
const TOP = [7, 3, 12];
function room(n, scores) {
  const all = pupils(n), order = [...new Set([...TOP.map((i) => i % n), ...all.map((_, i) => i)])];
  const players = all.map((p, i) => ({ ...p, connected: true, score: scores[order.indexOf(i)] ?? Math.max(0, 5200 - order.indexOf(i) * 90) }));
  const podium = order.slice(0, Math.min(3, n)).map((i, k) => ({ id: players[i].id, name: players[i].name, score: players[i].score, rank: 1 + scores.slice(0, 3).filter((s) => s > scores[k]).length, delta: 0 }));
  return { players, podium };
}
const quiz = (n, scores, theme) => {
  const r = room(n, scores);
  if (!scores[0]) for (const p of r.players) p.score = 0;
  // earlier boards: the winner in the middle of nowhere for `comeback`
  const board = (qi, first) => ({ ...HOST.board(), qi, theme, players: r.players.map((p) => ({ ...p, score: p.id === r.podium[0].id ? first : p.score })), moment: null });
  return (first) => ({ from: [() => board(1, first), () => board(2, first)], view: () => ({ ...HOST.podium(), qi: 2, theme, ...r }) });
};
const team = (n, count, theme) => {
  const all = pupils(n).map((p) => ({ ...p, connected: true }));
  const v = { players: all, theme, teams: Array.from({ length: count }, (_, i) => ({ index: i, score: 9200 - i * 1130, delta: 600, rank: i + 1, members: all.filter((_, k) => k % count === i) })) };
  return { from: [() => ({ ...HOST.teamBoard(), ...v, moment: null })], view: () => ({ ...HOST.teamPodium(), qi: 2, ...v }) };
};
const tug = (n, winner, theme) => {
  const all = pupils(n).map((p) => ({ ...p, connected: true }));
  const v = { players: all, theme, teams: [0, 1].map((i) => ({ index: i, score: 900, delta: 60, rank: 1, members: all.filter((_, k) => k % 2 === i) })) };
  return { from: [() => ({ ...HOST.tugMatch(), ...v })], view: () => ({ ...HOST.tugEnd(), qi: 2, ...v, winner, pos: winner === "draw" ? 0 : winner ? 100 : -100 }) };
};
const race = (n, pos, theme) => {
  const r = room(n, pos), run = (x) => r.podium.map((p, i) => ({ id: p.id, name: p.name, place: i + 1, pos: Math.max(0, p.score - x), from: Math.max(0, p.score - x - 9), done: false }));
  const v = (x) => ({ ...HOST.race(), theme, players: r.players, runners: run(x) });
  return { from: [() => v(12)], view: () => ({ ...v(0), phase: "podium", board: null, podium: r.podium, awards: null }) };
};
const T = (color, ground) => ({ color, ground });
/** name → [the game with n players, the film it must give] */
export const FILMS = {
  // one clear winner gets the scene from Blender (tools/3d/cine/check.mjs); the shots of `classic` are left for a game in which nobody scored
  classic: [(n) => quiz(n, [0, 0, 0], T("plum", "silk"))(0), "classic"],
  close: [(n) => quiz(n, [9830, 9800, 8100], T("ink", "blocks"))(9830), "close"],
  comeback: [(n) => quiz(n, [9800, 8900, 8100], T("brick", "hill"))(n > 3 ? 0 : 9800), "comeback"],
  runaway: [(n) => quiz(n, [12400, 8900, 8100], T("emerald", "class"))(12400), "runaway"],
  team: [(n) => team(n, n > 6 ? 4 : 3, T("bronze", "track")), "team"],
  "tug": [(n) => tug(n, 0, T("sea", "track")), "team"],
  "race": [(n) => race(n, [100, 98, 71], T("moss", "hill")), "close"],
  "race-far": [(n) => race(n, [100, 74, 71], T("wine", "hill")), "runaway"],
  "tie": [(n) => quiz(n, [9800, 9800, 8100], T("wine", "silk"))(9800), "close"],
  "draw": [(n) => tug(n, "draw", T("sea", "track")), "team"],
};
