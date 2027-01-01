/** /thu.html: every mode from its button to its end with bots as the class, the real projector page on the left and the real phone on the right. */
import { expect, test, type Page } from "@playwright/test";
import { warp } from "./m1.helpers";

type V = Record<string, any>;
/** a third pair of eyes: the room as the server tells it, and commands as the projector sends them */
async function room(page: Page, mode: string) {
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem("harre.host.here") ?? "null")?.code ?? ""), { timeout: 15_000 }).not.toBe("");
  await page.evaluate(() => {
    const w = window as V, r = JSON.parse(sessionStorage.getItem("harre.host.here")!);
    w.eye?.close();
    w.seen = null;
    const ws = (w.eye = new WebSocket(`${location.origin.replace("http", "ws")}/ws/${r.code}?role=host&key=${r.hostKey}`));
    ws.onmessage = (e: MessageEvent) => { const m = JSON.parse(e.data); if (m.t === "host") w.seen = m.view; if (m.t === "more") setTimeout(() => ws.send('{"t":"flush"}'), m.ms); if (m.t === "emote" || m.t === "go") w.moves = (w.moves ?? 0) + 1; };
  });
  const view = () => page.evaluate(() => (window as V).seen as V | null);
  const until = async (f: (v: V) => boolean, what: string, ms = 30_000) => { await expect.poll(async () => { const v = await view(); return !!v && f(v); }, { timeout: ms, message: `${mode}: ${what}`, intervals: [200] }).toBe(true); return (await view())!; };
  const cmd = (c: object) => page.evaluate((x) => (window as V).eye.send(JSON.stringify(x)), c);
  await until((v) => (v.mode ?? "classic") === mode && v.players.length === 12, "twelve bots in the lobby");
  return { until, cmd };
}
const NAMES: Record<string, RegExp> = {};
test.beforeAll(async () => { const vi = (await import("../src/text/vi.json", { with: { type: "json" } })).default as Record<string, string>; for (const m of ["classic", "team", "tug", "race", "cup", "tea", "hall", "picker", "poll", "wall", "split"]) NAMES[m] = new RegExp(`^${vi[`mode.${m}.name`]}$`); });

test("every mode with bots, from the button to the end", async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 1440, height: 860 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("websocket", (ws) => ws.on("framereceived", (f) => { const x = String(f.payload); if (/"t":"rejected"/.test(x) && !/"reason":"(closed|late|stale)"/.test(x)) errors.push(x.slice(0, 120)); }));
  await page.goto("/thu.html?noGl");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Bớt bạn ảo" }).click();
  const go = async (mode: string) => { await page.evaluate(() => sessionStorage.removeItem("harre.host.here")); await page.waitForTimeout(500); await page.getByRole("button", { name: NAMES[mode]! }).click(); return room(page, mode); };
  const stage = page.frameLocator("iframe").first(), phone = page.frameLocator("aside iframe");

  for (const mode of ["classic", "team"]) {
    const { until, cmd } = await go(mode);
    if (mode === "classic") { // the phone on the right is one more pupil
      await phone.getByRole("textbox").first().fill("Tôi");
      await phone.getByRole("textbox").first().press("Enter");
      await until((v) => v.players.length === 13, "the own phone");
      await phone.getByRole("button").first().waitFor();
      await cmd({ t: "kick", playerId: (await until(() => true, "")).players.find((p: V) => p.name === "Tôi").id });
    }
    await cmd({ t: "start" });
    let right = 0;
    for (let k = 0; k < 6; k++) {
      let v = await until((x) => ["open", "boost"].includes(x.phase) && x.qi === k, `question ${k + 1}`);
      if (v.phase === "boost") { await cmd({ t: "next" }); v = await until((x) => x.phase === "open", "open"); }
      v = await until((x) => x.phase === "reveal", "the reveal", 40_000);
      expect(v.reveal.answered, `${mode} ${k + 1} answers`).toBeGreaterThanOrEqual(9);
      right += v.reveal.correctCount;
      await cmd({ t: "next" });
      v = await until((x) => ["board", "explain"].includes(x.phase), "the board");
      if (v.phase === "explain") { await cmd({ t: "next" }); await until((x) => x.phase === "board", "the board"); }
      await cmd({ t: "next" });
    }
    // twelve of mixed ability, six questions of five kinds
    expect(right).toBeGreaterThan(25); expect(right).toBeLessThan(66);
  }
  {
    const { until, cmd } = await go("tug");
    await cmd({ t: "tugSettings", minutes: 1 });
    await cmd({ t: "start" });
    await until((v) => v.phase === "open", "the match");
    await page.getByRole("button", { name: "Rớt mạng 5 bạn" }).click();
    const v = await until((x) => x.phase === "podium", "the end", 90_000);
    expect(v.tally.every((x: V) => x.answered > 3)).toBe(true);
    expect(v.tally.reduce((a: number, x: V) => a + x.right, 0)).toBeGreaterThan(30);
  }
  {
    const { until, cmd } = await go("race");
    await cmd({ t: "raceSettings", settings: { length: "short" } });
    await cmd({ t: "raceLine", ids: (await until(() => true, "")).players.slice(0, 8).map((p: V) => p.id) });
    await until((v) => v.line.length === 8, "the line");
    await cmd({ t: "start" });
    const v = await until((x) => x.phase === "podium", "the end", 120_000);
    expect(v.runners.every((r: V) => r.n > 1)).toBe(true);
  }
  {
    const { until, cmd } = await go("cup");
    await cmd({ t: "cupSettings", settings: { clock: 15, answer: 3, pace: "fast" } });
    await cmd({ t: "cupLine", ids: (await until(() => true, "")).players.slice(0, 3).map((p: V) => p.id) });
    await until((v) => v.line.length === 3, "the line");
    await cmd({ t: "start" });
    let fans = 0;
    await expect.poll(async () => { const v = await until(() => true, ""); fans = Math.max(fans, v.duel ? v.duel.fans[0].length + v.duel.fans[1].length : 0); if (["bracket", "enter", "advance"].includes(v.phase) && fans > 5) await cmd({ t: "next" }); return v.phase; }, { timeout: 150_000, intervals: [700] }).toBe("podium");
    const v = await until(() => true, "");
    expect(v.champions).toHaveLength(1);
    expect(v.rounds.flatMap((r: V) => r.matches).filter((m: V) => m.winner !== null && m.by !== "bye").every((m: V) => m.by === "score" || m.by === "time")).toBe(true);
  }
  {
    const { until, cmd } = await go("hall");
    await expect.poll(() => page.evaluate(() => (window as V).moves ?? 0), { timeout: 20_000 }).toBeGreaterThan(5);
    await cmd({ t: "hallSit", on: true });
    await until((v) => v.hall?.seated && v.hall.hands.length > 0, "a raised hand", 60_000);
  }
  {
    const { until, cmd } = await go("picker");
    await cmd({ t: "start" });
    await until((v) => v.phase === "hiding" && v.hidden + v.sitOut === 12, "all hidden");
  }
  {
    const { until, cmd } = await go("poll");
    await cmd({ t: "pollOpen", prompt: "?", options: ["Có", "Không", "Chưa rõ"], multi: false });
    await until((v) => v.voted === 12, "all votes");
  }
  {
    const { until, cmd } = await go("wall");
    await cmd({ t: "wallOpen", prompt: "?", display: "cloud", perPlayer: 2, approve: false });
    await until((v) => v.posts.length >= 20, "posts", 60_000);
  }
  {
    const { until, cmd } = await go("split");
    await cmd({ t: "split", params: { who: "all", ids: [], n: 1, by: "count", value: 3, manual: [], seed: 7 } });
    await until((v) => v.teams?.length === 3, "three groups");
    await expect(stage.locator("body")).toContainText("Minh Anh");
  }
  // the class leaves with the room
  await cmd0(page, { t: "end" });
  await expect(page.locator("aside iframe")).toHaveCount(0, { timeout: 10_000 });
  expect(errors).toEqual([]);
});
const cmd0 = (page: Page, c: object) => page.evaluate((x) => (window as V).eye.send(JSON.stringify(x)), c);

test("the tea shop with bots: names, both matches' stations, orders, drinks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("websocket", (ws) => ws.on("framereceived", (f) => { const x = String(f.payload); if (/"t":"rejected"/.test(x) && !/"reason":"(closed|stale|early|cap|dup)"/.test(x)) errors.push(x.slice(0, 120)); }));
  await page.goto("/thu.html?noGl");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Bớt bạn ảo" }).click();
  await page.getByRole("button", { name: NAMES.tea! }).click();
  const { until, cmd } = await room(page, "tea"), ids = (await until(() => true, "")).players.map((p: V) => p.id) as string[];
  await cmd({ t: "teaTeams", teams: [ids.slice(0, 3), ids.slice(3, 6)] });
  await until((v) => v.teams.length === 2, "two teams");
  await cmd({ t: "start" });
  const named = await until((v) => v.phase === "setup" && v.teams.every((x: V) => x.name && x.seats.every(Boolean)), "stations and names", 28_000);
  expect(named.teams.every((x: V) => !x.name.startsWith("#"))).toBe(true);
  await cmd({ t: "next" });
  await until((v) => v.phase === "tree", "the tree");
  await cmd({ t: "next" });
  await until((v) => v.phase === "open", "the match");
  // somebody of the class stands at a counter: the projector page shows who
  await expect(page.frameLocator("iframe").first().locator("[data-who]").first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(20_000);
  await cmd({ t: "endQuestion" });
  const v = await until((x) => x.phase === "count", "the counts");
  expect(v.shops[0].sold + v.shops[1].sold).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test("the own phone plays by itself at one station and sells a cup, then the user takes over", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  const errors: string[] = [], seen = () => page.evaluate(() => { const d = document.querySelector<HTMLIFrameElement>("aside iframe")?.contentDocument; return { room: d?.querySelector<HTMLElement>("[data-testid=station]")?.dataset.room, sold: Number(d?.querySelector("[data-testid=sold] b")?.textContent ?? 0) }; });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/thu.html?noGl&auto=giao");
  await expect.poll(async () => (await seen()).room, { timeout: 30_000, message: "the phone stands at the counter" }).toBe("giao");
  // nobody but the own phone hands out drinks in this shop
  await expect.poll(async () => (await seen()).sold, { timeout: 45_000, message: "a cup is sold" }).toBeGreaterThan(0);
  await page.getByTestId("auto").click();
  await expect(page.getByTestId("auto")).toHaveAttribute("aria-pressed", "false");
  const room = await page.evaluate(() => JSON.parse(sessionStorage.getItem("harre.host.here")!) as { code: string; hostKey: string });
  await warp(room, 130_000, (v) => v.phase === "open");
  await expect.poll(async () => (await seen()).room, { timeout: 10_000, message: "the shop closes" }).toBeUndefined();
  expect(errors).toEqual([]);
});
