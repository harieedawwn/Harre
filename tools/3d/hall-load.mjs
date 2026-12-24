#!/usr/bin/env node
/** 45 people dancing in the hall: triangles, draw calls, and the milliseconds of script a frame takes on a processor four times slower, at every quality level. */
import { browser as launch, openCase } from "./scenes-open.mjs";
const DANCES = ["twist", "chicken", "egypt", "cabbage", "salsa", "monkey", "hippo", "bear"];
const b = await launch(), { page } = await openCase(b, "lobby-45");
let bad = 0;
await page.evaluate((D) => { const s = window.live.scene; let i = 0; for (const o of s.ones.values()) s.dance(o, D[i++ % 3 ? i % 8 : 0]); window.liveStep(1.5, false); }, DANCES);
const cdp = await page.context().newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
for (const level of [0, 4, 5, 6]) {
  const r = await page.evaluate((lv) => {
    const { stage: st, scene } = window.live, ms = [];
    st.setLevel(lv);
    let skel = 0;
    const sk = [...scene.ones.values()].map((o) => o.av.mesh.skeleton), up = sk.map((s) => s.update);
    sk.forEach((s, i) => (s.update = function () { skel++; return up[i].call(this); }));
    for (let i = 0; i < 90; i++) { const t = performance.now(); st.time += 1 / 60; st.hooks.forEach((f) => f(1 / 60, st.time)); st.scene.updateMatrixWorld(); ms.push(performance.now() - t); }
    st.step(0);
    sk.forEach((s, i) => (s.update = up[i]));
    ms.sort((a, b) => a - b);
    return { med: ms[45], p95: ms[85], every: st.every, people: scene.people().length, c: st.counters(), skel, dpr: st.renderer.getPixelRatio(), beat: [...scene.ones.values()].filter((o) => o.av.beat !== null).length };
  }, level);
  const ok = r.c.triangles <= 350_000 && r.c.calls <= 200 && r.people === 45 && r.skel <= 45 && r.med < 16;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} level ${level}: poses every ${r.every} frame(s), resolution ×${r.dpr}, script ${r.med.toFixed(1)} ms (p95 ${r.p95.toFixed(1)}) at a quarter speed, ${(r.c.triangles / 1000).toFixed(0)}k triangles, ${r.c.calls} calls, ${r.skel} skeleton updates for ${r.people} people, ${r.beat} in step`);
}
await b.close();
process.exit(bad ? 1 : 0);
