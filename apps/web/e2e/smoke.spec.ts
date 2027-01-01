/** `npm run smoke`: the shortest way through the main modes, beside tests of other files tagged @smoke. `warp` skips the waiting. */
import { expect, test, type Page } from "@playwright/test";
import { Bot, createRoom, hostPage, joinViaForm, table, vi, warp, watch } from "./m1.helpers";
import { Pupil } from "./pupil";

const quiz = (n: number) => ({ harre: 1, title: "Thử nhanh", questions: Array.from({ length: n }, (_, i) => ({ type: "choice", prompt: `Câu số ${i + 1}`, timeSec: 20, choices: [{ text: "Đúng", correct: true }, { text: "Sai" }] })) });
const btn = (p: Page, key: keyof typeof vi) => p.getByRole("button", { name: vi[key], exact: true });
type Room = { code: string; hostKey: string };
/** over every step with a clock until the page shows it */
const until = (room: Room, done: () => Promise<boolean>, each: () => Promise<unknown> = async () => {}) =>
  expect.poll(async () => { if (await done()) return true; await each(); await warp(room, 60_000); return done(); }, { timeout: 30_000, intervals: [200] }).toBe(true);

test("classic: join with the code, answer, pause, a reload, the prints", { tag: "@smoke" }, async ({ browser }) => {
  const errors: string[] = [], room = await createRoom({ quiz: quiz(1), settings: { introMs: 300, closedMs: 200 } }), host = await hostPage(browser, room, { motion: "low" });
  watch(host, "host", errors);
  const phone = await (await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })).newPage(), bot = new Bot(room.code, "Bình", "silent", 1);
  watch(phone, "phone", errors);
  await joinViaForm(phone, room.code, "An");
  await bot.connect();
  await btn(host, "lobby.hostStart").click();
  await expect(phone.locator("[data-pad]:enabled").first()).toBeVisible({ timeout: 15_000 });
  await host.keyboard.press("p");
  await expect.poll(() => bot.view.pausedAt ?? null).not.toBeNull();
  await expect(phone.locator("[data-pad]:enabled")).toHaveCount(0);
  await host.keyboard.press("p");
  await phone.reload();
  await phone.locator("[data-pad]:enabled").first().click();
  await expect.poll(() => phone.locator("[data-pad][data-me]").count()).toBe(1);
  await until(room, () => table(host).isVisible(), async () => { const next = btn(host, "q.hostNext"); if (await next.isVisible()) await next.click({ timeout: 500 }).catch(() => {}); });
  bot.close();
  expect(errors).toEqual([]);
});

test("tug: a match to the end of its clock", { tag: "@smoke" }, async ({ browser }) => {
  const errors: string[] = [], room = await createRoom({ mode: "tug", quiz: quiz(4) }), host = await hostPage(browser, room, { motion: "low" }), bots = ["An", "Bình"].map((n, i) => new Bot(room.code, n, "silent", i));
  watch(host, "host", errors);
  for (const b of bots) await b.connect();
  await btn(host, "lobby.hostStart").click();
  await expect(host.getByTestId("rope")).toBeVisible();
  await until(room, () => table(host).isVisible());
  expect(bots[0]!.view.run.n).toBe(0);
  bots.forEach((b) => b.close());
  expect(errors).toEqual([]);
});

test("cup: a duel to the champion", { tag: "@smoke" }, async ({ browser }) => {
  const errors: string[] = [], room = await createRoom({ mode: "cup", quiz: quiz(6), settings: { clock: 15, answer: 3, pace: "fast" } }), host = await hostPage(browser, room, { motion: "low" }), bots = ["An", "Bình"].map((n, i) => new Bot(room.code, n, "silent", i));
  watch(host, "host", errors);
  for (const b of bots) await b.connect();
  await host.getByTestId("cup-draw").click();
  await expect(host.getByTestId("cup-count")).toHaveText("2");
  await btn(host, "cup.start").click();
  await btn(host, "cup.go").click();
  await expect(host.getByTestId("ask")).toBeVisible({ timeout: 10_000 });
  await until(room, () => host.getByTestId("champion").isVisible(), async () => { const give = btn(host, "cup.giveWin"); if (await give.isVisible()) await give.click({ timeout: 500 }).catch(() => {}); });
  bots.forEach((b) => b.close());
  expect(errors).toEqual([]);
});

test("tea: a match to the end of its clock", { tag: "@smoke" }, async ({ browser }) => {
  const errors: string[] = [], room = await createRoom({ mode: "tea", quiz: quiz(6) }), host = await hostPage(browser, room, { motion: "low" });
  watch(host, "host", errors);
  const bots = await Promise.all(Array.from({ length: 6 }, (_, i) => new Pupil(room.code, `Bạn ${i + 1}`).open()));
  await host.getByTestId("tea-draw").click();
  await expect(host.getByTestId("tea-count")).toHaveText("2");
  await btn(host, "tea.start").click();
  await btn(host, "tea.done").click();
  await btn(host, "tea.go").click();
  const street = host.getByTestId("tea-street");
  await expect(street).toBeVisible();
  await warp(room, 60_000, (v) => v.phase === "enter");
  await expect(street).toHaveAttribute("data-phase", "open");
  // somebody sells a cup first
  await expect.poll(async () => Number(await host.getByTestId("tea-sold-0").textContent()) + Number(await host.getByTestId("tea-sold-1").textContent()), { timeout: 40_000 }).toBeGreaterThan(0);
  await until(room, () => host.locator("main[data-testid=tea-count]").isVisible());
  bots.forEach((b) => b.close());
  expect(errors).toEqual([]);
});
