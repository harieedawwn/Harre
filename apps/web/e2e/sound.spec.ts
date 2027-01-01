import { test, expect, type Page } from "@playwright/test";
import { Bot, startQuiz, table, atEnd } from "./m1.helpers";
import vi from "../src/text/vi.json" with { type: "json" };

interface Hit { id: string; at: number; end: number }
const read = (p: Page) => p.evaluate(() => ((window as unknown as { __sfx?: Hit[] }).__sfx ?? []).map((x) => ({ id: x.id, at: x.at + performance.timeOrigin, end: x.end + performance.timeOrigin }))) as Promise<Hit[]>;

async function join(p: Page, code: string, name: string) {
  await p.goto("/");
  await p.getByLabel(vi["join.codeLabel"]).fill(code);
  await p.getByRole("button", { name: vi["join.codeSubmit"] }).click();
  await p.getByLabel(vi["join.nameLabel"]).fill(name);
  await p.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  await expect(p.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
}
async function answer(p: Page) {
  const input = p.getByPlaceholder(vi["q.typePlaceholder"]);
  if ((await input.count()) && (await input.isEnabled())) {
    await input.fill("Hà Nội");
    return void (await p.getByRole("button", { name: vi["q.typeSubmit"] }).click().catch(() => {}));
  }
  const pads = p.locator("[data-pad]:enabled");
  const n = await pads.count();
  if (!n) return;
  if (await p.getByTestId("order-seq").count()) for (let i = 0; i < n; i++) await pads.nth(i).click({ timeout: 2000 }).catch(() => {});
  else await pads.first().click({ timeout: 2000 }).catch(() => {});
  for (const k of ["q.multiSubmit", "q.orderSubmit"] as const) {
    const b = p.getByRole("button", { name: vi[k] });
    if ((await b.count()) && (await b.isEnabled())) await b.click().catch(() => {});
  }
}

test("a full classic game: every cue once at its phase, none over itself, mute is silent and remembered", async ({ browser }) => {
  test.setTimeout(260_000);
  const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await host.addInitScript(() => localStorage.setItem("harre.music", JSON.stringify({ q: false }))); // the clock of the last seconds sounds only without music (music.spec.ts)
  // phases as the host receives them
  const phases: { phase: string; qid: string | null; type: string | null; at: number; left: number; hidden: boolean }[] = [];
  host.on("websocket", (ws) => ws.on("framereceived", (f) => {
    const m = String(f.payload).startsWith("{") ? JSON.parse(String(f.payload)) : null;
    if (m?.t !== "host") return;
    const last = phases[phases.length - 1], qid = m.view.question?.qid ?? null;
    if (last?.phase !== m.view.phase || last?.qid !== qid) phases.push({ phase: m.view.phase, qid, type: m.view.question?.type ?? null, at: Date.now(), left: m.view.closesAt - Date.now(), hidden: !!m.view.board?.hidden });
  }));
  await host.goto("/host");
  const code = await startQuiz(host);
  await host.waitForLoadState("networkidle");

  const phoneCtx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const p1 = await phoneCtx.newPage();
  const phoneFiles: { url: string; size: number }[] = [];
  p1.on("response", async (r) => { if (r.url().includes("/sfx/")) phoneFiles.push({ url: r.url(), size: (await r.body().catch(() => Buffer.alloc(0))).length }); });
  await join(p1, code, "Lan");
  const p2 = await (await browser.newContext({ viewport: { width: 390, height: 664 } })).newPage();
  await join(p2, code, "Minh");
  await expect.poll(async () => (await read(host)).filter((x) => x.id === "lobby.land").length).toBe(2);

  // phone: silent and nothing downloaded until its speaker button is pressed
  expect(phoneFiles).toEqual([]);
  const speaker = p1.getByRole("button", { name: vi["settings.sound"] });
  await expect(speaker).toHaveAttribute("aria-pressed", "false");
  if (process.env.SHOTS) await p1.screenshot({ path: `${process.env.SHOTS}/phone-off.png` });
  await speaker.click();
  await expect(speaker).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await read(p1)).map((x) => x.id)).toEqual(["ph.ok"]);

  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  const podium = table(host);
  let firstQ: string | null = null, shot = false;
  const deadline = Date.now() + 190_000;
  while (Date.now() < deadline && !(await podium.isVisible())) {
    const now = phases[phases.length - 1];
    if (now?.phase === "open" && now.type !== "info") firstQ ??= now.qid;
    await answer(p1);
    if (now?.qid !== firstQ) await answer(p2); // the first question runs out its clock
    const next = host.getByRole("button", { name: vi["q.hostNext"] });
    // let the board and the reveal finish sounding, as a teacher would
    if (now && ["reveal", "explain", "board"].includes(now.type === "info" ? "reveal" : now.phase) && Date.now() - now.at > 1200 && (await next.isVisible()) && phases[phases.length - 1] === now) await next.click().catch(() => {});
    if (process.env.SHOTS && now?.phase === "open" && !shot) { shot = true; await p1.screenshot({ path: `${process.env.SHOTS}/phone-on.png` }); }
    await host.waitForTimeout(120);
  }
  await expect(podium, phases.map((x) => x.phase).join(" ")).toBeVisible();
  await host.waitForTimeout(6000);

  const hits = await read(host);
  const t0 = phases[0]!.at, sec = (x: number) => ((x - t0) / 1000).toFixed(2);
  if (process.env.SHOTS) console.log(phases.map((x) => `${sec(x.at)} ${x.phase}/${x.qid}/${x.type}`).join("\n"), "\n", hits.map((h) => `${sec(h.at)} ${h.id}`).join("\n"));
  const expected: Record<string, string[]> = { closed: ["q.timeup"], reveal: ["q.reveal"], explain: ["explain.page"], board: ["board.shuffle"], podium: ["end.place1", "end.winner"] };
  phases.forEach((ph, i) => {
    const until = phases[i + 1]?.at ?? Infinity;
    const want = ph.phase === "intro" ? (ph.type === "info" ? ["q.number"] : ["q.number", "q.open"]) : (ph.phase === "closed" && ph.type === "info") || (ph.phase === "board" && ph.hidden) ? [] /* the last boards are hidden on purpose, and silent */ : expected[ph.phase] ?? [];
    for (const id of want) expect(hits.filter((h) => h.id === id && h.at >= ph.at - 60 && h.at < until).length, `${id} in ${ph.phase} #${i}`).toBe(1);
  });
  for (const [id, phase] of Object.entries({ "q.timeup": "closed", "q.reveal": "reveal", "board.shuffle": "board", "explain.page": "explain" })) expect(hits.filter((h) => h.id === id).length, id).toBe(phases.filter((x) => (x.phase === phase && x.type !== "info" && !(phase === "board" && x.hidden))).length);
  for (const [i, ph] of phases.entries()) if (ph.phase === "boost") { // (the press on "next" and the board's last cue may sit in the first instant)
    const own = hits.filter((h) => h.at >= ph.at - 60 && h.at < phases[i + 1]!.at).map((h) => h.id); // air, contact, a tick per word, air
    expect(own.slice(own.indexOf("q.open"))).toEqual(["q.open", "lobby.land", "ui.press", "ui.press", "ui.press", "q.open"]);
  }
  // the last five seconds: once, for the question that ran out, ending at the bell
  const open = phases.find((x) => x.phase === "open" && x.qid === firstQ)!, bell = open.at + open.left;
  const last = hits.filter((h) => h.id === "q.last");
  expect(last.length).toBe(1);
  expect(Math.abs(last[0]!.at - (bell - 5000))).toBeLessThan(400);
  // nothing plays over itself; only landings may, when two players join within half a second, and the ticks of the ×2 title, 0.1 s apart
  for (const id of new Set(hits.map((h) => h.id).filter((id) => id !== "lobby.land" && id !== "ui.press"))) {
    const own = hits.filter((h) => h.id === id).sort((a, b) => a.at - b.at);
    for (let i = 1; i < own.length; i++) expect(own[i]!.at, `${id} overlaps itself`).toBeGreaterThanOrEqual(own[i - 1]!.end - 5);
  }

  // phone: its own few sounds only
  const ph = await read(p1);
  expect(ph.some((x) => x.id === "ph.tap")).toBe(true);
  expect(ph.some((x) => x.id === "ph.good" || x.id === "ph.ok")).toBe(true);
  expect(phoneFiles.every((f) => /\/sfx\/ph\./.test(f.url))).toBe(true);
  expect(phoneFiles.reduce((a, f) => a + f.size, 0)).toBeLessThan(60 * 1024);

  // mute: silent, and remembered
  await host.getByRole("button", { name: vi["settings.menu"] }).click();
  await host.getByRole("switch", { name: vi["settings.sound"] }).uncheck();
  await host.keyboard.press("Escape");
  const before = (await read(host)).length;
  await atEnd(host, "board.title");
  await expect(host.getByText(vi["awards.fastest"])).toBeVisible();
  await host.waitForTimeout(500);
  expect((await read(host)).length).toBe(before);
  await host.reload();
  await host.getByRole("button", { name: vi["settings.menu"] }).click();
  await expect(host.getByRole("switch", { name: vi["settings.sound"] })).not.toBeChecked();
  expect(await read(host)).toEqual([]);
  await p1.reload();
  await expect(p1.getByRole("button", { name: vi["settings.sound"] })).toHaveAttribute("aria-pressed", "true");
});

test("audition page plays every cue", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => { if (r.url().includes("/sfx") && r.status() !== 307 && (!r.ok() || (!/\/sfx(\.html)?$|json$/.test(r.url()) && !/audio|video/.test(r.headers()["content-type"] ?? "")))) errors.push(`${r.status()} ${r.headers()["content-type"]} ${r.url()}`); });
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/sfx.html");
  const cues = (await (await page.request.get("/sfx/cues.json")).json()) as Record<string, { takes: number }>;
  const rows = page.locator(".row .play");
  await expect(rows).toHaveCount(Object.keys(cues).length);
  for (const b of await rows.all()) await b.click();
  for (const b of await page.locator("#scenes button").all()) { await b.click(); await expect(b).toHaveAttribute("data-on", ""); }
  await page.locator(".yes").first().click();
  await page.getByRole("button", { name: "Chép kết quả" }).click();
  await expect(page.locator("#out")).toHaveValue(/ƯNG \(1\)\n- lobby\.land \(/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.SHOTS) { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: `${process.env.SHOTS}/audition.png` }); }
  expect(errors).toEqual([]);
});

test("sound comes back after a tab switch and after an interruption", async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  await host.addInitScript(() => {
    const A = window.AudioContext;
    window.AudioContext = class extends A { constructor(o?: AudioContextOptions) { super(o); (window as unknown as { __ctx: AudioContext }).__ctx = this; } };
  });
  const state = () => host.evaluate(() => (window as unknown as { __ctx?: AudioContext }).__ctx?.state);
  const stop = () => host.evaluate(() => (window as unknown as { __ctx: AudioContext }).__ctx.suspend()); // what a call, a lock or a sleeping tab leaves behind
  await host.goto("/host");
  const code = await startQuiz(host);
  await expect.poll(state).toBe("running");
  await stop();
  expect(await state()).toBe("suspended");
  await host.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // back on the tab
  await expect.poll(state).toBe("running");
  await stop();
  await host.keyboard.press("Shift"); // or the next key or click, where the browser insists on one
  await expect.poll(state).toBe("running");
  const n = (await read(host)).length;
  const b = new Bot(code, "Lan", "silent", 0);
  await b.connect(); // lands in the lobby
  await expect.poll(async () => (await read(host)).length).toBeGreaterThan(n);
  b.close();
});
