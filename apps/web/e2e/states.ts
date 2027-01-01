/** Every host and phone state as ready-made views, fed to the real app through a mocked room socket. Used by the sweep (and for contact sheets). */
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { randomAvatar } from "../../../packages/core/src/avatar.ts";
import { duelAt, duelOrder, plant } from "../../../packages/core/src/modes/cup/tree.ts";
import type { CupMatch } from "../../../packages/core/src/protocol.ts";
import vi from "../src/text/vi.json" with { type: "json" };

const LONG = ["Nguyễn Thị Thuỳ Dương", "Trần Hoàng Phương Uyên", "Lê Ngọc Khánh Quỳnh", "Phạm Đức Minh Trường", "Huỳnh Nguyễn Bảo Trân", "Đặng Vũ Thiên Phước", "Bùi Gia Huy", "Vũ An", "Đỗ Quỳnh Như"];
/** the same avatar for the same seat in every state */
export const look = (i: number) => { let s = (i + 1) * 2654435761 >>> 0; return randomAvatar(() => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 1013904223) >>> 0; return s / 4294967296; }); };
export const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `pl${i}x${i * 7}`, name: `${LONG[i % LONG.length]!.slice(0, 18)}${i >= LONG.length ? ` ${i}` : ""}`.slice(0, 20), avatar: look(i), score: Math.max(0, 14850 - i * 391), connected: i % 11 !== 5 }));
const settings = { phoneResult: "atBoard", hideBoardLast: 0, partial: false, ignoreDiacritics: false, lateJoin: true, introMs: 3000, closedMs: 1500, speed: true, guess: true };
const COLORS = ["ink", "sea", "emerald", "moss", "bronze", "brick", "wine", "plum"], GROUNDS = ["silk", "blocks", "class", "hill", "track"];
/** every state gets its own colour and ground, so the sweep walks through them */
let turn = 0;
const theme = () => ({ color: COLORS[turn % 8]!, ground: GROUNDS[turn++ % 5]! });
const TITLE = "Ôn tập giữa kì Lịch sử và Địa lí lớp 8: từ khởi nghĩa Lam Sơn đến phong trào Tây Sơn";
const PROMPT = "Nguyên nhân nào quan trọng nhất dẫn đến thắng lợi của cuộc khởi nghĩa Lam Sơn (1418 – 1427) do Lê Lợi và Nguyễn Trãi lãnh đạo?";
const CH = ["Tinh thần yêu nước, đoàn kết chiến đấu của toàn dân và đường lối đúng đắn của bộ tham mưu nghĩa quân", "Quân Minh thiếu lương thực và không quen khí hậu", "Sự giúp đỡ của các nước láng giềng", "Địa hình rừng núi hiểm trở"];
const q = (type: string, n = 4) => ({ qid: "q3", type, prompt: PROMPT, media: null, choices: ["choice", "multi", "order"].includes(type) ? Array.from({ length: n }, (_, i) => ({ id: "abcdef"[i]!, text: CH[i % 4]!, image: null })) : [], timeMs: 20000, points: "standard" });

function hostBase(phase: string, n = 45, x: object = {}) {
  return { role: "host", phase, code: "482951", title: TITLE, theme: theme(), boost: null, nextBoost: null, pausedAt: null, pack: null, locked: false, settings, players: people(n), watchers: [], qi: 2, total: 12, question: null, openAt: Date.now(), closesAt: Date.now() + 14000, answered: 31, connected: n, reveal: null, explain: null, board: null, podium: null, awards: null, ...x };
}
const rows = (n: number) => people(n).map((p, i) => ({ id: p.id, name: p.name, score: p.score, rank: i + 1, delta: [980, 0, 1240, 0, 870, 1900, 640, 0][i % 8]! }));
const reveal = (correct: string[], extra: object = {}) => ({ correct, accept: [], regions: [], taps: [], distribution: { a: 24, b: 9, c: 3, d: 6 }, correctCount: 24, answered: 42, ...extra });
/** right answers in a row, now and before */
const HEAT = [[8, 7], [5, 4], [0, 4], [3, 2], [12, 11], [0, 0], [6, 6]] as const;
const hot = rows(45).map((r, i) => { const [streak, was] = HEAT[i % 7]!; return streak || was ? { ...r, streak, was } : r; });
const board = { hidden: false, top: hot.slice(0, 5), rest: hot.slice(5), climbers: [{ id: people(6)[5]!.id, name: "", from: 9, to: 6 }] };
const podium = rows(3);
const AW = ["fastest", "streak", "comeback", "accurate", "allAnswered", "hardest"];
const awards = AW.map((id, i) => ({ id, playerId: people(6)[i]!.id, name: people(6)[i]!.name, value: 1 }));
const teams = (n: number, m = 45) => Array.from({ length: n }, (_, i) => ({ index: i, score: 9200 - i * 1130, delta: 700 - i * 60, rank: i + 1, members: people(m).filter((_, k) => k % n === i).map(({ id, name, avatar, connected }) => ({ id, name, avatar, connected })) }));
const team = (phase: string, n: number, x: object = {}) => hostBase(phase, 45, { mode: "team", cfg: { count: n, device: "person", allowSecond: false, self: false }, teams: teams(n), ...x });
const tug = (phase: string, x: object = {}) => hostBase(phase, 45, { mode: "tug", cfg: { count: 2, device: "person", allowSecond: false, self: false }, teams: teams(2), minutes: 3, shuffle: true, pos: -34, right: [148, 121], winner: null, qi: -1, openAt: Date.now() - 60000, closesAt: Date.now() + 118000, ...x });
const pace = (i: number, x: number, at: number) => ({ at, x, v: 3.9 - i * 0.28, p: 0.8 - i * 0.1, idle: at + 600_000, trip: false, cold: false });
/** eight in the lanes, the first one `x` metres from the start at `at` */
const racers = (x: number, at: number, n = 8) => people(45).slice(0, n).map((p, i) => ({ id: p.id, name: p.name, k: pace(i, Math.max(0, x - i * 4 - (i % 3)), at), done: null, place: 0, x: 0, low: 0, right: 0, n: 0 }));
const raceOf = (at = Date.now()) => ({ mode: "race", qi: -1, total: 12, track: 325, pausedAt: null, openAt: at - 40_000, closesAt: at + 180_000, runners: racers(140, at) });
const race = (phase: string, x: object = {}, n = 45) => hostBase(phase, n, { ...raceOf(), cfg: { length: "mid", shuffle: true }, line: people(n).slice(0, 8).map((p) => p.id), ran: {}, ...x });
const CUP_CFG = { clock: 60, answer: 5, pace: "mid", minus: true, turns: false, champion: true, third: false, auto: true, keep: false, all: true };
/** the questions of the quiz in the lobby, some kept for later */
const cupList = Array.from({ length: 24 }, (_, i) => ({ k: `q${i + 1}`, prompt: i % 5 === 2 ? "Trong không gian $Oxyz$, khoảng cách từ điểm $M(1;2;3)$ đến mặt phẳng $(P): x+2y-2z+3=0$ bằng bao nhiêu?" : `Nhà Trần ba lần đánh bại quân Nguyên vào những năm nào? (${i + 1})`, picture: i === 4, ring: 900, points: i === 20 ? "quadruple" : i === 11 ? "triple" : i % 7 === 3 ? "double" : "standard", secs: [10, 15, 20, 30][i % 4], level: null, mark: null }));
const cupKept = cupList.map((q, i) => ({ ...q, level: i > 18 ? "final" : i > 12 ? "semi" : i > 10 ? "tie" : null }));
const cupSide = (i: number, score = 0) => ({ id: people(45)[i]!.id, name: people(45)[i]!.name, score, time: 9000 });
/** the tree of n fighters after `done` duels, `a` wins two of three */
export const cupTree = (n: number, done: number, rules: object = {}) => {
  const cfg = { ...CUP_CFG, ...rules }, line = Array.from({ length: n }, (_, i) => cupSide(i));
  const v = { cfg, rounds: plant(line).map((matches) => ({ matches })), third: cfg.third && n > 3 ? { a: null, b: null, winner: null, by: null } as CupMatch : null, cur: done };
  const all = duelOrder(v, cfg);
  for (const p of all.slice(0, done)) {
    const m = duelAt(v, p)!, w = (p.r + p.i) % 3 === 1 ? 1 : 0, x = (w ? m.b : m.a)!, y = (w ? m.a : m.b)!, k = p.i % 2 ? "b" : "a";
    x.score = 5; y.score = p.i % 4 - 1; m.winner = w; m.by = "score";
    if (p.r < v.rounds.length - 1) v.rounds[p.r + 1]!.matches[p.i >> 1]![k] = { ...x, score: 0 };
    if (p.r === v.rounds.length - 2 && v.third) v.third[k] = { ...y, score: 0 };
  }
  return { ...v, cur: Math.min(done, all.length - 1) };
};
/** the same, just after its last duel: the tree shows it */
const cupAfter = (n: number, done: number, rules: object = {}) => ({ ...cupTree(n, done, rules), cur: done - 1 });
export const cup = (phase: string, x: object = {}, n = 45) => { const now = Date.now(); return { role: "host", mode: "cup", phase, code: "482951", title: TITLE, theme: theme(), pack: null, locked: false, players: people(n), cfg: CUP_CFG, fit: 24, list: phase === "lobby" ? cupList : [], line: [], at: now, until: null, pausedAt: null, ...cupTree(8, 1), absent: [], duel: phase === "lobby" ? null : { n: 0, endsAt: null, turn: null, ties: 0, fans: [people(45).slice(10, 24).map((p) => p.id), people(45).slice(24, 33).map((p) => p.id)] }, question: null, ask: null, sent: [false, false], result: null, champions: [], supporters: [], ...x }; };
/** a question whose answers begin to appear `read` ms from now (negative = they stand) */
const cupAsk = (phase: string, read: number, x: object = {}, n = 4) => {
  const now = Date.now(), at = now - 50, ansAt = now + read, v = cup(phase, {}) as { duel: object; rounds: { matches: { a: { score: number }; b: { score: number } }[] }[] };
  const m = duelAt(v as never, duelOrder(v as never, CUP_CFG as never)[1])!;
  m.a!.score = 3; m.b!.score = -1;
  return { ...v, at, duel: { ...v.duel, n: 5, endsAt: now + 31_000 }, question: { ...q("choice", n), qid: "d5", timeMs: 5000, points: "standard" }, ask: { at, ansAt, standAt: ansAt + 400, ringAt: ansAt + 900, closesAt: ansAt + 5900 }, ...x };
};
const tool = (mode: string, phase: string, x: object, n = 45) => ({ role: "host", mode, phase, code: "482951", locked: false, round: 1, players: people(n), connected: n, ...x });
const poll = (phase: string) => tool("poll", phase, { prompt: PROMPT, options: [CH[0]!.slice(0, 80), CH[1]!, "Có", "Không", CH[2]!, CH[3]!], multi: false, counts: [14, 9, 3, 6, 0, 2], voted: 34 });
const wall = (phase: string, display: string, n: number, pend = 0) => tool("wall", phase, { prompt: "Điều gì khiến bạn nhớ nhất trong chuyến đi Huế vừa rồi?", display, perPlayer: 3, approve: pend > 0, posts: Array.from({ length: n + pend }, (_, i) => ({ id: `w${i}`, text: display === "cloud" ? ["sông Hương", "bún bò", "Đại Nội", "áo dài", "mưa", "chè Huế", "cầu Trường Tiền"][i % 7]! : ["Đại Nội đẹp hơn mình tưởng rất nhiều, nhất là lúc trời vừa tạnh mưa", "Bún bò", "Đi thuyền trên sông Hương buổi tối nghe ca Huế", "Cả lớp chụp ảnh chung"][i % 4]!, hidden: false, approved: i < n })) });

/** the two bubble tea shops with the longest names there are; `sec` = seconds into the match */
const TEA_SIGNS = ["Trà sữa Giờ Ra Chơi 52", "Ngọt Vừa", "Tiệm Hẻm 12", "Trà sữa Góc Phố", "Ba Cô Gái"];
const teaGuest = (id: number, pupil: boolean, sat: number | null) => ({ id, tea: id % 4, top: (id * 3) % 4, cov: id % 3, who: pupil ? people(45)[20 + id % 6]!.id : null, name: pupil ? people(45)[20 + id % 6]!.name : null, avatar: look(50 + id), sat, made: null });
const teaShop = (i: number, sec: number, x: object = {}) => {
  const n = Math.floor(sec / 7) + i;
  return { tanks: [6, 2, 4, 0, 5, 3, 1, 6, 2, 4, 3], plug: 2, brew: i ? 1 : null, seats: [0, 1, 2].map((k) => teaGuest(n * 2 + k, k !== 1, 0)), queue: [3, 4].map((k) => teaGuest(n * 2 + k, k === 3, null)), cups: [{ id: n + 90, tea: 1, top: 2, cov: 0, at: "tray", slot: 0 }, { id: n + 91, tea: 0, top: 1, cov: 2, at: "belt", slot: 0 }, { id: n + 92, tea: 3, top: 0, cov: 1, at: "bag", slot: 1 }], readyAt: null, jam: i ? [0, 0, sec * 1000 + 4000] : [0, 0, 0], help: [false, false, false], sold: 20 + n, money: null, left: null, no: null, bin: null, ...x };
};
export const teaAt = (phase: string, sec = 30, x: object = {}, done = 0) => {
  const now = Date.now(), openAt = phase === "enter" ? now + 8000 : now - sec * 1000, line = TEA_SIGNS.map((name, i) => ({ id: String(i), name, score: 0, time: 0 }));
  const v = { cfg: { ...CUP_CFG, clock: 0 }, rounds: plant(line).map((matches) => ({ matches })), third: null as CupMatch | null, cur: done }, all = duelOrder(v, v.cfg);
  all.slice(0, done).forEach((p) => { const m = duelAt(v, p)!; m.a!.score = 21; m.b!.score = 18; m.winner = 0; m.by = "score"; if (p.r < v.rounds.length - 1) v.rounds[p.r + 1]!.matches[p.i >> 1]![p.i % 2 ? "b" : "a"] = { ...m.a!, score: 0 }; });
  const on = ["enter", "open", "closing", "count"].includes(phase), shut = phase === "closing" || phase === "count";
  return { role: "host", mode: "tea", phase, code: "482951", title: TITLE, theme: theme(), pack: null, locked: false, players: people(45), cfg: { clear: false, names: true }, fit: 24, teams: TEA_SIGNS.map((name, i) => ({ seats: people(45).slice(i * 3, i * 3 + 3).map((p) => p.id), ids: people(45).slice(i * 3, i * 3 + 3).map((p) => p.id), name, fixed: false })), at: now, until: null, pausedAt: null, openAt: shut ? now - 122_200 : openAt, closesAt: shut ? now : openAt + 122_200, rounds: v.rounds, cur: v.cur, last: phase === "tree" && done ? done - 1 : null, decider: false, pair: [0, 1], shops: on ? [0, 1].map((i) => teaShop(i, sec, phase === "count" ? { money: 1_850_000 + i * 55_000 } : phase === "closing" || sec > 98 ? { sold: null } : {})) : null, winner: phase === "count" ? 1 : null, champion: phase === "podium" ? 0 : null, ...x };
};

export const HOST: Record<string, () => object> = {
  lobbyFew: () => hostBase("lobby", 7),
  lobby: () => hostBase("lobby"),
  open: () => hostBase("open", 45, { question: q("choice") }),
  openPaused: () => hostBase("open", 45, { question: q("choice"), pausedAt: Date.now() }),
  openX: () => hostBase("open", 45, { question: { ...q("choice"), points: "quadruple" } }),
  open6: () => hostBase("open", 45, { question: q("multi", 6) }),
  reveal: () => hostBase("reveal", 45, { question: q("choice"), reveal: reveal(["a"]) }),
  revealOrder: () => hostBase("reveal", 45, { question: q("order"), reveal: reveal(["c", "a", "d", "b"]) }),
  revealText: () => hostBase("reveal", 45, { question: q("text"), reveal: reveal([], { accept: ["Hà Nội", "Thăng Long", "Đông Đô"] }) }),
  info: () => hostBase("intro", 45, { question: { ...q("info"), body: `${PROMPT} ${CH.join(". ")}.` } }),
  explain: () => hostBase("explain", 45, { question: q("choice"), explain: { text: `${CH.join(". ")}. ${PROMPT} ${CH.join(". ")}.`, image: null } }),
  board: () => hostBase("board", 45, { board }),
  boardMoment: () => hostBase("board", 45, { board, moment: { id: "leadChange", name: people(1)[0]!.name } }),
  ...Object.fromEntries((["solo", "streak", "jump", "lastUp", "close", "noneRight", "allRight"] as const).map((id, i) => {
    const [a, b] = [people(45)[i * 3]!, people(45)[i * 3 + 1]!], named = id !== "noneRight" && id !== "allRight";
    return [`rare_${id}`, () => hostBase("board", 45, { qi: 2 + i, board, moment: { id, rare: true, ...(named ? { playerId: a.id, name: a.name, n: { streak: 8, jump: 3, lastUp: 14, close: 30 }[id as "jump"] } : {}), ...(id === "close" ? { rivalId: b.id, rival: b.name } : {}) } })];
  })),
  boardHidden: () => hostBase("board", 45, { board: { hidden: true, top: [], rest: [], climbers: [] } }),
  podium: () => hostBase("podium", 45, { podium }),
  podiumTie: () => hostBase("podium", 45, { podium: rows(5).map((r, i) => ({ ...r, rank: [1, 1, 3, 3, 3][i] })) }),
  awards: () => hostBase("awards", 45, { podium, awards }),
  teamLobby: () => team("lobby", 6),
  teamLobby4: () => team("lobby", 4),
  teamBoard: () => team("board", 6, { board }),
  teamPodium: () => team("podium", 4, { podium }),
  tugLobby: () => tug("lobby"),
  tugReady: () => tug("intro", { pos: 0, right: [0, 0], openAt: Date.now() + 3000, closesAt: Date.now() + 183000 }),
  tugMatch: () => tug("open"),
  tugPaused: () => tug("open", { pausedAt: Date.now(), closesAt: Date.now() + 73000, pos: 88 }),
  tugEnd: () => tug("podium", { podium, winner: 0, pos: -100, tally: people(45).map((p, i) => ({ id: p.id, right: (i * 7) % 23, answered: i === 44 ? 0 : ((i * 7) % 23) + (i % 9) })) }),
  raceLobby: () => race("lobby", { runners: [] }),
  raceReady: () => race("intro", { openAt: Date.now() + 4000, runners: racers(0, Date.now() + 4000) }),
  race: () => race("open"),
  racePaused: () => race("open", { pausedAt: Date.now() }),
  raceEnd: () => { const at = Date.now(), r = racers(300, at).map((x, i) => ({ ...x, place: i + 1, low: i + 1, right: 12 - i, n: 15, x: i < 5 ? 325 : 300 - i * 9, done: i < 5 ? at - 20_000 + i * 2500 : null })); return race("podium", { runners: r, podium: r.slice(0, 3).map((x) => ({ id: x.id, name: x.name, score: x.right, rank: x.place, delta: 0 })) }); },
  cupLobby: () => cup("lobby", { rounds: [], line: people(45).slice(0, 5).map((p) => p.id) }),
  cupKeep: () => cup("lobby", { rounds: [], line: people(45).slice(0, 8).map((p) => p.id), list: cupKept, cfg: { ...CUP_CFG, third: true, keep: true } }),
  cupLobby32: () => cup("lobby", { rounds: [], line: people(45).slice(0, 32).map((p) => p.id) }),
  cupBracket: () => cup("bracket"),
  cupBracket32: () => cup("bracket", cupTree(32, 6)),
  cupFinal: () => cup("bracket", cupTree(32, 31, { third: true })),
  cupBracket5: () => cup("bracket", cupTree(5, 0)),
  cupWait: () => cup("wait", { absent: [people(45)[2]!.id], until: Date.now() + 17_000 }),
  cupEnter: () => cup("enter"),
  cupRead: () => cupAsk("open", 60_000),
  cupAnswer: () => cupAsk("open", -2000, { sent: [true, false] }),
  cupAnswer6: () => cupAsk("open", -2000, {}, 6),
  cupResult: () => cupAsk("result", -4000, { result: { correct: "a", picks: ["a", "c"], right: [true, false], gain: [1, -1], tie: null, crowd: { n: 39, right: 25 } } }),
  cupTieRing: () => { const x = cupAsk("open", -2000) as { duel: object }; return { ...x, duel: { ...x.duel, ties: 1 } }; },
  cupTieResult: () => { const x = cupAsk("result", -4000, { result: { correct: "b", picks: ["b", "b"], right: [true, true], gain: [0, 0], tie: { ms: [5120, 5700], win: 0 }, crowd: { n: 39, right: 25 } } }) as { duel: object }; return { ...x, duel: { ...x.duel, ties: 1 } }; },
  cupTieClose: () => { const x = cupAsk("result", -4000, { result: { correct: "b", picks: ["b", "b"], right: [true, true], gain: [0, 0], tie: { ms: [10120, 10190], win: null }, crowd: null } }) as { duel: object }; return { ...x, duel: { ...x.duel, ties: 2 } }; },
  cupLate: () => cupAsk("result", -4000, { result: { correct: "b", picks: ["b", null], right: [true, false], gain: [1, -1], tie: null, crowd: null } }),
  cupTurn: () => cup("turn", { duel: { ...(cup("turn").duel as object), turn: 1 } }),
  cupTie: () => cup("tie"),
  cupPaused: () => cupAsk("open", -2000, { pausedAt: Date.now() }),
  cupAdvance: () => cup("advance", cupAfter(8, 2)),
  cupThird: () => cup("advance", cupAfter(8, 7, { third: true })),
  teaLobby: () => teaAt("lobby", 0, { rounds: [], pair: null }),
  teaSetup: () => teaAt("setup", 0, { until: Date.now() + 40_000, rounds: [], pair: null }),
  teaTree: () => teaAt("tree", 0, {}, 2),
  teaEnter: () => teaAt("enter"),
  teaOpen: () => teaAt("open"),
  teaLate: () => teaAt("open", 104),
  teaClosing: () => teaAt("closing", 122),
  teaCount: () => teaAt("count", 122),
  teaEnd: () => teaAt("podium", 0, {}, 4),
  cupEnd: () => cup("podium", { ...cupTree(8, 7), duel: null, champions: [cupTree(8, 7).rounds.at(-1)!.matches[0]!.a!.id], supporters: people(5).map((p, i) => ({ id: p.id, name: p.name, points: 6 - i })) }),
  cupWinners: () => cup("podium", { ...cupTree(16, 8, { champion: false }), duel: null, champions: people(16).filter((_, i) => i % 2 === 0).map((p) => p.id), supporters: people(5).map((p, i) => ({ id: p.id, name: p.name, points: 6 - i })) }),
  revealGuess: () => hostBase("reveal", 45, { question: q("choice"), reveal: reveal(["a"], { guess: { avg: 62, real: 57, n: 40 } }) }),
  poll: () => poll("open"),
  pollLobby: () => tool("poll", "lobby", { prompt: "", options: [], multi: false, counts: [], voted: 0 }, 9),
  wall: () => wall("open", "cards", 22, 3),
  wallCloud: () => wall("closed", "cloud", 45),
  split: () => ({ ...tool("split", "lobby", { teams: null }) }),
  splitDone: () => tool("split", "done", { teams: Array.from({ length: 6 }, (_, i) => ({ index: i, members: people(45).filter((_, k) => k % 6 === i).map((p) => p.name), ids: people(45).filter((_, k) => k % 6 === i).map((p) => p.id) })) }),
  hall: () => tool("hall", "lobby", {}, 20),
  hallHands: () => hostBase("lobby", 45, { hall: { seated: true, hands: people(45).slice(4, 11).map((p) => p.id), speakers: [] } }),
  hallSpeak: () => tool("hall", "lobby", { hall: { seated: true, hands: people(45).slice(4, 11).map((p) => p.id), speakers: [people(45)[2]!.id] } }),
  hallSpeak4: () => tool("hall", "lobby", { hall: { seated: true, hands: [], speakers: people(4).map((p) => p.id) } }),
  lobbyWatch: () => hostBase("lobby", 16, { watchers: people(45).slice(16) }),
  teamSizes: () => team("lobby", 4, { players: people(16), teams: teams(4, 16), watchers: people(45).slice(16) }),
};


const me = { id: people(1)[0]!.id, name: people(1)[0]!.name, avatar: look(0) };
const you = (x: object = {}) => ({ qid: "q3", correct: true, points: 1240, total: 8430, rank: 12, streak: 4, ...x });
const pq = (type: string, n = 4) => ({ ...q(type, n), prompt: "", choices: q(type, n).choices.map((c) => ({ ...c, text: "" })) });
const playBase = (phase: string, x: object = {}) => ({ role: "play", phase, title: TITLE, theme: theme(), boost: null, boosts: [], pack: null, qi: 2, total: 12, question: null, openAt: Date.now() - 500, closesAt: Date.now() + 14000, answered: false, eligible: true, me, you: null, ...x });
const tugP = { mode: "tug", cfg: { count: 2, device: "person", allowSecond: false, self: false }, taken: [], pos: 24, winner: null, qi: -1, total: 0, closesAt: Date.now() + 118000 };
const SVG = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520"><rect width="800" height="520" fill="#dfe9d8"/><path d="M80 420 300 90 470 300 560 190 730 430z" fill="#5b8a72"/><circle cx="620" cy="110" r="50" fill="#e9a23b"/></svg>')}`;
let asked = 0;
/** a question on the phone in tug; every call is a new one */
const ask = (type: string, prompt: string, texts: string[] = [], x: object = {}) => playBase("open", { ...tugP, team: 0, run: { n: ++asked, right: 12, ask: { n: asked, type, prompt, media: null, choices: texts.map((text, i) => ({ id: "abcdef"[i]!, text, image: null })), ...x } } });
const LONGEST = "Tinh thần đoàn kết, lòng yêu nước của toàn dân cùng đường lối chiến lược, chiến thuật đúng đắn, sáng tạo của bộ chỉ huy";
/** what a phone may have to show in tug; `normal` = the answers need no scrolling at any size */
const raceP = (phase: string, x: object = {}) => { const r = raceOf(), list = r.runners.map(({ id, name, k, done }) => ({ id, name, k, done })); return playBase(phase, { ...r, total: 0, runners: list, drawn: false, place: 0, time: null, top: [], ...x }); };
export const ASKS: Record<string, { view: () => object; normal?: boolean }> = {
  short: { normal: true, view: () => ask("choice", "Thủ đô của Việt Nam là gì?", ["Hà Nội", "Huế", "Đà Nẵng", "Cần Thơ"]) },
  two: { normal: true, view: () => ask("choice", "Mặt Trăng tự phát sáng.", ["Đúng", "Sai"]) },
  usual: { normal: true, view: () => ask("choice", PROMPT, CH) },
  six: { normal: true, view: () => ask("multi", "Những tỉnh nào giáp biển?", ["Quảng Ninh", "Hà Giang", "Thanh Hóa", "Lai Châu", "Khánh Hòa", "Điện Biên"]) },
  longest: { view: () => ask("multi", `${PROMPT} ${PROMPT} ${PROMPT}`.slice(0, 300), Array(6).fill(LONGEST)) },
  picture: { normal: true, view: () => ask("choice", "Đỉnh núi trong hình cao khoảng bao nhiêu mét?", ["1 200 m", "2 500 m", "3 143 m", "4 800 m"], { media: SVG }) },
  pictures: { view: () => ask("choice", "Hình nào là tam giác đều?", ["Hình 1", "", "Hình 3", "Hình 4"], { choices: [0, 1, 2, 3].map((i) => ({ id: "abcd"[i], text: i === 1 ? "" : `Hình ${i + 1}`, image: SVG })) }) },
  formula: { normal: true, view: () => ask("choice", "Nghiệm của phương trình $x^2-5x+6=0$ là: $$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$$", ["$x=2$ hoặc $x=3$", "$x=-2$ hoặc $x=-3$", "$x=\\frac{1}{2}$", "$\\ce{H2SO4 + 2NaOH -> Na2SO4 + 2H2O}$"]) },
  order: { normal: true, view: () => ask("order", "Sắp xếp các sự kiện theo thứ tự thời gian", ["Phong trào Tây Sơn", "Khởi nghĩa Lam Sơn", "Nguyễn Ánh lên ngôi", "Nhà Mạc thành lập"]) },
  text: { normal: true, view: () => ask("text", "Lê Lợi quê ở tỉnh nào?") },
  pinpoint: { normal: true, view: () => ask("pinpoint", "Chạm vào mặt trời trong hình", [], { media: SVG }) },
};
const cupP = (phase: string, x: object = {}) => ({ role: "play", mode: "cup", phase, theme: theme(), me, drawn: false, round: null, pair: [{ name: people(2)[0]!.name, score: 3 }, { name: people(2)[1]!.name, score: -1 }], side: null, turn: null, won: null, question: null, openAt: 0, ringAt: 0, closesAt: 0, paused: false, answered: false, myAnswer: null, right: null, ms: null, canBack: false, backUntil: null, backing: null, fanPoints: 2, champion: false, ...x });
const cupPads = (x: object = {}) => { const now = Date.now(); return cupP("open", { side: 0, drawn: true, question: { qid: "d5", n: 4 }, openAt: now - 900, ringAt: now - 400, closesAt: now + 4600, ...x }); };
const teaTeam = (alive: boolean) => ({ name: TEA_SIGNS[0], naming: false, mates: people(3).map((p, i) => ({ id: p.id, name: p.name, avatar: p.avatar, station: ["kho", "pha", "giao"][i] })), station: "pha", alive, cups: 24 });
const teaP = (phase: string, x: object = {}) => ({ role: "play", mode: "tea", phase, title: TITLE, theme: theme(), pack: null, me, cfg: { clear: false, names: true }, until: null, pausedAt: null, openAt: 0, closesAt: 0, decider: false, pair: null, team: null, side: null, shop: null, did: 0, run: { n: 0, right: 0 }, guest: null, champion: false, ...x });
const pt = (mode: string, phase: string, x: object) => ({ role: "play", mode, phase, round: 1, me, ...x });
export const PLAY: Record<string, () => object> = {
  lobby: () => playBase("lobby"),
  pads: () => playBase("open", { question: pq("choice") }),
  boost: () => playBase("boost", { boost: { x: 3, at: Date.now() } }),
  padsPaused: () => playBase("open", { question: pq("choice"), pausedAt: Date.now() }),
  padsX: () => playBase("open", { question: { ...pq("choice"), points: "double" } }),
  pads6: () => playBase("open", { question: pq("multi", 6) }),
  order: () => playBase("open", { question: pq("order") }),
  text: () => playBase("open", { question: pq("text") }),
  locked: () => playBase("open", { question: pq("choice"), answered: true, myAnswer: "b" }),
  late: () => playBase("reveal", { question: pq("choice") }),
  info: () => playBase("intro", { question: { ...pq("info") } }),
  right: () => playBase("board", { you: you() }),
  right8: () => playBase("board", { you: you({ streak: 8 }) }),
  away: () => playBase("open", { question: pq("choice"), away: true }),
  wrong: () => playBase("board", { you: you({ correct: false, points: 0, streak: 0, rank: 31 }) }),
  podium: () => playBase("podium", { you: you({ rank: 2 }) }),
  ended: () => playBase("ended", { you: you({ rank: 12 }) }),
  teamLobby: () => playBase("lobby", { mode: "team", cfg: { count: 4, device: "person", allowSecond: false, self: false }, team: 3, taken: [] }),
  teamSwap: () => playBase("lobby", { mode: "team", cfg: { count: 6, device: "person", allowSecond: false, self: true }, team: 3, taken: [], free: [2, 0, 1, 3, 0, 12] }),
  tugSwap: () => playBase("lobby", { ...tugP, cfg: { count: 2, device: "person", allowSecond: false, self: true }, team: 1, free: [2, 0] }),
  held: () => playBase("podium", { held: true }),
  watchLobby: () => playBase("lobby", { eligible: false, watch: { top: [] } }),
  watch: () => playBase("open", { eligible: false, watch: { top: [] } }),
  watchBoard: () => playBase("board", { eligible: false, watch: { top: rows(3).map(({ name, score }) => ({ name, score })) } }),
  watchTeams: () => playBase("awards", { mode: "team", cfg: { count: 4, device: "person", allowSecond: false, self: false }, team: null, taken: [], eligible: false, watch: { top: [2, 0, 1].map((team, i) => ({ name: "", team, score: 9200 - i * 1100 })) } }),
  teamPick: () => playBase("lobby", { mode: "team", cfg: { count: 6, device: "team", allowSecond: false, self: false }, team: null, taken: [1, 4] }),
  teamPads: () => playBase("open", { mode: "team", cfg: { count: 4, device: "person", allowSecond: false, self: false }, team: 2, taken: [], question: pq("choice") }),
  guess: () => playBase("open", { question: pq("choice"), answered: true, myAnswer: "b", canGuess: true, myGuess: 3 }),
  tugLobby: () => playBase("lobby", { ...tugP, team: 1 }),
  tugPick: () => playBase("lobby", { ...tugP, cfg: { count: 2, device: "team", allowSecond: false, self: false }, team: null }),
  tugReady: () => playBase("intro", { ...tugP, team: 1, openAt: Date.now() + 3000, run: { n: 0, right: 0, ask: { n: 0, type: "text", prompt: "?", media: null, choices: [] } } }),
  tugPaused: () => ({ ...ASKS.usual!.view(), pausedAt: Date.now(), closesAt: Date.now() + 73000 }),
  tugEnd: () => playBase("awards", { ...tugP, team: 1, winner: 1, pos: 100, run: { n: 31, right: 23 } }),
  tugAsk: () => ASKS.usual!.view(),
  raceDrawn: () => raceP("lobby", { drawn: true, runners: [] }),
  raceAsk: () => raceP("open", { run: (ASKS.usual!.view() as { run: object }).run }),
  racePaused: () => raceP("open", { run: (ASKS.usual!.view() as { run: object }).run, pausedAt: Date.now() }),
  raceWatch: () => raceP("open", { me: { id: "zz", name: "Phương Uyên", avatar: "13h2ia00" } }),
  raceHome: () => { const v = raceP("open", { run: { n: 9, right: 7 } }) as { runners: { done: number | null; k: { x: number } }[] }; v.runners[0]!.done = Date.now() - 900; v.runners[0]!.k.x = 324; return v; },
  raceEnd: () => raceP("podium", { place: 2, time: 84_300, runners: [], run: { n: 15, right: 12 } }),
  raceEndWatch: () => raceP("podium", { runners: [], top: people(3).map((p, i) => ({ name: p.name, place: i + 1 })) }),
  cupDrawn: () => cupP("lobby", { drawn: true, pair: null }),
  cupNext: () => cupP("bracket", { side: 0, drawn: true, round: { n: 2, of: 3 } }),
  cupPads: () => cupPads(),
  cupDark: () => cupPads({ openAt: Date.now() + 60_000, ringAt: Date.now() + 61_000, closesAt: Date.now() + 66_000 }),
  cupSent: () => cupPads({ answered: true, myAnswer: "b" }),
  cupClass: () => cupPads({ side: null, drawn: false, phase: "duel", backing: 1 }),
  cupClassRight: () => cupP("duel", { backing: 1, right: true, fanPoints: 4 }),
  cupMs: () => cupP("result", { side: 0, right: true, ms: 5120 }),
  cupRight: () => cupP("result", { side: 0, right: true }),
  cupWrong: () => cupP("result", { side: 0, right: false }),
  cupPick: () => cupP("enter", { canBack: true, backing: 0 }),
  cupWatch: () => cupP("duel", { backing: 1, drawn: true }),
  cupWon: () => cupP("advance", { won: 0, backing: 0 }),
  cupChampion: () => cupP("podium", { pair: null, champion: true, own: 9 }),
  cupOut: () => cupP("ended", { pair: null, own: -1 }),
  cupFans: () => cupP("podium", { pair: null }),
  cupLost: () => cupP("advance", { won: 1, side: 0 }),
  teaChampion: () => teaP("podium", { champion: true, team: teaTeam(true) }),
  teaOut: () => teaP("ended", { team: teaTeam(false) }),
  teaDrank: () => teaP("podium", { guest: { bar: 1, free: [0, 0], order: null, drink: { n: 3, shop: TEA_SIGNS[0], tea: 1, top: 2, cov: 0 } } }),
  teaDry: () => teaP("podium", { guest: { bar: 1, free: [0, 0], order: null, drink: null } }),
  poll: () => pt("poll", "open", { options: 5, multi: true, mine: null }),
  pollDone: () => pt("poll", "open", { options: 4, multi: false, mine: [2] }),
  wall: () => pt("wall", "open", { left: 2, nextAt: 0, approve: false }),
  split: () => pt("split", "done", { team: 4 }),
  hall: () => pt("hall", "lobby", {}),
  hallQuiet: () => pt("hall", "lobby", { hall: { hand: false, mic: false } }),
  hallHand: () => playBase("lobby", { hall: { hand: true, mic: false } }),
  hallMic: () => playBase("lobby", { hall: { hand: false, mic: true } }),
  shut: () => playBase("ended", { shut: true }), // last: the phone hangs up
};
/** Parts that open on a press: panels, dialogs, notes. `act` brings the page there. */
const pickerV = (phase: string, x: object = {}) => tool("picker", phase, { settings: { spots: 0, catches: 1, pace: "fast", durationMs: 0, map: "yard", seeker: "bot" }, spots: 12, hidden: 38, sitOut: 2, seed: null, seekAt: 0, endsAt: 0, pausedAt: null, path: null, caught: null, manual: null, hides: null, bag: people(45).slice(4, 20).map((p) => p.id), ...x });
const caught = () => pickerV("caught", { caught: [people(6)[4]!].map(({ id, name }) => ({ id, name, spot: 2 })) });
const btn = (p: Page, key: keyof typeof vi) => p.getByRole("button", { name: vi[key], exact: true });
export const PANELS: Record<string, { kind: "host" | "play"; view: () => object; act?: (p: Page) => Promise<unknown> }> = {
  cupSheet: { kind: "host", view: () => HOST.cupKeep!(), act: (p) => p.getByTestId("keep-open").click() },
  cupSheetShown: { kind: "host", view: () => HOST.cupKeep!(), act: async (p) => { await p.getByTestId("keep-open").click(); await btn(p, "cup.keepShow").click(); } },
  pickerLobby: { kind: "host", view: () => pickerV("lobby") },
  pickerHiding: { kind: "host", view: () => pickerV("hiding", { hides: {} }) },
  pickerCaught: { kind: "host", view: caught },
  pickerManual: { kind: "host", view: () => pickerV("seeking", { manual: { count: 40, gone: [2], cur: null, from: null } }) },
  pickerNames: { kind: "host", view: () => pickerV("lobby"), act: (p) => btn(p, "picker.names").click() },
  sheet: { kind: "host", view: caught, act: async (p) => { await btn(p, "roster.go").click(); await p.getByRole("dialog").waitFor(); } },
  sheetMissing: { kind: "host", view: caught, act: async (p) => { await btn(p, "roster.go").click(); await btn(p, "roster.none").click(); await p.getByRole("radio", { name: vi["mode.tug.name"] }).click(); } },
  splitSheet: { kind: "host", view: () => HOST.splitDone!(), act: async (p) => { await btn(p, "roster.go").click(); await p.getByRole("dialog").waitFor(); } },
  teamHeld: { kind: "host", view: () => HOST.teamSizes!(), act: (p) => p.locator("[data-team] li button").first().click() },
  tugHeld: { kind: "host", view: () => HOST.tugLobby!(), act: (p) => p.locator("[data-team] li button").first().click() },
  menuRoom: { kind: "host", view: () => HOST.lobbyWatch!(), act: (p) => p.getByRole("button", { name: vi["settings.menu"] }).click() },
  menuMore: { kind: "host", view: () => HOST.lobby!(), act: async (p) => { await p.getByRole("button", { name: vi["settings.menu"] }).click(); await p.locator("details summary").click(); } },
  leaveAsk: { kind: "host", view: () => HOST.open!(), act: (p) => btn(p, "room.leave").click() },
  quitAsk: { kind: "play", view: () => PLAY.pads!(), act: (p) => btn(p, "room.leave").click() },
  boardEnd: { kind: "host", view: () => HOST.board!(), act: (p) => p.locator("[data-rest]").last().scrollIntoViewIfNeeded() },
  lobbyMissing: { kind: "host", view: () => ({ ...HOST.tugLobby!(), players: people(1), teams: teams(2, 1) }) },
};
/** pages without a socket */
const B = process.env.BASE_URL ?? "http://127.0.0.1:8787";
export const PAGES = { home: `${B}/host`, homeFull: `${B}/host`, library: `${B}/host?library`, chooser: `${B}/host`, editor: `${B}/host?edit`, editorFull: `${B}/host?edit=quiz0abc`, share: `${B}/host?view=quiz0abc`, join: `${B}/`, name: `${B}/#482951` } as const;

const QUIZZES = JSON.stringify([TITLE, "Phản ứng hóa học 8", "Từ vựng Unit 5: Food and Drink", "Hình học: tam giác đồng dạng"].map((title, i) => ({ id: `quiz${i}abc`, editKey: "k", title, n: 12 + i * 5 })));
/** a saved quiz as GET /api/quiz/<id> returns it */
const base = { image: null, timeMs: 20000, points: "standard", explain: null };
const quizJson = { harre: 1, title: TITLE, lang: "vi", questions: [
  { ...base, qid: "q1", type: "choice", prompt: PROMPT, choices: CH.slice(0, 4).map((text, i) => ({ id: "abcd"[i], text, image: null, correct: i === 0 })), explain: { text: "Vì cả dân tộc cùng đánh giặc.", image: null } },
  { ...base, qid: "q2", type: "order", prompt: "Sắp xếp các sự kiện theo thứ tự thời gian", items: ["Khởi nghĩa Lam Sơn", "Nhà Mạc thành lập", "Phong trào Tây Sơn", "Nguyễn Ánh lên ngôi"] },
  { ...base, qid: "q3", type: "text", prompt: "Lê Lợi quê ở tỉnh nào?", accept: ["Thanh Hóa", "Thanh Hoá"], ignoreDiacritics: true },
  ...Array.from({ length: 12 }, (_, i) => ({ ...base, qid: `q${i + 4}`, type: "info", prompt: `Phần ${i + 1}`, body: "Đọc đoạn tư liệu trong sách rồi chuẩn bị trả lời", points: "none" })),
] };
export interface Opt { theme?: "light" | "dark"; motion?: string; textScale?: number; width: number; height: number; dpr?: number }
export async function context(browser: Browser, o: Opt, host: boolean, full = true): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width: o.width, height: o.height }, deviceScaleFactor: o.dpr ?? 1, colorScheme: o.theme ?? "dark" });
  if (host) await ctx.route("**/api/rooms/482951", (r) => r.fulfill({ json: { ok: true } })); // left open by this browser: `open` goes back in
  if (host) inRoom.add(ctx);
  await ctx.route("**/api/quiz/**", (r) => r.fulfill({ json: r.request().url().endsWith("/media") ? { hash: null } : quizJson }));
  await ctx.addInitScript(([prefs, room, quizzes, full]) => {
    localStorage.setItem("harre.host.prefs", prefs as string);
    if (room) localStorage.setItem("harre.host.room", room as string);
    if (full) { localStorage.setItem("harre.quizzes", quizzes as string); localStorage.setItem("harre.played", JSON.stringify({ quiz0abc: 1766000000000 })); }
  }, [JSON.stringify({ motion: o.motion ?? "off", look: o.theme ?? "dark", textScale: o.textScale ?? 1 }), host ? JSON.stringify({ code: "482951", hostKey: "k" }) : "", QUIZZES, full] as const);
  return ctx;
}
const inRoom = new WeakSet<BrowserContext>();
/** Opens a page whose room socket always answers with `view()`; returns a function that pushes another view. `query` e.g. "?gl" for the 3D screens. */
export async function open(ctx: BrowserContext, kind: "host" | "play", view: () => object, query = ""): Promise<{ page: Page; push: (v: object) => void; /** what the page has sent to the room */ sent: string[] }> {
  const page = await ctx.newPage();
  let send: (m: object) => void = () => {};
  let last = view();
  const sent: string[] = [];
  await page.routeWebSocket(/\/ws\//, (ws) => {
    send = (m) => ws.send(JSON.stringify(m));
    if (kind === "host") send({ t: "host", view: view() });
    ws.onMessage((raw) => {
      const m = String(raw);
      if (m === "p") return ws.send("q");
      sent.push(m);
      const d = JSON.parse(m) as { t: string; c?: number };
      const now = (last as { run?: { right: number; ask?: { n: number; type: string; choices: { id: string }[] } } }).run;
      if (d.t === "answer" && now?.ask) {
        // the mock room: "a" (or "a" first) is right
        const { n, type, choices } = now.ask, value = String((d as { value?: unknown }).value), ok = /^a|^đúng/.test(value);
        const key = type === "text" ? { accept: ["Thanh Hóa", "Thanh Hoá"] } : type === "pinpoint" ? { regions: [{ x: 0.7, y: 0.1, w: 0.15, h: 0.22 }] } : { ids: type === "order" ? choices.map((c) => c.id) : type === "multi" ? ["a", "c"] : ["a"] };
        send({ t: "judged", n, ok, ...(ok ? {} : { key }), right: now.right + Number(ok), next: { ...now.ask, n: n + 0.5 } });
      }
      if (d.t === "sync") send({ t: "sync", c: d.c, s: Date.now() });
      if (d.t === "join") send({ t: "welcome", playerId: me.id, token: "tok", view: (last = view()) });
    });
  });
  await page.goto(kind === "host" ? `${B}${process.env.HOST_PAGE ?? "/host"}${query}` : `${B}/#482951.tok`);
  if (kind === "host" && inRoom.has(ctx)) {
    await page.getByTestId("open-room").getByRole("button", { name: vi["room.back"] }).click({ timeout: 20_000 });
    await page.getByTestId("open-room").waitFor({ state: "detached" });
  }
  return { page, sent, push: (v) => (last = v, send(kind === "host" ? { t: "host", view: v } : { t: "view", view: v })) };
}
