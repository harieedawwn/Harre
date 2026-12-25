/** Full screen on the projector: the bar goes, comes with the mouse, and the keys work without it. */
import { expect, test } from "@playwright/test";
import { createRoom, hostPage, vi, watch } from "./m1.helpers";

test("full screen hides the bar until the mouse moves", async ({ browser }) => {
  const errors: string[] = [], room = await createRoom({ mode: "hall" }), page = await hostPage(browser, room);
  watch(page, "host", errors);
  const bar = page.locator("footer"), shown = async () => { const r = (await bar.boundingBox())!; return r.y < page.viewportSize()!.height - 20; };
  const h = (await bar.boundingBox())!.height;
  await page.getByRole("button", { name: vi["host.full"] }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.mouse.move(400, 200);
  await expect.poll(shown).toBe(true);
  await expect.poll(shown, { timeout: 6000 }).toBe(false);
  // the picture has the whole window
  expect(await page.evaluate(() => (document.querySelector("footer")!.previousElementSibling as HTMLElement).clientHeight === innerHeight)).toBe(true);
  await page.mouse.move(500, 300);
  await expect.poll(shown).toBe(true);
  await page.keyboard.press("f");
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.waitForTimeout(2500);
  expect(await shown()).toBe(true);
  expect((await bar.boundingBox())!.height).toBe(h);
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
