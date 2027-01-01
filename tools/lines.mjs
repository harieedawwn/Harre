#!/usr/bin/env node
/**
 * How far are phones behind the projector? Real phone pages on five kinds of bad line, one room each, all at once:
 *   dead    the line dies without a word half a second before a question ends (questions 1 and 3)
 *   slow    400 ms round trip ± 80
 *   loss    80 ms round trip, 2 % of the frames come only after a resend (in order, like TCP)
 *   screen  the screen goes dark for 6 s in the middle of a question; when it lights up the line is gone, without a word (question 1) or with a close (question 3)
 *   cpu     40 ms round trip, the processor 4× slower
 * For every phase change: ms from the projector's frame to the painted screen of every phone. A later step counts too; a line cut in the dark counts from the light.
 *   npm run dev   then   node tools/lines.mjs [--only dead,slow] [--phones 3] [--trace]      (about 70 s; --trace says what the long frames did)
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../apps/web/package.json", import.meta.url))("@playwright/test");
const arg = (x, d) => { const i = process.argv.indexOf(`--${x}`); return i < 0 ? d : process.argv[i + 1]; };
const HOST = "127.0.0.1:8787", PHONES = Number(arg("phones", 3)), QUESTIONS = 5;
const KINDS = { dead: { rtt: 60, jit: 20, cut: "dead" }, slow: { rtt: 400, jit: 80 }, loss: { rtt: 80, jit: 20, loss: 0.02 }, screen: { rtt: 60, jit: 20, cut: "screen" }, cpu: { rtt: 40, jit: 10, cpu: 4 } };
const only = arg("only", Object.keys(KINDS).join()).split(",");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STEPS = ["boost", "intro", "open", "closed", "reveal", "board", "podium", "awards", "ended"];
const rank = (at) => { const [p, q] = at.split(":"); return STEPS.includes(p) ? Number(q) * 20 + STEPS.indexOf(p) : -1; };

/** a page's room socket on a shaped line; `kill` = nothing passes any more and nobody is told */
async function line(page, k) {
  const l = { kill: () => { l.now.dead = true; }, close: () => l.now.ws.close({ code: 4000 }), opened: 0, asked: 0, now: null };
  await page.routeWebSocket(/\/ws\//, async (ws) => {
    const me = (l.now = { dead: false, ws });
    l.opened++;
    await sleep(3 * k.rtt); // TCP, TLS, upgrade
    const srv = ws.connectToServer();
    const way = (out) => {
      let last = 0;
      return (m) => {
        const wait = k.rtt / 2 + (Math.random() - 0.5) * k.jit + (Math.random() < (k.loss ?? 0) ? 200 + k.rtt : 0);
        const at = (last = Math.max(last, performance.now() + wait));
        setTimeout(() => { if (!me.dead) try { out.send(m); } catch { /* closed meanwhile */ } }, at - performance.now());
      };
    };
    const up = way(srv);
    ws.onMessage((m) => { if (m === "p") l.asked++; up(m); });
    srv.onMessage(way(ws));
  });
  return l;
}

const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
const quiz = { harre: 1, title: "Đường truyền", questions: Array.from({ length: QUESTIONS }, (_, i) => ({ type: ["choice", "multi", "choice", "order", "choice"][i], prompt: `${i}`, timeSec: 5, points: i === 2 ? "double" : "standard", ...(i === 3 ? { items: ["a", "b", "c", "d"] } : { choices: [{ text: "a", correct: true }, { text: "b", correct: i === 1 }, { text: "c" }, { text: "d" }] }) })) };

async function run(name) {
  const k = KINDS[name];
  const room = await (await fetch(`http://${HOST}/api/rooms`, { method: "POST", body: JSON.stringify({ quiz, settings: { introMs: 1500, closedMs: 1000 } }) })).json();
  const steps = []; // [what, when the projector got it]
  const host = { view: null };
  const h = new WebSocket(`ws://${HOST}/ws/${room.code}?role=host&key=${room.hostKey}`);
  h.onmessage = (e) => {
    const m = JSON.parse(String(e.data));
    if (m.t === "more") setTimeout(() => h.send('{"t":"flush"}'), m.ms);
    if (m.t !== "host") return;
    host.view = m.view;
    const at = `${m.view.phase}:${m.view.qi}`;
    if (steps.at(-1)?.[0] !== at) { steps.push([at, Date.now()]); on(at); }
  };
  const until = async (f, ms = 60_000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (host.view && f(host.view)) return; throw new Error(`${name}: stuck at ${host.view?.phase} ${host.view?.qi}`); };
  const lit = []; // when a dark screen lit up again
  const phones = [];
  const on = (at) => {
    const [p, qi] = at.split(":");
    if (p === "reveal" || p === "board") setTimeout(() => h.send('{"t":"next"}'), 1200);
    if (p !== "open" || !k.cut || (qi !== "0" && qi !== "2")) return;
    const end = host.view.closesAt - Date.now();
    if (k.cut === "dead") setTimeout(() => phones.forEach((x) => x.line.kill()), end - 500);
    else setTimeout(async () => {
      for (const x of phones) { x.line.kill(); void x.page.evaluate(() => window.dark(true)); }
      await sleep(6000);
      lit.push([Date.now() - 6000, Date.now()]);
      for (const x of phones) void x.page.evaluate(() => window.dark(false)).then(() => { if (qi === "2") setTimeout(() => x.line.close(), 50); });
    }, end - 2500);
  };
  for (let i = 0; i < PHONES; i++) {
    const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const x = { page, line: await line(page, k) };
    await page.addInitScript(() => {
      window.seen = []; window.long = [];
      let dark = false;
      Object.defineProperty(document, "visibilityState", { get: () => (dark ? "hidden" : "visible") });
      window.dark = (d) => { dark = d; document.dispatchEvent(new Event("visibilitychange")); };
      const note = () => {
        const at = document.querySelector("main")?.dataset.at;
        if (!at || at === window.last) return;
        window.last = at;
        requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => window.seen.push([at, Date.now()]); c.port2.postMessage(0); });
      };
      new MutationObserver(note).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-at"] });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.long.push([performance.timeOrigin + e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true });
      window.who = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.who.push([performance.timeOrigin + e.startTime, e.duration, Math.round(e.duration - (e.styleAndLayoutStart ? e.styleAndLayoutStart - e.startTime : e.duration)), e.scripts.map((x) => `${Math.round(x.duration)} ${x.invoker} ${x.sourceURL.split("/").pop()}:${x.sourceCharPosition}`)]); }).observe({ type: "long-animation-frame", buffered: true });
    });
    if (k.cpu) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: k.cpu });
    await page.goto(`http://${HOST}/#${room.code}`);
    await page.locator("#name").fill(`${name} ${i}`);
    await page.locator("form button").click();
    phones.push(x);
  }
  await until((v) => v.players.length === PHONES);
  await sleep(3000); // the lobby has settled
  h.send('{"t":"start"}');
  // the first phone answers the plain questions, the others let the time run out
  void (async () => { for (const qi of [0, 2, 4]) { await until((v) => v.phase === "open" && v.qi === qi).catch(() => {}); await phones[0].page.locator("[data-pad]:enabled").first().click({ timeout: 4000 }).catch(() => {}); } })();
  await until((v) => v.phase === "podium", 90_000);
  // an old phone may take a while to find out
  await Promise.all(phones.map((x) => x.page.waitForFunction(() => window.last?.startsWith("podium"), null, { timeout: 30_000 }).catch(() => {})));
  const lag = {}, all = [];
  let back = 0, over50 = [];
  for (const x of phones) {
    const { seen, long } = await x.page.evaluate(() => ({ seen: window.seen, long: window.long }));
    seen.forEach((s, i) => { if (i && rank(s[0]) >= 0 && rank(s[0]) < rank(seen[i - 1][0])) back++; });
    for (const [at, t] of steps) {
      if (rank(at) < 0) continue;
      const s = seen.find((y) => rank(y[0]) >= rank(at));
      const from = lit.find(([a, z]) => t >= a && t < z)?.[1] ?? t;
      const ms = s ? Math.max(0, s[1] - from) : Infinity;
      all.push(ms);
      (lag[at.split(":")[0]] ??= []).push(ms);
    }
    over50.push(...long.filter(([t, d]) => d > 50 && steps.some(([at, s]) => rank(at) >= 0 && t + d > s && t < s + 1500)).map((y) => Math.round(y[1])));
  }
  if (process.argv.includes("--trace"))
    for (const x of phones) for (const [t, ms, layout, scripts] of await x.page.evaluate(() => window.who)) {
      const s = steps.findLast((y) => y[1] <= t + ms);
      if (s) console.log(`${name} ${s[0]} +${Math.round(t - s[1])}: ${Math.round(ms)} ms, style and layout ${layout}; ${scripts.join(" | ")}`);
    }
  h.close();
  return { name, all, lag, back, over50: over50.sort((a, c) => c - a), opened: phones.map((x) => x.line.opened), asked: phones.map((x) => x.line.asked) };
}

const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const three = (a) => `${Math.round(q(a, 0.5))} / ${Math.round(q(a, 0.95))} / ${Math.round(q(a, 1))}`;
const rs = await Promise.all(only.map((n) => run(n).catch((e) => ({ name: n, err: String(e) }))));
await b.close();
console.log("ms from the projector's frame to the painted phone: median / p95 / worst");
for (const r of rs) {
  if (r.err) { console.log(`${r.name.padEnd(7)} FAILED ${r.err}`); continue; }
  console.log(`${r.name.padEnd(7)} ${three(r.all).padEnd(20)} n=${r.all.length}, older screens after newer ${r.back}, lines opened ${r.opened}, asked "p" ${r.asked}, tasks over 50 ms at a phase change ${r.over50.length}${r.over50.length ? ` (${r.over50.slice(0, 5)})` : ""}`);
  console.log(`        ${Object.entries(r.lag).map(([p, a]) => `${p} ${three(a)}`).join("   ")}`);
}
process.exit(rs.some((r) => r.err) ? 1 : 0);
