#!/usr/bin/env node
/**
 * How often each film, act and rare moment comes: 200 made-up games played by the rules of core (rare moments, scores, paces of the race), then
 * through the choice of the film (host/film/story.ts, host/live/film/pick.ts). 20 and 42 people, 8–30 questions; a class stays in its room for
 * five games, three of four are plain games and every fourth is a race. Pupils differ: some know more, some are quicker.
 *   node tools/3d/cine/often.mjs [games] [seed]
 * Fails when a row of scenes comes twice running in a room, or when something that can happen in these games never does.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "../lib.mjs";

const [GAMES = 200, SEED = 5] = process.argv.slice(2).map(Number), web = join(ROOT, "apps/web");
const { createServer } = await import(pathToFileURL(createRequire(join(web, "package.json")).resolve("vite")).href);
const vite = await createServer({ root: web, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
const get = (p) => vite.ssrLoadModule(p), core = (p) => get(`/@fs/${join(ROOT, "packages/core/src", p).replaceAll("\\", "/")}`);
const [{ storyOf, remember }, { pick }, { natureOf }, { personalityFor }, { classic }, { parseQuiz }, { seededRng }, pace] = await Promise.all([
  get("/src/host/film/story.ts"), get("/src/host/live/film/pick.ts"), get("/src/three/cine/figure.ts"), get("/src/three/avatars.ts"), core("modes/classic/reducer.ts"), core("quiz/schema.ts"), core("teams.ts"), core("modes/race/pace.ts"),
]);
await get("/src/text/host.ts");
const EARLY = 0.25, LANES = 8; // as in core
const rnd = seededRng(SEED), between = (a, b) => a + rnd() * (b - a), count = new Map(), add = (k) => count.set(k, (count.get(k) ?? 0) + 1);

/** one plain game through the real reducer; the boards it showed come back with the view of the end */
function play(pupils, questions) {
  const q = parseQuiz({ harre: 1, title: "T", questions: Array.from({ length: questions }, () => ({ type: "choice", prompt: "?", choices: [{ text: "a", correct: true }, { text: "b" }, { text: "c" }, { text: "d" }] })) });
  let s = classic.init({ code: "1", quiz: q.quiz, settings: { introMs: 0, closedMs: 0 }, now: 0 }), now = 1000;
  const ev = (e) => { s = classic.reduce(s, e, now).state; }, next = (to) => { for (let i = 0; i < 9 && s.phase !== to && s.phase !== "podium"; i++) ev({ e: "host", cmd: { t: "next" } }); };
  for (const p of pupils) ev({ e: "join", name: p.id, newId: p.id, newToken: `t${p.id}` });
  ev({ e: "host", cmd: { t: "start" } });
  const past = [];
  for (let i = 0; i < questions; i++) {
    next("open");
    const qid = s.quiz.questions[s.qi].qid, at = s.openAt, hard = between(-0.35, 0.3) - (rnd() < 0.06 ? 0.6 : 0) + (rnd() < 0.06 ? 0.7 : 0);
    const said = pupils.filter(() => rnd() < 0.97).map((p) => ({ p, ms: Math.round(1000 * Math.min(19, p.pace * between(0.5, 1.8))), right: rnd() < p.knows + hard })).sort((a, b) => a.ms - b.ms);
    for (const { p, ms, right } of said) { now = at + ms; ev({ e: "answer", playerId: p.id, qid, value: right ? "a" : "bcd"[Math.floor(rnd() * 3)], elapsed: ms }); }
    if (s.phase === "open") ev({ e: "host", cmd: { t: "endQuestion" } });
    next("board");
    const v = classic.hostView(s);
    if (s.phase === "board") remember(past, v), v.moment && add(v.moment.rare ? `rare.${v.moment.id}` : "line on the board");
    ev({ e: "host", cmd: { t: "next" } });
  }
  next("podium");
  return [classic.hostView(s), past];
}
/** one race of eight by the paces of core; a low place counts from a quarter of the way on */
function race(pupils) {
  const track = pace.LENGTHS[["short", "mid", "long"][Math.floor(rnd() * 3)]].m, men = pupils.map((p) => ({ id: p.id, name: p.id, k: pace.setOff(0, 60), t: 0, done: null, low: 0, p })), all = men.map(() => []);
  men.forEach((m, i) => {
    for (;;) {
      const wait = 1000 * m.p.pace * between(0.6, 1.5), end = pace.crossing(m.k, track);
      all[i].push(m.k);
      if (end <= m.t + wait) { m.done = end; break; }
      m.t += wait;
      m.k = pace.answered(m.k, m.t, rnd() < m.p.knows, wait, 60, 60);
    }
  });
  const x = (i, t) => pace.runAt(all[i].findLast((k) => k.at <= t) ?? all[i][0], t).x, closesAt = Math.min(...men.map((m) => m.done)) + 15_000;
  for (let t = 1000; t < closesAt; t += 1000) {
    const at = men.map((m, i) => (m.done <= t ? track + 1e6 - m.done : x(i, t))), first = Math.max(...at);
    if (first > EARLY * track) men.forEach((m, i) => (m.low = Math.max(m.low, 1 + at.filter((o) => o > at[i]).length)));
  }
  const runners = men.map((m, i) => ({ ...m, x: Math.min(track, x(i, closesAt)), done: m.done <= closesAt ? m.done : null })).sort((a, b) => (a.done ?? 1e9) - (b.done ?? 1e9) || b.x - a.x).map((m, i) => ({ ...m, place: i + 1 }));
  return [{ code: "1", players: pupils.map((p) => ({ id: p.id, name: p.id, avatar: "", score: 0, connected: true })), runners, openAt: 0, closesAt, track }, []];
}

const nature = (p) => natureOf(personalityFor(p.id));
let last = null, room, pupils, twice = 0;
for (let g = 0; g < GAMES; g++) {
  if (g % 5 === 0) {
    last = null, room = g / 5;
    pupils = Array.from({ length: room % 2 ? 42 : 20 }, (_, i) => ({ id: `r${room}p${i}`, knows: between(0.45, 0.95), pace: between(3.5, 9) }));
  }
  const [v, past] = g % 4 === 3 ? race(pupils.slice(0, LANES)) : play(pupils, 8 + Math.floor(rnd() * 23)), s = storyOf(v, past), row = pick(s, nature, last);
  const say = (r) => [r.win, r.third, r.second, r.by, r.with].join();
  if (last && say(last) === say(row)) twice++;
  last = row;
  add(`happened: ${s.even ? "even" : s.id}`);
  add(row.win === "walk" ? `winner.${row.by}` : row.win === "duo" && s.even ? "duo.even" : row.win);
  if (row.win === "duo") add(`duo win.${row.by}`), add(`duo ${s.even ? "win" : "other"}.${row.with}`), s.even || add(`duo, winner ${row.left ? "right" : "left"}`);
  if (row.third) add(`third.${row.third}`);
  if (row.second) add(`second.${row.second}`);
}
await vite.close();
const WANT = ["happened: classic", "happened: close", "happened: comeback", "happened: runaway", "duo", "winner.proud", "winner.shy", "winner.bouncy", "comeback", "runaway", "third.proud", "third.shy", "second.proud", "second.shy", ...["proud", "shy", "bouncy"].flatMap((k) => [`duo win.${k}`, `duo other.${k}`]), "duo, winner left", "duo, winner right", ...["solo", "streak", "jump", "lastUp", "close", "noneRight", "allRight"].map((k) => `rare.${k}`)];
const never = WANT.filter((k) => !count.get(k));
console.log([...new Set([...WANT, ...[...count.keys()].sort()])].map((k) => `${String(count.get(k) ?? 0).padStart(5)}  ${k}`).join("\n"));
console.log(`${twice ? "FAIL" : "ok  "} the same row of scenes twice running: ${twice}\n${never.length ? "FAIL" : "ok  "} never: ${never.join(", ") || "nothing"}`);
process.exit(twice || never.length ? 1 : 0);
