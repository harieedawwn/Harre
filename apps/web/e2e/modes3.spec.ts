import { test, expect, type Browser, type Page } from "@playwright/test";
import { BASE, Bot, SAMPLE, clickNextUntil, createRoom, hostPage, joinViaForm, vi, watch, table as prints } from "./m1.helpers";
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
/** A second projector on the socket: it knows the words of the answers, which change places each time, and keeps every frame. */
async function eye(room: { code: string; hostKey: string }, see: (v: any) => void = () => {}) {
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`), e = { v: null as any, raw: [] as string[], ws,
    /** the place (0 = A) of an answer that starts so */
    at: (text: string) => e.v.question.choices.findIndex((c: { text: string }) => c.text.startsWith(text)) as number,
    send: (m: object) => ws.send(JSON.stringify(m)) };
  ws.addEventListener("message", (m) => { const d = JSON.parse(String(m.data)); if (d.t === "host") { e.v = d.view; e.raw.push(String(m.data)); see(d.view); } });
  await expect.poll(() => !!e.v).toBe(true);
  return e;
}
/** a duel without the waiting: up to the moment the pads wake, and over the steps that only show something; who has won stays for the test to see */
const hurry = (e: { v: any; send: (m: object) => void }) => {
  if (e.v.phase === "advance") return;
  const ms = e.v.phase === "open" ? e.v.ask.standAt - Date.now() : 60_000;
  if (ms > 200) e.send({ t: "warp", ms: Math.ceil(ms), phase: e.v.phase });
};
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
  const spy = await eye(room, (v) => { if (v.phase === "open" && v.ask && asks.at(-1)?.at !== v.ask.at) asks.push(v.ask); });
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
  const pad = (i: number, text: string) => phones[i]!.locator(`[data-pad][data-i="${spy.at(text)}"]`);
  await pad(2, "Đúng").click(); // waits until they wake; whoever watches answers too
  await pad(0, "Sai").click();
  await pad(1, "Đúng").click();
  await expect(host.getByTestId("crowd")).toHaveText(fill("cup.crowd", { n: 100 }));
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
  const tap = async (i: number, text: string) => { if (!spy.v.question) return; const l = phones[i]!.locator(`[data-pad][data-i="${spy.at(text)}"]:enabled`); if (await l.isVisible().catch(() => false)) await l.click({ timeout: 800 }).catch(() => {}); };
  await expect.poll(async () => { hurry(spy); await tap(0, "Sai"); await tap(1, "Đúng"); return host.getByTestId("champion").isVisible(); }, { timeout: 60_000, intervals: [100] }).toBe(true);
  // the champion lands in the middle of the tree first
  await expect(host.locator('[data-spot="top"]')).toHaveCount(0);
  await expect(host.getByTestId("champion")).toHaveText("Bình");
  // the end on a phone: the own points, not who has won
  const own = await phones[1]!.getByTestId("cup-end").textContent();
  expect(own).toMatch(/\d/);
  expect(own).not.toMatch(/thắng|thua|vô địch/i);
  await expect(phones[2]!.getByText(fill("cup.yourFans", { n: 3 + 1 }))).toBeVisible(); // three for the winner, one for the right answer
  await assertNoOverflowOrClip(host);
  const seen = await host.evaluate(() => (window as unknown as { seen: [string, number][] }).seen);
  // the first question ran undisturbed
  const a = asks[0]!, first = (k: string) => seen.find((x) => x[0] === k)![1];
  expect(first("answers") - a.ansAt!, "answers on time").toBeLessThan(100);
  expect(first("answers") - a.ansAt!).toBeGreaterThan(-20);
  expect(Math.abs(first("read") - a.at!), "question on time").toBeLessThan(100);
  spy.ws.close();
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
    await expect(host.locator("[data-person]")).toHaveCount(n);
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
    const spy = await eye(room);
    const answer = () => { for (const b of bots) { const w = b.view; if (w?.question && w.side !== null && !w.answered && w.openAt <= Date.now() && spy.v.question?.qid === w.question.qid) b.ws.send(JSON.stringify({ t: "answer", qid: w.question.qid, value: "ab"[spy.at(w.side ? "Sai" : "Đúng")], elapsed: 300 })); } };
    const names = (await head.locator("b").allTextContents());
    await press("cup.go");
    await press("cup.skipEnter");
    await expect.poll(async () => { hurry(spy); answer(); return host.getByTestId("won").isVisible(); }, { timeout: 40_000, intervals: [150] }).toBe(true);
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
    spy.ws.close();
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

test("cup: four people to the champion with kept questions; two ties, the class answers, the projector and a fighter come back in the middle", async ({ browser }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  const ask = (name: string, n: number, keep?: string) => Array.from({ length: n }, (_, i) => ({ type: "choice", prompt: `${name} ${i + 1}`, ...(keep ? { keep } : {}), choices: [{ text: "Đúng", correct: true }, { text: "Sai" }, { text: "Sai nữa" }] }));
  const quiz = { harre: 1, title: "Để dành", questions: [...ask("Thường", 14), ...ask("Chung kết", 7, "final"), ...ask("Hoà", 2, "tie")] };
  const room = await createRoom({ mode: "cup", quiz, settings: { clock: 15, answer: 3, pace: "fast", auto: false } });
  const host = await hostPage(browser, room, { motion: "high" });
  watch(host, "host", errors);
  const bots = ["Hùng", "Bình", "Chi", "Dũng", "Lan", "Minh"].map((n, i) => new Bot(room.code, n, "silent", i));
  for (const b of bots) await b.connect();
  const asked: { duel: number; tie: number; prompt: string }[] = [];
  let last = "";
  /** the first duel: both right and equally fast, then a deciding question alike, then one 0.5 s apart; the others: the left one right, the right one wrong */
  const spy = await eye(room, (v) => {
    if (v.phase !== "open" || v.question.qid === last) return;
    last = v.question.qid;
    const { cur, duel: { ties } } = v, m = v.rounds[cur < 2 ? 0 : 1].matches[cur < 2 ? cur : 0];
    asked.push({ duel: cur, tie: ties, prompt: v.question.prompt });
    const letter = (ok: boolean) => "abc"[v.question.choices.findIndex((c: { text: string }) => (c.text === "Đúng") === ok)];
    for (const b of bots) {
      const side = [m.a.id, m.b.id].indexOf(b.playerId), ms = side < 0 ? 150 : cur || ties < 2 || !side ? 500 : 1000;
      const ok = side < 0 ? b.idx % 2 === 0 : !cur || !side;
      setTimeout(() => b.ws.send(JSON.stringify({ t: "answer", qid: v.question.qid, value: letter(ok), elapsed: ms })), Math.max(0, v.ask.standAt + ms - Date.now()));
    }
  });
  const press = (k: string) => host.getByRole("button", { name: v[k]!, exact: true }).click();
  spy.send({ t: "cupLine", ids: bots.slice(0, 4).map((b) => b.playerId) });
  await expect(host.getByTestId("cup-count")).toHaveText("4");
  await expect(host.getByTestId("cup-fit").first()).toContainText(fill("cup.keptFinal", { n: 7 }));
  await press("cup.start");
  for (let d = 0; d < 3; d++) {
    await expect(host.getByTestId("next-pair")).toBeVisible();
    await press("cup.go");
    await press("cup.skipEnter");
    const left = host.getByTestId("won");
    if (!d) {
      await expect(host.getByTestId("crowd")).toHaveText(/\d+%/, { timeout: 10_000 });
      await expect(host.getByTestId("tie")).toHaveText(fill("cup.tieN", { n: 1 }), { timeout: 40_000 });
      await expect(host.getByTestId("fine")).toBeVisible();
      await expect(host.getByTestId("tie")).toHaveText(v["cup.tieClose"]!, { timeout: 15_000 });
      await expect(host.getByTestId("time-0")).toHaveText(/^0,\d\d\ss$/);
      await assertNoOverflowOrClip(host);
      // the projector and the one on the left are gone for a moment; the duel stands where it stood
      await Promise.all([host.reload(), (async () => { const b = bots.find((x) => x.view.side === 0)!; b.close(); await b.connect(); })()]);
      await expect(host.getByTestId("tie")).toHaveText(new RegExp(`${fill("cup.tieN", { n: 2 })}|${fill("cup.tieFaster", { name: ".+", n: "0,[45]\\d" })}`), { timeout: 15_000 });
      await expect(host.getByTestId("time-0")).toHaveAttribute("data-win", "true", { timeout: 15_000 });
      expect(spy.v.result.tie.win).toBe(0);
    }
    // the first duel is about its times and keeps them
    if (d) await expect.poll(() => { if (spy.v.phase !== "open") hurry(spy); return left.isVisible(); }, { timeout: 40_000, intervals: [100] }).toBe(true);
    else await expect(left).toBeVisible({ timeout: 40_000 });
    await press("q.hostNext");
  }
  await expect(host.getByTestId("champion")).toBeVisible();
  const final = spy.v.rounds[1].matches[0];
  expect(spy.v.rounds[0].matches.map((m: { winner: number; by: string }) => [m.winner, m.by])).toEqual([[0, "tie"], [0, "score"]]);
  expect(spy.v.champions).toEqual([final.a.id]);
  const words = (duel: number, tie = false) => asked.filter((x) => x.duel === duel && !!x.tie === tie).map((x) => x.prompt);
  expect(words(0, true).sort()).toEqual(["Hoà 1", "Hoà 2"]);
  expect([...words(0), ...words(1)].filter((x) => !x.startsWith("Thường")), "kept questions stay away from the semifinals").toEqual([]);
  expect(words(2).filter((x) => !x.startsWith("Chung kết"))).toEqual([]);
  expect(new Set(asked.map((x) => x.prompt)).size, "nothing comes twice").toBe(asked.length);
  // who watched and answered right: one point each time, three for the winner
  const lan = bots[4]!.view.fanPoints;
  expect(lan).toBeGreaterThanOrEqual(asked.length - 1);
  expect(spy.raw.filter((x) => JSON.parse(x).view.phase === "open" && /"correct"|"level"|"mark"/.test(x))).toEqual([]);
  for (const b of bots) { expect(b.frames.filter((x) => /Thường|Chung kết|Đúng|"correct"/.test(x))).toEqual([]); b.close(); }
  spy.ws.close();
  expect(errors).toEqual([]);
});

test("cup: questions are kept in the lobby, dealt by the app, changed with one press, and the browser remembers them for the quiz", async ({ browser }) => {
  const errors: string[] = [];
  const quiz = { harre: 1, title: "Bộ để dành", questions: Array.from({ length: 24 }, (_, i) => ({ type: "choice", prompt: `Câu hỏi bí mật ${i + 1}`, points: i > 20 ? "double" : "standard", choices: [{ text: "Đúng", correct: true }, { text: "Sai" }] })) };
  const host = await hostPage(browser, await createRoom({ mode: "cup", quiz }), { motion: "low" });
  watch(host, "host", errors);
  const sw = host.getByRole("switch", { name: v["cup.keep"]! }), sheet = host.getByTestId("keep"), at = (i: number, k: string) => sheet.locator("li").nth(i).getByRole("radio", { name: v[`cup.level.${k}`]! });
  await expect(sw).not.toBeChecked();
  await sw.click();
  await expect(host.getByTestId("cup-fit").first()).toContainText(/dành riêng [1-9]\d* câu cho chung kết/);
  await host.getByTestId("keep-open").click();
  await expect(sheet.locator("li")).toHaveCount(24);
  // the class looks on: the words come only when asked for
  await expect(sheet).not.toContainText("bí mật");
  await expect(sheet.getByTestId("keep-count")).toHaveText(/Chung kết: [1-9]/);
  await expect(at(23, "final"), "the heaviest wait for the final").toBeChecked();
  await assertNoOverflowOrClip(host);
  await at(0, "tie").locator("..").click();
  await expect(at(0, "tie")).toBeChecked();
  await sheet.getByRole("button", { name: v["cup.keepShow"]! }).click();
  await expect(sheet).toContainText("Câu hỏi bí mật 1");
  await host.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  // the next lesson: another room, the same quiz, the same browser
  const next = await createRoom({ mode: "cup", quiz });
  await host.evaluate((r) => localStorage.setItem("harre.host.room", r), JSON.stringify(next));
  await host.goto("/host");
  await host.getByTestId("open-room").getByRole("button", { name: v["room.back"]! }).click();
  await expect(sw).toBeChecked();
  await host.getByTestId("keep-open").click();
  await expect(at(0, "tie")).toBeChecked();
  await sheet.getByRole("button", { name: v["cup.keepDeal"]! }).click();
  await expect(at(0, "tie")).not.toBeChecked();
  expect(errors).toEqual([]);
});

test("a finished classic game goes on with the next one without rejoining", async ({ browser }) => {
  const errors: string[] = [], seen = new Set<string>();
  const { room, host, ui, bots } = await table(browser, "classic", 4, {}, errors);
  await start(host);
  await clickNextUntil(host, podium(host), 45_000, phone(ui, seen));
  // host command straight on the socket: the "other mode" button is part of the new shell (P13)
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`);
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
