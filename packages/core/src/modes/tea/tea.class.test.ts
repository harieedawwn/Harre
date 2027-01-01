/** A whole tournament with 42 pupils: does everybody of the class get a drink? */
import { expect, it } from "vitest";
import type { ServerMsg, TeaPlayerView } from "../../protocol.js";
import { parseQuiz } from "../../quiz/schema.js";
import { seededRng } from "../../teams.js";
import { modes } from "../index.js";
import type { RoomEvent } from "../types.js";
import type { TeaState } from "./reducer.js";
import { TEA_BAR, TEA_LAST_MS, TEA_LEN_MS } from "./rules.js";

const tea = modes.tea!;
const PUPILS = 42, TEAMS = 8;
/** seven matches; nobody works by hand, so helpers run both shops: fewer cups than a real team sells. `slow` have 0.4 to 1.2 s each way */
function tournament(seed: number, slow: readonly number[]) {
  const made = parseQuiz({ harre: 1, title: "T", questions: Array.from({ length: 12 }, () => ({ type: "choice", prompt: "?", choices: [{ text: "phải", correct: true }, { text: "trái" }, { text: "giữa" }] })) });
  if (!made.ok) throw new Error("quiz");
  const rnd = seededRng(seed), span = (a: number, b: number) => a + rnd() * (b - a);
  let s = tea.init({ code: "123456", quiz: made.quiz, now: 0 }) as TeaState, now = 1_000_000, alarm = Infinity, steps = 0;
  const todo: { at: number; go: () => void }[] = [], soon = (ms: number, go: () => void) => void todo.push({ at: now + ms, go });
  const line = (id: string) => (slow.includes(Number(id.slice(1))) ? span(400, 1200) : span(30, 120));
  const phone = new Map<string, TeaPlayerView>(), busy = new Map<string, number>(), filled = new Map<string, number>(), refused = new Map<string, number>();
  const send = (e: RoomEvent) => {
    const r = tea.reduce(s, e, now), from = "playerId" in e ? e.playerId : "newId" in e ? e.newId : "";
    s = r.state as TeaState;
    alarm = r.alarmAt ?? Infinity;
    steps++;
    const hear = (id: string, msg?: ServerMsg) => { const v = msg ? null : (tea.playerView(s, id) as TeaPlayerView); soon(line(id), () => take(id, v ?? msg!)); };
    for (const o of r.out) {
      if (o.to === "views") for (const p of s.players) hear(p.id);
      else if (o.to === "self") hear(from, o.msg as ServerMsg);
      else if (typeof o.to === "object" && "player" in o.to) hear(o.to.player, (o as { msg: ServerMsg }).msg);
    }
    return r;
  };
  const take = (id: string, m: TeaPlayerView | ServerMsg) => {
    let v = phone.get(id);
    if ("role" in m) phone.set(id, (v = structuredClone(m)));
    else if (m.t === "view" || m.t === "welcome") phone.set(id, (v = structuredClone(m.view) as TeaPlayerView));
    else if (v?.guest && m.t === "judged") (v.run.ask = m.next as never), (v.guest.bar = m.bar ?? v.guest.bar);
    else if (v?.guest && m.t === "free") (v.guest.free = m.free), (v.guest.turn = !!m.turn);
    else if (m.t === "rejected" && m.qid === "order") refused.set(id, (refused.get(id) ?? 0) + 1);
    busy.delete(id);
    act(id);
  };
  /** one thing at a time, looked at again when the phone hears something */
  const act = (id: string) => {
    const v = phone.get(id), g = v?.guest;
    if (!v || v.phase !== "open" || !g || g.order || busy.has(id)) return;
    const n = Math.random(), later = (ms: number, go: () => void) => { busy.set(id, n); soon(ms, () => { if (busy.get(id) !== n) return; busy.delete(id); go(); }); };
    if (g.bar < TEA_BAR) return later(span(2500, 6000), () => { const a = v.run.ask, say = rnd() < 0.8 ? "phải" : "trái"; if (a) soon(line(id), () => send({ e: "answer", playerId: id, qid: String(a.n), value: a.choices.find((c) => c.text === say)!.id, elapsed: 2000 })); });
    if (!filled.has(id)) filled.set(id, now);
    const shops = ([0, 1] as const).filter((i) => g.free[i] > 0);
    if (shops.length) later(span(700, 2500), () => { const shop = shops[Math.floor(rnd() * shops.length)]!; soon(line(id), () => send({ e: "teaOrder", playerId: id, shop, drink: { tea: Math.floor(rnd() * 4), top: Math.floor(rnd() * 4), cov: Math.floor(rnd() * 3) } })); });
  };
  for (let i = 1; i <= PUPILS; i++) send({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` } as RoomEvent);
  send({ e: "host", cmd: { t: "teaTeams", teams: Array.from({ length: TEAMS }, (_, k) => [1, 2, 3].map((i) => `p${k * 3 + i}`)) } });
  send({ e: "host", cmd: { t: "start" } });
  let lastOpen = 0;
  for (let guard = 0; s.phase !== "podium" && guard < 60_000; guard++) {
    if (["setup", "tree", "count"].includes(s.phase)) { send({ e: "host", cmd: { t: "next" } }); continue; }
    if (s.phase === "open") lastOpen = s.match!.openAt;
    todo.sort((a, b) => a.at - b.at);
    if (todo[0] && todo[0].at <= alarm) { const x = todo.shift()!; now = Math.max(now, x.at); x.go(); } else { now = Math.max(now + 1, alarm); send({ e: "tick" }); }
  }
  expect([s.phase, s.cur]).toEqual(["podium", 6]);
  const dry = s.players.filter((p) => !s.drink[p.id]).map((p) => ({ id: p.id, before: Math.round((lastOpen + TEA_LEN_MS - TEA_LAST_MS - (filled.get(p.id) ?? Infinity)) / 1000) }));
  return { steps, dry, drinks: s.players.map((p) => s.drink[p.id]?.n ?? 0), refused };
}
it("42 pupils, 7 matches, two on bad lines: nobody who filled the bar in time stays without a drink", () => {
  for (const seed of [1, 2, 3]) {
    const r = tournament(seed, [30, 41]);
    if (process.env.TEA_LOG) console.log(JSON.stringify({ steps: r.steps, dry: r.dry, drinks: r.drinks.join(" "), slow: [r.drinks[29], r.drinks[40]] }));
    expect(r.dry).toEqual([]);
  }
}, 60_000);
