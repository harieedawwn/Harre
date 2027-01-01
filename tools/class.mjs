#!/usr/bin/env node
/**
 * A whole class in every mode, checked against scores worked out here from docs/spec (nothing is imported from core).
 *   npm run dev   then   node tools/class.mjs [mode …]
 * 42 bots per room: answers on every question type and ×2 ×3 ×4, a lost and a dead connection, a late joiner, a kick,
 * a locked door, a host page that reloads at every question; then `switch` between every pair of modes.
 * `roster`, `uneven`, `watch`: part of the class comes from the hall into a game, in teams of different size; the others watch.
 * `tug [seconds]`: 42 phones answering question after question, one answer every 3 s; the rope worked out here, a lost line, a
 * latecomer, a pause, a host page that reloads, and what three minutes cost (`tug 180` plays them all, without it 45 s).
 * `tea [seconds]`: two shops of three, 36 pupils who answer, order and wait; cups sold counted here, a pause, lost lines, somebody's station
 * taken over by a helper, who hears of what, and what one match costs (`tea 122` plays it to the gong, without it 45 s).
 * `hall [seconds]`: 42 phones tapping wildly in the hall, and what ten minutes of that cost.
 * Every frame is read for answers, names behind shadows and authors that must not be on the wire yet. Exit code 1 on any problem.
 */
import { EMOTES, Pace } from "../packages/core/src/modes/hall/pace.ts";
import { teaStep } from "../apps/web/src/host/lab/tea.ts";
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:8787", N = 42;
const QUIZZES = ["classic", "team"], OWN = ["tug", "cup"], TOOLS = ["picker", "poll", "wall", "split"], PLACES = ["hall"];
const only = process.argv.slice(2).filter((a) => !/^\d+$/.test(a)), SECS = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number)[0], HALL_S = SECS ?? 20;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const bad = (who, what) => problems.push(`${who}: ${what}`);
const eq = (who, what, got, want) => JSON.stringify(got) === JSON.stringify(want) || bad(who, `${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);

const T = 10;
const choice = (points, x = {}) => ({ type: "choice", prompt: "BẢNG", timeSec: T, points, choices: [{ text: "BẢNG đúng", correct: true }, { text: "BẢNG 2" }, { text: "BẢNG 3" }], ...x });
const QUIZ = {
  harre: 1, title: "Lớp thử",
  questions: [
    choice("standard", { explain: "BÍMẬT" }), choice("double"),
    { type: "multi", prompt: "BẢNG", timeSec: T, points: "triple", choices: [{ text: "x", correct: true }, { text: "y", correct: true }, { text: "z" }] },
    { type: "text", prompt: "BẢNG", timeSec: T, points: "quadruple", accept: ["BÍMẬT"] },
    { type: "info", prompt: "BẢNG", body: "nghỉ" },
    choice("standard"), choice("standard"), choice("double"), choice("standard"), choice("none"), choice("standard"),
  ],
};
const MULT = { standard: 1, double: 2, triple: 3, quadruple: 4, none: 0 };
const isScored = (q) => q.type !== "info" && q.points !== "none";
const SCORED = QUIZ.questions.filter(isScored).length;
const right = (q) => (q.type === "multi" ? ["a", "b"] : q.type === "text" ? "bímật" : "a");
const wrong = (q) => (q.type === "multi" ? ["a"] : q.type === "text" ? "constructor" : "b");

class Phone {
  constructor(code, i) {
    Object.assign(this, { code, i, name: `Học Sinh ${i + 1}`, token: "", view: null, frames: 0, acks: {}, you: {}, sent: {}, streak: 0, total: 0, pts: {}, elapsed: {}, max: 0, err: null });
  }
  open(token = this.token) {
    return new Promise((ok) => {
      const ws = (this.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${this.code}?role=play`));
      ws.onopen = () => this.send({ t: "join", name: this.name, ...(token ? { token } : {}), ...(this.last ? { last: this.last } : {}) });
      ws.onclose = () => ok(null);
      ws.onmessage = (e) => {
        const raw = String(e.data), m = JSON.parse(raw);
        this.frames++;
        if (m.t !== "welcome") this.max = Math.max(this.max, Buffer.byteLength(raw));
        if (/BẢNG|BÍMẬT|"accept"|"regions"|"distribution"/.test(raw)) bad(this.name, `phone got projector text or answers: ${raw.slice(0, 160)}`);
        if (m.view && !["board", "podium", "awards", "ended"].includes(m.view.phase) && /"correct"|"picks"/.test(raw)) bad(this.name, `right or wrong told in ${m.view.phase}`);
        if (m.t === "you" && !this.told) bad(this.name, "own result before the reveal");
        if (m.t === "welcome") Object.assign(this, { token: m.token, id: m.playerId });
        if (m.t === "locked") { this.acks[m.qid] = m.elapsed; this.last = { ...this.sent[m.qid], qid: m.qid, elapsed: m.elapsed, sig: m.sig }; }
        if (m.t === "rejected" && !this.watches) bad(this.name, `rejected ${m.qid} ${m.reason}`);
        if (m.t === "you" && m.qid) this.you[m.qid] = m;
        if (m.t === "error" || m.t === "kicked") { this.err = m.code ?? "kicked"; ok(null); }
        if (m.view) this.view = m.view;
        if (m.t === "welcome") ok(m);
      };
    });
  }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  answer(q, qid, value, elapsed) { this.sent[qid] = { value }; this.send({ t: "answer", qid, value, elapsed }); }
}
class Host {
  constructor(room) { this.room = room; this.seen = new Set(); }
  open() {
    this.ws?.close();
    this.view = null;
    const ws = (this.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${this.room.code}?role=host&key=${this.room.hostKey}`));
    ws.onmessage = (e) => {
      if (ws !== this.ws) return;
      const raw = String(e.data), m = JSON.parse(raw);
      if (m.t === "more" && !this.plain) setTimeout(() => this.send({ t: "flush" }), m.ms);
      if (m.t !== "host") return;
      const v = m.view;
      if (["lobby", "boost", "intro", "open", "closed"].includes(v.phase) && (v.reveal || v.explain || /"correct"|"accept"|BÍMẬT|"myGuess"/.test(raw))) bad("host", `answer on the wire in ${v.phase}`);
      if (["open", "closed"].includes(v.phase) && this.scores && v.players.some((p) => p.score !== undefined && this.scores[p.id] !== undefined && p.score !== this.scores[p.id])) bad("host", `scores move in ${v.phase}`);
      if (["open", "closed"].includes(v.phase) && this.teams && v.teams && JSON.stringify(v.teams.map((t) => t.score)) !== this.teams) bad("host", `team scores move in ${v.phase}`);
      this.view = v;
    };
    return this.until(() => true, "first view");
  }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  async until(f, what, ms = 20000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) if (this.view && f(this.view)) return this.view;
    bad(`host ${this.view?.mode ?? "classic"}`, `stuck waiting for ${what} in ${this.view?.phase} q${this.view?.qi}`);
    throw new Error("stuck");
  }
}
async function room(mode, settings) {
  const r = await fetch(`${BASE}/api/rooms`, { method: "POST", body: JSON.stringify({ quiz: QUIZ, mode, settings }) });
  if (r.status !== 201) throw new Error(`room ${r.status}`);
  const host = new Host(await r.json());
  await host.open();
  return host;
}
async function fill(host, n = N) {
  const ps = Array.from({ length: n }, (_, i) => new Phone(host.room.code, i));
  await Promise.all(ps.map(async (p, i) => { await sleep(i * 8); await p.open(); }));
  await host.until((v) => v.players.length === n, "everyone in the lobby");
  return ps;
}

/** `sizes` = these many of the 42 come from the hall into the game, in teams of these sizes; the others watch */
async function quizMode(mode, sizes) {
  const settings = { introMs: 300, closedMs: 200 };
  const host = await room(sizes ? "hall" : mode, settings);
  const ps = await fill(host);
  let watchers = [];
  if (sizes) {
    host.send({ t: "hallSit", on: true });
    await host.until((v) => v.hall?.seated, "the class seated");
    ps[2].send({ t: "hand", up: true });
    await host.until((v) => v.hall.hands.includes(ps[2].id), "a raised hand");
    watchers = ps.splice(sizes.reduce((a, b) => a + b, 0));
    for (const w of watchers) w.watches = true; // one of them tries to answer: refused
    const teams = sizes.flatMap((n, i) => Array(n).fill(i));
    host.send({ t: "switch", mode, settings: { ...settings, ...(mode === "team" ? { count: sizes.length } : {}) }, roster: ps.map((p) => p.id), ...(mode === "team" ? { teams } : {}) });
    await host.until((v) => (v.mode ?? "classic") === mode && v.phase === "lobby", "the game after the hall");
    eq(mode, "people in the game", host.view.players.map((p) => p.id).sort(), ps.map((p) => p.id).sort());
    eq(mode, "people who watch", host.view.watchers.length, watchers.length);
    if (host.view.teams) eq(mode, "team sizes", host.view.teams.map((t) => t.members.length), sizes);
  }
  /** a watcher is never asked, counted or ranked, and hears no answer */
  const watch = (me) => {
    if (!sizes) return;
    eq(me, "phones counted", host.view.connected, ps.filter((p) => p !== kicked).length);
    for (const w of watchers) if (w.view.eligible || w.view.question || w.view.you || Object.keys(w.you).length || host.view.players.some((p) => p.id === w.id)) bad(me, `${w.name} only watches, but takes part`);
    if (host.view.phase === "open") watchers[0].send({ t: "answer", qid: host.view.question.qid, value: "a", elapsed: 5 });
  };
  const teamOf = () => Object.fromEntries((host.view.teams ?? []).flatMap((t) => t.members.map((m) => [m.id, t.index])));
  let late = null, kicked = null;
  const team = [0, 0, 0, 0, 0, 0];
  host.send({ t: "start" });
  for (let qi = 0; qi < QUIZ.questions.length; qi++) {
    const q = QUIZ.questions[qi], qid = `q${qi + 1}`, x = MULT[q.points ?? "standard"], me = `${mode} ${qid}`;
    await host.until((v) => v.qi === qi && ["boost", "intro", "open"].includes(v.phase), `question ${qi + 1}`);
    if (x > 1) { if (host.view.phase !== "boost" || host.view.boost.x !== x) bad(me, `no ×${x} card`); host.send({ t: "next" }); }
    else if (host.view.phase === "boost") bad(me, "a card on a plain question");
    if (q.type === "info") { host.send({ t: "next" }); continue; }
    await host.until((v) => v.phase === "open", "open");
    const t = teamOf();
    const playing = ps.filter((p) => p !== kicked && p !== late?.p || (p === late?.p && qi > late.qi));
    if (qi === 2) { late = { p: new Phone(host.room.code, 99), qi }; late.p.name = "Đến muộn"; (sizes ? watchers : ps).push(late.p); await late.p.open(); if (late.p.view.eligible) bad(me, "late joiner may answer the running question"); }
    for (const p of [...ps, ...watchers]) p.told = false;
    watch(me);
    host.scores = Object.fromEntries(host.view.players.map((p) => [p.id, p.score]));
    host.teams = host.view.teams && JSON.stringify(host.view.teams.map((t) => t.score));
    await sleep(Math.max(0, host.view.openAt - Date.now()));
    const plan = new Map(playing.map((p) => [p, { ok: (p.i * 7 + qi * 5) % 10 < 6 || p.i === 3, skip: (p.i + qi) % 13 === 12 && p.i !== 3 }]));
    const jobs = playing.map(async (p) => {
      const d = 60 + ((p.i * 53 + qi * 29) % 900), { ok, skip } = plan.get(p);
      if (p.i === 5 && qi === 1) { p.ws.close(); await sleep(150); await p.open(); }              // lost before answering
      await sleep(d);
      if (skip) return;
      p.answer(q, qid, ok ? right(q) : wrong(q), d);
      if (p.i === 6 && qi === 1) { await sleep(250); p.ws.close(); await sleep(100); await p.open(); if (!p.view.answered && p.view.phase === "open") bad(me, "answer forgotten after a reconnect"); }
      p.send({ t: "guess", qid, band: p.i % 5 });
    });
    if (qi % 3 === 0) { await sleep(300); await host.open(); }                                       // the teacher reloads
    await Promise.all(jobs);
    await sleep(120);
    if (host.view.phase === "open") host.send({ t: "endQuestion" });
    await host.until((v) => v.phase === "reveal", "reveal");
    for (const p of [...ps, ...watchers]) p.told = true;
    watch(me);
    host.scores = host.teams = null;
    eq(me, "right answers", host.view.reveal.correctCount, [...plan.values()].filter((a) => a.ok && !a.skip).length);
    // what everyone should have now
    for (const [p, { ok, skip }] of plan) {
      const e = skip ? null : p.acks[qid];
      if (!skip && e === undefined) { bad(me, `${p.name} got no ack`); continue; }
      if (!isScored(q)) continue;
      const good = ok && !skip, plain = good ? Math.round(1000 * (1 - e / (T * 1000) / 2)) * x : 0;
      p.streak = good ? p.streak + 1 : 0;
      p.pts[qid] = plain + (p.streak >= 3 ? Math.min(500, (p.streak - 2) * 100) : 0);
      p.total += p.pts[qid];
      p.time = (p.time ?? 0) + (e ?? T * 1000);
    }
    if (isScored(q) && mode === "team") {
      const avg = [...new Set(Object.values(t))].sort().map((k) => { const m = playing.filter((p) => t[p.id] === k); return Math.round(m.reduce((a, p) => a + p.pts[qid], 0) / m.length); });
      avg.forEach((a, k) => (team[k] += a));
    }
    host.send({ t: "next" });
    await host.until((v) => v.phase === (q.explain ? "explain" : "board"), "board");
    if (q.explain) { host.send({ t: "next" }); await host.until((v) => v.phase === "board", "board"); }
    await sleep(60);
    for (const p of playing) {
      const h = host.view.players.find((y) => y.id === p.id);
      if (isScored(q)) { eq(me, `${p.name} points`, p.you[qid]?.points, p.pts[qid]); eq(me, `${p.name} total on the phone`, p.you[qid]?.total, p.total); }
      eq(me, `${p.name} score on the projector`, h?.score, p.total);
    }
    if (mode === "team") eq(me, "team scores", host.view.teams.map((y) => y.score), team.slice(0, host.view.teams.length));
    if (mode === "classic" && !host.view.board.hidden) { const top = [...playing].sort((a, b) => b.total - a.total)[0]; eq(me, "leader", host.view.board.top[0].score, top.total); }
    if (qi === 3) {
      kicked = ps[7];
      host.send({ t: "kick", playerId: kicked.id });
      await host.until((v) => !v.players.some((p) => p.id === kicked.id), "the kick");
      if (!kicked.err) await sleep(100);
      eq(me, "kicked phone", kicked.err, "kicked");
      kicked.err = null; await kicked.open(); eq(me, "kicked phone comes back", kicked.err, "kicked");
      host.send({ t: "lockRoom", on: true });
      await host.until((v) => v.locked, "the lock");
      const stranger = new Phone(host.room.code, 98); await stranger.open(); eq(me, "newcomer at a locked door", stranger.err, "locked");
      ps[8].ws.close(); await ps[8].open(); eq(me, "own token at a locked door", ps[8].err, null);
    }
    host.send({ t: "next" });
    await host.until((v) => v.phase === "podium" || v.qi > qi, "the next question");
    if (host.view.phase === "podium") {
      const early = qi < QUIZ.questions.length - 1;
      if (early) bad(me, "the game ended too early");
      break;
    }
  }
  const v = host.view;
  eq(mode, "phase after the last question", v.phase, "podium");
  const live = ps.filter((p) => p !== kicked);
  if (mode === "classic" || mode === "team") eq(mode, "podium scores", v.podium.map((p) => p.score), live.map((p) => p.total).sort((a, b) => b - a).slice(0, 3));
  host.send({ t: "next" });
  await host.until((y) => y.phase === "awards", "awards");
  const aw = host.view.awards;
  if (!aw.length || aw.length > 6 || new Set(aw.map((a) => a.playerId)).size !== aw.length) bad(mode, `awards ${JSON.stringify(aw)}`);
  host.send({ t: "next" });
  await host.until((y) => y.phase === "ended", "the end");
  watch(`${mode} end`);
  const max = Math.max(...[...ps, ...watchers].map((p) => p.max));
  if (max > 1024) bad(mode, `a phone frame of ${max} bytes`);
  host.ws.close(); ps.forEach((p) => p.ws.close());
  watchers.forEach((p) => p.ws.close());
  return `${v.qi + 1} questions, top ${v.podium.map((p) => p.score).join(" / ")}, largest phone frame ${max} B`;
}

async function toolMode(mode) {
  const host = await room(mode), ps = await fill(host);
  let note = "";
  const drop = async () => { ps[0].ws.close(); await host.until((v) => v.connected === undefined ? v.players.some((p) => !p.connected) : v.connected === N - 1, "a lost phone"); await ps[0].open(); await host.open(); };
  if (mode === "picker")
    for (const seeker of ["bot", "manual"]) {
      host.send({ t: "pickerSettings", settings: { seeker, catches: 1 } });
      host.send({ t: host.view.phase === "lobby" ? "start" : "next" });
      await host.until((v) => v.phase === "hiding", "hiding");
      await sleep(100);
      ps.forEach((p) => p.send({ t: "hide", spot: p.i === 1 ? null : p.i % host.view.spots }));
      await host.until((v) => v.hidden === N - 1 && v.sitOut === 1, "everyone hidden");
      if (/"spot":|"mine"/.test(JSON.stringify(host.view))) bad(mode, "a hiding place reached the projector");
      await drop();
      if (ps[0].view.mine !== 0) bad(mode, "hiding place forgotten after a reconnect");
      host.send({ t: "seek", history: { recent: [], last: [] } });
      await host.until((v) => v.phase === "seeking", "seeking");
      if (seeker === "manual") host.send({ t: "seekPick", slot: 4 });
      while (host.view.phase !== "caught") {
        if (host.view.caught?.length) bad(mode, "who is caught was told while the seeker runs");
        if (ps.some((p) => p.view.result)) bad(mode, "a phone learned the result early");
        await host.until((v) => v.phase === "caught", "a catch", 60000);
      }
      const c = host.view.caught;
      eq(mode, `${seeker} catches`, c.length, 1);
      await sleep(80);
      for (const p of ps) eq(mode, `result of ${p.name}`, p.view.result, p.id === c[0].id ? "caught" : p.i === 1 ? "out" : "safe");
      eq(mode, "where it was", c[0].spot, ps.find((p) => p.id === c[0].id).i % host.view.spots);
      note += `${seeker}: ${c[0].name}; `;
    }
  if (mode === "poll") {
    host.send({ t: "pollOpen", prompt: "BẢNG?", options: ["Có", "Không", "BẢNG"], multi: false });
    await host.until((v) => v.phase === "open", "open");
    await sleep(100);
    ps.forEach((p) => p.send({ t: "vote", options: [p.i % 3] }));
    ps.forEach((p) => p.send({ t: "vote", options: [0] })); // a second ballot changes nothing
    await host.until((v) => v.voted === N, "votes");
    eq(mode, "counts", host.view.counts, [14, 14, 14]);
    await drop();
    eq(mode, "vote after a reconnect", ps[0].view.mine, [0]);
    host.send({ t: "pollClose" });
    await host.until((v) => v.phase === "closed", "closed");
  }
  if (mode === "wall") {
    host.send({ t: "wallOpen", prompt: "BẢNG?", display: "cards", perPlayer: 1, approve: true });
    await host.until((v) => v.phase === "open", "open");
    await sleep(100);
    ps.forEach((p) => p.send({ t: "post", text: `<b>ý kiến</b> ${p.i}` }));
    await host.until((v) => v.posts.length === N, "posts");
    if (host.view.posts.some((x) => x.approved)) bad(mode, "a post showed without approval");
    if (ps.some((p) => JSON.stringify(host.view.posts).includes(p.id))) bad(mode, "an author on the wire");
    await drop();
    eq(mode, "posts left after a reconnect", ps[0].view.left, 0);
    host.send({ t: "wallClose" });
    await host.until((v) => v.phase === "closed", "closed");
  }
  if (mode === "split") {
    await drop();
    host.send({ t: "split", params: { who: "all", ids: [], n: 1, by: "count", value: 5, manual: ["Không Máy"], seed: 7 } });
    await host.until((v) => v.phase === "done", "teams");
    await sleep(80);
    const sizes = host.view.teams.map((t) => t.members.length);
    if (sizes.reduce((a, b) => a + b, 0) !== N + 1 || Math.max(...sizes) - Math.min(...sizes) > 1) bad(mode, `sizes ${sizes}`);
    for (const p of ps) if (!host.view.teams[p.view.team]?.members.includes(p.name)) bad(mode, `${p.name} was told another team`);
  }
  host.ws.close(); ps.forEach((p) => p.ws.close());
  return note || "ok";
}

/** 42 phones, 8 of them drawn: every duel to the champion, scores, deciding questions and winners worked out here; the others back somebody and answer too, one fighter loses the line */
async function duels() {
  const host = await room("cup", { clock: 15, answer: 3, pace: "fast", auto: false }), ps = await fill(host), by = Object.fromEntries(ps.map((p) => [p.id, p]));
  /** the tree of the room in the order of its duels: left and right half in turn, round by round */
  const cur = (v) => { const all = v.rounds.flatMap(({ matches: l }) => (l.length === 1 ? l : l.map((_, k) => l[(k >> 1) + (k % 2) * (l.length / 2)]))); return all[v.cur]; };
  const fighters = ps.slice(0, 8), fan = {}, count = { questions: 0, messages: 0, ties: 0 };
  host.send({ t: "cupLine", ids: fighters.slice(0, 1).map((p) => p.id) });
  await host.until((v) => v.line.length === 1, "one drawn");
  host.send({ t: "start" });
  await sleep(150);
  eq("cup", "one alone cannot start", host.view.phase, "lobby");
  host.send({ t: "cupLine", ids: fighters.map((p) => p.id) });
  await host.until((v) => v.line.length === 8, "eight drawn");
  host.send({ t: "start" });
  let alive = fighters.map((p) => p.id);
  for (let d = 0; d < 7; d++) {
    await host.until((v) => v.phase === "bracket" && v.cur === d, `duel ${d + 1}`);
    const m = cur(host.view), A = by[m.a.id], B = by[m.b.id], me = `cup duel ${d + 1}`, pts = [0, 0], time = [0, 0], back = {};
    let decided = null;
    if (!alive.includes(m.a.id) || !alive.includes(m.b.id)) bad(me, "somebody who is out fights again");
    await sleep(60);
    for (const p of ps) if (p !== A && p !== B) { back[p.id] = p.i % 2; p.send({ t: "back", side: p.i % 2 }); count.messages++; }
    A.send({ t: "back", side: 0 }); // not in the own duel
    await host.until((v) => v.duel.fans[0].length + v.duel.fans[1].length === 40, "forty votes");
    host.send({ t: "next" });
    await host.until((v) => v.phase === "enter", "the entrance");
    host.send({ t: "next" });
    for (let last = ""; ; ) {
      await host.until((v) => v.phase === "advance" || (v.phase === "open" && v.question.qid !== last), "the next question", 30000);
      if (host.view.phase === "advance") break;
      const { question: q, ask } = host.view, n = ++count.questions, tie = host.view.duel.ties;
      // the answers change places: the right one is found by its words
      const yes = q.choices.find((c) => c.text === "BẢNG đúng").id, no = q.choices.find((c) => c.id !== yes).id;
      last = q.qid;
      count.ties += tie ? 1 : 0;
      if (/"correct"/.test(JSON.stringify(host.view))) bad(me, "the answer is on the wire");
      const plan = [A, B].map((p, i) => ({ p, ok: (p.i * 3 + n * (i + 2)) % 7 < 4, skip: (p.i + n) % 9 === 8, d: 300 + ((p.i * 53 + n * 29) % 600) }));
      if (tie === 1) for (const x of plan) Object.assign(x, { ok: true, skip: false, d: 400 }); // as fast as each other: another question follows, unless the line was 0.1 s slower
      if (d === 1 && n % 4 === 0) { A.ws.close(); await sleep(40); await A.open(); }
      if (n === 3) { host.send({ t: "pause", on: true }); await host.until((v) => v.pausedAt, "the pause"); await sleep(400); host.send({ t: "pause", on: false }); await host.until((v) => !v.pausedAt, "the end of the pause"); }
      const stand = host.view.ask.standAt, class_ = ps.filter((p) => p !== A && p !== B);
      const crowd = Promise.all(class_.map(async (p) => { await sleep(Math.max(0, stand + 20 + p.i * 3 - Date.now())); p.answer(null, q.qid, (p.i + n) % 3 ? yes : no, 20 + p.i * 3); count.messages++; }));
      await Promise.all(plan.map(async ({ p, ok, skip, d: ms }) => {
        await sleep(Math.max(0, stand + ms - Date.now()));
        if (!skip) { p.answer(null, q.qid, ok ? yes : no, ms); count.messages++; }
      }));
      await crowd;
      await host.until((v) => v.phase === "result", "the result");
      if (n % 5 === 0) await host.open(); // the teacher reloads
      const r = host.view.result ?? null;
      for (const p of class_) if ((p.i + n) % 3) fan[p.id] = (fan[p.id] ?? 0) + 1;
      plan.forEach(({ ok, skip }, i) => { pts[i] += tie ? 0 : ok && !skip ? 3 : -1; /* all of them answer in the first second of the ring */ time[i] += skip ? ask.closesAt - ask.standAt : plan[i].p.acks[q.qid] ?? 0; });
      if (r) eq(me, "right and wrong", r.right, plan.map((x) => x.ok && !x.skip));
      if (r) eq(me, "the class", r.crowd, { n: 40, right: class_.filter((p) => (p.i + n) % 3).length });
      if (tie) {
        const [a, b] = plan.map(({ p, ok, skip }) => (ok && !skip ? Math.round(p.acks[q.qid] / 10) : Infinity));
        decided = a === b || Math.abs(a - b) < 10 ? null : a < b ? 0 : 1;
        if (r) eq(me, "deciding question", r.tie.win, decided);
      }
      const now = cur(host.view);
      eq(me, "scores", [now.a.score, now.b.score], pts);
      await sleep(60);
      if (A.view.pair?.[0].score !== pts[0] || ps[40].view.pair?.[1].score !== pts[1]) bad(me, "a phone shows another score");
    }
    const end = cur(host.view), win = pts[0] !== pts[1] ? (pts[0] > pts[1] ? 0 : 1) : decided ?? (time[1] < time[0] ? 1 : 0);
    eq(me, "winner", end.winner, win);
    eq(me, "decided by", end.by, pts[0] !== pts[1] ? "score" : decided === null ? "time" : "tie");
    for (const [id, side] of Object.entries(back)) if (side === win) fan[id] = (fan[id] ?? 0) + 3;
    alive = alive.filter((id) => id !== (win ? A : B).id);
    host.send({ t: "next" });
    await host.until((v) => v.phase !== "advance", "what comes after");
  }
  await host.until((v) => v.phase === "podium", "the champion");
  eq("cup", "champion", host.view.champions, alive);
  await sleep(80);
  for (const p of ps) { eq("cup", `points for backing of ${p.name}`, p.view.fanPoints, fan[p.id] ?? 0); if (p.view.champion !== (p.id === alive[0])) bad("cup", `${p.name} is told a wrong champion`); }
  eq("cup", "best supporter", host.view.supporters[0].points, Math.max(...Object.values(fan)));
  const max = Math.max(...ps.map((p) => p.max));
  if (max > 1024) bad("cup", `a phone frame of ${max} bytes`);
  host.ws.close(); ps.forEach((p) => p.ws.close());
  return `7 duels, ${count.questions} questions (${count.ties} deciding), ${count.messages} messages from phones, largest phone frame ${max} B`;
}

/** every pair of modes, in both orders, with the same people; typed names of the picker must not follow into a quiz */
async function switching() {
  const all = [...QUIZZES, ...OWN, ...TOOLS, ...PLACES], host = await room("classic", { introMs: 300 }), ps = await fill(host, 6), order = host.view.players.map((p) => p.name); // who came first is up to the network
  let n = 0, prev = "classic";
  for (const a of all) for (const b of all) for (const mode of [a, b]) {
    if (mode === prev && mode === b && a !== b) continue;
    if (prev === "picker") { host.send({ t: "pickerNames", names: ["Không Máy"] }); await host.until((v) => v.players.length === 7, "a typed name"); }
    const before = ps.map((p) => p.frames);
    host.view.old = true;
    host.send({ t: "switch", mode });
    await host.until((v) => !v.old && (v.mode ?? "classic") === mode && v.phase === "lobby", `switch ${prev} → ${mode}`, 4000);
    eq("switch", `${prev} → ${mode} people`, host.view.players.map((p) => p.name).filter((x) => mode !== "picker" || x !== "Không Máy"), order);
    for (let k = 0; k < 100 && ps.some((p) => (p.view.mode ?? "classic") !== mode); k++) await sleep(10);
    if (ps.some((p) => (p.view.mode ?? "classic") !== mode || p.view.phase !== "lobby")) bad("switch", `${prev} → ${mode}: a phone stayed behind (${before[0]} → ${ps[0].frames} frames)`);
    prev = mode;
    await sleep(60); // the host may send 40 messages a second
    n++;
  }
  host.ws.close(); ps.forEach((p) => p.ws.close());
  return `${n} switches`;
}

/** 42 phones, ten taps a second each, with the phone's own limits; plus a pushy client without them */
async function hall() {
  const host = await room("hall"), ps = await fill(host, N);
  const got = {}, base = ps.map((p) => p.frames);
  host.ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.t === "go" || m.t === "emote") (got[m.id] ??= []).push(performance.now()); });
  const paces = ps.map(() => new Pace()), t0 = performance.now();
  let sent = 0, pings = 0, rude = 0;
  const rnd = (n) => Math.floor(Math.random() * n);
  while (performance.now() - t0 < HALL_S * 1000) {
    ps.forEach((p, i) => {
      if (i === 0) { if (rude++ % 2 === 0) p.send({ t: "go", x: rnd(256), z: rnd(256) }); return; }
      paces[i].put(rnd(3) ? { t: "go", x: rnd(256), z: rnd(256) } : { t: "emote", id: EMOTES[rnd(12)] });
      for (const m of paces[i].due(performance.now()).send) { p.send(m); sent++; }
    });
    await sleep(100);
  }
  await sleep(300);
  pings = (N * HALL_S) / 20;
  const heard = ps.slice(1).reduce((a, p) => a + (got[p.id]?.length ?? 0), 0);
  eq("hall", "forwarded to the projector", heard, sent);
  if (ps.some((p, i) => p.frames !== base[i])) bad("hall", "a phone got a frame from somebody else's tap");
  if (got[ps[0].id].length > HALL_S / 0.7 + 3) bad("hall", `a pushy phone got ${got[ps[0].id].length} taps through`);
  // the eight free messages count once, the rest grows with the time
  const free = 41 * 8, in10 = ((free + Math.max(0, sent - free) * (600 / HALL_S)) * N) / 41;
  const billed = Math.ceil((in10 + (pings * 600) / HALL_S) / 20) + N + 1;
  if (billed > 1300) bad("hall", `ten minutes cost ${billed} requests`);
  const mark = Object.values(got).flat().length;
  host.send({ t: "hallSit", on: true });
  await sleep(300);
  ps.slice(0, 5).forEach((p) => p.send({ t: "go", x: 1, z: 1 }));
  await sleep(200);
  if (Object.values(got).flat().length !== mark) bad("hall", "somebody walked while seated");
  if (ps.some((p) => !p.view.hall)) bad("hall", "a phone does not know it sits");
  host.ws.close(); ps.forEach((p) => p.ws.close());
  return `${HALL_S} s: ${sent} messages, ten minutes = ${billed} billed requests`;
}

/** Kéo co: everybody at their own pace */
async function tug() {
  const secs = SECS ?? 45, TEXT = "BÍMẬT", STEP = 14, WRONG = [0.6, 0.8, 1];
  const pick = (n) => ({ type: "choice", prompt: `Câu ${n}`, points: n % 3 ? "standard" : "quadruple", explain: TEXT, choices: Array.from({ length: n }, (_, i) => ({ text: i ? `Sai ${i}` : "Đúng", correct: !i })) });
  const quiz = { harre: 1, title: "Kéo co", questions: [pick(4), pick(3), pick(2), pick(6), pick(4), pick(4), { type: "text", prompt: "Gõ", accept: [TEXT] }, { type: "info", prompt: "nghỉ", body: "nghỉ" }, { type: "multi", prompt: "Nhiều", choices: [{ text: "Đúng 1", correct: true }, { text: "Đúng 2", correct: true }, { text: "Sai" }] }] };
  const r = await fetch(`${BASE}/api/rooms`, { method: "POST", body: JSON.stringify({ quiz, mode: "tug", settings: { minutes: 5 } }) });
  const host = new Host(await r.json());
  await host.open();
  let sent = 0, flushes = 0, ropes = 0, connects = 1, silent = 0;
  const count = () => host.ws.addEventListener("message", (e) => { // as net/socket.ts: a rope frame takes back the pending flush
    const m = JSON.parse(e.data);
    if (m.t === "more") { clearTimeout(host.timer); host.timer = setTimeout(() => { host.send({ t: "flush" }); flushes++; }, m.ms); }
    if (m.t === "rope") { ropes++; clearTimeout(host.timer); host.rope = m; }
  });
  host.plain = true;
  count();
  const ps = Array.from({ length: N }, (_, i) => ({ i, token: "", got: 0, pull: 0, right: 0, miss: 0, last: 0 }));
  const open = (p) => new Promise((ok) => {
    connects++;
    const ws = (p.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${host.room.code}?role=play`));
    ws.onopen = () => ws.send(JSON.stringify({ t: "join", name: `Bạn ${p.i + 1}`, ...(p.token ? { token: p.token } : {}) }));
    ws.onmessage = (e) => {
      const raw = String(e.data), m = JSON.parse(raw);
      const early = m.t === "judged" ? JSON.stringify(m.next) : m.view?.run?.was ? JSON.stringify(m.view.run.ask) : raw;
      if (/BÍMẬT|"correct"|"accept"|"key"/.test(early)) bad("tug", `an answer before its question: ${early.slice(0, 160)}`);
      if (m.view && ["intro", "open"].includes(m.view.phase) && !m.view.run?.ask) bad("tug", `Bạn ${p.i + 1} has no question`);
      if (m.t === "rope") { if (p.roped && performance.now() - p.roped < 900) bad("tug", "the rope came twice in a second"); p.roped = performance.now(); if (Date.now() - p.heard > 5000) silent++; }
      p.heard = Date.now();
      if (m.view) { p.view = m.view; p.ask = m.view.run?.ask ?? p.ask; }
      if (m.t === "welcome") { p.token = m.token; p.id = m.playerId; ok(p); }
      if (m.t === "rejected") bad("tug", `rejected ${m.qid} ${m.reason}`);
      if (m.t === "judged") p.done?.(m);
    };
  });
  const answer = (p, ok) => new Promise((res) => {
    const a = p.ask, id = (x) => a.choices.find((c) => c.text === x)?.id;
    const value = a.type === "text" ? (ok ? "bímật" : "?") : a.type === "multi" ? (ok ? [id("Đúng 1"), id("Đúng 2")] : [id("Sai")]) : ok ? id("Đúng") : id("Sai 1");
    const t = performance.now();
    p.done = (m) => {
      p.done = null;
      if (m.ok !== ok || m.n !== a.n) bad("tug", `Bạn ${p.i + 1}: judged ${m.ok}, expected ${ok}`);
      if (ok === !!m.key) bad("tug", "the right answer belongs to a wrong one, and only there");
      p.right += ok; p.pull += ok ? STEP : -STEP * WRONG[Math.min(p.miss, 2)]; p.miss = ok ? 0 : p.miss + 1;
      lag.push(performance.now() - t);
      p.ask = m.next;
      res();
    };
    sent++;
    p.ws.send(JSON.stringify({ t: "answer", qid: String(a.n), value, elapsed: 900 }));
  });
  const lag = [];
  await Promise.all(ps.map((p) => open(p)));
  await host.until((v) => v.players.length === N, "everyone in the lobby");
  host.send({ t: "start" });
  await host.until((v) => v.phase === "open", "the match");
  const t0 = performance.now(), over = () => performance.now() - t0 > secs * 1000 || (!!host.view && host.view.phase !== "open"); // no view while the host page reloads
  let stop = false;
  const play = async (p) => {
    await sleep(500 + Math.random() * 2500);
    for (let k = 0; !over(); k++) {
      if (!stop) { p.busy = true; await Promise.race([answer(p, (p.i * 7 + k * 3) % 10 < 7), sleep(4000)]); if (p.done) { bad("tug", `Bạn ${p.i + 1} got no result`); return; } p.busy = false; }
      await sleep(2400 + Math.random() * 1200);
    }
  };
  const all = Promise.all(ps.map(play));
  await sleep(6000);
  // everything stands still: rope and totals must be those worked out here (nobody was away so far)
  stop = true;
  for (let k = 0; k < 250 && ps.some((p) => p.busy); k++) await sleep(20);
  host.send({ t: "pause", on: true });
  await host.until((v) => v.pausedAt !== null, "the pause");
  await host.open(); count(); connects++;
  const teams = host.view.teams.map((t) => t.members.map((m) => ps.find((p) => p.id === m.id)));
  const sum = (t) => t.reduce((a, p) => a + p.pull, 0) / t.length, want = sum(teams[1]) - sum(teams[0]);
  if (Math.abs(host.view.pos - want) > 0.05) bad("tug", `rope at ${host.view.pos}, expected ${want}`);
  eq("tug", "right answers", host.view.right, teams.map((t) => t.reduce((a, p) => a + p.right, 0)));
  host.send({ t: "pause", on: false });
  await host.until((v) => v.pausedAt === null, "going on");
  stop = false;
  // a lost line and a latecomer
  for (let k = 0; k < 500 && ps[4].busy; k++) await sleep(10);
  const n = ps[4].ask.n;
  ps[4].ws.close(); await open(ps[4]); connects++;
  if (ps[4].view.run.n < n) bad("tug", "progress forgotten after a reconnect");
  const late = { i: 99, token: "", pull: 0, right: 0, miss: 0 };
  await open(late);
  await sleep(450);
  await answer(late, true);
  await all;
  if (host.view.phase !== "open") bad("tug", `the match ended after ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  host.send({ t: "endQuestion" });
  await host.until((v) => v.phase === "podium" && v.winner !== null, "the end");
  host.send({ t: "next" });
  await host.until((v) => v.phase === "awards", "awards");
  if (host.view.awards[0]?.id !== "mostRight") bad("tug", `awards ${JSON.stringify(host.view.awards)}`);
  const k = 180 / secs, pings = Math.round(silent * k), syncs = 3 * (N + 1);
  const billed = Math.ceil((sent * k + flushes * k + pings + syncs + connects) / 20) + connects + 6; // connects also send `join`; 6 alarms at most
  if (billed > 200) bad("tug", `three minutes cost ${billed} requests`);
  lag.sort((a, b) => a - b);
  host.ws.close(); [...ps, late].forEach((p) => p.ws.close());
  return `${secs} s: ${sent} answers, ${flushes} flushes, ${ropes} rope frames for the projector, p95 ${lag[Math.floor(lag.length * 0.95)].toFixed(0)} ms; three minutes = ${Math.round(sent * k)} answers, ${billed} billed requests`;
}

async function tea() {
  const secs = SECS ?? 45, think = () => 1500 + Math.random() * 2500, right = "Đúng";
  const quiz = { harre: 1, title: "Trà sữa", questions: [...Array.from({ length: 11 }, (_, k) => ({ type: "choice", prompt: `Câu ${k}`, explain: "BÍMẬT", choices: Array.from({ length: 2 + (k % 4) }, (_, i) => ({ text: i ? `Sai ${i}` : right, correct: !i })) })),
    { type: "multi", prompt: "Nhiều", explain: "BÍMẬT", choices: [{ text: "Đúng 1", correct: true }, { text: "Đúng 2", correct: true }, { text: "Sai" }] }, { type: "text", prompt: "Gõ", accept: ["BÍMẬT"] }] };
  const r = await fetch(`${BASE}/api/rooms`, { method: "POST", body: JSON.stringify({ quiz, mode: "tea" }) });
  const host = new Host(await r.json());
  await host.open();
  host.plain = true;
  const n = { sent: 0, flush: 0, nudge: 0, connects: 1, shops: 0, no: {}, rejected: {}, drinks: 0, orders: 0, emotes: 0 }, sold = [0, 0], lag = [];
  let live = false, heard = Date.now();
  host.ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    heard = Date.now();
    if (m.t === "more") { clearTimeout(host.timer); host.timer = setTimeout(() => { host.send({ t: "flush" }); if (live) n.flush++; }, m.ms); }
    if (m.t === "shop") { n.shops++; host.shops ??= []; host.shops[m.side] = m.shop; }
    if (m.t === "host" && m.view.shops) host.shops = m.view.shops;
  });
  // the projector asks after 4 s without a word (host/App.tsx)
  const nudge = setInterval(() => { if (live && Date.now() - heard > 4000) { heard = Date.now(); host.send({ t: "flush" }); n.nudge++; } }, 500);
  const ps = Array.from({ length: N }, (_, i) => ({ i, name: `Bạn ${i + 1}`, token: "", hands: 0, doing: "", seen: 0 }));
  const say = (p, m) => { if (p.ws.readyState !== 1) return; p.ws.send(JSON.stringify(m)); if (live) n.sent++; };
  const soon = (p, key, ms, f) => { if (p.doing === key) return; clearTimeout(p.timer); p.doing = key; p.timer = setTimeout(() => { p.doing = ""; f(); }, ms); };
  const act = (p) => {
    const v = p.view;
    if (!v || v.phase === "lobby" || p.hands > v.did) return;
    const s = teaStep(v, Date.now() - v.openAt, think, EMOTES);
    if (!s) { clearTimeout(p.timer); p.doing = ""; return; }
    soon(p, s.key, s.ms, () => {
      if (s.k === "do") { p.at = performance.now(); p.last = s.do; say(p, { t: "tea", n: (p.hands = v.did + 1), do: s.do }); }
      else if (s.k === "send") { say(p, s.msg); if (live) (n.orders += s.msg.t === "teaOrder"), (n.emotes += s.msg.t === "emote"); }
      else {
        const a = v.run.ask, id = (x) => a.choices.find((c) => c.text === x)?.id, ok = Math.random() < 0.75;
        p.asked = { n: a.n, ok };
        say(p, { t: "answer", qid: String(a.n), value: a.type === "multi" ? (ok ? [id("Đúng 1"), id("Đúng 2")] : [id("Sai")]) : id(ok ? right : "Sai 1"), elapsed: Math.round(s.ms) });
      }
      if (s.key === "emote") act(p);
    });
  };
  const open = (p) => new Promise((done) => {
    n.connects++;
    const ws = (p.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${host.room.code}?role=play`));
    ws.onopen = () => ws.send(JSON.stringify({ t: "join", name: p.name, ...(p.token ? { token: p.token } : {}) }));
    ws.onmessage = (e) => {
      const raw = String(e.data), m = JSON.parse(raw), early = m.t === "judged" ? JSON.stringify(m.next) : m.view?.run?.was ? JSON.stringify(m.view.run.ask ?? {}) : raw;
      if (/BÍMẬT|"correct"|"accept"|"key"/.test(early)) bad("tea", `an answer before its question: ${early.slice(0, 160)}`);
      if (/"winner"|"rounds"|"shops"/.test(raw)) bad("tea", `a phone hears who wins: ${raw.slice(0, 160)}`);
      if (m.view) { p.view = m.view; p.hands = 0; if (m.view.guest?.drink && m.view.guest.drink.n !== p.seen) { p.seen = m.view.guest.drink.n; n.drinks++; } }
      if (m.t === "welcome") { p.token = m.token; p.id = m.playerId; done(p); }
      if (m.t === "judged") {
        if (p.asked?.n !== m.n || p.asked.ok !== m.ok) bad("tea", `${p.name}: judged ${m.ok}`);
        if (m.ok === !!m.key) bad("tea", "the right answer belongs to a wrong one, and only there");
        p.view.run.ask = m.next;
        if (p.view.guest) p.view.guest.bar = m.bar;
      }
      if (m.t === "shop") {
        if (p.view.side !== m.side) bad("tea", `${p.name} hears of another shop`);
        if (m.did > p.view.did && p.at) { lag.push(performance.now() - p.at); if (!m.no && p.last.a === "give") sold[m.side]++; if (m.no) { n.no[m.no] = (n.no[m.no] ?? 0) + 1; if (m.no === "station" || m.no === "wrong") bad("tea", `${p.name}: ${m.no}`); } }
        Object.assign(p.view, { shop: m.shop, did: m.did });
        if (m.no === "closed") p.hands = 0;
      }
      if (m.t === "free") p.view.guest.free = m.free;
      if (m.t === "rejected") { const k = `${m.qid === "order" ? "order " : ""}${m.reason}`; n.rejected[k] = (n.rejected[k] ?? 0) + 1; if (m.reason === "invalid") bad("tea", "an answer nobody understands"); p.doing = ""; clearTimeout(p.timer); setTimeout(() => act(p), 700); return; }
      if (["view", "welcome", "judged", "shop", "free"].includes(m.t)) act(p);
    };
  });
  await Promise.all(ps.map(async (p, i) => { await sleep(i * 8); await open(p); }));
  await host.until((v) => v.players.length === N, "everyone in the lobby");
  host.send({ t: "teaTeams", teams: [ps.slice(0, 3), ps.slice(3, 6)].map((l) => l.map((p) => p.id)) });
  await host.until((v) => v.teams.length === 2, "two teams");
  host.send({ t: "start" });
  await host.until((v) => v.phase === "setup" && v.teams.every((x) => x.seats.every(Boolean) && x.name), "stations and names", 25000);
  host.send({ t: "next" });
  await host.until((v) => v.phase === "tree", "the tree");
  live = true;
  host.send({ t: "next" });
  await host.until((v) => v.phase === "open", "the match");
  const t0 = Date.now(), player = (st) => ps.find((p) => p.view.side === 0 && p.view.team.station === st);
  await sleep(6000);
  // the clock stands still, and with it the shops
  host.send({ t: "pause", on: true });
  await host.until((v) => v.pausedAt !== null, "the pause");
  await sleep(300);
  const still = JSON.stringify(host.shops);
  await sleep(1500);
  eq("tea", "the shops in a pause", JSON.stringify(host.shops), still);
  host.send({ t: "pause", on: false });
  await host.until((v) => v.pausedAt === null, "going on");
  // somebody of the class and somebody at a station lose their line; the second stays away until a helper has come
  const guest = ps[20], kho = player("kho"), bar = guest.view.guest.bar, ordered = !!guest.view.guest.order;
  guest.ws.close(); await sleep(200); await open(guest);
  if (guest.view.guest.bar < bar && !ordered) bad("tea", "the bar forgotten after a lost line");
  kho.ws.close(); clearTimeout(kho.timer);
  for (let k = 0; k < 300 && !host.shops[0].help[0]; k++) await sleep(20);
  if (!host.shops[0].help[0]) bad("tea", "nobody helps the missing one");
  await sleep(4000);
  kho.doing = ""; await open(kho);
  for (let k = 0; k < 300 && host.shops[0].help[0]; k++) await sleep(20);
  if (host.shops[0].help[0] || kho.view.side !== 0) bad("tea", "the station did not come back");
  await sleep(Math.max(0, secs * 1000 - (Date.now() - t0)));
  const lasted = (Date.now() - t0) / 1000;
  if (host.view.phase === "open") { if (secs >= 122) await host.until((v) => v.phase !== "open", "the gong", 6000); else host.send({ t: "endQuestion" }); }
  await host.until((v) => v.phase === "closing", "closing");
  live = false;
  const v = await host.until((x) => x.phase === "count", "the counts");
  eq("tea", "cups sold", v.shops.map((x) => x.sold), sold);
  eq("tea", "winner", v.winner, sold[0] === sold[1] ? v.winner : sold[0] > sold[1] ? 0 : 1);
  for (const p of ps.slice(0, 6)) eq("tea", `${p.name}'s own count`, p.view.shop.sold, sold[p.view.side]);
  clearInterval(nudge);
  host.ws.close(); ps.forEach((p) => { clearTimeout(p.timer); p.ws.close(); });
  // alarms: setup, enter, open, closing; 3 clock syncs each
  const k = 122.2 / lasted, messages = n.sent + n.flush + n.nudge, billed = Math.ceil((messages * k + 3 * (N + 1)) / 20) + n.connects + 4;
  lag.sort((a, b) => a - b);
  if (billed > 120) bad("tea", `one match costs ${billed} requests`);
  return `${lasted.toFixed(0)} s: ${sold.join(" : ")} cups, ${n.orders} orders, ${n.drinks} drinks; ${n.sent} messages (${n.emotes} emotes), ${n.flush} flushes, ${n.nudge} nudges, ${n.shops} shop frames, refused ${JSON.stringify(n.no)} ${JSON.stringify(n.rejected)}, p95 ${lag[Math.floor(lag.length * 0.95)]?.toFixed(0)} ms; a whole match = ${Math.round(messages * k)} messages, ${billed} billed requests (${n.connects} connects)`;
}

const jobs = [["tug", tug], ["tea", tea], ["cup", duels], ...QUIZZES.map((m) => [m, quizMode]), ...TOOLS.map((m) => [m, toolMode]), ["switch", switching], ["hall", hall],
  // from the hall into a game with a roster and uneven teams
  ["roster", () => quizMode("team", [15, 9, 4])], ["uneven", () => quizMode("team", [21, 8])], ["watch", () => quizMode("classic", [30])]].filter(([m]) => !only.length || only.includes(m));
const t0 = Date.now();
await Promise.all(jobs.map(async ([m, f]) => {
  const line = await f(m).catch((e) => (e.message === "stuck" || bad(m, e.stack), "FAILED"));
  console.log(`${m.padEnd(8)} ${line}`);
}));
const kinds = new Map();
for (const p of problems) { const k = p.replace(/\d+/g, "#").slice(0, 60); kinds.set(k, [...(kinds.get(k) ?? []), p]); }
for (const list of kinds.values()) console.log(`✖ ${list[0]}${list.length > 1 ? ` (and ${list.length - 1} like it)` : ""}`);
console.log(`${problems.length} problems, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(problems.length ? 1 : 0);
