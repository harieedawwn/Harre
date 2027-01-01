/** Phones and the host on a bad line, with a room socket the test can cut or freeze. */
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { BASE, Bot, createRoom, hostPage, vi } from "./m1.helpers";

/** `frozen` = the line is dead but no close arrives, as after a laptop's sleep or a change of network */
async function line(page: Page) {
  const l = { frozen: false, opened: 0, now: null as WebSocketRoute | null, cut: () => l.now!.close({ code: 4000 }) };
  await page.routeWebSocket(/\/ws\//, (ws) => {
    const srv = ws.connectToServer();
    let dead = false;
    l.opened++;
    l.now = ws;
    l.frozen = false;
    ws.onMessage((m) => { dead ||= l.frozen; if (!dead) srv.send(m); });
    srv.onMessage((m) => { dead ||= l.frozen; if (!dead) ws.send(m); });
  });
  return l;
}
const quiz = (n: number) => ({ harre: 1, title: "Mạng yếu", questions: Array.from({ length: n }, (_, i) => ({ type: "choice", prompt: `Câu ${i + 1}`, timeSec: 60, choices: [{ text: "Đúng", correct: true }, { text: "Sai" }] })) });
/** the host over a raw socket */
async function rawHost(room: { code: string; hostKey: string }) {
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`);
  const h = { view: null as any, send: (m: object) => ws.send(JSON.stringify(m)), close: () => ws.close(), until: (f: (v: any) => boolean) => expect.poll(() => !!h.view && f(h.view)).toBe(true) };
  ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.t === "host") h.view = m.view; if (m.t === "more") setTimeout(() => h.send({ t: "flush" }), m.ms); };
  await h.until(() => true);
  return h;
}
async function join(page: Page, code: string, name: string) {
  await page.goto(`/#${code}`);
  await page.getByLabel(vi["join.nameLabel"]).fill(name);
  await page.getByRole("button", { name: vi["join.nameSubmit"] }).click();
}

test("the host's screen comes back within seconds after a sleep that left a dead socket", async ({ browser }) => {
  const room = await createRoom({ quiz: quiz(1) });
  const host = await hostPage(browser, room);
  const l = await line(host);
  await host.reload();
  await expect(host.getByTestId("code")).toBeVisible();
  l.frozen = true;
  const b = new Bot(room.code, "Đến lúc máy ngủ", "silent", 0);
  await b.connect();
  await host.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // lid open
  await expect(host.locator("[data-person]").getByText("ngủ")) // the hall shows short names
    .toBeVisible({ timeout: 12_000 });
  b.close();
});

for (const mode of ["picker", "poll"] as const)
  test(`${mode}: a choice tapped on a dead line still counts`, async ({ page }) => {
    const room = await createRoom({ mode });
    const host = await rawHost(room);
    const l = await line(page);
    await join(page, room.code, "Mất sóng");
    await host.until((v) => v.players.length === 1);
    host.send(mode === "picker" ? { t: "start" } : { t: "pollOpen", prompt: "?", options: ["Có", "Không"], multi: false });
    const tap = mode === "picker" ? page.locator("[data-spot='1']") : page.locator("[data-pad]").nth(1);
    await expect(tap).toBeVisible();
    l.frozen = true;
    await tap.click();
    await page.waitForTimeout(200);
    await l.cut();
    await host.until((v) => (mode === "picker" ? v.hidden === 1 : v.voted === 1));
    host.close();
  });

test("a phone that was away while the next game began does not hand in its old answer", async ({ page }) => {
  const room = await createRoom({ quiz: quiz(1), settings: { introMs: 1, closedMs: 1 } });
  const host = await rawHost(room);
  const l = await line(page);
  await join(page, room.code, "Đi vắng");
  await host.until((v) => v.players.length === 1);
  host.send({ t: "start" });
  await page.locator("[data-pad]:enabled").first().click();
  for (const ph of ["reveal", "board", "podium"]) { await host.until((v) => v.phase === ph); if (ph !== "podium") host.send({ t: "next" }); }
  await page.context().setOffline(true);
  await page.evaluate(() => { const W = window.WebSocket; (window as any).W = W; window.WebSocket = class extends W { constructor() { super("ws://127.0.0.1:1/"); } } as any; });
  await l.cut();
  await host.until((v) => !v.players[0].connected);
  const other = new Bot(room.code, "Ở lại", "silent", 1);
  await other.connect();
  host.send({ t: "switch", mode: "classic", settings: { introMs: 1, closedMs: 1 } });
  await host.until((v) => v.phase === "lobby");
  host.send({ t: "start" });
  await host.until((v) => v.phase === "open");
  await page.context().setOffline(false);
  await page.evaluate(() => { window.WebSocket = (window as any).W; dispatchEvent(new Event("online")); });
  await host.until((v) => v.players[0].connected);
  await page.waitForTimeout(800);
  expect(host.view.answered).toBe(0);
  await expect(page.locator("[data-pad]:enabled")).toHaveCount(2);
  other.close();
  host.close();
});

test("a phone whose line dies without a word at the end of a question is on the next one within seconds, and its pads stop on time", async ({ page }) => {
  const q = quiz(2);
  q.questions[0]!.timeSec = 5;
  const room = await createRoom({ quiz: q, settings: { introMs: 1, closedMs: 1 } });
  const host = await rawHost(room);
  const l = await line(page);
  await join(page, room.code, "Tắt tiếng");
  await host.until((v) => v.players.length === 1);
  host.send({ t: "start" });
  const pads = page.locator("[data-pad]:enabled");
  await expect(pads).toHaveCount(2);
  await page.waitForTimeout(host.view.closesAt - Date.now() - 400);
  l.frozen = true;
  await expect(pads).toHaveCount(2);
  await page.waitForTimeout(host.view.closesAt - Date.now() + 200);
  await expect(pads, "the time is up, whatever the line does").toHaveCount(0, { timeout: 100 });
  await host.until((v) => v.phase === "reveal");
  const over = Date.now();
  for (const ph of ["board", "open"]) { host.send({ t: "next" }); await host.until((v) => v.phase === ph); }
  await expect(page.locator("main")).toHaveAttribute("data-at", "open:1", { timeout: 20_000 });
  const ms = Date.now() - over;
  console.log(`next question ${ms} ms after the last one was over`);
  expect(ms).toBeLessThan(4000);
  await expect(pads).toHaveCount(2);
  host.close();
});

test("a tap on a screen that stands still finds a dead line", async ({ page }) => {
  const room = await createRoom({ quiz: quiz(2), settings: { introMs: 1, closedMs: 1 } });
  const host = await rawHost(room);
  const l = await line(page);
  await join(page, room.code, "Chạm thử");
  await host.until((v) => v.players.length === 1);
  host.send({ t: "start" });
  await page.locator("[data-pad]:enabled").first().click();
  await host.until((v) => v.phase === "reveal");
  await expect(page.locator("main")).toHaveAttribute("data-at", "reveal:0");
  l.frozen = true;
  for (const ph of ["board", "open"]) { host.send({ t: "next" }); await host.until((v) => v.phase === ph); }
  await page.waitForTimeout(3100);
  await expect(page.locator("main"), "nobody has told the phone").toHaveAttribute("data-at", "reveal:0");
  await page.mouse.click(180, 300);
  await expect(page.locator("main")).toHaveAttribute("data-at", "open:1", { timeout: 4000 });
  host.close();
});

test("a phone whose line dies without a word at the board shows the next question with the projector", { tag: "@smoke" }, async ({ page }) => {
  const room = await createRoom({ quiz: quiz(2), settings: { introMs: 1, closedMs: 1 } });
  const host = await rawHost(room);
  const l = await line(page);
  await join(page, room.code, "Chờ bảng điểm");
  await host.until((v) => v.players.length === 1);
  host.send({ t: "start" });
  await page.locator("[data-pad]:enabled").first().click();
  await host.until((v) => v.phase === "reveal");
  host.send({ t: "next" });
  await expect(page.locator("main")).toHaveAttribute("data-at", "board:0");
  l.frozen = true;
  await page.waitForTimeout(10_000);
  host.send({ t: "next" });
  await host.until((v) => v.phase === "open");
  await expect(page.locator("main")).toHaveAttribute("data-at", "open:1", { timeout: 4000 });
  host.close();
});
