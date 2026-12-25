import { test, expect, type Browser, type Page } from "@playwright/test";
import { Bot, SAMPLE, clickNextUntil, createRoom, hostPage, joinViaForm, vi, watch, table as prints } from "./m1.helpers";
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
  };
}
const start = (host: Page) => host.getByRole("button", { name: v["lobby.hostStart"]! }).click();
const podium = (host: Page) => async () => prints(host).isVisible();

test("cup: two are drawn, one duel to the champion; a watcher backs and cheers; every step is on time", async ({ browser }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  const choice = (i: number) => ({ type: "choice", prompt: `Câu hỏi số ${i + 1} về lịch sử`, timeSec: 20, choices: [{ text: "Đúng", correct: true }, { text: "Sai" }, { text: "Sai nữa" }, { text: "Vẫn sai" }] });
  const room = await createRoom({ mode: "cup", quiz: { harre: 1, title: "Đấu loại", questions: Array.from({ length: 6 }, (_, i) => choice(i)) }, settings: { clock: 15, answer: 3, pace: "fast" } });
  const host = await hostPage(browser, room, { motion: "high" });
  watch(host, "host", errors);
  const phones: Page[] = [];
  for (const name of ["Thuỳ Dương", "Bình", "Chi"]) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    watch(p, name, errors);
    await joinViaForm(p, room.code, name);
    phones.push(p);
  }
  const line = host.getByTestId("cup-line"), begin = host.getByRole("button", { name: v["cup.start"]!, exact: true });
  await expect(begin).toBeDisabled();
  // the flat hall: a press on a portrait draws one person; one alone cannot start
  await host.locator('[data-person]').filter({ hasText: "Dương" }).click();
  await expect(line.locator("[data-line]")).toHaveCount(1);
  await expect(host.getByText(fill("cup.missing", { n: 1 }))).toBeVisible();
  await expect(begin).toBeDisabled();
  await expect(phones[0]!.getByTestId("cup-drawn")).toBeVisible();
  await assertNoOverflowOrClip(host);
  await host.locator('[data-person]').filter({ hasText: "Bình" }).click();
  await expect(line.locator("[data-line]")).toHaveCount(2);
  // when each step shows, measured on the page against the server's own times
  await host.evaluate(() => {
    const w = window as unknown as { seen: [string, number][] };
    w.seen = [];
    let last = "";
    const look = () => {
      const el = document.querySelector<HTMLElement>("[data-testid=ask]"), key = el ? `${el.dataset.step}` : "";
      if (key !== last) { last = key; if (key) w.seen.push([key, Date.now()]); }
    };
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-step"] });
  });
  const asks: Record<string, number>[] = [];
  const spy = new WebSocket(`ws://127.0.0.1:8787/ws/${room.code}?role=host&key=${room.hostKey}`);
  spy.addEventListener("message", (e) => { const m = JSON.parse(String(e.data)) as { t: string; view?: { phase: string; ask: Record<string, number> | null } }; if (m.view?.phase === "open" && m.view.ask && asks.at(-1)?.at !== m.view.ask.at) asks.push(m.view.ask); });
  await begin.click();
  await expect(host.getByTestId("bracket")).toBeVisible();
  await expect(phones[0]!.getByText(v["cup.youNext"]!)).toBeVisible();
  await phones[2]!.getByTestId("cup-pick").getByRole("button", { name: "Bình" }).click();
  await host.getByRole("button", { name: v["cup.go"]! }).click();
  await expect(host.getByTestId("ask")).toBeVisible({ timeout: 8000 });
  // the pads are dark while the class reads
  await expect(phones[0]!.locator("[data-pad]").first()).toBeDisabled();
  await expect(host.getByTestId("fans-1")).toHaveText(fill("cup.fans", { n: 1 }));
  await phones[2]!.locator('[data-emote="clap"]').click();
  await phones[0]!.locator('[data-pad][data-i="1"]').click(); // waits until they wake
  await phones[1]!.locator('[data-pad][data-i="0"]').click();
  await expect(host.getByTestId("score-1")).toHaveText("3");
  await expect(host.getByTestId("score-0")).toHaveText("−1");
  await expect(phones[1]!.getByText(v["cup.right"]!, { exact: true })).toBeVisible();
  // pause in the next question: the pads go dark, the clock of the duel stands
  await expect(phones[0]!.locator("[data-pad]").first()).toBeEnabled({ timeout: 8000 });
  await host.getByRole("button", { name: v["cup.pause"]!, exact: true }).click();
  await expect(host.getByTestId("paused")).toBeVisible();
  await expect(phones[0]!.locator("[data-pad]").first()).toBeHidden({ timeout: 3000 }).catch(() => expect(phones[0]!.locator("[data-pad]").first()).toBeDisabled());
  const clock = await host.getByTestId("duel-clock").textContent();
  await host.waitForTimeout(1300);
  expect(await host.getByTestId("duel-clock").textContent()).toBe(clock);
  await host.getByRole("button", { name: v["cup.resume"]!, exact: true }).click();
  const tap = async (i: number, pad: number) => { const l = phones[i]!.locator(`[data-pad][data-i="${pad}"]:enabled`); if (await l.isVisible().catch(() => false)) await l.click({ timeout: 800 }).catch(() => {}); };
  await expect.poll(async () => { await tap(0, 1); await tap(1, 0); return host.getByTestId("champion").isVisible(); }, { timeout: 60_000, intervals: [100] }).toBe(true);
  // the champion lands in the middle of the tree first
  await expect(host.locator('[data-spot="top"]')).toHaveCount(0);
  await expect(host.getByTestId("champion")).toHaveText("Bình");
  await expect(phones[1]!.getByText(v["cup.youChampion"]!)).toBeVisible();
  await expect(phones[2]!.getByText(fill("cup.yourFans", { n: 1 }))).toBeVisible();
  await assertNoOverflowOrClip(host);
  const seen = await host.evaluate(() => (window as unknown as { seen: [string, number][] }).seen);
  // the first question ran undisturbed
  const a = asks[0]!, first = (k: string) => seen.find((x) => x[0] === k)![1];
  expect(first("answers") - a.ansAt!, "answers on time").toBeLessThan(100);
  expect(first("answers") - a.ansAt!).toBeGreaterThan(-20);
  expect(Math.abs(first("read") - a.at!), "question on time").toBeLessThan(100);
  spy.close();
  expect(errors).toEqual([]);
});

/** who stands where in the tree, and how */
const treeOf = (host: Page) => host.locator("[data-spot]").evaluateAll((l) => (l as HTMLElement[]).map((e) => `${e.dataset.spot} ${e.dataset.state} ${e.querySelector("[data-name]")?.textContent?.trim() ?? ""} ${e.style.left} ${e.style.top}`).sort());

for (const n of [5, 8])
  test(`cup: ${n} people from the draw to the champion; a reload finds it as it stood`, async ({ browser }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    const quiz = { harre: 1, title: "Đấu loại", questions: Array.from({ length: 6 }, (_, i) => ({ type: "choice", prompt: `Câu ${i + 1}`, choices: [{ text: "Đúng", correct: true }, { text: "Sai" }] })) };
    const room = await createRoom({ mode: "cup", quiz, settings: { clock: 15, answer: 3, pace: "fast", third: n === 8, auto: false } });
    const host = await hostPage(browser, room, { motion: "high" });
    watch(host, "host", errors);
    // every start of a movement on the tree, counted from the first moment of each page
    await host.context().addInitScript(() => {
      const w = window as unknown as { moves: number };
      w.moves = 0;
      new MutationObserver((l) => { for (const m of l) if ((m.target as HTMLElement).dataset.hold && !m.oldValue) w.moves++; }).observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["data-hold"] });
    });
    await host.reload();
    const bots = Array.from({ length: n }, (_, i) => new Bot(room.code, `Bạn ${"ABCDEFGH"[i]}`, "silent", i));
    for (const b of bots) await b.connect();
    const moves = () => host.evaluate(() => (window as unknown as { moves: number }).moves);
    const press = (k: string) => host.getByRole("button", { name: v[k]!, exact: true }).click();
    await host.getByTestId("cup-draw").click();
    await expect(host.getByTestId("cup-count")).toHaveText(String(n));
    await press("cup.start");
    const head = host.getByTestId("next-pair"), tree = host.getByTestId("bracket");
    await expect(head).toBeVisible();
    await expect(host.locator('[data-state="next"]')).toHaveCount(2);
    await expect(host.locator("[data-spot] [data-card]")).toHaveCount(n);
    await expect(tree).not.toHaveAttribute("data-hold", /./, { timeout: 6000 });
    expect(await moves()).toBeGreaterThan(0);
    const drawn = await moves();
    // the first duel is fought: the one on the left answers right
    const answer = () => { for (const b of bots) { const w = b.view; if (w?.question && !w.answered && w.openAt <= Date.now()) b.ws.send(JSON.stringify({ t: "answer", qid: w.question.qid, value: w.side ? "b" : "a", elapsed: 300 })); } };
    const names = (await head.locator("b").allTextContents());
    await press("cup.go");
    await press("cup.skipEnter");
    await expect.poll(async () => { answer(); return host.getByTestId("won").isVisible(); }, { timeout: 40_000, intervals: [150] }).toBe(true);
    await expect(host.getByTestId("won")).toContainText(names[0]!);
    expect(await moves()).toBeGreaterThan(drawn);
    // a reload in the middle of it: the same tree, at once, and nothing moves again
    const before = await treeOf(host);
    expect(before.filter((x) => x.includes(" out "))).toHaveLength(1);
    await host.reload();
    await expect(host.getByTestId("won")).toBeVisible();
    await expect.poll(() => treeOf(host)).toEqual(before);
    await host.waitForTimeout(600);
    expect(await moves()).toBe(0);
    // the others have left: whoever stands first goes on
    for (const b of bots) b.close();
    const duels = n === 5 ? 4 : 8, at = async (i: number) => expect(host.getByTestId("bracket")).toContainText(fill("cup.match", { i, n: duels }));
    for (let i = 2; i <= duels; i++) {
      await press("q.hostNext");
      await at(i);
      await press("cup.go");
      await press("cup.giveWin");
      await expect(host.getByTestId("won")).toBeVisible();
      if (i === duels - 1 && n === 8) await expect(tree).toContainText(v["cup.third"]!);
    }
    await expect(host.locator('[data-spot="top"]')).toHaveAttribute("data-state", "champion");
    await assertNoOverflowOrClip(host);
    await press("q.hostNext");
    await expect(host.getByTestId("champion")).toBeVisible();
    await press("cup.showTree");
    await expect(host.locator('[data-state="out"]')).toHaveCount(n === 5 ? 4 : 8);
    await press("cup.hideTree");
    await expect(host.getByTestId("champion")).toBeVisible();
    expect(errors).toEqual([]);
  });

test("a finished classic game goes on with the next one without rejoining", async ({ browser }) => {
  const errors: string[] = [], seen = new Set<string>();
  const { room, host, ui, bots } = await table(browser, "classic", 4, {}, errors);
  await start(host);
  await clickNextUntil(host, podium(host), 45_000, phone(ui, seen));
  // host command straight on the socket: the "other mode" button is part of the new shell (P13)
  const ws = new WebSocket(`ws://127.0.0.1:8787/ws/${room.code}?role=host&key=${room.hostKey}`);
  await new Promise((r) => ws.addEventListener("open", r));
  ws.send(JSON.stringify({ t: "switch", mode: "classic" }));
  await expect(host.getByText(fill("lobby.hostPlayerCount", { count: 4 }), { exact: true })).toBeVisible();
  await expect(ui.getByText(v["lobby.phoneWaiting"]!)).toBeVisible();
  ws.close();
  await expect(host.getByRole("button", { name: v["lobby.hostStart"]! })).toBeVisible({ timeout: 15_000 });
  await start(host);
  seen.clear();
  await clickNextUntil(host, podium(host), 45_000, phone(ui, seen));
  expect(seen, "pads are free again although question ids repeat").toContain("pad");
  await expect(host.locator('[data-place="1"]')).toContainText("Bình");
  for (const b of bots) b.close();
  expect(errors).toEqual([]);
});
