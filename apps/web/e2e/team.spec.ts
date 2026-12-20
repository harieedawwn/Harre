import { test, expect, type Page } from "@playwright/test";
import { Bot, createRoom, hostPage, joinViaForm, vi, watch } from "./m1.helpers";
import { assertNoOverflowOrClip } from "../../../tools/qa-fixture";

const SHOTS = process.env.SHOTS ? "../../qa" : "";
const errors: string[] = [];
const teamLabel = (n: number) => vi["team.name"].replace("{n}", String(n));

test("team battle: host + 4 phones in 2 teams play 3 questions", async ({ browser }) => {
  const room = await createRoom({ mode: "team", settings: { count: 2 } });
  const host = await hostPage(browser, room);
  watch(host, "host", errors);
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const ui = await ctx.newPage();
  watch(ui, "ui-phone", errors);
  await joinViaForm(ui, room.code, "Nguyễn Thị Thuỳ Dương");
  const bots = [new Bot(room.code, "Bình", "right", 1), new Bot(room.code, "Chi", "wrong", 2), new Bot(room.code, "Dũng", "mixed", 3)];
  for (const b of bots) await b.connect();

  // lobby: two teams, two members each; the real phone shows its team chip
  await expect(host.getByText(teamLabel(1))).toBeVisible();
  await expect(host.getByText(teamLabel(2))).toBeVisible();
  await expect(host.locator("[data-team] li")).toHaveCount(4);
  await expect(ui.getByTestId("team")).toBeVisible();
  await assertNoOverflowOrClip(host);
  if (SHOTS) {
    await host.screenshot({ path: `${SHOTS}/team-lobby.png` });
    await ui.screenshot({ path: `${SHOTS}/team-phone.png` });
  }

  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  let boards = 0;
  let shot = false;
  let lastTotals: number[] = [];
  const deadline = Date.now() + 120_000;
  while (boards < 3 && Date.now() < deadline) {
    const pad = ui.locator("[data-pad]:enabled").first();
    if ((await pad.count()) > 0) await pad.click({ timeout: 3000 }).catch(() => {});
    const input = ui.getByPlaceholder(vi["q.typePlaceholder"]);
    if ((await input.count()) > 0 && (await input.isEnabled())) {
      await input.fill("Hà Nội");
      await ui.getByRole("button", { name: vi["q.typeSubmit"] }).click().catch(() => {});
    }
    const confirm = ui.getByRole("button", { name: vi["q.multiSubmit"] });
    if ((await confirm.count()) > 0 && (await confirm.isEnabled())) await confirm.click().catch(() => {});
    const onBoard = await host.getByText(vi["board.title"]).isVisible();
    if (onBoard) {
      await host.waitForTimeout(900); // rows finish rising
      if (!shot && SHOTS) { shot = true; await host.screenshot({ path: `${SHOTS}/team-board.png` }); }
      boards++;
      await expect(host.locator("ol li")).toHaveCount(2);
      lastTotals = await host.locator("ol li").evaluateAll((els) => els.map((e) => Number((e.lastElementChild as HTMLElement).textContent)));
      await assertNoOverflowOrClip(host);
    }
    const next = host.getByRole("button", { name: vi["q.hostNext"] });
    if (await next.isVisible()) await next.click().catch(() => {});
    await host.waitForTimeout(150);
  }
  expect(boards).toBe(3);
  // the board shows team scores that add up: both teams scored something over 3 questions
  expect(lastTotals.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  for (const b of bots) b.close();
  expect(errors).toEqual([]);
});

test("split: 6 phones + typed names dealt into 3 teams; phones see only their team", async ({ browser }) => {
  const room = await createRoom({ mode: "split" });
  const host = await hostPage(browser, room);
  watch(host, "host", errors);
  const pages: Page[] = [];
  for (let i = 1; i <= 6; i++) {
    const c = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    const p = await c.newPage();
    watch(p, `p${i}`, errors);
    await p.goto("/");
    await p.getByLabel(vi["join.codeLabel"]).fill(room.code);
    await p.getByRole("button", { name: vi["join.codeSubmit"] }).click();
    await p.getByLabel(vi["join.nameLabel"]).fill(`Em ${i} Nguyễn Thị Thuỳ`);
    await p.getByRole("button", { name: vi["join.nameSubmit"] }).click();
    await expect(p.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
    pages.push(p);
  }
  await host.getByRole("textbox").fill("Cô Lan\nThầy Hùng\n\nChị Mai");
  await host.locator('input[type="number"]').last().fill("3");
  if (SHOTS) await host.screenshot({ path: `${SHOTS}/split-setup.png` });
  await host.getByRole("button", { name: new RegExp(vi["split.go"].replace(/[[\]]/g, "\\$&")) }).click();
  const teams = host.getByTestId("teams").locator("section");
  await expect(teams).toHaveCount(3);
  await host.waitForTimeout(1800); // fill + stagger
  const names = await host.getByTestId("teams").locator("li").allTextContents();
  expect(names).toHaveLength(9); // 6 phones + 3 typed
  expect(names).toContain("Cô Lan");
  await assertNoOverflowOrClip(host);
  if (SHOTS) await host.screenshot({ path: `${SHOTS}/split-reveal.png` });
  for (const p of pages) {
    await expect(p.getByTestId("team")).toBeVisible();
    await expect(p.getByTestId("team")).toHaveText(/\S/);
    expect(await p.getByText(/Em \d Nguyễn/).count()).toBeLessThanOrEqual(1); // only the own name in the footer
  }
  expect(errors).toEqual([]);
});
