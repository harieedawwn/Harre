#!/usr/bin/env node
/**
 * A whole lesson on a slow machine: home → lobby (45) → ×2 card → question → board → rare moment → tug → race → film → prints → hall, on the
 * built app with a made-up room socket. Needs `npm run build` and the server on :8787.
 *   node --experimental-transform-types tools/slow.mjs [--rate 6] [--flat] [--weak] [--trace] [--only tug,race]
 * After the lobby is there: no task over 200 ms while something on the screen moves, none over 1 s at all, and every timed part is seen from
 * its beginning. --flat = the screens without 3D, --weak = "Máy yếu" on, --trace = which functions the long tasks spend their time in.
 */
import { createRequire } from "node:module";
import { GAMES as ALL } from "./slow-views.ts";
const { chromium } = createRequire(new URL("../apps/web/package.json", import.meta.url))("@playwright/test");
const { context, open } = await import("../apps/web/e2e/states.ts");
const has = (x) => process.argv.includes(`--${x}`), arg = (x, d) => (has(x) ? Number(process.argv[process.argv.indexOf(`--${x}`) + 1]) : d);
const RATE = arg("rate", 6), FLAT = has("flat"), MOVING = 200, EVER = 1000;
const only = has("only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
const GAMES = ALL.filter((g, i) => !i || !only || only.some((o) => g.name === o || (g.name.startsWith(o) && /[A-Z0-9]/.test(g.name[o.length]))));

const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
// small on purpose: the picture is drawn by the processor here, and this is about the page's own work
const ctx = await context(b, { width: 640, height: 360, motion: "high" }, false);
if (has("weak")) await ctx.addInitScript(() => localStorage.setItem("harre.host.prefs", JSON.stringify({ ...JSON.parse(localStorage.getItem("harre.host.prefs") ?? "{}"), slow: "on" })));
await ctx.addInitScript(() => {
  const w = (window.slow = { part: "start", tasks: [], frames: [], starts: [] });
  /** is something moving that the class watches? asked at every frame, so a task is judged by the frame before it */
  const moving = () => {
    for (const a of document.getAnimations()) {
      const t = a.effect?.getComputedTiming();
      if (a.playState === "running" && t && t.endTime !== Infinity && t.progress !== null && t.localTime >= t.delay && t.localTime < t.endTime) return a.animationName ?? a.transitionProperty ?? a.id ?? "animation";
    }
    if (window.gsap?.globalTimeline.getChildren(true, true, false).some((x) => x.isActive() && x.duration() > 0)) return "gsap";
    if (document.querySelector("[data-live][data-on], [data-ready=true] canvas")) return "3D";
    return "";
  };
  let n = 0, last = "";
  const tick = (t) => { if (n++ % 2 === 0) last = moving(); w.frames.push([t, w.part, last]); if (w.frames.length > 40000) w.frames.splice(0, 20000); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) w.tasks.push({ at: e.startTime, ms: e.duration }); }).observe({ type: "longtask", buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) for (const s of e.scripts) if (s.duration > 60) w.starts.push({ at: s.startTime, ms: s.duration, what: `${s.invoker} ${s.sourceFunctionName || ""}@${s.sourceURL.split("/").pop()}:${s.sourceCharPosition} layout ${Math.round(s.forcedStyleAndLayoutDuration)}` }); }).observe({ type: "long-animation-frame", buffered: true });
});
const { page, push } = await open(ctx, "host", () => GAMES[0].view(), FLAT ? "" : "?gl");
page.on("pageerror", (e) => errors.push(String(e)));
const errors = [], notes = [];
const cdp = await ctx.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: RATE });
if (has("trace")) { await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 2000 }); await cdp.send("Profiler.start"); }
// Without a graphics card the browser reads the canvas back at every picture and the page stands still until the processor has drawn it
// (GLES2::ReadPixels while the layers are updated). A laptop with any graphics chip never does that: this waiting is counted apart.
const reads = [];
cdp.on("Tracing.dataCollected", (m) => { for (const e of m.value) if (e.ph === "X" && e.name === "GLES2::ReadPixels") reads.push([e.ts / 1000, (e.ts + e.dur) / 1000]); });
await cdp.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["gpu"] } });
const part = (p) => page.evaluate((x) => { window.slow.part = x; }, p);
await part("home");
await page.locator("[data-quiz], button").first().waitFor({ timeout: 60_000 });
await page.waitForTimeout(2500);
// the room this tab runs: a reload finds it
await page.evaluate(() => sessionStorage.setItem("harre.host.here", JSON.stringify({ code: "482951", hostKey: "k" })));
await page.reload();
const began = Date.now();
// performance.now() of the page on the profiler's clock
await cdp.send("Performance.enable");
const zero = (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "Timestamp").value * 1000 - (await page.evaluate(() => performance.now()));
for (const step of GAMES) {
  await part(step.name);
  if (step !== GAMES[0]) push(step.view());
  const t = Date.now();
  if (step.until) {
    const ok = await page.waitForFunction(step.until, null, { timeout: 45_000 }).then(() => true, () => false);
    if (!ok) errors.push(`${step.name}: never got there`);
  }
  if (step.probe && !FLAT) { const p = await page.evaluate(step.probe); if (p) notes.push(`${step.name}: ${p}`); }
  await page.waitForTimeout(Math.max(200, step.ms - (step.after ? 0 : Date.now() - t)));
}
const ended = await page.evaluate(() => performance.now()); // closing the recordings stops the page too
const { profile } = has("trace") ? await cdp.send("Profiler.stop") : {};
const traced = new Promise((ok) => cdp.once("Tracing.tracingComplete", ok));
await cdp.send("Tracing.end");
await traced;
const r = await page.evaluate(() => window.slow);
await b.close();

const all = r.tasks.filter((t) => t.at + t.ms < ended).map((t) => {
  const f = r.frames.findLast((x) => x[0] < t.at) ?? [0, "start", ""];
  const drawn = reads.reduce((n, [a, z]) => n + Math.max(0, Math.min(z - zero, t.at + t.ms) - Math.max(a - zero, t.at)), 0);
  return { ...t, ms: t.ms - drawn, raw: t.ms, part: f[1], moving: f[2], who: r.starts.filter((s) => s.at < t.at + t.ms && s.at + s.ms > t.at).sort((a, b) => b.ms - a.ms)[0]?.what ?? "" };
});
const lobby = r.frames.find((f) => f[1] === GAMES[1].name)?.[0] ?? Infinity;
const late = all.filter((t) => t.at >= lobby).sort((a, b) => b.ms - a.ms);
const bad = late.filter((t) => t.ms > EVER || (t.moving && t.ms > MOVING));
const line = (t) => `${String(Math.round(t.ms)).padStart(5)} ms ${t.raw - t.ms > 5 ? `(+${Math.round(t.raw - t.ms)})` : ""}`.padEnd(17) + `${t.part.padEnd(12)} ${bad.includes(t) ? "TOO LONG" : "ok      "} ${(t.moving || "still").padEnd(12)} ${t.who}`;
console.log(`${RATE}× slower, ${FLAT ? "flat" : "3D"}, ${Math.round((Date.now() - began) / 1000)} s, ${all.length} long tasks; the ten longest after the lobby (+ waiting for the software picture):`);
late.slice(0, 10).forEach((t) => console.log(line(t)));
for (const t of bad.slice(0, 25).filter((t) => !late.slice(0, 10).includes(t))) console.log(line(t));
console.log(`before that: ${all.filter((t) => t.at < lobby).sort((a, b) => b.ms - a.ms).slice(0, 4).map((t) => `${Math.round(t.ms)} ms ${t.part}`).join(", ")}`);
for (const n of notes) console.log(n);
if (profile) {
  // where the longest tasks spend their time: self and total by function, positions in the built files
  const node = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const nameOf = (n) => `${n.callFrame.functionName || "?"}@${n.callFrame.url.split("/").pop().replace(/-[\w-]{8}\.js/, "")}:${n.callFrame.columnNumber}`;
  for (const task of late.slice(0, arg("tasks", 14))) {
    const self = new Map(), total = new Map(), add = (m, k, d) => m.set(k, (m.get(k) ?? 0) + d);
    let t = profile.startTime;
    profile.samples.forEach((id, i) => {
      t += profile.timeDeltas[i];
      const at = t / 1000 - zero, d = profile.timeDeltas[i] / 1000;
      if (at < task.at || at > task.at + task.raw) return;
      add(self, nameOf(node.get(id)), d);
      const seen = new Set();
      for (let x = id; x; x = up.get(x)) { const k = nameOf(node.get(x)); if (!seen.has(k)) seen.add(k), add(total, k, d); }
    });
    const top = (m, n) => [...m].filter(([k]) => !/^\(root/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `${Math.round(v)} ${k}`).join(" | ");
    console.log(`\n${line(task)}\n  total ${top(total, 26)}\n  self ${top(self, 10)}`);
  }
}
for (const e of errors) console.log("FAIL", e);
console.log(bad.length || errors.length ? `${bad.length} tasks too long, ${errors.length} errors` : "ok");
process.exit(bad.length || errors.length ? 1 : 0);
