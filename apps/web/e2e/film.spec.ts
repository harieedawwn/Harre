/** The film after the last question: chosen by what happened, skippable at any moment, and never where there is no 3D or no motion. */
import { test, expect, type Page } from "@playwright/test";
import { HOST, context, open, people } from "./states";
import vi from "../src/text/vi.json" with { type: "json" };

type V = Record<string, unknown> & { players: { id: string; score: number }[] };
/** a game with these scores for the first three; `boards` = the winner's score at earlier boards */
const game = (scores: number[]) => {
  const players = people(12).map((p, i) => ({ ...p, connected: true, score: scores[i] ?? 4000 - i * 100 }));
  const podium = players.slice(0, 3).map((p) => ({ id: p.id, name: p.name, score: p.score, rank: 1 + scores.filter((s) => s > p.score).length, delta: 0 }));
  return {
    board: (qi: number, first = scores[0]!) => ({ ...HOST.board!(), qi, players: players.map((p, i) => (i ? p : { ...p, score: first })), moment: null }) as unknown as V,
    end: () => ({ ...HOST.podium!(), qi: 2, players, podium }) as unknown as V,
  };
};
const film = (p: Page) => p.getByTestId("film");
const results = (p: Page) => p.getByText(vi["podium.title"]);
async function start(page: Page, push: (v: object) => void, g: ReturnType<typeof game>, first?: number) {
  await expect(page.locator("[data-primary]")).toBeVisible();
  push(g.board(1, first));
  await page.waitForTimeout(250);
  push(g.board(2, first));
  await page.waitForTimeout(250);
  push(g.end());
}
const small = { width: 640, height: 360 };

test("the film fits the game, and Space leaves it at any moment without touching the room", async ({ browser }) => {
  const ctx = await context(browser, { ...small, motion: "high" }, true);
  const sent: string[] = [];
  ctx.on("page", (p) => p.on("websocket", (ws) => ws.on("framesent", (f) => sent.push(String(f.payload)))));
  const stories: [number[], string, number?][] = [[[9800, 8900, 8100], "classic"], [[9830, 9800, 8100], "close"], [[9800, 8900, 8100], "comeback", 0], [[12400, 8900, 8100], "runaway"]];
  const { page, push } = await open(ctx, "host", () => HOST.lobby!(), "?gl");
  for (let i = 0; i < 10; i++) {
    const [scores, id, first] = stories[i % 4]!;
    await start(page, push, game(scores), first);
    await expect(film(page)).toHaveAttribute("data-story", id);
    await expect(page.locator("[data-live=film][data-on]")).toBeVisible({ timeout: 20_000 });
    // any moment of the film: the world is run on by hand, the rest is real
    const at = Math.random() * 16;
    await page.evaluate((s) => { const st = (window as unknown as { live: { stage: { step(dt: number): void } & { hooks: Set<(dt: number, t: number) => void> } } }).live.stage; for (let k = 0; k < s * 20; k++) st.hooks.forEach((f) => f(1 / 20, 0)); }, at);
    await page.keyboard.press("Space");
    await expect(film(page), `skipped at ${at.toFixed(1)} s`).toHaveCount(0, { timeout: 3000 });
    await expect(results(page)).toBeVisible();
    await expect(page.locator("[data-primary]")).toHaveText(vi["podium.hostShowAwards"]);
    push(HOST.lobby!());
    await expect(results(page)).toHaveCount(0);
    await page.waitForTimeout(400);
  }
  expect(sent.join()).not.toContain('"next"');
  await ctx.close();
});

test("left alone it settles into the results by itself; a reload goes straight there", async ({ browser }) => {
  const ctx = await context(browser, { ...small, motion: "high" }, true);
  const g = game([9800, 8900, 8100]);
  let now: () => object = () => g.board(1);
  const { page, push } = await open(ctx, "host", () => now(), "?gl");
  await start(page, push, g);
  now = g.end;
  await expect(film(page)).toBeVisible();
  const seen = new Set<string>();
  for (const end = Date.now() + 60_000; (await film(page).count()) && Date.now() < end; await page.waitForTimeout(150)) seen.add((await film(page).getAttribute("data-shot", { timeout: 500 }).catch(() => null)) ?? "");
  expect([...seen].filter(Boolean)).toEqual(["march", "third", "second", "breath", "face", "hero", "photo"]);
  await expect(results(page)).toBeVisible();
  await page.reload();
  await expect(results(page)).toBeVisible();
  await expect(film(page)).toHaveCount(0);
  await ctx.close();
});

for (const [name, motion, query] of [["no graphics card", "high", ""], ["motion low", "low", "?gl"], ["motion off", "off", "?gl"]] as const)
  test(`${name}: straight to the podium`, async ({ browser }) => {
    const ctx = await context(browser, { ...small, motion }, true);
    const { page, push } = await open(ctx, "host", HOST.board!, query);
    await start(page, push, game([9800, 8900, 8100]));
    await expect(results(page)).toBeVisible({ timeout: 3000 });
    await expect(film(page)).toHaveCount(0);
    await ctx.close();
  });
