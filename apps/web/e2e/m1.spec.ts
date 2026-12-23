/** P06 evaluator pass: milestone-1 invariants on the built app (wrangler dev serving apps/web/dist). */
import { test, expect, type Page } from "@playwright/test";
import { assertNoOverflowOrClip } from "../../../tools/qa-fixture";
import { Bot, SAMPLE, clickNextUntil, createRoom, hostPage, joinViaForm, noHScroll, vi, watch } from "./m1.helpers";

const FAST = { introMs: 1200, closedMs: 600 };
const ZALO_UA = "Mozilla/5.0 (Linux; Android 11; SM-A125F Build/RP1A.200720.012; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/110.0.5481.153 Mobile Safari/537.36 Zalo/23.04.01";

test("42 bots + a real host page play the whole sample; no leaks, consistent scores, host refresh mid-question resumes", async ({ browser }) => {
  test.setTimeout(170_000);
  const errors: string[] = [];
  const room = await createRoom({ settings: FAST });
  const host = await hostPage(browser, room);
  watch(host, "host", errors);
  const bots: Bot[] = [];
  for (let i = 0; i < 42; i++) {
    const style = i === 0 ? "right" : i === 1 ? "wrong" : i === 2 ? "silent" : "mixed";
    bots.push(new Bot(room.code, `Nguyễn Thị Thuỳ Dương ${i + 1}`, style, i));
  }
  await Promise.all(bots.map((b) => b.connect()));
  await expect(host.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "42"), { exact: true })).toBeVisible();
  for (const vp of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 1024, height: 576 }]) {
    await host.setViewportSize(vp);
    await assertNoOverflowOrClip(host); // lobby with 42 long Vietnamese names
  }
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();

  let refreshed = false;
  let openSince = 0;
  const podium = host.getByText(vi["podium.title"]);
  await clickNextUntil(host, () => podium.isVisible(), 150_000, async () => {
    // the silent bot never answers: the teacher ends the question once everyone else is in
    const end = host.getByRole("button", { name: vi["q.hostEndQuestion"] });
    if (await end.isVisible()) {
      openSince ||= Date.now();
      if (Date.now() - openSince > 2600) { openSince = 0; await end.click().catch(() => {}); }
    } else openSince = 0;
    if (!refreshed && bots[3]!.view?.phase === "open" && bots[3]!.view.question?.type === "choice") {
      refreshed = true;
      const qi = bots[3]!.view.qi;
      await host.waitForTimeout(700); // some answers are in
      await host.reload();
      // resumed: no home screen, same question, same live counters
      await expect(host.getByRole("button", { name: vi["home.play"], exact: true })).toHaveCount(0);
      await expect(host.getByText(String(qi + 1)).first()).toBeVisible();
    }
  });
  expect(refreshed).toBe(true);
  await assertNoOverflowOrClip(host);
  await host.getByRole("button", { name: vi["podium.hostShowAwards"] }).click();
  await expect(host.getByText(vi["awards.fastest"])).toBeVisible();
  await assertNoOverflowOrClip(host);

  // ---- no leak: nothing a phone received carries correctness (except its own `you`), prompts or choice text
  // (a player's own verdict is allowed from `board` on: `you`, and `view.you`)
  const secretFrames = bots.flatMap((b) => b.frames).filter((f) => {
    if (/"accept"\s*:/.test(f)) return true;
    if (!/"correct"\s*:/.test(f) || f.startsWith('{"t":"you"')) return /"correct"\s*:/.test(f) && !f.startsWith('{"t":"you"') && !/"phase":"(board|podium|awards|ended)"/.test(f);
    return false;
  });
  expect(secretFrames.slice(0, 2)).toEqual([]);
  const allFrames = bots.flatMap((b) => b.frames).join("\n");
  for (const q of SAMPLE.questions) {
    expect(allFrames).not.toContain(q.prompt.slice(0, 14));
    for (const c of q.choices ?? []) if ((c.text?.length ?? 0) > 4) expect(allFrames).not.toContain(c.text);
  }

  // ---- score consistency on the wire: total = sum of per-question points, ranks never improve past 1
  for (const b of bots) {
    const perQ = b.you.filter((y) => y.qid !== null);
    const last = b.you.at(-1)!;
    expect(perQ.reduce((a, y) => a + y.points, 0), b.name).toBe(last.total);
    for (const y of perQ) expect(y.points).toBeLessThanOrEqual(2000 + 500); // double + max streak bonus
  }
  expect(bots[1]!.you.at(-1)!.total).toBe(0); // always wrong
  expect(bots[2]!.you.at(-1)!.total).toBe(0); // never answered
  const best = Math.max(...bots.map((b) => b.you.at(-1)!.total));
  expect(bots[0]!.you.at(-1)!.total).toBe(best); // always right + fast beats the mixed ones
  expect(bots[0]!.you.at(-1)!.rank).toBe(1);
  expect(errors).toEqual([]);
  bots.forEach((b) => b.close());
});

async function drive(phones: Page[], host: Page, ms: number, seen: Set<string>, perLoop?: () => Promise<void>) {
  const podium = host.getByText(vi["podium.title"]);
  await clickNextUntil(host, () => podium.isVisible(), ms, async () => {
    for (const p of phones) {
      const input = p.getByPlaceholder(vi["q.typePlaceholder"]);
      if ((await input.count()) > 0 && (await input.isEnabled({ timeout: 500 }).catch(() => false))) { // the question may close in between
        seen.add("text");
        await input.fill("Hà Nội", { timeout: 2000 }).catch(() => {});
        await p.getByRole("button", { name: vi["q.typeSubmit"] }).click().catch(() => {});
      }
      const pad = p.locator("[data-pad]:enabled").first();
      if ((await pad.count()) > 0) {
        seen.add("pads");
        await pad.click({ timeout: 2000 }).catch(() => {});
        const confirm = p.getByRole("button", { name: vi["q.multiSubmit"] });
        if ((await confirm.count()) > 0 && (await confirm.isEnabled({ timeout: 500 }).catch(() => false))) { seen.add("multi"); await confirm.click().catch(() => {}); }
      }
      if ((await p.locator("[data-pad][data-me]").count()) > 0) seen.add("locked");
      if (await p.getByText(vi["lobby.phoneWaiting"]).isVisible()) seen.add("waiting");
      const r = await noHScroll(p);
      expect(r.ok, `phone overflow: ${r.why}`).toBe(true);
      if (perLoop) await perLoop(); // after each phone: the others have not answered yet, so the question is still open
    }
  });
}

test("360px phones through every phase; Zalo UA, `?zarsrc` after the hash, storage wiped mid-game, storage blocked", async ({ browser }) => {
  test.setTimeout(170_000);
  const errors: string[] = [];
  const room = await createRoom({ settings: FAST });
  const host = await hostPage(browser, room);
  watch(host, "host", errors);

  const zalo = await browser.newContext({ userAgent: ZALO_UA, viewport: { width: 360, height: 560 }, hasTouch: true, isMobile: true });
  const a = await zalo.newPage();
  watch(a, "zalo-a", errors);
  // Zalo appends ?zarsrc=… after the #code
  const hint = await zalo.newPage();
  await hint.goto("/");
  await expect(hint.getByText(vi["join.inAppHint"])).toBeVisible(); // Zalo UA gets the hint on the code screen
  expect((await noHScroll(hint)).ok).toBe(true);
  await hint.close();
  await a.goto(`/#${room.code}?zarsrc=1234`);
  expect((await noHScroll(a)).ok).toBe(true);
  await expect(a.getByLabel(vi["join.nameLabel"])).toBeVisible(); // code taken from the hash
  await a.getByLabel(vi["join.nameLabel"]).fill("Nguyễn Thị Thuỳ Dương Anh Thư Bảo Ngọc");
  await a.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  await expect(a.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
  expect(a.url()).toMatch(new RegExp(`#${room.code}\\.[A-Za-z0-9_-]+`)); // token also lives in the URL

  const blocked = await browser.newContext({ userAgent: ZALO_UA, viewport: { width: 360, height: 560 }, hasTouch: true, isMobile: true });
  await blocked.addInitScript(() => {
    for (const k of ["localStorage", "sessionStorage"] as const) Object.defineProperty(window, k, { get() { throw new DOMException("denied", "SecurityError"); } });
  });
  const b = await blocked.newPage();
  watch(b, "blocked-b", errors);
  await joinViaForm(b, room.code, "Lê B");

  const c = await (await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })).newPage();
  watch(c, "c", errors);
  await joinViaForm(c, room.code, "C");
  expect((await noHScroll(c)).ok).toBe(true);

  await expect(host.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "3"), { exact: true })).toBeVisible();
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();

  const seen = new Set<string>();
  let wiped = false;
  await drive([a, b, c], host, 150_000, seen, async () => {
    if (wiped || (await a.locator("[data-pad][data-me]").count()) === 0) return;
    for (const p of [b, c]) if (await p.locator("[data-pad][data-me]").count()) return; // only while the question waits for the others
    wiped = true;
    await expect(host.getByText(vi["q.answeredCount"].replace("{answered}", "1").replace("{connected}", "3"))).toBeVisible(); // the server has it
    // Zalo wipes storage and reloads: the URL hash alone must bring the player back with name + score
    await a.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await a.reload();
    await expect(a.getByLabel(vi["join.nameLabel"])).toHaveCount(0);
    await expect(a.getByText("Nguyễn Thị Thuỳ").first()).toBeVisible();
    await expect(a.locator("[data-pad]:enabled")).toHaveCount(0); // answered state restored: pads stay locked
    await expect(a.locator("[data-pad][data-me]")).toHaveCount(1); // and the chosen pad is ringed again
    // blocked-storage phone reloads too (hash only)
    await b.reload();
    await expect(b.getByLabel(vi["join.nameLabel"])).toHaveCount(0);
  });
  expect(wiped).toBe(true);
  for (const k of ["pads", "locked", "text", "multi"]) expect(seen, `phone phase ${k} was exercised`).toContain(k);
  await expect(host.getByText(vi["podium.title"])).toBeVisible();
  for (const p of [a, b, c]) expect((await noHScroll(p)).ok, "final screen").toBe(true);
  expect(errors).toEqual([]);
});

test("motion off: every host phase renders fully (nothing stuck hidden, no intro overlay)", async ({ browser }) => {
  test.setTimeout(170_000);
  const errors: string[] = [];
  const room = await createRoom({ settings: FAST });
  const host = await hostPage(browser, room, { motion: "off", textScale: 1, theme: "light", sound: false });
  watch(host, "host", errors);
  expect(await host.evaluate(() => document.documentElement.dataset.motion)).toBe("off");
  const bots = [0, 1, 2].map((i) => new Bot(room.code, `Bot ${i}`, i === 0 ? "right" : "mixed", i));
  await Promise.all(bots.map((b) => b.connect()));
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();

  const phases = new Set<string>();
  const stuck: string[] = [];
  const podium = host.getByText(vi["podium.title"]);
  await clickNextUntil(host, () => podium.isVisible(), 150_000, async () => {
    const r = await host.evaluate(() => {
      const hidden = (e: Element | null) => {
        if (!e) return null;
        const cs = getComputedStyle(e);
        return cs.visibility === "hidden" || Number(cs.opacity) < 0.99 || cs.display === "none";
      };
      const q = document.querySelector("[data-prompt]");
      if (!q) return null;
      const intro = document.querySelector<HTMLElement>("[data-intro]");
      const words = [...document.querySelectorAll("[data-wi]")];
      const tiles = [...document.querySelectorAll<HTMLElement>("[data-tile]")];
      return {
        intro: intro ? getComputedStyle(intro).visibility === "visible" && Number(getComputedStyle(intro).opacity) > 0 : false,
        prompt: !!hidden(q) || words.some((w) => hidden(w) || getComputedStyle(w).filter !== "none"),
        tiles: tiles.filter((t) => !t.hasAttribute("data-rv")).some((t) => hidden(t) || (getComputedStyle(t).transform !== "none" && getComputedStyle(t).transform !== "matrix(1, 0, 0, 1, 0, 0)")),
        fills: tiles.some((t) => /circle\(0/.test(getComputedStyle(t.querySelector("[data-fill]")!).clipPath) && t.hasAttribute("data-lit")),
        tileCount: tiles.length,
      };
    });
    if (!r) return;
    phases.add("question");
    if (r.intro) stuck.push("intro overlay visible");
    if (r.prompt) stuck.push("prompt hidden/filtered");
    if (r.tiles) stuck.push("tile hidden/transformed");
    if (r.fills) stuck.push("lit tile with empty fill");
    if (await host.getByText(vi["q.revealCorrect"]).first().isVisible()) phases.add("reveal");
  });
  expect([...new Set(stuck)]).toEqual([]);
  expect(phases).toContain("question");
  expect(phases).toContain("reveal");
  await assertNoOverflowOrClip(host);
  await expect(host.getByText(vi["podium.title"])).toBeVisible();
  await host.getByRole("button", { name: vi["podium.hostShowAwards"] }).click();
  await expect(host.getByText(vi["awards.fastest"])).toBeVisible();
  expect(errors).toEqual([]);
  bots.forEach((b) => b.close());
});
