/** A cheap phone: the CPU slowed 4 and 6 times. Every tap in the hall, the wardrobe and while answering paints within 100 ms, and nothing blocks for 200 ms. */
import { expect, test } from "@playwright/test";
import { BASE, createRoom, vi } from "./m1.helpers";

const C = [{ text: "a", correct: true }, { text: "b", correct: true }, { text: "c" }, { text: "d" }];
const quiz = { harre: 1, title: "Máy chậm", questions: [
  { type: "choice", prompt: "1", timeSec: 60, choices: C.map((c, i) => ({ text: c.text, correct: i === 0 })) },
  { type: "multi", prompt: "2", timeSec: 60, points: "double", choices: C },
  { type: "order", prompt: "3", timeSec: 60, items: ["a", "b", "c", "d"] },
  { type: "choice", prompt: "4", timeSec: 60, choices: C.map((c, i) => ({ text: c.text, correct: i === 0 })) },
] };

for (const slow of [4, 6])
  test(`taps on a phone ${slow}× slower`, async ({ browser }) => {
    const room = await createRoom({ quiz, settings: { introMs: 600, closedMs: 300 } });
    const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`);
    let v: { phase: string; qi: number; players: unknown[] } | null = null;
    ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.t === "host") v = m.view; if (m.t === "more") setTimeout(() => ws.send('{"t":"flush"}'), m.ms); };
    const at = (phase: string, qi: number) => expect.poll(() => v && `${v.phase} ${v.qi}`, { timeout: 15_000 }).toBe(`${phase} ${qi}`);
    const next = () => ws.send('{"t":"next"}');
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    await p.addInitScript(() => {
      const w = window as unknown as { taps: { name: string; ms: number }[]; long: number[] };
      w.taps = []; w.long = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (["pointerdown", "pointerup", "click"].includes(e.name)) w.taps.push({ name: e.name, ms: e.duration }); }).observe({ type: "event", durationThreshold: 16, buffered: true } as PerformanceObserverInit);
      new PerformanceObserver((l) => { for (const e of l.getEntries()) w.long.push(e.duration); }).observe({ type: "longtask", buffered: true });
    });
    await (await ctx.newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: slow });
    await p.goto(`/#${room.code}`);
    await p.getByLabel(vi["join.nameLabel"]).fill("Máy chậm");
    await p.getByRole("button", { name: vi["join.nameSubmit"] }).click();
    await expect.poll(() => v?.players.length, { timeout: 15_000 }).toBe(1);
    const slowest = async (what: string) => {
      await p.waitForTimeout(300);
      const t = await p.evaluate(() => (window as unknown as { taps: { ms: number }[] }).taps.splice(0).map((x) => x.ms));
      console.log(`${slow}× ${what}: ${t.length} tap events, slowest ${Math.max(...t)} ms`);
      expect(t.length, what).toBeGreaterThan(0);
      expect(Math.max(...t), what).toBeLessThanOrEqual(100);
    };
    const map = p.getByTestId("hall-map");
    await expect(map).toBeVisible({ timeout: 15_000 });
    await p.waitForTimeout(2500); // the page has settled
    await p.evaluate(() => { (window as unknown as { taps: unknown[] }).taps.length = 0; });
    const box = (await map.boundingBox())!;
    for (const [x, y] of [[0.3, 0.8], [0.7, 0.6], [0.5, 0.9]] as const) { await map.tap({ position: { x: box.width * x, y: box.height * y } }); await p.waitForTimeout(150); }
    await slowest("hall map");
    await p.locator("[data-emote=twist]").tap();
    await p.locator("[data-emote=wave]").tap();
    await slowest("dances");
    await p.getByRole("button", { name: vi["hall.wear"] }).tap();
    await expect(p.getByTestId("wardrobe")).toBeVisible();
    await p.waitForTimeout(1500);
    await p.getByRole("tab", { name: vi["avatar.hat"] }).tap();
    await p.getByRole("button", { name: `${vi["avatar.hat"]} 2`, exact: true }).tap();
    await p.getByRole("button", { name: vi["avatar.random"] }).tap();
    await slowest("wardrobe");
    ws.send('{"t":"start"}');
    await p.evaluate(() => { const w = window as unknown as { taps: unknown[]; long: unknown[] }; w.taps.length = w.long.length = 0; });
    const pad = (i: number) => p.locator("[data-pad]").nth(i);
    for (let qi = 0; qi < 4; qi++) {
      if (qi === 1) { await at("boost", 1); next(); }
      await at("open", qi);
      await expect(pad(0)).toBeEnabled();
      if (qi === 0 || qi === 3) await pad(qi ? 1 : 0).tap();
      else {
        for (const i of qi === 1 ? [0, 1] : [2, 0, 3, 1]) await pad(i).tap();
        await p.locator("[data-confirm]").tap();
      }
      await at("reveal", qi);
      await p.waitForTimeout(300);
      if (qi < 3) { next(); await at("board", qi); await p.waitForTimeout(400); next(); }
    }
    const r = await p.evaluate(() => { const w = window as unknown as { taps: { name: string; ms: number }[]; long: number[] }; return { taps: w.taps.map((x) => x.ms).sort((a, b) => b - a), long: w.long.sort((a, b) => b - a) }; });
    console.log(`${slow}×: ${r.taps.length} tap events, slowest ${r.taps.slice(0, 4)} ms; long tasks ${r.long.slice(0, 4).map(Math.round)} ms`);
    expect(r.taps.length).toBeGreaterThan(0);
    expect(r.taps[0]).toBeLessThanOrEqual(100);
    expect(r.long[0] ?? 0).toBeLessThanOrEqual(200);
    ws.close();
    await ctx.close();
  });
