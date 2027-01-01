/** Five games in one room through `switch`, with every 3D scene on: one WebGL context at a time, and the heap and the GPU's
 * geometries and textures at the lobby stay where they were. Every mode is opened once before the count starts: the first time loads its code, and that stays. */
import { test, expect, type Page } from "@playwright/test";
import { BASE, Bot, SAMPLE, createRoom, hostPage, rejoin, vi, watch } from "./m1.helpers";

type Win = Window & { live?: { kind: string; stage: { counters(): { geometries: number; textures: number } } }; gls: WeakRef<WebGL2RenderingContext>[] };
const WARM = ["tug", "race", "team"] as const;
const MODES = ["classic", "tug", "race", "team", "classic"] as const;

async function heap(p: Page) {
  const c = await p.context().newCDPSession(p);
  await c.send("Performance.enable");
  for (let i = 0; i < 2; i++) await c.send("HeapProfiler.collectGarbage");
  const { metrics } = await c.send("Performance.getMetrics");
  await c.detach();
  return metrics.find((m) => m.name === "JSHeapUsedSize")!.value / 1048576;
}

test("five games in a row: memory and GPU resources stay flat", async ({ browser }) => {
  test.setTimeout(400_000);
  const errors: string[] = [];
  const quiz = { ...SAMPLE, questions: SAMPLE.questions.slice(0, 3) };
  const settings = { introMs: 300, closedMs: 200 };
  const room = await createRoom({ mode: "classic", quiz, settings });
  const host = await hostPage(browser, room, { motion: "high" }, { width: 960, height: 540 });
  await host.context().addInitScript(() => {
    const w = window as unknown as Win;
    w.gls = [];
    const get = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) {
      const g = get.apply(this, a);
      if (a[0] === "webgl2" && g && !w.gls.some((r) => r.deref() === g)) w.gls.push(new WeakRef(g as WebGL2RenderingContext));
      return g;
    } as never;
  });
  watch(host, "host", errors);
  await host.goto("/host?gl");
  await rejoin(host);
  const bots = Array.from({ length: 12 }, (_, i) => new Bot(room.code, `Bạn ${i + 1}`, i % 4 ? "right" : "mixed", i));
  for (const b of bots) await b.connect();

  const seen = new Set<string>();
  let most = 0;
  const look = async () => {
    const r = await host.evaluate(() => { const w = window as unknown as Win; return { kind: w.live?.kind, n: w.gls.filter((r) => r.deref()?.isContextLost() === false).length }; });
    if (r.kind) seen.add(r.kind);
    most = Math.max(most, r.n);
  };
  const lobby = async () => {
    await expect(host.getByRole("button", { name: vi["lobby.hostStart"] })).toBeVisible();
    await expect.poll(() => host.evaluate(() => (window as unknown as Win).live?.kind), { timeout: 30_000 }).toBe("hall");
    await host.waitForTimeout(2500);
    const g = await host.evaluate(() => { const c = (window as unknown as Win).live!.stage.counters(); return [c.geometries, c.textures] as const; });
    return { heap: await heap(host), geometries: g[0], textures: g[1] };
  };
  const cmd = async (o: object) => {
    const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`);
    await new Promise((r) => ws.addEventListener("open", r));
    ws.send(JSON.stringify(o));
    await host.waitForTimeout(300);
    ws.close();
  };
  // measured in the lobby of the plain quiz, with the same twelve players each time
  await lobby();
  const at: Awaited<ReturnType<typeof lobby>>[] = [];
  for (const mode of [...WARM, ...MODES]) {
    if (mode !== "classic") await cmd({ t: "switch", mode });
    if (mode === "race") await cmd({ t: "raceLine", ids: bots.slice(0, 8).map((b) => b.playerId) });
    await cmd({ t: "start" });
    for (const end = Date.now() + 60_000; bots[0]!.view?.phase !== "podium"; ) {
      if (Date.now() > end) throw new Error(`${mode}: stuck in ${bots[0]!.view?.phase}`);
      await look();
      const ph = bots[0]!.view?.phase;
      if ((mode === "tug" || mode === "race") && ph === "open") { await host.waitForTimeout(3000); await look(); await cmd({ t: "endQuestion" }); }
      if (ph === "board") await host.waitForTimeout(3000); // the rare moment, then the board
      if (ph === "board" || ph === "reveal" || ph === "explain" || ph === "boost" || bots[0]!.view.question?.type === "info") { await look(); await cmd({ t: "next" }); }
      await host.waitForTimeout(200);
    }
    await expect.poll(async () => { await look(); return host.evaluate(() => (window as unknown as Win).live?.kind ?? ""); }, { timeout: 30_000 }).not.toBe("hall");
    // the film, or the last pull of the rope; then the prints on the table, with nothing running behind them
    if (mode !== "tug") await expect.poll(async () => { await look(); return host.evaluate(() => (window as unknown as Win).live?.kind ?? ""); }, { timeout: 30_000 }).toBe("cine");
    await host.waitForTimeout(3000);
    await look();
    await host.keyboard.press("Space");
    await expect(host.locator("[data-testid=prints][data-still]")).toBeVisible({ timeout: 30_000 });
    await expect(host.locator("[data-live]")).toHaveCount(0);
    await cmd({ t: "switch", mode: "classic" });
    at.push(await lobby());
  }
  console.log(at.map((x) => `${x.heap.toFixed(1)} MB, ${x.geometries} geometries, ${x.textures} textures`).join("\n"), `\nscenes: ${[...seen].join(" ")}; contexts alive at most ${most}`);
  expect([...seen].sort()).toEqual(expect.arrayContaining(["cine", "hall", "race", "tug"]));
  expect(most).toBeLessThanOrEqual(1);
  for (const k of ["heap", "geometries", "textures"] as const) expect(Math.abs(at[7]![k] / at[2]![k] - 1), k).toBeLessThan(0.1);
  for (const b of bots) b.close();
  expect(errors).toEqual([]);
});
