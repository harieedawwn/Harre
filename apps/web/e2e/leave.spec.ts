/** Rooms are easy to leave: opening the site shows home, "Rời phòng" is on every screen, phones know what happened. Plus the bugs of the outside test that only a browser shows. */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { BASE, createRoom, hostPage, joinViaForm, rejoin, vi } from "./m1.helpers";
import { buildPack } from "../../../packages/core/src/media";
import { MediaPack } from "../src/net/media";
import { HOST, PLAY, context, look, open, people } from "./states";

const btn = (p: Page, key: keyof typeof vi) => p.getByRole("button", { name: vi[key], exact: true });
const line = (p: Page) => p.getByTestId("open-room");
const home = (p: Page) => p.getByRole("button", { name: `${vi["home.play"]} ${vi["home.sample"]}` });
const OFF = { motion: "off" };
const phone = async (ctx: BrowserContext, code: string, name: string) => { const p = await ctx.newPage(); await joinViaForm(p, code, name); return p; };
const small = { viewport: { width: 390, height: 844 } };
const alive = async (code: string) => (await fetch(`${BASE}/api/rooms/${code}`)).status === 200;

test("close the tab, open the site: home with one line; back in, or closed for good; a reload stays", async ({ browser }) => {
  const room = await createRoom();
  let host = await hostPage(browser, room, OFF);
  await expect(host.getByTestId("code")).toBeVisible();
  const ctx = host.context(), phones = await browser.newContext(small);
  const p = await phone(phones, room.code, "An");
  await host.reload();
  await expect(host.getByTestId("code")).toBeVisible();
  // the address typed again in the same tab is "opening the site", not a reload
  await host.goto("/host");
  await expect(line(host)).toContainText(`${room.code.slice(0, 3)} ${room.code.slice(3)}`);
  await expect(home(host)).toBeVisible();
  await expect(p.getByText(vi["net.hostLeft"])).toBeVisible({ timeout: 8000 });
  await host.close();
  host = await ctx.newPage();
  await host.goto("/");
  await rejoin(host);
  await expect(host.getByTestId("code")).toBeVisible();
  await expect(p.getByText(vi["net.hostLeft"])).toBeHidden();
  await host.goto("/host");
  await btn(host, "end.close").click();
  await expect(line(host)).toHaveCount(0);
  await expect(p.getByText(vi["room.over"])).toBeVisible();
  expect(await alive(room.code)).toBe(false);
  await btn(p, "room.toStart").click();
  await expect(p.getByLabel(vi["join.codeLabel"])).toHaveValue("");
  // a dead room is forgotten without a word
  await host.evaluate((r) => localStorage.setItem("harre.host.room", JSON.stringify(r)), room);
  await host.reload();
  await expect(home(host)).toBeVisible();
  await expect.poll(() => host.evaluate(() => localStorage.getItem("harre.host.room"))).toBeNull();
  await expect(line(host)).toHaveCount(0);
});

test("the way out of the lobby, a question, the board and a tool; asked once when people are in", async ({ browser }) => {
  const at = async (host: Page, phase: string) => {
    if (phase === "lobby") return;
    await host.locator("[data-primary]").click();
    await btn(host, "q.hostNext").click(); // the sample begins with an info page
    await expect(btn(host, "q.hostEndQuestion")).toBeVisible({ timeout: 10_000 });
    if (phase === "question") return;
    await btn(host, "q.hostEndQuestion").click();
    while (!(await host.getByRole("heading", { name: vi["board.title"] }).isVisible())) { await btn(host, "q.hostNext").click({ timeout: 3000 }).catch(() => {}); await host.waitForTimeout(250); }
  };
  for (const phase of ["lobby", "question", "board", "poll"]) {
    const room = await createRoom(phase === "poll" ? { mode: "poll" } : {});
    const host = await hostPage(browser, room, OFF);
    const p = await (await browser.newContext(small)).newPage();
    await p.goto(`/#${room.code}`);
    await p.getByLabel(vi["join.nameLabel"]).fill("An");
    await btn(p, "join.nameSubmit").click();
    await expect(host.getByText("An", { exact: true }).first()).toBeAttached();
    await at(host, phase === "poll" ? "lobby" : phase);
    await btn(host, "room.leave").click();
    await expect(host.getByRole("alertdialog")).toContainText(vi["room.leaveAsk"]);
    await btn(host, "room.stay").last().click();
    expect(await alive(room.code), phase).toBe(true);
    await btn(host, "room.leave").click();
    await host.getByRole("alertdialog").getByRole("button", { name: vi["end.close"] }).click();
    await expect(home(host), phase).toBeVisible();
    await expect(p.getByText(vi["room.over"]), phase).toBeVisible();
    await host.reload();
    await expect(home(host)).toBeVisible();
    await expect(line(host)).toHaveCount(0);
    await host.context().close();
  }
});

test("a second tab: `/` neither takes the room nor disturbs it, and its code field joins as a player", async ({ browser }) => {
  const room = await createRoom();
  const host = await hostPage(browser, room, OFF);
  const tab = await host.context().newPage();
  await tab.goto("/");
  await expect(line(tab)).toBeVisible();
  await tab.getByTestId("home-code").fill(room.code);
  await btn(tab, "home.join").click();
  await tab.getByLabel(vi["join.nameLabel"]).fill("Thầy");
  await btn(tab, "join.nameSubmit").click();
  await expect(tab.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
  await expect(host.getByText("Thầy").first()).toBeAttached();
  await host.reload();
  await expect(host.getByTestId("code")).toHaveText(room.code);
  await tab.close();
  await expect(host.getByTestId("code")).toBeVisible();
});

test("closed without a network: the end goes out when the network is back", async ({ browser }) => {
  const room = await createRoom();
  const host = await hostPage(browser, room, OFF);
  await expect(host.getByTestId("code")).toBeVisible();
  await host.route("**/end", (r) => r.abort());
  await btn(host, "room.leave").click();
  await expect(home(host)).toBeVisible();
  await expect(line(host)).toHaveCount(0);
  expect(await alive(room.code)).toBe(true);
  await host.unroute("**/end");
  await host.evaluate(() => dispatchEvent(new Event("online")));
  await expect.poll(() => alive(room.code)).toBe(false);
});

test("a pupil leaves: one question, back to the code field, gone from the class; again with the code it is somebody new", async ({ browser }) => {
  const room = await createRoom();
  const host = await hostPage(browser, room, OFF);
  const p = await phone(await browser.newContext(small), room.code, "An");
  await expect(host.getByText("1 bạn đã vào")).toBeAttached();
  await btn(p, "room.leave").click();
  await btn(p, "room.stay").click();
  await expect(p.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
  await btn(p, "room.leave").click();
  await p.getByRole("alertdialog").getByRole("button", { name: vi["room.leave"] }).click();
  await expect(p.getByLabel(vi["join.codeLabel"])).toBeVisible();
  await expect(host.getByText("0 bạn đã vào")).toBeAttached();
  await p.reload();
  await expect(p.getByLabel(vi["join.codeLabel"])).toBeVisible();
  await p.getByLabel(vi["join.codeLabel"]).fill(room.code);
  await btn(p, "join.codeSubmit").click();
  await expect(p.getByLabel(vi["join.nameLabel"])).toBeVisible();
});

const mapPic = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#5a8"/></svg>');
test("pinpoint after pinpoint: no old mark, not ready to send; the mark stays on its spot when the phone turns", async ({ browser }) => {
  const ctx = await context(browser, { width: 390, height: 844 }, false);
  await ctx.route("**/m/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: mapPic }));
  const pin = (qid: string) => () => ({ ...(PLAY.pads!() as object), pack: "/m/quiz0abc/0123456789abcdef", qi: Number(qid.slice(1)) - 1, question: { qid, type: "pinpoint", prompt: "", media: "images/map.svg", choices: [], timeMs: 20000, points: "standard" } });
  const { page, push } = await open(ctx, "play", pin("q3"));
  const img = page.getByTestId("pin-img"), mark = page.getByTestId("pin-mark");
  const where = async () => { const a = (await img.boundingBox())!, m = (await mark.boundingBox())!; return [(m.x + m.width / 2 - a.x) / a.width, (m.y + m.height / 2 - a.y) / a.height]; };
  await expect(btn(page, "q.pinSubmit")).toBeDisabled();
  const b = (await img.boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.25, b.y + b.height * 0.7);
  for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(150);
    const [x, y] = await where();
    expect(Math.abs(x! - 0.25), JSON.stringify(size)).toBeLessThan(0.01);
    expect(Math.abs(y! - 0.7), JSON.stringify(size)).toBeLessThan(0.01);
  }
  push(pin("q4")());
  await expect(mark).toHaveCount(0);
  await expect(btn(page, "q.pinSubmit")).toBeDisabled();
  await ctx.close();
});

test("a long info page shrinks until all of it can be read", async ({ browser }) => {
  const ctx = await context(browser, { width: 1280, height: 720 }, true);
  const v = HOST.info!() as { question: { body: string } };
  v.question.body = Array(4).fill(v.question.body).join(" ");
  const { page } = await open(ctx, "host", () => v);
  const b = page.locator("[data-body]");
  await expect(b).toBeVisible();
  await page.waitForTimeout(300);
  const r = await b.evaluate((e) => ({ over: e.scrollHeight - e.clientHeight, px: parseFloat(getComputedStyle(e).fontSize) }));
  expect(r.over).toBeLessThanOrEqual(1);
  expect(r.px).toBeLessThan(40);
  await ctx.close();
});

test("two questions with the same picture: it is still there after the old question has gone", async ({ browser }) => {
  const quiz = { harre: 1, title: "Ảnh", questions: [1, 2].map((i) => ({ type: "info", prompt: `Trang ${i}`, image: "images/a.png" })) };
  const { id, editKey } = (await (await fetch(`${BASE}/api/quiz`, { method: "POST", body: JSON.stringify(quiz) })).json()) as { id: string; editKey: string };
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  expect((await fetch(`${BASE}/api/quiz/${id}/img?path=images/a.png`, { method: "PUT", headers: { "X-Edit-Key": editKey, "content-type": "image/png" }, body: png })).status).toBe(200);
  const room = await createRoom({ quizId: id });
  const host = await hostPage(browser, room, { motion: "high" });
  await phone(await browser.newContext(small), room.code, "An");
  await host.locator("[data-primary]:enabled").click();
  const shown = () => host.locator("[data-qtype] img").evaluateAll(async (l) => (await Promise.all(l.map((e) => fetch((e as HTMLImageElement).src).then((r) => r.ok, () => false)))).join());
  await expect.poll(shown).toBe("true");
  await btn(host, "q.hostNext").click();
  await expect(host.getByText("Trang 2")).toBeVisible();
  await host.waitForTimeout(1500);
  expect(await shown()).toBe("true");
});

test("a picture shared by two users is let go with the last one, and the others stay", async () => {
  const real = globalThis.fetch;
  const bytes = buildPack([{ path: "a.webp", type: "image/webp", bytes: new Uint8Array([1, 2, 3]) }, { path: "b.webp", type: "image/webp", bytes: new Uint8Array([4]) }]);
  globalThis.fetch = (async () => new Response(bytes as BodyInit)) as typeof fetch;
  const pack = new MediaPack("/m/x");
  await pack.load();
  globalThis.fetch = real;
  const there = (u: string) => fetch(u).then((r) => r.ok, () => false);
  const a = pack.take("a.webp")!, b = pack.take("b.webp")!;
  expect(pack.take("a.webp")).toBe(a);
  pack.drop("a.webp");
  expect([await there(a), await there(b)]).toEqual([true, true]);
  pack.drop("a.webp");
  expect([await there(a), await there(b)]).toEqual([false, true]);
});

const row = (i: number, x: object) => { const p = people(45)[i]!; return { id: p.id, name: p.name, score: p.score, rank: i + 1, delta: 0, ...x }; };
const boardOf = (qi: number, hot: object) => ({ ...(HOST.board!() as object), qi, board: { hidden: false, climbers: [], top: Array.from({ length: 5 }, (_, i) => row(i, {})), rest: Array.from({ length: 40 }, (_, i) => row(i + 5, i === 6 ? hot : {})) } });
test("a streak of 3 at place 12 has its flame below the first five; a miss puts it out; still at low motion", async ({ browser }) => {
  for (const motion of ["high", "low"]) {
    const ctx = await context(browser, { width: 1280, height: 720, motion }, true);
    const { page, push } = await open(ctx, "host", () => boardOf(3, { streak: 3, was: 2 }));
    const list = page.locator("ol");
    const flame = page.locator("[data-flame]");
    await expect(flame).toHaveText("+3");
    expect(await list.evaluate((e) => e.scrollTop)).toBe(0);
    await expect(flame).not.toBeInViewport();
    await page.waitForTimeout(motion === "high" ? 3200 : 100);
    for (let i = 0; i < 9; i++) { await page.keyboard.press("ArrowDown"); await page.waitForTimeout(motion === "high" ? 350 : 30); }
    await expect(flame).toBeInViewport();
    const anims = await flame.evaluate((e) => e.getAnimations({ subtree: true }).length);
    if (motion === "low") expect(anims).toBe(0);
    else expect(anims).toBeGreaterThan(2);
    push(boardOf(4, { streak: 0, was: 3 }));
    if (motion === "high") await expect(flame).toHaveCount(0, { timeout: 8000 });
    else await expect(flame).toBeHidden();
    // down to the last one
    await page.locator("[data-rest]").last().scrollIntoViewIfNeeded();
    await expect(page.locator("[data-rest]").last()).toBeInViewport();
    await ctx.close();
  }
});

test("45 flames cost no frames", async ({ browser }) => {
  const ctx = await context(browser, { width: 1280, height: 720, motion: "high" }, true);
  const all = (hot: object) => { const v = boardOf(3, {}) as { board: { top: object[]; rest: object[] } }; v.board.top = v.board.top.map((r) => ({ ...r, ...hot })); v.board.rest = v.board.rest.map((r) => ({ ...r, ...hot })); return v; };
  const { page } = await open(ctx, "host", () => all({ streak: 8, was: 8 }));
  await expect(page.locator("[data-flame]")).toHaveCount(45);
  await page.waitForTimeout(3500);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Performance.enable");
  const busy = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const a = await busy();
  await page.waitForTimeout(3000);
  const z = await busy();
  const share = (z.TaskDuration! - a.TaskDuration!) / 3;
  console.log(`main thread busy ${(share * 100).toFixed(1)} %, layouts ${z.LayoutCount! - a.LayoutCount!}`);
  expect(z.LayoutCount! - a.LayoutCount!).toBeLessThan(10);
  expect(share).toBeLessThan(0.25);
  await ctx.close();
});

test("a name without a phone stands on the podium of its team with its own figure", async ({ browser }) => {
  const ctx = await context(browser, { width: 1280, height: 720 }, true);
  const v = HOST.teamPodium!() as { teams: { members: object[] }[] };
  v.teams[0]!.members = [{ id: "ttyped0", name: "Lan", avatar: look(77), connected: true, typed: true }];
  const { page } = await open(ctx, "host", () => v, "?flat");
  await expect(page.locator('[data-place="1"]').getByText("Lan")).toBeVisible();
  await expect(page.locator('[data-place="1"] [data-who] canvas, [data-place="1"] [data-who] img').first()).toBeVisible();
  await ctx.close();
});

test("KaTeX stands in the face and size of the text around it", async ({ browser }) => {
  const ctx = await context(browser, { width: 1280, height: 720 }, true);
  const v = HOST.open!() as { question: { prompt: string } };
  v.question.prompt = "Tính $\\mathrm{H_2O} + 25$ khi biết $\\frac{a}{b} = \\sqrt{x^2 + 1}$";
  const { page } = await open(ctx, "host", () => v);
  const k = page.locator("[data-prompt] .katex").first();
  await expect(k).toBeVisible();
  const [a, b] = await k.evaluate((e) => [e, e.closest("[data-prompt]")!].map((x) => { const c = getComputedStyle(x); return `${c.fontFamily} ${c.fontSize}`; }));
  expect(a).toBe(b);
  await ctx.close();
});

test("the folded options work, and after a game hide-and-seek is one press away with the same people", async ({ browser }) => {
  const room = await createRoom({ quiz: { harre: 1, title: "Ngắn", questions: [{ type: "info", prompt: "Xong" }] } });
  const host = await hostPage(browser, room, OFF);
  await phone(await browser.newContext(small), room.code, "An");
  await btn(host, "settings.menu").click();
  await host.locator("details summary").click();
  const late = host.getByRole("switch", { name: vi["settings.lateJoin"] });
  await expect(late).toBeChecked();
  await late.click();
  await expect(late).not.toBeChecked(); // the switch shows what the room says, not the click
  await host.getByLabel(vi["settings.closed"]).selectOption("0");
  await expect(host.getByLabel(vi["settings.closed"])).toHaveValue("0");
  await host.keyboard.press("Escape");
  await btn(host, "lobby.hostStart").click();
  await btn(host, "q.hostNext").click();
  await btn(host, "podium.hostShowAwards").click();
  await btn(host, "end.otherMode").click();
  await btn(host, "mode.picker.name").click();
  await expect(host.getByRole("heading", { name: vi["picker.title"] })).toBeVisible();
  await expect(host.getByTestId("code")).toHaveText(room.code);
  await expect(host.getByText("1 bạn đã vào")).toBeVisible();
});
