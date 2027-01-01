/** What the class sees in one lesson, as ready-made views for tools/slow.mjs. */
import { HOST, PANELS, people, teaAt } from "../apps/web/e2e/states.ts";
type V = Record<string, unknown>;
const h = (k: string, x: V = {}) => (): V => ({ ...(HOST[k]!() as V), theme: { color: "sea", ground: "silk" }, ...x });
const live = (kind: string) => `document.querySelector("[data-live=${kind}][data-on]") !== null || !new URLSearchParams(location.search).has("gl")`;
const here = "document.querySelector('[data-primary]') !== null";
/** one duel in real time: the views as the server sends them, their times counted from the moment they are sent */
const duel = (k: string, x: V = {}) => (): V => ({ ...(HOST[k]!() as V), theme: { color: "plum", ground: "silk" }, ...x });
/** `openAt` stays the same while a match runs, as in a real one */
let teaFrom = 0;
const tea = (phase: string, sec: number) => (): V => { const v = teaAt(phase, sec) as V & { at: number; openAt: number }; if (phase === "open" && sec > 2) v.at = teaFrom; else teaFrom = v.at; return { ...v, theme: { color: "brick", ground: "silk" } }; };
const board = HOST.board!() as V, open = HOST.open!() as { question: V };
const question = { ...open.question, points: "double", qid: "q2" };
export interface Step { name: string; view: () => V; ms: number; until?: string; /** `ms` counts from `until` on */ after?: boolean; probe?: string }
/** the scene must be shown near its own beginning */
const fresh = (kind: string) => `(() => { const l = window.live; return l && l.kind === "${kind}" ? "scene at " + (l.scene.t ?? 0).toFixed(2) + " s when shown" : ""; })()`;
export const GAMES: Step[] = [
  { name: "lobby", view: h("lobby"), ms: 3500, until: live("hall"), after: true },
  { name: "boost", view: () => h("board", { phase: "boost", board: null, qi: 1, boost: { x: 2, at: Date.now() } })(), ms: 3100 },
  { name: "intro", view: () => h("open", { phase: "intro", qi: 1, question })(), ms: 3000 },
  { name: "open", view: () => h("open", { phase: "open", qi: 1, question, closesAt: Date.now() + 6500 })(), ms: 2200 },
  { name: "closed", view: h("open", { phase: "closed", qi: 1, question }), ms: 700 },
  { name: "reveal", view: () => ({ ...h("reveal")(), qi: 1, question }), ms: 2500 },
  { name: "board", view: h("board", { qi: 1 }), ms: 3500 },
  { name: "rareClass", view: h("rare_allRight", { qi: 2 }), ms: 2600, until: live("moment"), after: true, probe: fresh("moment") },
  { name: "between", view: h("board", { qi: 2 }), ms: 700 },
  { name: "rareSolo", view: h("rare_solo", { qi: 3 }), ms: 2600, until: live("moment"), after: true, probe: fresh("moment") },
  { name: "tugLobby", view: h("tugLobby"), ms: 2500, until: here },
  { name: "tug", view: h("tugMatch"), ms: 5000, until: live("tug"), after: true, probe: fresh("tug") },
  { name: "raceLobby", view: h("raceLobby"), ms: 2500, until: live("hall"), after: true },
  { name: "race", view: h("race"), ms: 9000, until: live("race"), after: true, probe: fresh("race") },
  { name: "cupLobby", view: duel("cupLobby"), ms: 2500, until: live("hall"), after: true },
  { name: "duelBracket", view: duel("cupBracket"), ms: 2500, until: live("duel"), after: true },
  { name: "duelEnter", view: duel("cupEnter"), ms: 3200 },
  { name: "duelAsk", view: () => { const v = duel("cupRead")() as V & { ask: Record<string, number> }, at = Date.now(); return { ...v, at, ask: { at, ansAt: at + 1500, standAt: at + 1900, ringAt: at + 2400, closesAt: at + 7400 } }; }, ms: 4600 },
  { name: "duelResult", view: duel("cupResult"), ms: 1400 },
  { name: "duelAsk2", view: () => { const v = duel("cupRead")() as V & { ask: Record<string, number>; question: V }, at = Date.now(); return { ...v, at, question: { ...v.question, qid: "d6" }, ask: { at, ansAt: at + 1500, standAt: at + 1900, ringAt: at + 2400, closesAt: at + 7400 } }; }, ms: 3000 },
  { name: "duelAdvance", view: duel("cupAdvance"), ms: 3800 },
  { name: "duelNext", view: duel("cupBracket", { cur: 2 }), ms: 3000 },
  { name: "duelEnter2", view: duel("cupEnter", { cur: 2 }), ms: 3200 },
  { name: "duelEnd", view: duel("cupEnd"), ms: 3000 },
  // the tea shops: the tree, both teams walk in, two minutes of selling in short, the gong, the counts
  { name: "tea", view: () => ({ ...tea("setup", 0)(), rounds: [], pair: null }), ms: 2000 },
  { name: "teaTree", view: tea("tree", 0), ms: 2500, until: live("tea"), after: true },
  { name: "teaEnter", view: tea("enter", 0), ms: 7800 },
  ...[2, 7, 14, 21, 28, 60, 100].map((sec): Step => ({ name: `teaOpen${sec}`, view: tea("open", sec), ms: sec < 28 ? 2500 : 4000 })),
  { name: "teaClosing", view: tea("closing", 122), ms: 4500 },
  { name: "teaCount", view: tea("count", 122), ms: 4500 },
  { name: "lobby2", view: h("lobby"), ms: 2500, until: live("hall"), after: true },
  { name: "board2", view: h("board", { qi: 10 }), ms: 3000 },
  { name: "film", view: h("podium", { qi: 11 }), ms: 1000, until: live("cine"), after: true },
  { name: "filmRuns", view: h("podium", { qi: 11 }), ms: 3000, until: `document.querySelector('[data-testid=film]') === null` },
  { name: "prints", view: h("podium", { qi: 11 }), ms: 3000, until: "document.querySelector('[data-testid=prints]') !== null" },
  { name: "awards", view: h("awards", { qi: 11 }), ms: 1500 },
  { name: "hall", view: () => ({ role: "host", mode: "hall", phase: "lobby", code: "482951", locked: false, players: people(45), connected: 45, watchers: [], hall: { seated: false, hands: [], speakers: [] } }), ms: 2500, until: live("hall"), after: true },
  { name: "picker", view: () => PANELS.pickerLobby!.view() as V, ms: 2500, until: "document.querySelector('[data-ready=true] canvas') !== null || !new URLSearchParams(location.search).has('gl')", after: true },
  { name: "hiding", view: () => PANELS.pickerHiding!.view() as V, ms: 2500 },
];
