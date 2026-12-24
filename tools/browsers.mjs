#!/usr/bin/env node
/**
 * The main flow in browsers Playwright is not needed for: stock Firefox (stands in for Zen) and WebKitGTK (stands in for iPhone Safari),
 * driven over plain WebDriver. Host in the browser (Firefox), phone in the browser (both) as Zalo's in-app browser with storage blocked.
 *   npm run dev, then
 *   FIREFOX=/path/firefox GECKODRIVER=/path/geckodriver node tools/browsers.mjs firefox [shots-dir]
 *   the same with HEADED=1 under xvfb-run: Firefox with WebGL, so the host shows its 3D scenes
 *   xvfb-run node tools/browsers.mjs webkit [shots-dir]        (apt: webkit2gtk-driver xvfb)
 */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:8787";
const [kind, shots] = process.argv.slice(2);
const vi = JSON.parse(readFileSync(new URL("../apps/web/src/text/vi.json", import.meta.url), "utf8"));
const ZALO = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/685 ZaloTheme/light ZaloLanguage/vn";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const check = (ok, what) => (console.log(`${ok ? "ok  " : "FAIL"} ${what}`), ok || problems.push(what));

const PORT = kind === "firefox" ? 4555 : 4556;
const driver = kind === "firefox" ? spawn(process.env.GECKODRIVER ?? "geckodriver", ["--port", PORT]) : spawn("WebKitWebDriver", [`--port=${PORT}`]);
let log = "";
for (const s of [driver.stdout, driver.stderr]) s.on("data", (d) => (log = (log + d).slice(-4000)));
process.on("exit", () => driver.kill());

async function wd(method, path, body) {
  const r = await fetch(`http://127.0.0.1:${PORT}${path}`, { method, headers: { "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const j = await r.json();
  if (j.value?.error) throw new Error(`${j.value.error}: ${j.value.message}`);
  return j.value;
}
class Page {
  static async open(phone) {
    const caps = kind === "firefox"
      ? { "moz:firefoxOptions": { binary: process.env.FIREFOX, args: process.env.HEADED ? [] : ["-headless"], prefs: phone ? { "general.useragent.override": ZALO, "dom.storage.enabled": false } : { "media.autoplay.default": 0, "webgl.force-enabled": true } } }
      : { "webkitgtk:browserOptions": { binary: "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser", args: ["--automation", ...(phone ? [`--user-agent=${ZALO}`, "--enable-html5-local-storage=false"] : [])] } };
    const s = await wd("POST", "/session", { capabilities: { alwaysMatch: caps } });
    const p = new Page();
    p.s = `/session/${s.sessionId}`;
    p.name = `${kind} ${s.capabilities.browserVersion}`;
    await wd("POST", `${p.s}/window/rect`, phone ? { width: 500, height: 844 } : { width: 1366, height: 850 }).catch(() => {});
    return p;
  }
  go(url) { return wd("POST", `${this.s}/url`, { url }).then(() => this.js("window.__e=[];addEventListener('error',e=>__e.push(String(e.message)));addEventListener('unhandledrejection',e=>__e.push(String(e.reason)))")); }
  js(script, ...args) { return wd("POST", `${this.s}/execute/sync`, { script, args }); }
  async find(css, text) {
    const v = await this.js("return [...document.querySelectorAll(arguments[0])].find(e=>e.checkVisibility()&&(!arguments[1]||(e.getAttribute('aria-label')||e.textContent).includes(arguments[1])))||null", css, text ?? null);
    return v && Object.values(v)[0];
  }
  async wait(css, text, ms = 15000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) { const e = await this.find(css, text); if (e) return e; }
    throw new Error(`${this.name}: no ${css} "${text ?? ""}" on: ${(await this.js("return document.body.innerText")).slice(0, 200)}`);
  }
  /** a real pointer click; waits out transitions, and says what is in the way */
  async click(css, text, ms) {
    const el = await this.wait(css, text, ms);
    for (let k = 0; ; k++) {
      try { return await wd("POST", `${this.s}/element/${el}/click`, {}); } catch (e) {
        if (k === 8) throw new Error(`${css} "${text ?? ""}": ${e.message} ${await this.js("const b=arguments[0],r=b.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return JSON.stringify([r.x,r.y,r.width,r.height,innerWidth,innerHeight,h===b,h&&h.outerHTML.slice(0,120)])", { "element-6066-11e4-a52e-4f735466cecf": el })}`);
        await sleep(250);
      }
    }
  }
  async type(css, text) { return wd("POST", `${this.s}/element/${await this.wait(css)}/value`, { text }); }
  async fits() { return this.js("return document.documentElement.scrollWidth<=innerWidth+1"); }
  errors() { return this.js("return window.__e||[]"); }
  async shot(name) { if (shots) writeFileSync(`${shots}/${kind}-${name}.png`, Buffer.from(await wd("GET", `${this.s}/screenshot`), "base64")); }
  close() { return wd("DELETE", this.s).catch(() => {}); }
}
const T = 25;
const QUIZ = { harre: 1, title: "Trình duyệt", questions: [
  { type: "choice", prompt: "Câu đầu tiên hỏi gì?", timeSec: T, points: "double", choices: [{ text: "Đúng", correct: true }, { text: "Sai" }, { text: "Không rõ" }, { text: "Cả ba" }] },
  { type: "multi", prompt: "Chọn hai số chẵn", timeSec: T, choices: [{ text: "2", correct: true }, { text: "4", correct: true }, { text: "5" }] },
  { type: "text", prompt: "Thủ đô của Việt Nam?", timeSec: T, accept: ["Hà Nội"] },
] };
function raw(room) {
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`), h = { view: null, send: (m) => ws.send(JSON.stringify(m)) };
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "host") h.view = m.view; if (m.t === "more") setTimeout(() => h.send({ t: "flush" }), m.ms); };
  h.until = async (f, what, ms = 40000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(30)) if (h.view && f(h.view)) return; throw new Error(`stuck: ${what} (${h.view?.phase})`); };
  return h;
}
const room = async () => (await fetch(`${BASE}/api/rooms`, { method: "POST", body: JSON.stringify({ quiz: QUIZ, settings: { introMs: 800, closedMs: 500 } }) })).json();
function bot(code, i) {
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${code}?role=play`), done = new Set();
  ws.onopen = () => ws.send(JSON.stringify({ t: "join", name: `Bạn ${i}` }));
  ws.onmessage = (e) => { const v = JSON.parse(e.data).view, q = v?.question; if (v?.phase !== "open" || done.has(q.qid)) return; done.add(q.qid); setTimeout(() => ws.send(JSON.stringify({ t: "answer", qid: q.qid, value: q.type === "multi" ? ["a"] : q.type === "text" ? "Huế" : "b", elapsed: 900 })), 1200); };
  return ws;
}

async function phone() {
  const r = await room(), h = raw(r), p = await Page.open(true);
  console.log(`--- phone, ${p.name}`);
  try {
    await p.go(`${BASE}/`);
    check((await p.js("return navigator.userAgent")).includes("Zalo"), "user agent of Zalo");
    check(await p.js("try{localStorage.setItem('a','1');return localStorage.getItem('a')!=='1'}catch(e){return true}"), "storage is blocked");
    await p.type("#code", r.code);
    await p.click("button[type=submit]");
    await p.type("#name", "Nguyễn Thị Ánh Dương");
    await p.click("button[type=submit]");
    await p.wait("p", vi["lobby.phoneWaiting"]);
    await h.until((v) => v.players.length === 1, "the phone in the lobby");
    check(h.view.players[0].name === "Nguyễn Thị Ánh Dương", "joined with a full Vietnamese name");
    check(await p.fits(), "lobby fits");
    await p.wait("canvas[data-ready]");
    await p.shot("phone-lobby");
    check(!(await p.js("return performance.getEntriesByType('resource').some(e=>e.name.includes('/sfx/'))")), "silent, and no sound file loaded, until the speaker button is pressed");
    const speaker = `[aria-label="${vi["settings.sound"]}"]`;
    await p.js("const A=window.AudioContext||window.webkitAudioContext;window.AudioContext=class extends A{constructor(o){super(o);window.__ctx=this}}");
    await p.click(speaker);
    const state = async (want) => { for (let k = 0; k < 40; k++) { if ((await p.js("return window.__ctx&&__ctx.state")) === want) return true; await sleep(50); } return false; };
    if (await state("running")) {
      await p.js("__ctx.suspend()"); await state("suspended");
      await p.js("document.dispatchEvent(new Event('visibilitychange'))");
      const byTab = await state("running");
      await p.js("__ctx.suspend()"); await state("suspended");
      await p.click("footer");
      check(await state("running"), `sound comes back at the next tap after an interruption (${byTab ? "and" : "not"} by returning to the tab alone)`);
    } else check(false, `audio does not start: ${await p.js("return window.__ctx?__ctx.state:'no context'")}`);
    const b = [1, 2].map((i) => bot(r.code, i));
    await h.until((v) => v.players.length === 3, "bots");
    h.send({ t: "start" });
    await p.click("[data-pad]:enabled", null, 20000);
    await p.wait("[data-pad][data-me]");
    await h.until((v) => v.answered >= 1 || v.phase !== "open", "the answer");
    await p.go(`${BASE}/#${await p.js("return location.hash.slice(1)")}`);
    await p.js("location.reload()");
    await p.wait("footer", "Nguyễn Thị");
    check(!(await p.find("#name")), "reload with blocked storage: still the same person");
    await h.until((v) => v.phase === "reveal", "reveal");
    h.send({ t: "next" });
    await p.wait("[data-testid=result]");
    check(h.view.players[0].score > 1000, `×2 answer counted: ${h.view.players[0].score}`);
    check(await p.fits(), "result fits");
    await p.wait("canvas[data-ready]");
    await p.shot("phone-result");
    h.send({ t: "next" });
    await p.click("[data-pad]:enabled", "A", 20000);
    await p.click("[data-pad]:enabled", "B");
    await p.shot("phone-multi");
    await p.click("[data-confirm]");
    await h.until((v) => v.phase === "reveal", "reveal 2");
    h.send({ t: "next" }); await sleep(200); h.send({ t: "next" });
    await p.wait("input:enabled", null, 20000);
    await p.type("input:enabled", "hà nội");
    await p.click("button[type=submit]:enabled");
    await h.until((v) => v.phase === "reveal", "reveal 3");
    check(h.view.reveal.correctCount === 1, "typed answer judged right");
    h.send({ t: "next" }); await sleep(200); h.send({ t: "next" });
    await h.until((v) => v.phase === "podium", "podium");
    check(h.view.podium[0].name === "Nguyễn Thị Ánh Dương", "first place");
    await sleep(500);
    check((await p.js("return document.body.innerText")).includes("1"), "phone shows its place");
    check(await p.fits(), "end screen fits");
    check((await p.errors()).length === 0, `no script errors ${await p.errors()}`);
    b.forEach((x) => x.close());
  } catch (e) { check(false, e.message); await p.shot("phone-stuck"); }
  await p.close();
}

async function host() {
  const p = await Page.open(false);
  console.log(`--- host, ${p.name}`);
  try {
    await p.go(`${BASE}/host${process.env.HEADED ? "?gl" : ""}`);
    await sleep(600);
    await p.shot("host-home");
    await p.click("button", `${vi["home.play"]} ${vi["home.sample"]}`);
    await p.click("button", vi["mode.classic.name"]);
    const code = (await p.js("return document.querySelector('[data-testid=code]')?.textContent").then(async (c) => c ?? (await p.wait("[data-testid=code]"), p.js("return document.querySelector('[data-testid=code]').textContent")))).trim();
    const bots = [1, 2, 3, 4, 5].map((i) => bot(code, i));
    await p.wait("*", "Bạn 5");
    await sleep(800);
    await p.shot("host-lobby");
    check(await p.js("return !!document.createElement('canvas').getContext('webgl2')") !== null, `WebGL here: ${await p.js("return !!document.createElement('canvas').getContext('webgl2')")}`);
    const seen = new Set();
    await p.click("[data-primary]");
    for (const [end, i] = [Date.now() + 140000, 0]; Date.now() < end; ) {
      const v = await p.js("const s=document.querySelector('[data-stage]');return {q:document.body.innerText.slice(0,40),podium:document.body.innerText.includes(arguments[0]),tag:document.body.innerText.includes(arguments[1]),primary:!!document.querySelector('[data-primary]:enabled'),fit:document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1}", vi["podium.title"], vi["q.correct"] ?? "Đáp án đúng");
      if (!v.fit) check(false, `host overflows at ${v.q}`);
      // the first slide of the sample only tells the rules; the big outlined number comes with the question after it
      if (!seen.has("q") && (await p.js("return [...document.querySelectorAll('[data-stage] svg,[data-stage] [style*=filter]')].length>0||document.body.innerText.includes('2 / 8')||document.body.innerText.includes('2/8')"))) { for (let k = 0; k < 4; k++) await p.shot(`host-number${k}`); await sleep(2000); await p.shot("host-question"); seen.add("q"); }
      if (v.tag && !seen.has("tag")) { await sleep(1200); await p.shot("host-reveal"); seen.add("tag"); }
      if (v.podium) { seen.add("podium"); break; }
      const b = await p.find("[data-primary]:enabled");
      if (b) await wd("POST", `${p.s}/element/${b}/click`, {}).catch(() => {});
      await sleep(350);
    }
    check(seen.has("tag") && seen.has("podium"), `sample quiz played to the podium (${[...seen]})`);
    await sleep(1500);
    await p.shot("host-podium");
    check((await p.errors()).length === 0, `no script errors ${await p.errors()}`);
    bots.forEach((x) => x.close());
  } catch (e) { check(false, e.message); await p.shot("host-stuck"); }
  await p.close();
}

await sleep(700);
try { await phone(); if (kind === "firefox" && !process.env.PHONE_ONLY) await host(); } catch (e) { check(false, `${e.message}\n${log}`); }
console.log(`${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
