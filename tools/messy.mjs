#!/usr/bin/env node
/**
 * A messy class: 42 phones run the app's real socket client (apps/web/src/net/socket.ts); 13 of them sit on slow 4G that
 * dies every few seconds, half of the time without a close. Two share a name, one is all emoji, one has 20 characters.
 * It starts in the hall and goes on to a team battle of 25 against 13 while four watch. The host's laptop sleeps for 60 s in the middle of a question. Scores are worked out here from the acks.
 *   npm run dev   then   node --experimental-transform-types tools/messy.mjs     (about 2 minutes)
 */
const HOST = "127.0.0.1:8787", N = 42, SLOW = 13, SLEEP = 60_000, QUESTIONS = 6, SEC = 10; // one of the times a quiz may have: others are rounded
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const Real = globalThis.WebSocket;
const docs = new EventTarget();
docs.visibilityState = "visible";
Object.assign(globalThis, { document: docs, window: globalThis, location: { protocol: "http:", host: HOST }, addEventListener: () => {}, removeEventListener: () => {} });
globalThis.fetch = ((f) => (u, o) => f(String(u).startsWith("/") ? `http://${HOST}${u}` : u, o))(fetch);

let radio = null; // the line the next socket is opened on
let drops = 0, silent = 0;
class Line {
  constructor(url) {
    this.r = radio;
    this.readyState = 0;
    this.dead = false;
    this.r.sockets.add(this);
    if (this.r.off) { setTimeout(() => this.die(), 300); return; }
    this.lag(() => {
      if (this.dead || this.r.off) return this.die();
      const ws = (this.ws = new Real(url));
      ws.onopen = () => this.lag(() => { if (!this.dead) { this.readyState = 1; this.onopen?.({}); } });
      ws.onmessage = (e) => this.lag(() => !this.dead && !this.r.off && this.onmessage?.(e));
      ws.onclose = (e) => this.die(e.code);
    });
  }
  /** in order, like TCP */
  lag(f) { const at = Math.max(this.at ?? 0, Date.now() + this.r.lag()); this.at = at; setTimeout(f, at - Date.now()); }
  send(m) { this.lag(() => !this.dead && !this.r.off && this.ws?.readyState === 1 && this.ws.send(m)); }
  die(code = 1006) { if (this.readyState === 3) return; this.readyState = 3; this.dead = true; this.r.sockets.delete(this); this.ws?.close(); this.onclose?.({ code }); }
  close() { if (this.dead) return; this.dead = true; this.ws?.close(); setTimeout(() => this.die(), 20_000); this.readyState = 2; }
}
globalThis.WebSocket = Line;
const { Conn } = await import("../apps/web/src/net/socket.ts");
const connect = (r, o) => new Conn({ ...o, get url() { radio = r; return o.url; } });

/** three of the good phones and one of the bad ones only watch */
const SETTINGS = { introMs: 1500, closedMs: 500 }, WATCH = new Set([5, 6, 7, N - 1]);
const quiz = { harre: 1, title: "Lớp lộn xộn", questions: Array.from({ length: QUESTIONS }, (_, i) => ({ type: "choice", prompt: `${i}`, timeSec: SEC, points: ["standard", "double", "triple", "quadruple"][i % 4], choices: [{ text: "a", correct: true }, { text: "b" }] })) };
const room = await (await fetch(`http://${HOST}/api/rooms`, { method: "POST", body: JSON.stringify({ quiz, mode: "hall", settings: SETTINGS }) })).json();
const problems = [];
const NAMES = ["Minh Anh", "Minh Anh", "🦊🐼🎉👩‍🚀🇻🇳😀😀😀😀😀😀😀", "Nguyễn Hoàng Phương T"];

const hostLine = { sockets: new Set(), off: false, lag: () => 5 };
const host = { view: null };
host.conn = connect(hostLine, { url: () => `/ws/${room.code}?role=host&key=${room.hostKey}`, onOpen: () => {}, onMsg: (m) => m.t === "host" && (host.view = m.view) });

const phones = Array.from({ length: N }, (_, i) => {
  const slow = i >= N - SLOW;
  const p = { i, slow, name: NAMES[i] ?? `Học Sinh ${i}`, token: "", view: null, acks: {}, rejected: {}, answered: new Set(), away: 0 };
  p.line = { sockets: new Set(), off: false, lag: slow ? () => 150 + rnd() * 450 : () => 5 + rnd() * 30 };
  p.conn = connect(p.line, {
    url: () => `/ws/${room.code}?role=play`,
    onOpen: () => p.conn ? p.join() : queueMicrotask(() => p.join()),
    onMsg: (m) => {
      if (m.t === "welcome") { p.token = m.token; p.id = m.playerId; }
      if (m.t === "locked") p.acks[m.qid] = m.elapsed;
      if (m.t === "rejected" && m.reason !== "dup") p.rejected[m.qid] = m.reason;
      if (m.t === "error" || m.t === "kicked") problems.push(`${p.name}: ${m.code ?? "kicked"}`);
      if (!m.view) return;
      const v = (p.view = m.view);
      if (m.t === "view" && v.phase === "open") p.conn.sync();
      const qid = v.question?.qid;
      if (v.phase !== "open" || !v.eligible || v.answered || p.answered.has(qid)) return;
      const wait = Math.max(0, v.openAt - p.conn.now()), think = 500 + rnd() * 3500;
      setTimeout(() => {
        if (p.view.phase !== "open" || p.view.question?.qid !== qid || p.answered.has(qid)) return;
        p.answered.add(qid);
        p.conn.send({ t: "answer", qid, value: p.right(qid) ? "a" : "b", elapsed: Math.round(think) });
      }, wait + think);
    },
  });
  p.right = (qid) => (i * 3 + Number(qid.slice(1))) % 5 < 3;
  p.join = () => p.conn.send({ t: "join", name: p.name, token: p.token || undefined });
  return p;
});
/** coverage goes away for 1–4 s, now and then without telling anybody */
let over = false;
for (const p of phones.filter((x) => x.slow))
  void (async () => {
    while (!over) {
      await sleep(5000 + rnd() * 8000);
      if (!p.token) continue; // a tab that has not joined yet has nothing to come back to
      drops++;
      p.line.off = true;
      const quiet = rnd() < 0.5;
      const ss = [...p.line.sockets];
      if (quiet) { silent++; ss.forEach((s) => (s.lost = true)); } else ss.forEach((s) => s.die());
      await sleep(1000 + rnd() * 3000);
      p.line.off = false;
      // what TCP would have carried over a short gap is lost here: the line stays dead for the old sockets
      if (quiet) ss.forEach((s) => { s.dead = true; });
    }
  })();
const until = async (f, what, ms = 40_000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (host.view && f(host.view)) return; problems.push(`stuck: ${what} (${host.view?.phase} ${host.view?.qi})`); finish(); };
const finish = () => { for (const x of new Set(problems)) console.log(`✖ ${x}`); console.log(`${problems.length} problems`); process.exit(problems.length ? 1 : 0); };

await until((v) => v.players.length === N, "42 people in the lobby");
const names = host.view.players.map((p) => p.name);
if (new Set(names).size !== N) problems.push("two people with the same name on the projector");
if (names.some((n) => !n || [...n].length > 20)) problems.push(`name too long or empty: ${names}`);
console.log(names.slice(0, 4).join(" | "));
// everybody sits in the hall, then all but four go into a team battle of 25 against 13
host.conn.send({ t: "hallSit", on: true });
await until((v) => v.hall?.seated, "the class seated");
const inGame = phones.filter((p) => !WATCH.has(p.i));
const ids = host.view.players.map((p) => p.id);
await sleep(3000); // the slow ones have their token by now
for (const p of phones) p.id ??= ids.find((id) => !phones.some((q) => q.id === id));
host.conn.send({ t: "switch", mode: "team", settings: { ...SETTINGS, count: 2 }, roster: inGame.map((p) => p.id), teams: inGame.map((_, i) => (i < 25 ? 0 : 1)) });
await until((v) => v.mode === "team" && v.phase === "lobby", "the game after the hall");
if (host.view.teams.map((t) => t.members.length).join() !== "25,13" || host.view.watchers.length !== WATCH.size) problems.push(`teams ${host.view.teams.map((t) => t.members.length)}, ${host.view.watchers.length} watch`);
host.conn.send({ t: "start" });
const t0 = Date.now();
for (let qi = 0; qi < QUESTIONS; qi++) {
  await until((v) => v.qi === qi && v.phase === "open", `question ${qi + 1}`);
  if (qi === 3) {
    await sleep(1000);
    hostLine.off = true; // asleep: nothing arrives, nothing is sent, the socket looks open
    [...hostLine.sockets].forEach((s) => (s.dead = true));
    host.view = null;
    await sleep(SLEEP);
    hostLine.off = false;
    const w = Date.now();
    docs.dispatchEvent(new Event("visibilitychange"));
    await until((v) => v.phase === "reveal" && v.qi === qi, "the host after its sleep", 15_000);
    console.log(`host back ${((Date.now() - w) / 1000).toFixed(1)} s after waking up`);
  }
  await until((v) => v.phase === "reveal", "reveal");
  host.conn.send({ t: "next" });
  await until((v) => v.phase === "board", "board");
  await sleep(700);
  host.conn.send({ t: "next" });
}
await until((v) => v.phase === "podium", "podium");
host.conn.send({ t: "told" });
over = true;
await sleep(30_000); // the last lost phones come back
let missed = 0, lost = 0;
for (const p of phones.filter((x) => WATCH.has(x.i))) {
  if (p.answered.size || p.view?.eligible || p.view?.you || p.view?.phase !== "podium" || host.view.players.some((x) => x.id === p.id)) problems.push(`${p.name} only watches, but: ${JSON.stringify(p.view)?.slice(0, 160)}`);
}
for (const p of inGame) {
  let total = 0, streak = 0;
  for (let i = 0; i < QUESTIONS; i++) {
    const qid = `q${i + 1}`, e = p.acks[qid], ok = e !== undefined && p.right(qid);
    if (p.answered.has(qid) && e === undefined && !p.rejected[qid]) lost++; // the line was dead until the question had closed: the phone says "too late"
    if (e === undefined) missed++;
    streak = ok ? streak + 1 : 0;
    total += (ok ? Math.round(1000 * (1 - e / (SEC * 1000) / 2)) * ((i % 4) + 1) : 0) + (streak >= 3 ? Math.min(500, (streak - 2) * 100) : 0);
  }
  const h = host.view.players.find((x) => x.id === p.id);
  // an ack that got lost on the way: the answer counts, this script just does not know for how much
  const unsure = [...p.answered].some((qid) => p.acks[qid] === undefined && !p.rejected[qid]);
  if (unsure && h && h.score >= total && p.view?.phase === "podium" && p.view.you?.total === h.score) continue;
  if (h?.score !== total) problems.push(`${p.name}${p.slow ? " (4G)" : ""}: ${h?.score} on the projector, ${total} by the acks`);
  if (p.view?.phase !== "podium" || p.view.you?.total !== total) problems.push(`${p.name}: phone shows ${p.view?.phase} ${p.view?.you?.total}, expected ${total}`);
}
console.log(`${QUESTIONS} questions, ${drops} drops (${silent} silent), ${missed} of ${inGame.length * QUESTIONS} answers missed (${lost} tapped on a dead line until time was up), ${((Date.now() - t0) / 1000).toFixed(0)} s`);
finish();
