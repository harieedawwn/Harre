/** Full screen on the projector and the bar that folds away. */
import { expect, test } from "@playwright/test";
import { atEnd, Bot, clickNextUntil, createRoom, hostPage, table, vi, watch } from "./m1.helpers";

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

test("between two games: another quiz only changes the disc; modes and tools are pressed by hand and everybody stays", async ({ browser }) => {
  const errors: string[] = [];
  const room = await createRoom({ settings: { introMs: 1, closedMs: 1 } });
  const bots = ["An", "Bình", "Chi", "Dũng"].map((n, i) => new Bot(room.code, n, "right", i));
  for (const b of bots) await b.connect();
  const page = await hostPage(browser, room, { motion: "high" });
  watch(page, "host", errors);
  await page.evaluate(() => localStorage.setItem("harre.sets", JSON.stringify({ picker: { catches: 4, durationMs: 6000 } })));
  await page.evaluate(() => localStorage.setItem("harre.quizzes", JSON.stringify([{ id: "nothere", title: "Bộ thứ hai", n: 3, theme: { color: "sea", ground: "silk" } }])));
  const press = (key: keyof typeof vi) => page.getByRole("button", { name: vi[key], exact: true }).click();
  const tool = (name: string) => page.getByRole("button", { name }).filter({ hasText: name }).click();
  const until = (f: (v: any) => boolean) => expect.poll(() => bots.every((b) => f(b.view)), { timeout: 20_000 }).toBe(true);
  const disc = page.getByTestId("disc");
  /** Space goes on to the end; on the film the first press is a slip */
  const finish = async () => {
    await clickNextUntil(page, () => table(page).or(page.getByRole("button", { name: vi["film.skip"] })).first().isVisible(), 90_000);
    const skip = page.getByRole("button", { name: vi["film.skip"] });
    if (await skip.isVisible()) {
      await page.keyboard.press(" ");
      await page.waitForTimeout(500);
      await expect(skip, "the first press does nothing").toBeVisible();
      await page.keyboard.press(" ");
    }
  };

  await press("lobby.hostStart");
  await finish();
  await atEnd(page, "end.otherQuiz");
  await page.getByRole("button", { name: `${vi["home.play"]} ${vi["home.sample"]}` }).click();
  await expect(disc, "back on the same screen").toContainText(vi["home.sample"]);
  expect(bots[0]!.view.phase, "nothing starts by itself").not.toBe("lobby");
  await press("next.change");
  await page.getByRole("button", { name: `${vi["home.play"]} Bộ thứ hai` }).click();
  await expect(disc).toContainText("Bộ thứ hai");
  await press("next.change");
  await page.getByRole("button", { name: `${vi["home.play"]} ${vi["home.sample"]}` }).click();

  await tool(vi["mode.tug.name"]);
  await until((v) => v.phase === "lobby" && v.mode === "tug");
  await press("lobby.hostStart");
  await expect.poll(() => bots[0]!.view.phase, { timeout: 20_000 }).toBe("open");
  await press("tug.stop");
  await atEnd(page, "end.otherMode");
  await expect(disc).toContainText(vi["home.sample"]);
  await tool(vi["mode.picker.name"]);
  await until((v) => v.phase === "lobby" && v.mode === "picker");
  await press("lobby.hostStart");
  for (const [i, b] of bots.entries()) { await expect.poll(() => b.view.phase).toBe("hiding"); b.ws.send(JSON.stringify({ t: "hide", spot: i })); }
  await expect(page.getByTestId("hidden")).toContainText("4/4");
  await press("picker.hostSeek");
  await expect(page.getByTestId("pile")).toBeVisible({ timeout: 40_000 });
  await press("roster.go");
  await page.getByRole("dialog").getByRole("button", { name: vi["roster.start"] }).click();
  await until((v) => v.mode === "team" && v.phase === "lobby");
  expect(bots.every((b) => b.ws.readyState === 1)).toBe(true);
  bots.forEach((b) => b.close());
  expect(errors).toEqual([]);
});
