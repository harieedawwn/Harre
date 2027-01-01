/** The end of every mode on the phone: one's own result only (who has won is on the TV), and nobody blinks on the way there. */
import { expect, test } from "@playwright/test";
import { HOST, PLAY, context, open, teaAt } from "./states";

const SIZE = { width: 360, height: 640, theme: "light" as const };
/** state → what has to be there; null = only the figure */
const ENDS: Record<string, RegExp | null> = {
  podium: /2/, ended: /12/, held: null, watchTeams: /./, tugEnd: /23/, raceEnd: /2/, raceEndWatch: /xem/,
  cupWon: /Đoán đúng/, cupLost: /3/, cupChampion: /9/, cupOut: /1/, cupFans: /2/, teaChampion: /24/, teaOut: /24/, teaDrank: /3/, teaDry: null,
};
test("only the own result", async ({ browser }) => {
  const ctx = await context(browser, SIZE, false), { page, push } = await open(ctx, "play", PLAY.pads!);
  for (const [name, has] of Object.entries(ENDS)) {
    push(PLAY[name]!());
    const main = page.locator("main");
    if (has) await expect.poll(() => main.innerText(), { message: name }).toMatch(has); // some ends load late
    else await page.waitForTimeout(400);
    const text = await main.innerText();
    expect(text, name).not.toMatch(/thắng|thua|vô địch|số một|nhìn lên bảng/i);
  }
  await ctx.close();
});
test("the figure is there in the first picture of the next screen", async ({ browser }) => {
  const ctx = await context(browser, SIZE, false), { page, push } = await open(ctx, "play", PLAY.cupOut!);
  // both faces are drawn once (a phone that joins does it while it waits)
  await expect(page.getByTestId("cup-end")).toBeVisible();
  for (const name of ["cupWon", "cupOut"]) { push(PLAY[name]!()); await page.waitForTimeout(500); await expect(page.locator("main canvas[data-avatar][data-ready]").first()).toBeVisible(); }
  await page.evaluate(() => {
    const w = window as unknown as { seen: number; empty: number }; w.seen = w.empty = 0;
    const look = () => { for (const c of document.querySelectorAll<HTMLCanvasElement>("main canvas[data-avatar]")) { w.seen++; if (!c.dataset.ready) w.empty++; } requestAnimationFrame(look); };
    look();
  });
  for (const name of ["held", "cupWon", "teaDry", "cupOut"]) { push(PLAY[name]!()); await page.waitForTimeout(300); }
  const r = await page.evaluate(() => { const { seen, empty } = window as unknown as { seen: number; empty: number }; return { seen, empty }; });
  expect(r.seen).toBeGreaterThan(5);
  expect(r.empty).toBe(0);
  await ctx.close();
});
test("the clock of a tea match starts at 2:02", async ({ browser }) => {
  const ctx = await context(browser, { ...SIZE, width: 1366, height: 768 }, true), { page, push } = await open(ctx, "host", HOST.lobbyFew!);
  push(teaAt("enter"));
  await expect(page.getByTestId("tea-clock")).toHaveText("2:02", { timeout: 20_000 });
  await ctx.close();
});
