#!/usr/bin/env node
/**
 * A whole class in every mode, checked against scores worked out here from docs/spec (nothing is imported from core).
 *   npm run dev   then   node tools/class.mjs [mode …]
 * 42 bots per room: answers on every question type and ×2 ×3 ×4, a lost and a dead connection, a late joiner, a kick,
 * a locked door, a host page that reloads at every question; then `switch` between every pair of modes.
 * `roster`, `uneven`, `watch`: part of the class comes from the hall into a game, in teams of different size; the others watch.
 * `hall [seconds]`: 42 phones tapping wildly in the hall, and what ten minutes of that cost.
 * Every frame is read for answers, names behind shadows and authors that must not be on the wire yet. Exit code 1 on any problem.
 */
import { EMOTES, Pace } from "../packages/core/src/modes/hall/pace.ts";
const BASE = "http://127.0.0.1:8787", N = 42;
const QUIZZES = ["classic", "team", "tug", "race", "cup"], TOOLS = ["picker", "poll", "wall", "split"], PLACES = ["hall"];
const only = process.argv.slice(2).filter((a) => !/^\d+$/.test(a)), HALL_S = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 20);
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
        if (m.view && !["board", "podium", "awards", "ended"].includes(m.view.phase) && /"correct"/.test(raw)) bad(this.name, `right or wrong told in ${m.view.phase}`);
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
      if (m.t === "more") setTimeout(() => this.send({ t: "flush" }), m.ms);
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
  const settings = { introMs: 300, closedMs: 200, ...(mode === "cup" ? { qual: 2, per: 2 } : {}) };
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
    host.send({ t: "switch", mode, settings: { ...settings, ...(mode === "team" ? { count: sizes.length } : {}) }, roster: ps.map((p) => p.id), ...(mode === "team" || mode === "tug" ? { teams } : {}) });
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
  let rope = 0, late = null, kicked = null, champion;
  const team = [0, 0, 0, 0, 0, 0], run = {}, ran = {}, finish = {}, sidePts = {};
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
      sidePts[p.id] = (sidePts[p.id] ?? 0) + p.pts[qid];
      if (mode === "race" && run[p.id] === undefined) run[p.id] = 0;
      if (mode === "race" && good && finish[p.id] === undefined) run[p.id] += x * (100 / Math.max(3, 0.75 * SCORED)) * (0.7 + 0.3 * (plain / x / 1000));
      if (mode === "race" && run[p.id] >= 100) finish[p.id] ??= qi;
    }
    if (isScored(q) && (mode === "team" || mode === "tug")) {
      const avg = [...new Set(Object.values(t))].sort().map((k) => { const m = playing.filter((p) => t[p.id] === k); return Math.round(m.reduce((a, p) => a + p.pts[qid], 0) / m.length); });
      avg.forEach((a, k) => (team[k] += a));
      if (mode === "tug") { rope = Math.max(-100, Math.min(100, rope + Math.max(-40, Math.min(40, (40 * (avg[1] - avg[0])) / 1000)))); }
    }
    const bracket = mode === "cup" ? host.view.rounds.length : 0;
    host.send({ t: "next" });
    await host.until((v) => v.phase === (q.explain ? "explain" : "board"), "board");
    if (q.explain) { host.send({ t: "next" }); await host.until((v) => v.phase === "board", "board"); }
    await sleep(60);
    for (const p of playing) {
      const h = host.view.players.find((y) => y.id === p.id);
      if (isScored(q)) { eq(me, `${p.name} points`, p.you[qid]?.points, p.pts[qid]); eq(me, `${p.name} total on the phone`, p.you[qid]?.total, p.total); }
      eq(me, `${p.name} score on the projector`, h?.score, p.total);
      if (mode === "race") { ran[p.id] = Math.round(Math.min(100, run[p.id] ?? 0) * 10) / 10; if (Math.abs(p.view.pos - ran[p.id]) > 0.11) bad(me, `${p.name} runs ${p.view.pos}, expected ${ran[p.id]}`); }
    }
    if (mode === "team") eq(me, "team scores", host.view.teams.map((y) => y.score), team.slice(0, host.view.teams.length));
    if (mode === "tug" && Math.abs(host.view.pos - rope) > 1e-6) bad(me, `rope at ${host.view.pos}, expected ${rope}`);
    if (mode === "classic") { const top = [...playing].sort((a, b) => b.total - a.total)[0]; eq(me, "leader", host.view.board.top[0].score, top.total); }
    if (mode === "cup" && isScored(q)) {
      const decided = host.view.rounds.filter((r) => r.matches.every((m) => m.winner));
      const r = decided[decided.length - 1];
      if (host.view.rounds.length > bracket || (host.view.stage === "over" && !champion)) {
        if (r) for (const m of r.matches) {
          for (const s of [m.a, m.b]) eq(me, `match points of ${s.name}`, s.pts, sidePts[s.id] ?? 0);
          if (m.a.pts !== m.b.pts) eq(me, "match winner", m.winner, m.a.pts > m.b.pts ? m.a.id : m.b.id);
        }
        if (host.view.stage === "over") champion = host.view.champion;
        else {
          const want = [...playing].sort((a, b) => b.total - a.total || a.time - b.time)[0];
          if (!r) eq(me, "first seed", host.view.rounds[0].matches.flatMap((m) => [m.a, m.b]).find((s) => s.seed === 1).id, want.id);
          for (const p of playing) if (p.view.options?.length) p.send({ t: "back", seed: Number(p.view.options[p.i % p.view.options.length].split(" ")[0]) });
        }
        for (const k of Object.keys(sidePts)) sidePts[k] = 0;
      }
    }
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
      if (early && !(mode === "tug" ? Math.abs(rope) >= 100 : mode === "race" ? Object.keys(finish).length >= 3 : mode === "cup" ? champion : false)) bad(me, "the game ended too early");
      break;
    }
  }
  const v = host.view;
  eq(mode, "phase after the last question", v.phase, "podium");
  const live = ps.filter((p) => p !== kicked);
  if (mode === "classic" || mode === "team") eq(mode, "podium scores", v.podium.map((p) => p.score), live.map((p) => p.total).sort((a, b) => b - a).slice(0, 3));
  if (mode === "tug") eq(mode, "winner", v.winner, rope < 0 ? 0 : rope > 0 ? 1 : "draw");
  if (mode === "race") { const o = live.sort((a, b) => (finish[a.id] ?? 99) - (finish[b.id] ?? 99) || run[b.id] - run[a.id] || a.time - b.time); eq(mode, "podium", v.podium.map((p) => p.id), o.slice(0, 3).map((p) => p.id)); }
  if (mode === "cup") eq(mode, "champion on the podium", v.podium[0].id, champion);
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

/** every pair of modes, in both orders, with the same people; typed names of the picker must not follow into a quiz */
async function switching() {
  const all = [...QUIZZES, ...TOOLS, ...PLACES], host = await room("classic", { introMs: 300 }), ps = await fill(host, 6), order = host.view.players.map((p) => p.name); // who came first is up to the network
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

const jobs = [...QUIZZES.map((m) => [m, quizMode]), ...TOOLS.map((m) => [m, toolMode]), ["switch", switching], ["hall", hall],
  // from the hall into a game with a roster and uneven teams
  ["roster", () => quizMode("team", [15, 9, 4])], ["uneven", () => quizMode("tug", [21, 8])], ["watch", () => quizMode("race", [30])]].filter(([m]) => !only.length || only.includes(m));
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
