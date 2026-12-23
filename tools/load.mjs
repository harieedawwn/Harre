#!/usr/bin/env node
/**
 * Load test: N rooms × M phones over raw WebSockets, played like a class (joins spread out, 1–4 s to answer).
 *   node tools/load.mjs [--rooms 50] [--phones 42] [--questions 3] [--join 10] [--mode classic]
 *   node tools/load.mjs --target https://… --remote     (at most 3 rooms: a live site has daily limits)
 * Start `npm run dev` first for the default local target. Exit code 1 on any error.
 */
import { monitorEventLoopDelay } from "node:perf_hooks";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i < 0 ? d : (process.argv[i + 1] ?? d);
};
const TARGET = arg("target", "http://127.0.0.1:8787").replace(/\/$/, "");
const ROOMS = Number(arg("rooms", 50));
const PHONES = Number(arg("phones", 42));
const QUESTIONS = Number(arg("questions", 3));
const JOIN_MS = Number(arg("join", 10)) * 1000;
const MODE = arg("mode", "classic");
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(TARGET).hostname)) {
  if (!process.argv.includes("--remote")) exit("remote target: add --remote if you really mean it");
  if (ROOMS > 3) exit("remote target: at most 3 rooms");
}
function exit(why) {
  console.error(why);
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ws = (path) => new WebSocket(`${TARGET.replace(/^http/, "ws")}${path}`);
const quiz = {
  harre: 1,
  title: "Thử tải",
  questions: Array.from({ length: QUESTIONS }, (_, i) => ({ type: "choice", prompt: `Câu ${i + 1}`, timeSec: 10, choices: [{ text: "A", correct: true }, { text: "B" }, { text: "C" }, { text: "D" }] })),
};
const errors = new Map();
const fail = (what) => errors.set(what, (errors.get(what) ?? 0) + 1);
const joins = [], acks = [], phones = [], hostFrames = [];
let bigFrame = 0, done = false;

function phone(code, i) {
  const p = { frames: 0, bytes: 0, joinFrames: 0, resolve: null };
  phones.push(p);
  const t0 = performance.now();
  const c = ws(`/ws/${code}?role=play`);
  const answered = new Set(), sent = new Map();
  c.onerror = () => fail("phone socket error");
  c.onclose = () => done || fail("phone socket closed");
  c.onopen = () => c.send(JSON.stringify({ t: "join", name: `Nguyễn Thị Học Sinh ${i}` }));
  c.onmessage = (ev) => {
    const raw = String(ev.data);
    p.frames++;
    p.bytes += Buffer.byteLength(raw);
    const m = JSON.parse(raw);
    if (m.t !== "welcome") bigFrame = Math.max(bigFrame, Buffer.byteLength(raw));
    if (m.t === "welcome") {
      joins.push(performance.now() - t0);
      for (let k = 0; k < 3; k++) setTimeout(() => c.readyState === 1 && c.send(JSON.stringify({ t: "sync", c: Date.now() })), k * 150);
    } else if (m.t === "locked") {
      acks.push(performance.now() - sent.get(m.qid));
      sent.delete(m.qid);
    } else if (m.t === "rejected") fail(`rejected: ${m.reason}`);
    else if (m.t === "error") fail(`error: ${m.code}`);
    const v = m.view;
    if (!v) return;
    if (v.phase === "lobby") p.joinFrames = p.frames;
    if (v.phase === "open" && v.eligible && !v.answered && !answered.has(v.question.qid)) {
      const qid = v.question.qid;
      answered.add(qid);
      c.send(JSON.stringify({ t: "sync", c: Date.now(), rtt: 5 }));
      const think = 800 + 3200 * Math.random() ** 1.5;
      setTimeout(() => {
        sent.set(qid, performance.now());
        c.send(JSON.stringify({ t: "answer", qid, value: "abcd"[Math.floor(Math.random() * 4)], elapsed: Math.round(think - 400) }));
      }, think);
    }
  };
  p.end = () => {
    for (const qid of sent.keys()) fail(`no ack ${qid}`);
    if (answered.size !== QUESTIONS) fail("missed a question");
    c.close();
  };
}

async function room(r) {
  await sleep((r / ROOMS) * 2000); // teachers don't click in the same millisecond
  const res = await fetch(`${TARGET}/api/rooms`, { method: "POST", body: JSON.stringify({ quiz, mode: MODE, settings: { introMs: 1000, closedMs: 500 } }) });
  if (res.status !== 201) return fail(`create room: ${res.status}`);
  const { code, hostKey } = await res.json();
  const h = ws(`/ws/${code}?role=host&key=${hostKey}`);
  const times = [];
  let view = null, step = "", end;
  const over = new Promise((ok) => (end = ok));
  h.onerror = () => fail("host socket error");
  h.onmessage = (ev) => {
    const m = JSON.parse(String(ev.data));
    if (m.t === "more") setTimeout(() => h.send(JSON.stringify({ t: "flush" })), m.ms);
    if (m.t !== "host") return;
    view = m.view;
    if (view.phase === "lobby") times.push(performance.now());
    const key = `${view.phase}:${view.qi}`;
    if (key === step) return;
    step = key;
    if (["reveal", "explain", "board"].includes(view.phase)) setTimeout(() => h.send(JSON.stringify({ t: "next" })), 600);
    if (view.phase === "podium") setTimeout(end, 300);
  };
  await Promise.all(Array.from({ length: PHONES }, async (_, i) => (await sleep(Math.random() * JOIN_MS), phone(code, i))));
  for (let i = 0; i < 100 && view?.players.length !== PHONES; i++) await sleep(100);
  if (view?.players.length !== PHONES) fail("host does not see everyone");
  // most host views inside any one second of the lobby
  hostFrames.push(Math.max(...times.map((t) => times.filter((x) => x >= t && x < t + 1000).length)));
  h.send(JSON.stringify({ t: "start" }));
  await Promise.race([over, sleep(QUESTIONS * 20000).then(() => fail("room did not finish"))]);
  h.close();
}

const loop = monitorEventLoopDelay({ resolution: 10 });
loop.enable();
const cpu = process.cpuUsage(), t0 = performance.now();
await Promise.all(Array.from({ length: ROOMS }, (_, r) => room(r)));
done = true;
for (const p of phones) p.end?.();
const used = process.cpuUsage(cpu), secs = (performance.now() - t0) / 1000;
const pct = (a, q) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))].toFixed(0) : "-");
const line = (n, a, u = "ms") => console.log(`${n.padEnd(22)} p50 ${pct(a, 0.5)}  p95 ${pct(a, 0.95)}  p99 ${pct(a, 0.99)}  max ${pct(a, 1)} ${u}`);
console.log(`${MODE}: ${ROOMS} rooms × ${PHONES} phones × ${QUESTIONS} questions, ${secs.toFixed(0)} s, ${acks.length} answers`);
line("join → welcome", joins);
line("answer → ack", acks);
line("frames per phone", phones.map((p) => p.frames), "");
line("  while joining", phones.map((p) => p.joinFrames), "");
line("bytes per phone", phones.map((p) => p.bytes), "B");
line("host views in 1 s", hostFrames, "");
console.log(`largest frame to a phone, welcome aside: ${bigFrame} B`);
console.log(`this script: event loop p95 ${(loop.percentile(95) / 1e6).toFixed(0)} ms late, CPU ${((100 * (used.user + used.system)) / 1e6 / secs).toFixed(0)} % of one core`);
const n = [...errors.values()].reduce((a, b) => a + b, 0);
console.log(`errors: ${n}${n ? " " + JSON.stringify(Object.fromEntries(errors)) : ""}`);
process.exit(n ? 1 : 0);
