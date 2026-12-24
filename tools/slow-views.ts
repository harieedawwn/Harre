/** What the class sees in one lesson, as ready-made views for tools/slow.mjs. */
import { HOST, PANELS, people } from "../apps/web/e2e/states.ts";
type V = Record<string, unknown>;
const h = (k: string, x: V = {}) => (): V => ({ ...(HOST[k]!() as V), theme: { color: "sea", ground: "silk" }, ...x });
const live = (kind: string) => `document.querySelector("[data-live=${kind}][data-on]") !== null || !new URLSearchParams(location.search).has("gl")`;
const here = "document.querySelector('[data-primary]') !== null";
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
  { name: "tug", view: h("tugBoard", { board: board.board }), ms: 5000, until: live("tug"), after: true, probe: fresh("tug") },
  { name: "raceLobby", view: () => ({ ...h("race")(), phase: "lobby", board: null }), ms: 2500, until: live("hall"), after: true },
  { name: "race", view: h("race"), ms: 4000, until: live("race"), after: true, probe: fresh("race") },
  { name: "lobby2", view: h("lobby"), ms: 2500, until: live("hall"), after: true },
  { name: "board2", view: h("board", { qi: 10 }), ms: 3000 },
  { name: "film", view: h("podium", { qi: 11 }), ms: 1000, until: `${live("film")} `, after: true },
  { name: "filmRuns", view: h("podium", { qi: 11 }), ms: 3000, until: `document.querySelector('[data-testid=film]') === null` },
  { name: "podium", view: h("podium", { qi: 11 }), ms: 3000, until: live("podium"), after: true },
  { name: "awards", view: h("awards", { qi: 11 }), ms: 1500 },
  { name: "hall", view: () => ({ role: "host", mode: "hall", phase: "lobby", code: "482951", locked: false, players: people(45), connected: 45, watchers: [], hall: { seated: false, hands: [], speakers: [] } }), ms: 2500, until: live("hall"), after: true },
  { name: "picker", view: () => PANELS.pickerLobby!.view() as V, ms: 2500, until: "document.querySelector('[data-ready=true] canvas') !== null || !new URLSearchParams(location.search).has('gl')", after: true },
  { name: "hiding", view: () => PANELS.pickerHiding!.view() as V, ms: 2500 },
];
