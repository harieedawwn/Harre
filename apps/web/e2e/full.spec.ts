/** Full screen on the projector and the bar that folds away. */
import { expect, test } from "@playwright/test";
import { BASE, atEnd, Bot, clickNextUntil, createRoom, hostPage, table, vi, warp, watch } from "./m1.helpers";
import { under } from "./row";
import { HOST, context, open } from "./states";

test("the bar folds away, in the hall to one button; full screen folds it by itself", async ({ browser }) => {
  const errors: string[] = [], room = await createRoom({ mode: "hall" }), page = await hostPage(browser, room);
  watch(page, "host", errors);
  const hide = page.getByRole("button", { name: vi["host.barHide"] }), show = page.getByRole("button", { name: vi["host.barShow"] });
  const whole = () => page.evaluate(() => (document.querySelector("footer")!.previousElementSibling as HTMLElement).clientHeight === innerHeight);
  await expect(hide).toBeVisible();
  await page.getByRole("button", { name: vi["host.barHide"] }).click();
  await expect(hide).toBeHidden();
  await expect(page.locator("footer button:visible")).toHaveCount(0);
  expect(await whole()).toBe(true);
  await show.click();
  await expect(hide).toBeVisible();
  await page.getByRole("button", { name: vi["host.full"] }).click();
  await expect(hide).toBeHidden();
  await page.mouse.move(500, 300);
  await page.mouse.move(300, 400);
  await page.waitForTimeout(400);
  await expect(hide).toBeHidden();
  expect(await whole()).toBe(true);
  await show.click(); // under the picture, never over it
  await expect(hide).toBeVisible();
  expect(await whole()).toBe(false);
  await page.keyboard.press("b");
  await expect(hide).toBeHidden();
  await page.keyboard.press("f");
  await expect(hide).toBeVisible();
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
  const eye = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`);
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
  await expect.poll(async () => { await warp(room, 60_000); return page.evaluate(() => (window as any).el.paused); }, { timeout: 45_000 }).toBe(true);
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
  await expect.poll(() => bots[0]!.view.phase).toBe("seeking");
  await warp(room, 60_000);
  await expect(page.getByTestId("pile")).toBeVisible({ timeout: 40_000 });
  await press("roster.go");
  await page.getByRole("dialog").getByRole("button", { name: vi["roster.start"] }).click();
  await until((v) => v.mode === "team" && v.phase === "lobby");
  expect(bots.every((b) => b.ws.readyState === 1)).toBe(true);
  bots.forEach((b) => b.close());
  expect(errors).toEqual([]);
});

const QUIZ = { harre: 1, title: "T", questions: Array.from({ length: 6 }, (_, i) => ({ type: "choice", prompt: `Câu số ${i + 1}`, choices: [{ text: "Đúng", correct: true }, { text: "Sai" }], time: 10 })) };
/** the steps in which the clock can be stopped */
const CLOCKED: Record<string, string[]> = { classic: ["open"], cup: ["enter", "open"], picker: ["hiding", "seeking"] };
// one mode for each kind of end: the prints on the table, the champion, whoever was caught. The pause of the others: core tests; their buttons: the next test
for (const mode of Object.keys(CLOCKED))
  test(`folded: a whole match of ${mode} with the mouse only, paused on the way; nothing stands under the buttons`, async ({ browser }) => {
    test.setTimeout(150_000);
    const quiz = mode === "classic" ? { ...QUIZ, questions: QUIZ.questions.slice(0, 2) } : QUIZ;
    const errors: string[] = [], room = await createRoom({ mode, ...(mode === "picker" ? { settings: { durationMs: 6000 } } : { quiz }), ...(mode === "cup" ? { settings: { clock: 15, answer: 3, pace: "fast" } } : {}) });
    const page = await hostPage(browser, room, { motion: "low" }, { width: 1600, height: 900 }), bots: Bot[] = [];
    watch(page, "host", errors);
    for (const [i, n] of ["An", "Bình", "Chi", "Dũng", "Giang", "Hà"].entries()) {
      const b = new Bot(room.code, n, "silent", i);
      await b.connect();
      bots.push(b);
    }
    const eye = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`);
    let v: any = null;
    eye.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.t === "host") v = m.view; };
    await expect.poll(() => v?.players.length).toBe(6);
    const ids = v.players.map((p: any) => p.id);
    // who plays is chosen in the lobby, before the bar is folded
    if (mode === "cup") eye.send(JSON.stringify({ t: "cupLine", ids: ids.slice(0, 2) }));
    await page.getByRole("button", { name: vi["host.barHide"] }).click();
    const main = page.locator("footer button[data-primary]:not([data-pause]):visible"), stop = page.locator("footer button[data-pause]:visible");
    const bad: string[] = [], seen = new Set<string>(), paused = new Set<string>();
    const look = async (what: string) => {
      for (const size of [{ width: 1024, height: 768 }, { width: 1600, height: 900 }]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(150);
        bad.push(...(await page.evaluate(under)).map((x) => `${what} ${size.width}: ${x}`));
        expect(await page.locator("footer button:visible").count(), what).toBeLessThanOrEqual(3);
      }
    };
    const end = Date.now() + 120_000, over = () => v.phase === "podium" || v.phase === "ended" || (mode === "picker" && v.phase === "caught");
    while (!over()) {
      if (Date.now() > end) throw new Error(`${mode} stays in ${v.phase}`);
      const phase: string = v.phase;
      if (CLOCKED[mode]!.includes(phase) && !paused.has(phase) && (await stop.isVisible())) {
        await stop.click();
        await expect.poll(() => v.pausedAt !== null).toBe(true);
        paused.add(v.phase);
        await expect(page.getByTestId("paused").or(page.getByText(vi["tug.paused"])).first()).toBeVisible();
        for (const b of mode === "cup" ? bots.slice(0, 2) : bots) await expect.poll(() => b.view.pausedAt ?? (b.view.paused || null), `${mode} ${phase}: the phones know`).not.toBeNull();
        await look(`${phase} paused`);
        const closes = v.closesAt, at = v.pausedAt;
        await page.waitForTimeout(700);
        expect([v.phase, v.pausedAt]).toEqual([phase, at]);
        await stop.click();
        await expect.poll(() => v.pausedAt).toBeNull();
        if (closes && phase === "open") expect(v.closesAt - closes).toBeGreaterThan(700);
        continue;
      }
      if (!seen.has(phase)) { seen.add(phase); await look(phase); continue; }
      if (phase === "hiding") bots.forEach((b, i) => b.view.mine === null && b.ws.send(JSON.stringify({ t: "hide", spot: i })));
      if (CLOCKED[mode]!.includes(phase) && !paused.has(phase)) { await page.waitForTimeout(50); continue; } // its pause is still to come
      // press or warp, never both: after either one the button may belong to the next step
      const press = main.first();
      if ((await press.isVisible()) && (await press.isEnabled().catch(() => false))) await press.click({ timeout: 800 }).catch(() => {});
      else await warp(room, 60_000, (x) => x.phase === phase);
      await page.waitForTimeout(150);
    }
    expect([...paused].sort()).toEqual(CLOCKED[mode]);
    expect(bad).toEqual([]);
    expect(errors).toEqual([]);
    bots.forEach((b) => b.close());
    eye.close();
    await page.context().close();
  });

test("folded: nothing stands under the buttons of the other modes either", async ({ browser }) => {
  const ctx = await context(browser, { width: 1600, height: 900, motion: "low" }, true), bad: string[] = [];
  for (const name of ["teamBoard", "tugReady", "tugMatch", "tugPaused", "raceReady", "race", "racePaused", "teaTree", "teaEnter", "teaOpen", "teaClosing", "teaCount"]) {
    const { page } = await open(ctx, "host", HOST[name]!);
    await page.getByRole("button", { name: vi["host.barHide"] }).click();
    if (name !== "teaTree") await expect(page.locator("footer button:visible").first(), name).toBeVisible(); // the tree has its button in the picture
    for (const size of [{ width: 1024, height: 768 }, { width: 1600, height: 900 }]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(150);
      bad.push(...(await page.evaluate(under)).map((x) => `${name} ${size.width}: ${x}`));
      expect(await page.locator("footer button:visible").count(), name).toBeLessThanOrEqual(3);
    }
    await page.close();
  }
  expect(bad).toEqual([]);
  await ctx.close();
});

test("Space goes on and never stops the clock; P does, and both bring it back", { tag: "@smoke" }, async ({ browser }) => {
  const ctx = await context(browser, { width: 1280, height: 720 }, true);
  for (const name of ["open", "tugMatch", "race"]) {
    const shut = { phase: "closed" }, base = HOST[name]!() as { phase: string };
    const view = name === "open" ? { ...base, ...shut } : base;
    const { page, push, sent } = await open(ctx, "host", () => view), sends = (t: string) => sent.filter((m) => JSON.parse(m).t === t).map((m) => JSON.parse(m).on ?? true);
    await page.locator("footer [data-pause]").waitFor();
    await page.keyboard.press(" ");
    await page.waitForTimeout(450);
    expect([...sends("pause"), ...sends("endQuestion")], name).toEqual([]);
    await page.keyboard.press("p");
    await expect.poll(() => sends("pause"), name).toEqual([true]);
    push({ ...view, pausedAt: Date.now() });
    await expect(page.locator("footer [data-pause]")).toHaveText(vi["tug.resume"]);
    await page.keyboard.press(" ");
    await expect.poll(() => sends("pause"), name).toEqual([true, false]);
    await page.close();
  }
  await ctx.close();
});
