/** Đường đua over real sockets: eight run (one of them a real phone page), four watch; pause, reloads, a phone that dies, the table, the next heat. */
import { expect, test, type Page } from "@playwright/test";
import { BASE, createRoom, hostPage, vi, warp, watch } from "./m1.helpers";
import { assertNoOverflowOrClip } from "../../../tools/qa-fixture";
import { context, HOST, open, people } from "./states";

const quiz = { harre: 1, title: "Đường đua", questions: Array.from({ length: 9 }, (_, i) => ({ type: "choice", prompt: `Câu số ${i + 1}: đâu là đáp án?`, choices: [{ text: "Đúng", correct: true }, { text: "Sai 1" }, { text: "Sai 2" }] })) };
const NAMES = ["Bình", "Chi", "Dũng", "Giang", "Hà", "Khôi", "Lan", "Mai", "Nam", "Oanh"];

/** a phone without a page: answers every `ms`, right with `share` */
class Runner {
  ws: WebSocket;
  id = "";
  n = 0;
  strides = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private ask: { n: number; choices: { id: string; text: string }[] } | null = null;
  constructor(code: string, name: string, private share: number, private ms: number) {
    this.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${code}?role=play`);
    this.ws.onopen = () => this.ws.send(JSON.stringify({ t: "join", name }));
    this.ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.t === "welcome") this.id = m.playerId;
      if (m.t === "stride") this.strides++;
      if (m.view) {
        this.ask = m.view.run?.ask ?? null;
        if (m.view.phase === "open" && this.ask && !this.timer) this.timer = setInterval(() => this.go(), this.ms);
        if (m.view.phase === "podium") this.stop();
      }
      if (m.t === "judged") this.ask = m.next;
    };
  }
  private go() {
    if (!this.ask) return;
    const ok = this.n++ % 10 < this.share * 10;
    this.ws.send(JSON.stringify({ t: "answer", qid: String(this.ask.n), value: this.ask.choices.find((c) => (c.text === "Đúng") === ok)!.id, elapsed: this.ms - 50 }));
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  die() { this.stop(); this.ws.close(); }
}
const join = async (page: Page, code: string, name: string) => {
  await page.goto(`/#${code}`);
  await page.getByLabel(vi["join.nameLabel"]).fill(name);
  await page.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  await expect(page.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
};
const far = (host: Page) => host.getByTestId("track").locator("li").evaluateAll((l) => l.map((x) => Number((x as HTMLElement).dataset.pos ?? 0)));

test("race: a short one with eight runners and four watchers, to the table and into the next heat", async ({ browser }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  const room = await createRoom({ mode: "race", quiz });
  const host = await hostPage(browser, room, { motion: "low" });
  watch(host, "host", errors);
  host.setDefaultTimeout(9000);
  const pages: Page[] = [];
  for (const name of ["An", "Phúc"]) {
    const page = await (await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })).newPage();
    watch(page, name, errors);
    await join(page, room.code, name);
    page.setDefaultTimeout(9000);
    pages.push(page);
  }
  const [a, w] = pages as [Page, Page];
  const bots = NAMES.map((n, i) => new Runner(room.code, n, i < 3 ? 1 : 0.6, 2300 + i * 260));
  await expect(host.locator("[data-person]")).toHaveCount(12);

  // the lobby: draw, send back, press somebody in, the length
  const start = host.getByRole("button", { name: vi["race.start"] }), line = host.getByTestId("race-line").locator("[data-line]");
  await expect(start).toBeDisabled();
  await host.getByTestId("race-draw").click();
  await expect(line).toHaveCount(8);
  await expect(start).toBeEnabled();
  await host.getByRole("button", { name: vi["cup.clear"] }).click();
  for (const who of ["An", ...NAMES.slice(0, 7)]) await host.getByRole("button", { name: who, exact: true }).dispatchEvent("click"); // portraits may stand in front of each other
  await expect(line).toHaveCount(8);
  await expect(a.getByTestId("race-drawn")).toBeVisible();
  await expect(w.getByTestId("race-drawn")).toHaveCount(0);
  await host.getByRole("radio", { name: vi["race.short"].replace("{n}", "3") }).click();
  await assertNoOverflowOrClip(host);
  await start.click();
  await expect(host.getByText(vi["race.ready"])).toBeVisible();
  await expect(a.getByTestId("race-wait")).toBeVisible();
  await expect(a.getByTestId("ask")).toBeVisible({ timeout: 8000 });

  // a runner: right or wrong at once, own place
  await a.waitForTimeout(500);
  await a.locator("[data-pad]", { hasText: "Đúng" }).click();
  await expect(a.getByTestId("race-right")).toHaveText("1 đúng");
  await expect(a.getByTestId("race-place")).toHaveText(/Hạng \d/);
  await assertNoOverflowOrClip(a);
  await a.waitForTimeout(350);
  await a.locator("[data-next]").click();
  // a watcher: the leaders and a cheer
  await expect(w.getByTestId("race-leaders").locator("li")).toHaveCount(3);
  await w.locator("[data-emote=clap]").click();
  await assertNoOverflowOrClip(w);
  bots[6]!.die();

  // a pause stands still everywhere, reloads lose nothing
  await host.getByRole("button", { name: vi["race.pause"] }).click();
  await expect(a.getByTestId("race-wait")).toContainText(vi["race.paused"]);
  await host.waitForTimeout(600);
  const still = await far(host);
  await a.reload();
  await expect(a.getByTestId("race-right")).toHaveText("1 đúng");
  await host.waitForTimeout(500);
  expect(await far(host)).toEqual(still);
  expect(Math.max(...still)).toBeGreaterThan(1);
  await host.getByRole("button", { name: vi["race.resume"] }).click();
  await expect(a.getByTestId("ask")).toHaveAttribute("data-n", "1");
  const before = await far(host);
  await host.reload();
  await expect(host.getByTestId("track").locator("li")).toHaveCount(8);
  await expect.poll(async () => Math.min(...(await far(host)).map((x, i) => x - before[i]!))).toBeGreaterThan(0);
  await expect(a.getByTestId("ask")).toBeVisible();

  // home, the table, the ranking
  await expect.poll(() => bots[0]!.strides, { timeout: 30_000 }).toBeGreaterThan(20);
  await expect.poll(async () => { await warp(room, 2500, (v) => v.phase === "open"); return host.getByTestId("prints").getAttribute("data-still", { timeout: 100 }).catch(() => null); }, { timeout: 90_000, intervals: [1000] }).toBe("true");
  await expect(a.getByTestId("race-end")).toContainText(/Hạng \d/);
  await expect(w.getByTestId("race-end")).toContainText(vi["watch.title"]); // who was first is on the TV
  const menu = () => host.getByRole("button", { name: vi["prints.menu"] }).click();
  await menu();
  await host.getByRole("menuitem", { name: vi["board.title"] }).click();
  const rows = host.getByTestId("ranking").locator("li[data-place]");
  await expect(rows).toHaveCount(8);
  await expect(rows.first()).toContainText(/giây · \d+ \/ \d+ câu đúng/);
  await assertNoOverflowOrClip(host);
  await host.getByRole("button", { name: vi["prints.back"] }).click();

  // the next heat: first those who have not run yet
  await menu();
  await host.getByRole("menuitem", { name: vi["race.next"] }).click();
  await expect(line).toHaveCount(8);
  const drawn = await line.locator("span").allTextContents();
  for (const who of ["Phúc", "Mai", "Nam", "Oanh"]) expect(drawn).toContain(who);
  await start.click();
  await expect(host.getByTestId("track").locator("li")).toHaveCount(8);
  await expect(w.getByTestId("ask")).toBeVisible({ timeout: 8000 });
  await host.getByRole("button", { name: vi["race.stop"] }).click();
  await expect(host.getByTestId("prints")).toHaveAttribute("data-still", "true", { timeout: 20_000 });
  await menu();
  await host.getByRole("menuitem", { name: vi["race.again"] }).click();
  await expect(line).toHaveCount(8);
  expect((await line.locator("span").allTextContents()).sort()).toEqual(drawn.sort());
  bots.forEach((b) => b.die());
  expect(errors).toEqual([]);
});

test("race: the host takes over the camera with the keyboard and the panel, and gives it back", async ({ browser }) => {
  test.setTimeout(90_000);
  const ctx = await context(browser, { width: 960, height: 540, motion: "high" }, true);
  const { page, sent } = await open(ctx, "host", HOST.race!, "?gl");
  const live = page.locator("[data-live=race][data-on]"), shot = (x: string) => expect(live).toHaveAttribute("data-shot", x), who = async () => (await live.getAttribute("data-who"))!.split(" ")[0]!;
  await expect(live).toBeVisible({ timeout: 45_000 });
  for (const [i, x] of ["side", "front", "chase", "high", "duel", "line"].entries()) { await page.keyboard.press(String(i + 1)); await shot(x); }
  // it stays there
  await page.waitForTimeout(3500);
  await shot("line");
  await page.keyboard.press("1");
  await shot("side");
  const ids = people(8).map((p) => p.id);
  await page.keyboard.press("ArrowRight");
  await expect.poll(who).toBe(ids[1]);
  await page.keyboard.press("ArrowRight");
  await expect.poll(who).toBe(ids[2]);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(who).toBe(ids[1]);
  await page.getByTestId("race-camera").click();
  const panel = page.getByRole("group", { name: vi["race.camera"] });
  await expect(panel.getByRole("button", { pressed: true })).toContainText(vi["race.shot.side"]);
  await assertNoOverflowOrClip(page);
  await panel.getByRole("button", { name: vi["race.shot.high"] }).click();
  await shot("high");
  await page.keyboard.press("0");
  await expect(panel.getByRole("button", { pressed: true })).toContainText(vi["race.auto"]);
  await expect.poll(who).toBe(ids[0]);
  // → is a key of the camera here, not the primary button
  expect(sent.join()).not.toContain('"pause"');
  await ctx.close();
});
