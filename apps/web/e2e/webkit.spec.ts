/** P06: the phone flow on real WebKit with iPhone 13 emulation (host stays on Chromium). Run with E2E_WEBKIT=1. */
import { test, expect, chromium } from "@playwright/test";
import { Bot, createRoom, hostPage, joinViaForm, noHScroll, vi, watch } from "./m1.helpers";

test("iPhone/WebKit phone joins, answers every type, reloads, reaches the podium without overflow", async ({ page, context }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
  const room = await createRoom({ settings: { introMs: 1200, closedMs: 600 } });
  const host = await hostPage(browser, room);
  const bots = [0, 1].map((i) => new Bot(room.code, `Bot ${i}`, "mixed", i));
  await Promise.all(bots.map((b) => b.connect()));
  watch(page, "iphone", errors);
  await joinViaForm(page, room.code, "Nguyễn Thị Thuỳ Dương");
  expect((await noHScroll(page)).ok).toBe(true);
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();

  let reloaded = false;
  const seen = new Set<string>();
  const deadline = Date.now() + 120_000;
  const podium = host.getByText(vi["podium.title"]);
  while (Date.now() < deadline && !(await podium.isVisible())) {
    const input = page.getByPlaceholder(vi["q.typePlaceholder"]);
    if ((await input.count()) > 0 && (await input.isEnabled())) {
      seen.add("text");
      await input.fill("Hà Nội");
      await page.getByRole("button", { name: vi["q.typeSubmit"] }).click().catch(() => {});
    }
    const pad = page.locator("[data-pad]:enabled").first();
    if ((await pad.count()) > 0) {
      seen.add("pads");
      await pad.tap({ timeout: 2000 }).catch(() => {});
      const confirm = page.getByRole("button", { name: vi["q.multiSubmit"] });
      if ((await confirm.count()) > 0 && (await confirm.isEnabled())) { seen.add("multi"); await confirm.tap().catch(() => {}); }
      if (!reloaded && (await page.locator("[data-pad][data-me]").count()) > 0) {
        reloaded = true;
        await page.reload();
        await expect(page.getByLabel(vi["join.nameLabel"])).toHaveCount(0);
        await expect(page.getByText("Nguyễn Thị Thuỳ")).toBeVisible();
      }
    }
    expect((await noHScroll(page)).ok).toBe(true);
    const next = host.getByRole("button", { name: vi["q.hostNext"] });
    if (await next.isVisible()) await next.click().catch(() => {});
    const end = host.getByRole("button", { name: vi["q.hostEndQuestion"] });
    if (await end.isVisible() && seen.size && Math.random() < 0.15) await end.click().catch(() => {});
    await host.waitForTimeout(150);
  }
  await expect(podium).toBeVisible();
  expect(reloaded).toBe(true);
  for (const k of ["pads", "text", "multi"]) expect(seen).toContain(k);
  expect(errors).toEqual([]);
  bots.forEach((b) => b.close());
  await browser.close();
});
