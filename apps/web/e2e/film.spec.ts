/** The end of a game: the film chosen by what happened, skippable at any moment; then three prints on a table with one tiny tab, and everything the tab leads to. */
import { test, expect, type Page } from "@playwright/test";
import { HOST, context, open, people } from "./states";
import { atEnd, table } from "./m1.helpers";
import vi from "../src/text/vi.json" with { type: "json" };

type V = Record<string, unknown> & { players: { id: string; score: number }[] };
/** a game with these scores for the first ones, among `n` people */
const game = (scores: number[], n = 12) => {
  const players = people(n).map((p, i) => ({ ...p, connected: true, score: scores[i] ?? 4000 - i * 80 }));
  const rank = (s: number) => 1 + players.filter((p) => p.score > s).length;
  const podium = players.slice(0, 3).map((p) => ({ id: p.id, name: p.name, score: p.score, rank: rank(p.score), delta: 0 }));
  return {
    board: (qi: number, first = scores[0]!) => ({ ...HOST.board!(), qi, players: players.map((p, i) => (i ? p : { ...p, score: first })), moment: null }) as unknown as V,
    end: () => ({ ...HOST.podium!(), qi: 2, players, podium }) as unknown as V,
  };
};
const film = (p: Page) => p.getByTestId("film"), still = (p: Page) => p.locator("[data-testid=prints][data-still]");
async function start(page: Page, push: (v: object) => void, g: ReturnType<typeof game>, first?: number) {
  await expect(page.locator("[data-primary]")).toBeVisible();
  push(g.board(1, first));
  await page.waitForTimeout(250);
  push(g.board(2, first));
  await page.waitForTimeout(250);
  push(g.end());
}
const small = { width: 640, height: 360 };
const LIVE = "[data-live=cine][data-on]";
/** names and faces of the prints: nothing lies over them, they are inside the picture; sizes follow the places */
async function readable(page: Page) {
  const bad = await page.evaluate(() => {
    const T = document.querySelector("[data-testid=prints]")!, W = T.getBoundingClientRect(), out: string[] = [], l = [...T.querySelectorAll<HTMLElement>("[data-print]")];
    const over = (el: Element, x: number, y: number) => { const e = document.elementsFromPoint(x, y).find((q) => q.closest("[data-print]")); return e?.closest("[data-print]") !== el.closest("[data-print]"); };
    for (const p of l) {
      const h = p.querySelector("h1")!, r = document.createRange();
      r.selectNodeContents(h);
      const n = r.getBoundingClientRect(), q = p.querySelector("[data-pic]")!.getBoundingClientRect(), name = h.textContent!;
      if (h.scrollWidth > h.clientWidth + 1) out.push(`${name}: cut off`);
      for (const [b, k] of [[n, "name"], [{ left: q.left + q.width * 0.24, right: q.right - q.width * 0.24, top: q.top + q.height * 0.1, bottom: q.top + q.height * 0.72 }, "face"]] as const) {
        if (b.left < W.left || b.right > W.right || b.top < W.top || b.bottom > W.bottom) out.push(`${name}: ${k} outside`);
        for (const fx of [0.02, 0.25, 0.5, 0.75, 0.98]) for (const fy of [0.1, 0.5, 0.9]) if (over(p, b.left + (b.right - b.left) * fx, b.top + (b.bottom - b.top) * fy)) return [...out, `${name}: ${k} covered`];
      }
    }
    const w = l.map((p) => [Number(p.dataset.place), p.offsetWidth] as const).sort((a, b) => a[0] - b[0]);
    w.forEach(([p, x], i) => { const o = w[i + 1]; if (o && (o[0] === p ? Math.abs(o[1] - x) > 1 : o[1] >= x)) out.push(`sizes ${JSON.stringify(w)}`); });
    return out;
  });
  expect(bad).toEqual([]);
}

test("the film fits the game, and Space leaves it at any moment without touching the room", async ({ browser }) => {
  const ctx = await context(browser, { ...small, motion: "high" }, true);
  // one room: what it saw last counts too
  const stories: [number[], string, string, number?][] = [
    [[9800, 8900, 8100], "classic", "third duo klass"], [[9800, 8900, 8100], "classic", "third second winner klass"], [[9830, 9800, 8100], "close", "third duo klass"], [[9800, 9800, 8100], "close", "third duo klass"],
    [[9800, 8900, 8100], "comeback", "third second comeback klass", 0], [[12400, 8900, 8100], "runaway", "runaway klass"], [[9800, ...Array(11).fill(0)], "classic", "winner klass"], [Array(12).fill(0), "none", "klass"],
  ];
  const { page, push, sent } = await open(ctx, "host", () => HOST.lobby!(), "?gl");
  for (const [k, [scores, id, scenes, first]] of stories.entries()) {
    await start(page, push, game(scores.map((x, i) => (i === 2 && x ? x + k : x))), first); // with the same scores it would be the same game, opened again
    await expect(film(page)).toHaveAttribute("data-story", id);
    await expect(page.locator(LIVE)).toBeVisible({ timeout: 20_000 });
    expect(await page.evaluate(() => (window as unknown as { live: { scene: { reel: { segs: { id: string }[] } } } }).live.scene.reel.segs.map((s) => s.id).join(" "))).toBe(scenes);
    await page.waitForTimeout(3000); // a first press sooner than this is taken for a slip
    // any moment of the film: its clock is put there by hand, the rest is real
    const at = await page.evaluate((k) => { const s = (window as unknown as { live: { scene: { t: number; secs: number } } }).live.scene; return (s.t = s.secs * 0.9 * k); }, Math.random());
    await page.waitForTimeout(120);
    await page.keyboard.press("Space");
    await expect(film(page), `skipped at ${at.toFixed(1)} s`).toHaveCount(0, { timeout: 3000 });
    await expect(still(page)).toBeVisible({ timeout: 8000 });
    // the pictures were drawn before the film began: nothing runs behind the table
    await expect(page.locator("[data-testid=prints] canvas")).toHaveCount(3);
    await expect(page.locator("[data-live]")).toHaveCount(0);
    push(HOST.lobby!());
    await expect(table(page)).toHaveCount(0);
    await page.waitForTimeout(400);
  }
  expect(sent.join()).not.toContain('"next"');
  await ctx.close();
});

test("left alone the last picture freezes into the first print; a reload shows the table again", async ({ browser }) => {
  const ctx = await context(browser, { ...small, motion: "high" }, true);
  const g = game([9800, 8900, 8100]);
  let now: () => object = () => g.board(1);
  const { page, push, sent } = await open(ctx, "host", () => now(), "?gl");
  await start(page, push, g);
  now = g.end;
  await expect(page.locator(LIVE)).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => { const s = (window as unknown as { live: { scene: { t: number; secs: number } } }).live.scene; s.t = s.secs - 1; });
  expect(sent.join()).not.toContain('"told"');
  await expect(film(page)).toHaveAttribute("data-shot", "klass:near");
  // no black in between: the table stands there in the same moment
  await expect(table(page)).toBeVisible({ timeout: 8000 });
  await expect(still(page)).toBeVisible({ timeout: 8000 });
  await expect.poll(() => sent.join()).toContain('"told"'); // phones say their place now
  await expect(page.locator("[data-print] h1")).toHaveCount(3);
  await page.reload();
  await expect(film(page)).toHaveCount(0);
  await expect(still(page)).toBeVisible({ timeout: 25_000 });
  await expect(page.locator("[data-testid=prints] canvas")).toHaveCount(3);
  await ctx.close();
});

for (const [name, motion, query] of [["no graphics card", "high", ""], ["motion low", "low", "?gl"], ["motion off", "off", "?gl"]] as const)
  test(`${name}: straight to the table, with flat portraits`, async ({ browser }) => {
    const ctx = await context(browser, { ...small, motion }, true);
    const { page, push } = await open(ctx, "host", HOST.board!, query);
    await start(page, push, game([9800, 8900, 8100]));
    await expect(still(page)).toBeVisible({ timeout: 6000 });
    await expect(film(page)).toHaveCount(0);
    await expect(page.locator("[data-live]")).toHaveCount(0);
    if (motion !== "high") expect(await page.evaluate(() => document.getAnimations().filter((a) => a.effect && (a.effect as KeyframeEffect).target?.closest("[data-print]")).length)).toBe(0);
    await readable(page);
    await ctx.close();
  });

test("the tab: opens and closes in every way, ranking with everybody and the awards, home asks once, play again and the smaller ways on", async ({ browser }) => {
  const ctx = await context(browser, { width: 1280, height: 720, motion: "low" }, true);
  const g = game([9800, 8900, 8100], 45);
  const { page, push, sent } = await open(ctx, "host", g.end, "");
  const tab = page.getByRole("button", { name: vi["prints.menu"] }), entry = (k: keyof typeof vi) => page.getByRole("menuitem", { name: vi[k], exact: true });
  await expect(still(page)).toBeVisible({ timeout: 8000 });
  const size = await tab.evaluate((e) => ({ hit: [e.offsetWidth, e.offsetHeight], seen: (e.firstElementChild as HTMLElement).offsetWidth * (e.firstElementChild as HTMLElement).offsetHeight }));
  expect(Math.min(...size.hit)).toBeGreaterThanOrEqual(44);
  expect(size.seen).toBeLessThan(200);
  // nothing else to press lies on the photos
  expect(await page.locator("[data-ctl] button").count()).toBe(0);
  await expect(entry("end.again")).toBeHidden();
  await tab.click();
  await expect(entry("end.again")).toBeVisible();
  await tab.click();
  await expect(entry("end.again")).toBeHidden();
  await page.keyboard.press("Space");
  await expect(entry("end.again")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(entry("end.again")).toBeHidden();
  await page.waitForTimeout(400);
  await tab.click();
  await page.mouse.click(200, 200);
  await expect(entry("end.again")).toBeHidden();
  for (const k of ["end.otherMode", "end.otherQuiz"] as const) await expect(entry(k)).toHaveCount(0);
  await atEnd(page, "board.title");
  const list = page.getByTestId("ranking");
  await expect(list.locator("ol li")).toHaveCount(45);
  await expect(list.locator("ol li").first()).toContainText("9800");
  await list.locator("ol li").last().scrollIntoViewIfNeeded();
  await expect(list.locator("ol li").last()).toBeInViewport();
  expect(sent.filter((x) => x.includes('"next"'))).toHaveLength(1); // the room works out the awards
  push({ ...HOST.awards!(), qi: 2, players: g.end().players });
  await expect(list.getByText(vi["awards.fastest"])).toBeVisible();
  await page.getByRole("button", { name: vi["prints.back"] }).click();
  await expect(list).toHaveCount(0);
  await expect(page.locator("[data-print]")).toHaveCount(3);
  await atEnd(page, "prints.home");
  await expect(page.getByText(vi["room.leaveAsk"])).toBeVisible();
  await page.getByRole("button", { name: vi["room.stay"] }).last().click();
  await page.keyboard.press("Escape");
  await atEnd(page, "end.again");
  await expect.poll(() => sent.some((x) => x.includes('"switch"'))).toBe(true);
  await ctx.close();
});

const long = ["Nguyễn Hoàng Phương Quyên", "Christopher Alexander", "Tôn Nữ Thuỳ Dương"];
test("one, two, three, 45 people, ties, teams, a draw, long names: names and faces uncovered in every shape of window", async ({ browser }) => {
  const three = (s: number[], n: number) => { const g = game(s, n).end() as V & { podium: { id: string; name: string }[]; players: { id: string; name: string }[] }; g.podium.forEach((r, i) => (r.name = long[i]!)); g.players.forEach((p, i) => { if (long[i]) p.name = long[i]!; }); return () => g; };
  const cases: [string, () => object, number][] = [
    ["1", three([900], 1), 1], ["2", three([900, 500], 2), 2], ["3", three([900, 500, 300], 3), 3], ["45", three([9000, 8000, 7000], 45), 3], ["two first", three([9000, 9000, 7000], 20), 3], ["all first", three([9000, 9000, 9000], 20), 3], ["two second", three([9000, 7000, 7000], 20), 3],
    ["teams", HOST.teamPodium!, 3], ["tug", HOST.tugEnd!, 2], ["draw", () => ({ ...HOST.tugEnd!(), winner: "draw", pos: 0 }), 2],
  ];
  for (const [width, height] of [[1600, 900], [1024, 768], [820, 1180]] as const) {
    const ctx = await context(browser, { width, height, motion: "low" }, true);
    let now = cases[0]![1];
    const { page } = await open(ctx, "host", () => now(), "");
    for (const [name, view, n] of cases) {
      await test.step(`${name} at ${width}×${height}`, async () => {
        now = view;
        await page.reload();
        await expect(still(page)).toBeVisible({ timeout: 8000 });
        await expect(page.locator("[data-print]")).toHaveCount(n);
        await readable(page);
        // the photos are nearly everything on the screen
        const share = await page.evaluate(() => { const T = document.querySelector<HTMLElement>("[data-testid=prints]")!; return [...T.querySelectorAll<HTMLElement>("[data-print]")].reduce((a, p) => a + p.offsetWidth * p.offsetHeight, 0) / (T.clientWidth * T.clientHeight); });
        expect(share).toBeGreaterThan(n === 1 ? 0.38 : 0.36);
      });
    }
    await ctx.close();
  }
});
