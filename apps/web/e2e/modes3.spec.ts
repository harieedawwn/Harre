import { test, expect, type Browser, type Page } from "@playwright/test";
import { Bot, SAMPLE, clickNextUntil, createRoom, hostPage, joinViaForm, vi, watch } from "./m1.helpers";
import { assertNoOverflowOrClip } from "../../../tools/qa-fixture";

const v = vi as Record<string, string>;
const FAST = { introMs: 300, closedMs: 200 };
const fill = (k: string, vars: Record<string, string | number>) => v[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(vars[x]));

/** the first n questions of the sample (an info slide, then scored ones): scripted phones know the answers by position */
const part = (n: number) => ({ ...SAMPLE, questions: SAMPLE.questions.slice(0, n) });

/** Host page, one real phone page and three scripted phones. */
async function table(browser: Browser, mode: string, questions: number, settings: object, errors: string[]) {
  const room = await createRoom({ mode, quiz: part(questions), settings: { ...FAST, ...settings } });
  const host = await hostPage(browser, room, { motion: "low" });
  watch(host, "host", errors);
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const ui = await ctx.newPage();
  watch(ui, "phone", errors);
  await joinViaForm(ui, room.code, "Nguyễn Thị Thuỳ Dương");
  const bots = [new Bot(room.code, "Bình", "right", 1), new Bot(room.code, "Chi", "mixed", 2), new Bot(room.code, "Dũng", "wrong", 3)];
  for (const b of bots) await b.connect();
  return { room, host, ui, bots };
}
/** the real phone taps whatever it is offered: answers, the class guess, someone to back */
function phone(ui: Page, seen: Set<string>) {
  return async () => {
    const tap = async (what: string, l: ReturnType<Page["locator"]>) => {
      if (await l.first().isVisible().catch(() => false)) await l.first().click({ timeout: 1000 }).then(() => seen.add(what), () => {});
    };
    await tap("pad", ui.locator("[data-pad]:enabled"));
    await tap("confirm", ui.getByRole("button", { name: v["q.multiSubmit"]! }));
    const input = ui.getByPlaceholder(v["q.typePlaceholder"]!);
    if ((await input.isVisible().catch(() => false)) && (await input.isEnabled().catch(() => false))) await input.fill("Hà Nội", { timeout: 1000 }).catch(() => {});
    await tap("guess", ui.getByTestId("guess").locator('button[aria-pressed="false"]').nth(3));
    await tap("back", ui.getByTestId("cup-pick").locator('button[aria-pressed="false"]'));
  };
}
const start = (host: Page) => host.getByRole("button", { name: v["lobby.hostStart"]! }).click();
const podium = (host: Page) => async () => host.getByRole("button", { name: v["podium.hostShowAwards"]! }).isVisible();

test("tug: two sides, the rope after a question, a winner", async ({ browser }) => {
  const errors: string[] = [], seen = new Set<string>();
  const { host, ui, bots } = await table(browser, "tug", 4, { closedMs: 1500 }, errors);
  await expect(host.locator("[data-team] li")).toHaveCount(4);
  await expect(host.getByText(v["tug.left"]!)).toBeVisible();
  await expect(ui.getByTestId("tug-side")).toBeVisible();
  await assertNoOverflowOrClip(host);
  await start(host);
  await clickNextUntil(host, () => host.getByTestId("rope").isVisible(), 40_000, phone(ui, seen));
  await expect(ui.getByTestId("tug-line")).toBeVisible();
  await assertNoOverflowOrClip(host);
  await clickNextUntil(host, podium(host), 45_000, phone(ui, seen));
  await expect(host.getByTestId("rope")).toHaveAttribute("data-winner", /0|1|draw/);
  await expect(ui.getByTestId("tug-line")).toBeVisible();
  expect(seen).toContain("pad");
  expect(seen).toContain("guess");
  for (const b of bots) b.close();
  expect(errors).toEqual([]);
});

test("cup: qualifying, bracket, a supporter's pick, champion", async ({ browser }) => {
  const errors: string[] = [], seen = new Set<string>();
  // three questions of qualifying and a final of two: two of the four people are supporters
  const { host, ui, bots } = await table(browser, "cup", 6, { qual: 3, per: 2 }, errors);
  bots.push(new Bot((await host.getByTestId("code").textContent())!, "Giang", "right", 4));
  await bots[3]!.connect();
  await start(host);
  // it never answers: the host ends each question once the scripted phones are done
  const hurry = async () => {
    const end = host.getByRole("button", { name: v["q.hostEndQuestion"]! });
    if (await host.getByText(/^4 \/ 5/).isVisible().catch(() => false)) await end.click({ timeout: 500 }).catch(() => {});
  };
  await clickNextUntil(host, () => host.getByText(v["cup.qualify"]!).isVisible(), 40_000, hurry);
  await clickNextUntil(host, () => host.getByTestId("bracket").isVisible(), 40_000, hurry);
  await assertNoOverflowOrClip(host);
  // the real phone never answered, so it is outside the bracket
  await expect(ui.getByTestId("cup-pick")).toBeVisible();
  await phone(ui, seen)();
  await expect(ui.getByTestId("cup-pick").locator('button[aria-pressed="true"]')).toHaveCount(1);
  await clickNextUntil(host, podium(host), 40_000, phone(ui, seen));
  await expect(host.getByTestId("champion")).toContainText(/Bình|Giang/);
  await assertNoOverflowOrClip(host);
  expect(seen).toContain("back");
  for (const b of bots) b.close();
  expect(errors).toEqual([]);
});

test("a finished classic game switches to the race without rejoining", async ({ browser }) => {
  const errors: string[] = [], seen = new Set<string>();
  const { room, host, ui, bots } = await table(browser, "classic", 4, {}, errors);
  await start(host);
  await clickNextUntil(host, podium(host), 45_000, phone(ui, seen));
  // host command straight on the socket: the "other mode" button is part of the new shell (P13)
  const ws = new WebSocket(`ws://127.0.0.1:8787/ws/${room.code}?role=host&key=${room.hostKey}`);
  await new Promise((r) => ws.addEventListener("open", r));
  ws.send(JSON.stringify({ t: "switch", mode: "race" }));
  await expect(host.getByText(fill("lobby.hostPlayerCount", { count: 4 }), { exact: true })).toBeVisible();
  await expect(ui.getByText(v["lobby.phoneWaiting"]!)).toBeVisible();
  ws.close();
  await expect(host.getByRole("button", { name: v["lobby.hostStart"]! })).toBeVisible({ timeout: 15_000 });
  await start(host);
  seen.clear();
  await clickNextUntil(host, () => host.getByTestId("track").isVisible(), 40_000, phone(ui, seen));
  expect(seen, "pads are free again although question ids repeat").toContain("pad");
  await expect(host.getByTestId("track").locator("li")).toHaveCount(4);
  await expect(ui.getByTestId("race-line")).toBeVisible();
  await assertNoOverflowOrClip(host);
  await clickNextUntil(host, podium(host), 45_000, phone(ui, seen));
  await expect(host.locator('[data-place="1"]')).toContainText("Bình");
  for (const b of bots) b.close();
  expect(errors).toEqual([]);
});
