/** Old laptops: what is timed starts when its scene is there, however late that is; a machine that draws slowly is found out; "Máy yếu" can be set by hand. */
import { test, expect, type Browser } from "@playwright/test";
import { HOST, context, open } from "./states";
import vi from "../src/text/vi.json" with { type: "json" };

/** the figures' file arrives `late` ms after the page asked */
async function lateRoom(browser: Browser, first: () => object, late: number) {
  const ctx = await context(browser, { width: 640, height: 360, motion: "high" }, true);
  await ctx.route("**/3d/avatar/avatar.glb", async (r) => { await new Promise((ok) => setTimeout(ok, late)); await r.continue().catch(() => {}); });
  const sent: string[] = [];
  ctx.on("page", (p) => p.on("websocket", (ws) => ws.on("framesent", (f) => sent.push(String(f.payload)))));
  return { ctx, sent, ...(await open(ctx, "host", first, "?gl")) };
}

test("podium: blocks and people rise together when the scene comes 4 s late", async ({ browser }) => {
  const { ctx, page } = await lateRoom(browser, HOST.podium!, 4000);
  const down = () => page.locator("[data-plinth]").first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).f > 10);
  await expect(page.locator("[data-plinth]").first()).toBeAttached();
  await page.waitForTimeout(2500);
  expect(await page.locator("[data-live=podium][data-on]").count()).toBe(0);
  expect(await down(), "blocks wait below").toBe(true);
  await expect(page.locator("[data-live=podium][data-on]")).toBeAttached({ timeout: 20_000 });
  await expect.poll(down, { timeout: 8000 }).toBe(false);
  await ctx.close();
});

test("a rare moment has its full time after a scene that comes 3 s late", async ({ browser }) => {
  const { ctx, page, push } = await lateRoom(browser, HOST.board!, 3500);
  await expect(page.locator("[data-primary]")).toBeVisible();
  push(HOST.rare_solo!());
  await expect(page.locator("[data-live=moment][data-on]")).toBeAttached({ timeout: 20_000 });
  const t = Date.now();
  await expect(page.getByTestId("rare")).toHaveCount(0, { timeout: 9000 });
  expect(Date.now() - t).toBeGreaterThan(2000);
  await ctx.close();
});

test("the film is played, not skipped, when its scene comes 5 s late", async ({ browser }) => {
  const { ctx, page, push } = await lateRoom(browser, HOST.board!, 5500);
  await expect(page.locator("[data-primary]")).toBeVisible();
  push(HOST.podium!());
  await expect(page.locator("[data-live=film][data-on], [data-live=cine][data-on]")).toBeAttached({ timeout: 20_000 });
  await expect(page.getByTestId("film")).toHaveAttribute("data-shot", /\w/);
  await ctx.close();
});

test("a machine that draws below 25 fps is remembered as weak; the setting has the last word", async ({ browser }) => {
  const ctx = await context(browser, { width: 640, height: 360, motion: "high" }, true);
  const { page } = await open(ctx, "host", HOST.lobbyFew!, "?gl");
  const kept = () => page.evaluate(() => localStorage.getItem("harre.slow"));
  await expect(page.locator("[data-live=hall][data-on]")).toBeAttached({ timeout: 20_000 });
  expect(await kept()).toBeNull();
  await page.evaluate(() => { const w = window as unknown as { live: { stage: { each(f: () => void): () => void } }; fast: () => void }; w.fast = w.live.stage.each(() => { for (const t = performance.now() + 70; performance.now() < t; ); }); });
  await expect.poll(kept, { timeout: 20_000 }).toBe("1");
  await page.evaluate(() => (window as unknown as { fast: () => void }).fast());
  await page.getByRole("button", { name: vi["settings.menu"] }).click();
  const group = page.getByRole("group", { name: vi["settings.slow"] });
  await group.getByRole("radio", { name: vi["settings.slowAuto"], exact: true }).click({ timeout: 6000 }); // already chosen: nothing is forgotten by accident
  await group.getByRole("radio", { name: vi["settings.slowOff"], exact: true }).click({ timeout: 6000 });
  await expect(page.locator("html")).toHaveAttribute("data-slow", "off");
  expect(await kept()).toBeNull();
  await ctx.close();
});

test("weak machine: the ×N card comes without blur, everything else is there", async ({ browser }) => {
  for (const [slow, soft] of [["on", 0], ["off", 1]] as const) {
    const ctx = await context(browser, { width: 640, height: 360, motion: "high" }, true);
    await ctx.addInitScript((m) => localStorage.setItem("harre.host.prefs", JSON.stringify({ ...JSON.parse(localStorage.getItem("harre.host.prefs")!), slow: m })), slow);
    const { page, push } = await open(ctx, "host", HOST.board!);
    await expect(page.locator("[data-primary]")).toBeVisible();
    push({ ...HOST.board!(), phase: "boost", board: null, boost: { x: 2, at: Date.now() } });
    await expect(page.getByTestId("boost")).toBeAttached();
    await expect(page.getByTestId("boost").locator("[data-soft]")).toHaveCount(soft);
    await expect(page.getByTestId("boost").locator("img")).toHaveCount(2);
    await ctx.close();
  }
});
