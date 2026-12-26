/** Full screen on the projector and the bar that folds away. */
import { expect, test } from "@playwright/test";
import { createRoom, hostPage, vi, watch } from "./m1.helpers";

test("the bar folds away to one button; full screen folds it by itself", async ({ browser }) => {
  const errors: string[] = [], room = await createRoom({ mode: "hall" }), page = await hostPage(browser, room);
  watch(page, "host", errors);
  const bar = page.locator("footer"), show = page.getByRole("button", { name: vi["host.barShow"] });
  const whole = () => page.evaluate(() => (document.querySelector("footer")!.previousElementSibling as HTMLElement).clientHeight === innerHeight);
  await expect(bar).toBeVisible();
  await page.getByRole("button", { name: vi["host.barHide"] }).click();
  await expect(bar).toBeHidden();
  expect(await whole()).toBe(true);
  await show.click();
  await expect(bar).toBeVisible();
  await page.getByRole("button", { name: vi["host.full"] }).click();
  await expect(bar).toBeHidden();
  await page.mouse.move(500, 300);
  await page.mouse.move(300, 400);
  await page.waitForTimeout(400);
  await expect(bar).toBeHidden();
  expect(await whole()).toBe(true);
  await show.click(); // under the picture, never over it
  await expect(bar).toBeVisible();
  expect(await whole()).toBe(false);
  await page.keyboard.press("b");
  await expect(bar).toBeHidden();
  await page.keyboard.press("f");
  await expect(bar).toBeVisible();
  // game and music have a volume each
  await page.getByRole("button", { name: vi["settings.menu"] }).click();
  await expect(page.getByLabel(new RegExp(vi["settings.gameVolume"]))).toBeVisible();
  await expect(page.getByLabel(new RegExp(vi["settings.musicVolume"]))).toBeVisible();
  expect(errors).toEqual([]);
});

test("the name of the quiz comes before the first question; a second press skips it", async ({ browser }) => {
  const { Bot } = await import("./m1.helpers");
  for (const twice of [false, true]) {
    const room = await createRoom({}), page = await hostPage(browser, room), bot = new Bot(room.code, "An", "silent", 0);
    await bot.connect();
    const start = page.getByRole("button", { name: vi["lobby.hostStart"] });
    await expect(start).toBeEnabled({ timeout: 15_000 });
    const t0 = Date.now();
    await start.click();
    await expect(page.getByTestId("quiz-title").locator("h1")).not.toBeEmpty();
    if (twice) { await page.waitForTimeout(400); await start.click(); } else { await page.waitForTimeout(1300); await page.screenshot({ path: "/tmp/title.png" }); }
    await expect(page.getByTestId("quiz-title")).toHaveCount(0);
    const ms = Date.now() - t0;
    if (twice) expect(ms).toBeLessThan(2400); else expect(ms).toBeGreaterThan(2400);
    void bot;
    await page.context().close();
  }
});

test("a duel has its music, and its end is the end of the clock", async ({ browser }) => {
  const { Bot } = await import("./m1.helpers");
  const room = await createRoom({ mode: "cup", quiz: { harre: 1, title: "T", questions: Array.from({ length: 8 }, (_, i) => ({ type: "choice", prompt: `Câu ${i}`, choices: ["a", "b"], answer: "a" })) }, settings: { clock: 30, answer: 3, pace: "fast" } }), page = await hostPage(browser, room);
  const bots = ["An", "Bình"].map((n, i) => new Bot(room.code, n, "silent", i));
  for (const b of bots) await b.connect();
  await page.evaluate(() => { const P = HTMLMediaElement.prototype, play = P.play; P.play = function () { (window as any).el = this; return play.call(this); }; });
  await page.mouse.click(400, 200);
  const eye = new WebSocket(`ws://127.0.0.1:8787/ws/${room.code}?role=host&key=${room.hostKey}`);
  let v: any = null;
  eye.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.t === "host") v = m.view; };
  await expect.poll(() => v?.players.length).toBe(2);
  eye.send(JSON.stringify({ t: "cupLine", ids: v.players.map((p: any) => p.id) }));
  await expect.poll(() => v.line.length).toBe(2);
  eye.send(JSON.stringify({ t: "start" }));
  await expect.poll(() => { if (["bracket", "enter"].includes(v.phase)) eye.send(JSON.stringify({ t: "next" })); return v.duel?.endsAt ? "clock" : v.phase; }, { timeout: 20_000 }).toBe("clock");
  await page.waitForTimeout(3000);
  const at = await page.evaluate(() => { const e = (window as any).el as HTMLAudioElement | undefined; return e ? { t: e.currentTime, off: e.paused, now: Date.now() } : null; });
  expect(at).not.toBeNull();
  expect(at!.off).toBe(false);
  expect(Math.abs(60 - at!.t - (v.duel.endsAt - at!.now) / 1000)).toBeLessThan(0.6);
  await expect.poll(() => page.evaluate(() => (window as any).el.paused), { timeout: 45_000 }).toBe(true);
  eye.close();
});

test("a line that died without a word: the press goes through on a new one, and the folded bar keeps the way on", async ({ browser }) => {
  const { Bot } = await import("./m1.helpers");
  const room = await createRoom({ quiz: { harre: 1, title: "T", questions: ["1", "2"].map((x) => ({ type: "choice", prompt: x, choices: ["a", "b"], answer: "a", time: 10 })) }, settings: { introMs: 1000, closedMs: 1000 } }), page = await hostPage(browser, room), bot = new Bot(room.code, "An", "silent", 0);
  await bot.connect();
  let cut = false, lines = 0;
  await page.routeWebSocket(/\/ws\//, (ws) => {
    const server = ws.connectToServer(), mine = ++lines;
    ws.onMessage((m) => { if (!(cut && mine === 1)) server.send(m); });
    server.onMessage((m) => { if (!(cut && mine === 1)) ws.send(m); });
  });
  await page.reload();
  await page.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  const next = page.getByRole("button", { name: vi["q.hostNext"], exact: true });
  await expect.poll(() => bot.view?.phase, { timeout: 30_000 }).toBe("reveal");
  await page.keyboard.press("b");
  await expect(page.getByRole("button", { name: vi["host.barHide"] })).toBeHidden();
  await expect(next).toBeVisible();
  cut = true;
  const t0 = Date.now();
  await next.click();
  await expect.poll(() => bot.view?.phase, { timeout: 8000 }).not.toBe("reveal");
  console.log("after", Date.now() - t0, bot.view?.phase);
  expect(lines).toBe(2);
  await page.screenshot({ path: "/tmp/next.png" });
  await page.context().close();
});
