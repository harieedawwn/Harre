#!/usr/bin/env node
/**
 * What a cutscene costs, on the built /cine.html (`npm run build` first; serves apps/web/dist itself).
 *   node tools/3d/cine/load.mjs           one run in real time on a page 6× slower: tasks over 50 ms from the first picture to the end, strong and weak machine
 *   node tools/3d/cine/load.mjs --memory  heap, geometries, textures, programs after each of 12 runs that fill the caches (faces, bodies) and five more
 */
import { spawn } from "node:child_process";
import { join } from "node:path";
import { ROOT } from "../lib.mjs";
import { browse } from "../page.mjs";

const RUNS = Number(process.env.RUNS ?? 17);
const PORT = 5300 + Math.floor(Math.random() * 400), U = `http://127.0.0.1:${PORT}/cine.html?gl`;
const srv = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: join(ROOT, "apps/web"), stdio: "ignore", detached: true });
process.once("exit", () => { try { process.kill(-srv.pid); } catch { /* gone */ } });
for (let i = 0; i < 60 && !(await fetch(U).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
let bad = 0;
async function run(weak) {
  const b = await browse(), page = await b.newPage({ viewport: { width: 640, height: 480 } }), cdp = await page.context().newCDPSession(page);
  await page.addInitScript(() => { window.tasks = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.tasks.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true }); });
  // drawing on the processor stands in for a graphics card here; waiting for its picture is not the page's own work (as in tools/slow.mjs)
  const reads = [];
  cdp.on("Tracing.dataCollected", (m) => { for (const e of m.value) if (e.ph === "X" && e.name === "GLES2::ReadPixels") reads.push([e.ts / 1000, (e.ts + e.dur) / 1000]); });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.goto(`${U}&slow=${weak ? "on" : "off"}&as=silly&p=5`);
  await page.waitForFunction(() => window.live?.kind === "cine" && document.querySelector("[data-live][data-on]"), null, { timeout: 60_000 });
  await cdp.send("Performance.enable");
  const zero = (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "Timestamp").value * 1000 - (await page.evaluate(() => performance.now()));
  await cdp.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["gpu"] } });
  const from = await page.evaluate(() => { const s = window.live.scene; window.n = 0; window.live.stage.each(() => window.n++); return [performance.now(), s.t]; });
  await page.waitForFunction(() => window.live.scene.done, null, { timeout: 60_000, polling: 250 });
  const [to, tasks, frames] = await page.evaluate(() => [performance.now(), window.tasks, window.n]);
  const over = new Promise((ok) => cdp.once("Tracing.tracingComplete", ok));
  await cdp.send("Tracing.end");
  await over;
  const own = tasks.filter(([t]) => t >= from[0] && t < to - 100).map(([t, ms]) => [t, ms - reads.reduce((n, [a, z]) => n + Math.max(0, Math.min(z - zero, t + ms) - Math.max(a - zero, t)), 0)]).sort((a, b) => b[1] - a[1]);
  const long = own.filter(([, ms]) => ms > 50);
  if (long.length) bad++;
  console.log(`${long.length ? "FAIL" : "ok  "} 6× slower, ${weak ? "weak" : "strong"} machine: ${((to - from[0]) / 1000).toFixed(1)} s for ${(12.6 - from[1]).toFixed(1)} s of scene, ${frames} pictures, ${own.length} tasks seen, longest own work ${(own[0]?.[1] ?? 0).toFixed(0)} ms; over 50 ms: ${long.map(([t, ms]) => `${ms.toFixed(0)} @${((t - from[0]) / 1000 + from[1]).toFixed(1)}`).join(", ") || "none"}`);
  await b.close();
}
async function memory() {
  const b = await browse(), page = await b.newPage({ viewport: { width: 640, height: 480 } }), cdp = await page.context().newCDPSession(page), rows = [];
  await page.goto(`${U}&slow=off`);
  await cdp.send("Performance.enable");
  const NAT = ["shy", "silly", "cool", "confident"];
  for (let i = 0; i < RUNS; i++) {
    await page.waitForFunction((n) => window.live?.kind === "cine" && !window.live.used && document.querySelector("[data-live][data-on]"), i, { timeout: 60_000 });
    // the whole scene goes by, ten pictures a second of it
    rows.push(await page.evaluate(async () => { const { stage, scene } = window.live; stage.run(false); for (let t = 0; t < scene.secs; t += 0.4) { scene.t = t; stage.step(0); await new Promise((r) => setTimeout(r)); } const i = stage.renderer.info; window.live.used = true; return [i.memory.geometries, i.memory.textures, i.programs.length]; }));
    for (let k = 0; k < 2; k++) await cdp.send("HeapProfiler.collectGarbage");
    rows[i].push((await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "JSHeapUsedSize").value / 1048576);
    await page.locator("select").nth(1).selectOption(NAT[i % 4]);
  }
  console.log(rows.map((r) => `${r[0]} geometries, ${r[1]} textures, ${r[2]} programs, heap ${r[3].toFixed(1)} MB`).join("\n"));
  const same = (k) => Math.max(...rows.slice(12).map((r) => r[k])) / Math.min(...rows.slice(12).map((r) => r[k])) - 1;
  const flat = Math.abs(rows.at(-1)[3] / rows[12][3] - 1) < 0.05 && same(1) === 0 && same(2) === 0 && rows.at(-1)[0] === rows[12][0];
  if (!flat) bad++;
  console.log(flat ? "ok   flat" : "FAIL not flat");
  await b.close();
}
if (process.argv.includes("--memory")) await memory();
else for (const w of [false, true]) await run(w);
process.exit(bad ? 1 : 0);
