/** The whole game from the keyboard (or a presentation remote): home → podium with Tab-free Space / Enter / → only. */
import { expect, test } from "@playwright/test";
import { Bot, vi, watch } from "./m1.helpers";

test("keyboard only: home to podium, then another round in the same room", async ({ page }) => {
  const errors: string[] = [];
  watch(page, "host", errors);
  await page.goto("/host");
  const primary = page.locator("[data-primary]");
  await expect(primary).toHaveText(vi["home.chooseMode"]);
  await page.keyboard.press("ArrowRight");
  await expect(primary).toHaveText(vi["host.create"]);
  await page.waitForTimeout(400); // presses closer than 350 ms count as one (remotes bounce)
  await page.keyboard.press("Enter"); // the first mode has the focus
  const code = (await page.getByTestId("code").textContent())!.trim();
  const bots = [0, 1, 2].map((i) => new Bot(code, `Bạn ${i + 1}`, i ? "mixed" : "right", i));
  await Promise.all(bots.map((b) => b.connect()));
  await expect(page.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "3"), { exact: true })).toBeVisible();
  await expect(primary).toHaveText(vi["lobby.hostStart"]);
  const podium = page.getByText(vi["podium.title"]);
  const end = Date.now() + 120_000;
  for (let k = 0; !(await podium.isVisible()); k++) {
    expect(Date.now(), "podium reached in time").toBeLessThan(end);
    // never cut a question short: → there means "end the question"
    const label = (await primary.count()) ? await primary.textContent({ timeout: 500 }).catch(() => "") : "";
    if (label && label !== vi["q.hostEndQuestion"]) await page.keyboard.press(k % 2 ? "Space" : "ArrowRight");
    await page.waitForTimeout(450);
  }
  await expect(primary).toHaveText(vi["podium.hostShowAwards"]);
  await page.waitForTimeout(400);
  await page.keyboard.press("Space");
  await expect(primary).toHaveText(vi["end.again"]);
  await page.waitForTimeout(400);
  await page.keyboard.press("ArrowRight");
  // same room, same people, fresh scores
  await expect(primary).toHaveText(vi["lobby.hostStart"]);
  await expect(page.getByTestId("code")).toHaveText(code);
  await expect(page.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "3"), { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName ?? "BODY")).not.toBe("INPUT");
  expect(errors).toEqual([]);
  bots.forEach((b) => b.close());
});
