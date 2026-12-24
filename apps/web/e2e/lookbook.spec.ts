/** P16: ×2 and ×4 cards in a real game, the invite link, a laptop player on the keyboard, and what `/` is in a wide and a narrow window. */
import { expect, test } from "@playwright/test";
import { Bot, createRoom, hostPage, joinViaForm, vi, watch } from "./m1.helpers";

const choices = ["Đỏ", "Xanh", "Vàng", "Lục"].map((text, i) => ({ id: "abcd"[i], text, image: null, correct: i === 0 }));
const QUIZ = { harre: 1, title: "Thẻ nhân điểm", lang: "vi", theme: { color: "plum", ground: "hill" }, questions: (["double", "standard", "quadruple"] as const).map((points, i) => ({ qid: `q${i + 1}`, type: "choice", prompt: `Câu số ${i + 1}`, image: null, timeMs: 20000, points, explain: null, choices })) };

test("a laptop player joins by the invite link and plays a ×2 and a ×4 question with the keyboard", async ({ browser }) => {
  const errors: string[] = [];
  const room = await createRoom({ quiz: QUIZ, settings: { introMs: 1200, closedMs: 600, hideBoardLast: 0 } });
  const host = await hostPage(browser, room, { motion: "high" }, { width: 1366, height: 768 });
  watch(host, "host", errors);
  const p = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  watch(p, "laptop", errors);
  await p.goto(`/#${room.code}`);
  await expect(p.getByLabel(vi["join.codeLabel"])).toHaveCount(0);
  await expect(p.getByLabel(vi["join.nameLabel"])).toBeFocused();
  await p.keyboard.type("Minh Trí");
  await p.keyboard.press("Enter");
  await expect(p.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
  // the quiz's own colour and ground, on both screens
  for (const page of [host, p]) expect(await page.evaluate(() => ({ ...document.documentElement.dataset }))).toMatchObject({ color: "plum", ground: "hill" });
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();

  let total = 0;
  for (const [i, x] of [2, 0, 4].entries()) {
    if (x) {
      await Promise.all([host, p].map(async (page) => {
        await expect(page.getByTestId("boost")).toHaveAttribute("data-x", String(x));
        await expect(page.getByTestId("boost")).toContainText(vi[x === 2 ? "boost.2" : "boost.4"].replaceAll(" ", ""));
        // mark the light: it must stay the very same element until the board
        await page.getByTestId("aura").evaluate((e, n) => { (window as unknown as { aura: Element[] }).aura = [e, e.firstElementChild!]; e.setAttribute("data-mark", String(n)); }, x);
      }));
      await expect(p.getByTestId("boost")).toHaveCount(0, { timeout: 5000 }); // three seconds, then the question by itself
    }
    await expect(p.locator("[data-pad]:enabled")).toHaveCount(4, { timeout: 8000 });
    await expect(p.getByTestId("boost")).toHaveCount(0);
    // the small card stays in both headers while answering
    for (const page of [host, p]) await expect(page.getByRole("img", { name: /^×\d$/ })).toHaveCount(x ? 1 : 0);
    const pads = (await p.locator("[data-pad]").first().boundingBox())!;
    expect(pads.width).toBeGreaterThan(560); // no phone-shaped column
    await p.keyboard.press(i ? "a" : "1");
    await expect(p.locator("[data-pad][data-me]")).toHaveCount(1);
    if (x) {
      await expect(host.locator("[data-win]")).toBeVisible();
      for (const page of [host, p]) expect(await page.evaluate(() => { const a = (window as unknown as { aura: Element[] }).aura; return a.every((e) => e.isConnected) && document.querySelector("[data-testid=aura]") === a[0] && getComputedStyle(a[1]!).opacity; })).toBe("1");
    } else await expect(host.getByTestId("aura")).toHaveCount(0);
    await expect(async () => {
      const next = host.getByRole("button", { name: vi["q.hostNext"] });
      if (await next.isVisible()) await next.click({ timeout: 500 }).catch(() => {});
      await expect(p.getByTestId("result")).toBeVisible({ timeout: 300 });
    }).toPass({ timeout: 15_000 });
    for (const page of [host, p]) await expect(page.getByTestId("aura")).toHaveCount(0, { timeout: 2000 }); // gone with the board
    const got = Number((await p.getByTestId("result").getByText(/^\+\d+$/).first().innerText()).slice(1));
    expect(got).toBeGreaterThan(500 * (x || 1));
    expect(got).toBeLessThanOrEqual(1000 * (x || 1) + 500);
    total += got;
    await expect(p.getByTestId("score")).toHaveText(total.toLocaleString("vi-VN").replace(/\./g, " "));
    await expect(async () => {
      const next = host.getByRole("button", { name: vi["q.hostNext"] });
      if (await next.isVisible()) await next.click({ timeout: 500 }).catch(() => {});
      // under a card the screen before is still there: the card itself says that the game moved on
      await expect(p.getByTestId("result")).toHaveCount(0, { timeout: 300 }).catch(async (e) => { if (!(await p.getByTestId("boost").count())) throw e; });
    }).toPass({ timeout: 10_000 });
  }
  await expect(host.getByText(vi["podium.title"])).toBeVisible();
  expect(errors).toEqual([]);
});

test("with motion off the card is a still picture with its title", async ({ browser }) => {
  const room = await createRoom({ quiz: QUIZ, settings: { introMs: 1200 } });
  const host = await hostPage(browser, room, { motion: "off" });
  const bot = new Bot(room.code, "Bạn 1", "silent", 0);
  await bot.connect();
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  await expect(host.getByTestId("boost").locator("img").first()).toBeVisible();
  await expect(host.getByTestId("boost").getByText("Nhân")).toHaveCSS("opacity", "1");
  await expect(host.getByTestId("boost")).toHaveCount(0);
  bot.close();
});

test("`/` in a narrow window asks for the code, in a wide one it is the home page; a dead room says so", async ({ browser }) => {
  const narrow = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
  const loaded: string[] = [];
  narrow.on("request", (r) => loaded.push(r.url()));
  await narrow.goto("/");
  await expect(narrow.getByLabel(vi["join.codeLabel"])).toBeVisible();
  await expect(narrow.getByRole("button", { name: vi["mode.poll.name"] })).toHaveCount(0);
  expect(loaded.filter((u) => /\/assets\/main-/.test(u))).toEqual([]); // phones never fetch the projector's code
  await narrow.getByRole("link", { name: vi["home.createOwn"] }).click();
  await expect(narrow.getByRole("button", { name: vi["mode.poll.name"] })).toBeVisible();

  const room = await createRoom();
  const wide = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  await wide.goto("/");
  await expect(wide.getByRole("button", { name: vi["mode.poll.name"] })).toBeVisible();
  await wide.getByTestId("home-code").fill(room.code);
  await wide.keyboard.press("Enter");
  await expect(wide.getByLabel(vi["join.nameLabel"])).toBeVisible();

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 740 } })).newPage();
  await joinViaForm(phone, room.code, "Lan");
  const again = await createRoom();
  await phone.goto("about:blank");
  await phone.goto(`/#${again.code}`);
  await expect(phone.getByLabel(vi["join.nameLabel"])).toHaveValue("Lan"); // known on this device
  await phone.goto("about:blank");
  await phone.goto("/#000000");
  await expect(phone.getByRole("alert")).toHaveText(vi["join.errNoRoom"]);
  await expect(phone.getByLabel(vi["join.codeLabel"])).toBeVisible();
});
