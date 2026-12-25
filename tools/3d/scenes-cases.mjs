/** What scenes.mjs shows: mock view, screen size, seconds of scene time to stop at. */
export const CASES = ({ HOST, people, pupils, crowd, W, N, P }) => {
  const split = (v, n = 45) => { const all = pupils(n); return { ...v, players: all, teams: v.teams.map((x, i) => ({ ...x, members: all.filter((_, k) => k % 2 === i) })) }; };
  const race = (n, k) => { const all = pupils(n); const m = Math.min(12, n);
    const pos = (i, x) => Math.max(0, Math.min(100, x - (i * 53) % 31 - i * 2));
    return { ...HOST.race(), players: all, runners: all.slice(0, m).map((p, i) => ({ id: p.id, name: p.name, place: i + 1, from: k ? pos(i, k) : 0, pos: k ? Math.min(100, pos(i, k) + (i % 3 === 2 ? 0 : 14)) : [18, 16, 14, 14, 12, 0][i % 6], done: k > 0 && pos(i, k) + (i % 3 === 2 ? 0 : 14) >= 100 })), crowd: { n: n - m, pos: k * 0.4, from: k * 0.3 } }; };
  const hall = (n, speakers, hands = []) => () => { const v = crowd(n)(), id = (i) => v.players[i].id; return { ...v, hall: { seated: true, hands: hands.map(id), speakers: speakers.map(id) } }; };
  return [
  ...[1, 3, 7, 20, 45].map((n) => ({ name: `lobby-${n}`, kind: "hall", view: crowd(n), at: [1], lim: { face: n > 28 ? 14 : 1 } })),
  ...[3, 45].map((n) => ({ name: `lobby-${n}`, kind: "hall", view: crowd(n), at: [1], size: N, theme: "light", lim: { face: 14 } })),
  { name: "lobby-20", kind: "hall", view: crowd(20), at: [1], size: P, lim: { face: 3 } },
  { name: "lobby-join", kind: "hall", from: crowd(18), view: crowd(21), at: [0.3, 4] , lim: { out: 3, gap: -0.6, face: 2 } },
  { name: "cup-lobby", kind: "hall", view: () => ({ ...crowd(30)(), ...HOST.cupLobby(), players: pupils(45) }), at: [1], lim: { face: 14 } },
  // the hall: sitting down (walking there first), raised hands, one and three at the microphone
  { name: "hall-sit", kind: "hall", from: crowd(45), view: hall(45, []), at: [2, 6], lim: { gap: -0.6, out: 6, face: 14 } },
  { name: "hall-hands", kind: "hall", view: hall(20, [], [3, 8]), at: [2], lim: { face: 3 } },
  { name: "hall-speak", kind: "hall", view: hall(45, [12], [3, 8]), at: [2], lim: { out: 45, face: 3 } },
  { name: "hall-speak3", kind: "hall", view: hall(30, [2, 7, 9]), at: [2], size: N, lim: { out: 45, face: 3 } },
  // the match: right answers since the first view = how hard each team pulls; then the end
  ...[["ready", 0, [0, 0], null, "intro"], ["even", 4, [18, 20], null, "open"], ["hard", -78, [26, 9], null, "open"], ["edge", 99, [6, 26], null, "open"], ["won", -100, [26, 9], 0, "podium"], ["draw", 0, [9, 9], "draw", "podium"]].map(([k, pos, right, winner, phase]) => ({
    name: `tug-${k}`, kind: "tug", at: phase === "podium" ? [1.2, 2.8, 5] : [0.3, 6], lim: { gap: -0.1, out: phase === "intro" ? 44 : winner === 0 ? 24 : 0, /* the entrance is seen from close by */ face: phase === "podium" ? 8 : 0 },
    from: () => split({ ...HOST.tugMatch(), pos: 0, right: [0, 0] }),
    view: () => split({ ...HOST.tugMatch(), phase, pos, right, winner }),
  })),
  { name: "tug-in", kind: "tug", at: [0.5, 2.4, 4.3], view: () => split({ ...HOST.tugMatch(), phase: "intro", pos: 0, right: [0, 0] }), lim: { gap: -0.2, out: 44, face: 3 } },
  { name: "tug-won3", kind: "tug", at: [2.6, 5.4], size: N, from: () => split({ ...HOST.tugMatch(), pos: 0, right: [0, 0] }, 3), view: () => split({ ...HOST.tugMatch(), phase: "podium", pos: 100, right: [6, 26], winner: 1 }, 3), lim: { gap: -0.2, out: 3 } },
  { name: "race-start", kind: "race", at: [0.4, 1.6, 4], view: () => race(45, 0), lim: { out: 45, face: 4, runners: true } },
  { name: "race-mid", kind: "race", at: [0.4, 1.4, 4], view: () => race(45, 62), lim: { out: 45, face: 4, runners: true } },
  { name: "race-end", kind: "race", at: [2.4, 7], view: () => race(45, 97), lim: { out: 45, face: 4 } },
  { name: "race-4", kind: "race", at: [4], view: () => race(4, 60), size: N },
  ...["solo", "streak", "jump", "lastUp", "close", "noneRight", "allRight"].flatMap((id, i) => {
    const view = () => { const v = HOST[`rare_${id}`](), all = pupils(45), m = v.moment; const q = (x) => all.find((p) => p.id === x)?.name;
      return { ...v, players: all, moment: { ...m, ...(m.playerId ? { name: q(m.playerId) } : {}), ...(m.rivalId ? { rival: q(m.rivalId) } : {}) } }; };
    return [{ name: `rare-${id}`, kind: "moment", at: [2.2], hold: true, view, lim: { out: 2, gap: id === "close" ? -0.2 : -0.05 } }, { name: `rare-${id}`, kind: "moment", at: [2.2], hold: true, view, size: N, theme: "light", lim: { out: 2, gap: id === "close" ? -0.2 : 0 } }];
  }),
  { name: "tug-small", kind: "tug", at: [4], view: () => split(HOST.tugMatch(), 8), size: N, lim: { gap: -0.1 } },
  { name: "tug-tall", kind: "tug", at: [4], view: () => split(HOST.tugMatch(), 20), size: P, lim: { gap: -0.1, face: 8 } },
];
};
