/** /cine.html: the cutscene alone, started, held, moved to a second and looked at with other people and shapes. */
import { test, expect, type Page } from "@playwright/test";

type Win = Window & { live: { scene: { t: number; done: boolean; shot: string } }; __sfx?: { id: string }[] };
const now = (p: Page) => p.evaluate(() => (window as unknown as Win).live.scene.t);
const on = (p: Page) => expect(p.locator("[data-live=cine][data-on]")).toBeVisible({ timeout: 30_000 });

test("runs, holds, jumps to a second and starts again", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 620 } }), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/cine.html?gl");
  await on(page);
  await expect.poll(() => now(page), { timeout: 20_000 }).toBeGreaterThan(0.5);
  await page.getByRole("button", { name: "Dừng" }).click();
  await page.waitForTimeout(200);
  const held = await now(page);
  await page.waitForTimeout(400);
  expect(await now(page)).toBe(held);
  await page.locator("input[type=range]").fill("14");
  await expect.poll(() => now(page)).toBe(14);
  await expect(page.getByTestId("film")).toHaveAttribute("data-shot", "winner:face");
  await expect(page.getByRole("heading", { name: /Gia\s*Huy/ })).toBeVisible();
  await expect(page.locator("output")).toHaveText("14,00");
  await page.getByRole("button", { name: "Từ đầu" }).click();
  await expect.poll(() => now(page)).toBeLessThan(7);
  const box = () => page.getByTestId("film").evaluate((e) => +(e.clientWidth / e.clientHeight).toFixed(2));
  expect(await box()).toBeCloseTo(16 / 9, 1);
  await page.locator("select").nth(4).selectOption("4:3");
  await on(page);
  expect(await box()).toBeCloseTo(4 / 3, 1);
  expect(errors).toEqual([]);
  await page.close();
});

test("without 3D nothing hangs: the page stays usable", async ({ browser }) => {
  const page = await browser.newPage();
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = (() => null) as never; });
  await page.goto("/cine.html");
  await page.getByRole("button", { name: "Chiếu" }).click();
  await expect(page.getByRole("button", { name: "Dừng" })).toBeVisible();
  await expect(page.locator("[data-live=cine]")).toHaveCount(0);
  await page.close();
});

test("every scene of the list opens", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 700, height: 560 } }), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/cine.html?gl&n=3");
  await page.locator("select").first().waitFor();
  const list = page.locator("select").first(), all = await list.locator("option").evaluateAll((l) => l.map((o) => (o as HTMLOptionElement).value));
  expect(all.length).toBeGreaterThan(10);
  for (const id of all) {
    await list.selectOption(id);
    await expect(page.locator("[data-live][data-on], [data-testid=prints][data-still], canvas").first(), id).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(300);
  }
  expect(errors).toEqual([]);
  await page.close();
});
