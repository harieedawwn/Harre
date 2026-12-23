/** What scenes.mjs shows: mock view, screen size, seconds of scene time to stop at. */
export const CASES = ({ HOST, people, pupils, crowd, W, N, P }) => [
  ...[1, 3, 7, 20, 45].map((n) => ({ name: `lobby-${n}`, kind: "crowd", view: crowd(n), at: [1] })),
  ...[3, 45].map((n) => ({ name: `lobby-${n}`, kind: "crowd", view: crowd(n), at: [1], size: N, theme: "light" })),
  { name: "lobby-20", kind: "crowd", view: crowd(20), at: [1], size: P, lim: { face: 1 } },
  { name: "lobby-join", kind: "crowd", from: crowd(18), view: crowd(21), at: [0.3, 4] , lim: { out: 3, gap: -0.6 } },
  { name: "cup-lobby", kind: "crowd", view: () => ({ ...crowd(30)(), ...HOST.cupLobby(), players: pupils(45) }), at: [1] },
  { name: "podium", kind: "podium", view: HOST.podium, at: [4], dom: 3500 },
  { name: "podium", kind: "podium", view: HOST.podium, at: [4], dom: 3500, size: N },
  { name: "podium-tie", kind: "podium", view: HOST.podiumTie, at: [4], dom: 3500 },
  { name: "podium-team", kind: "podium", view: HOST.teamPodium, at: [4], dom: 3500 },
];
