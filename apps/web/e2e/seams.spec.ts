/** Where the modes meet: a phone or a projector that missed something between two games, and one whole lesson in one room. */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { BASE, atEnd, Bot, createRoom, hostPage, table, vi, warp, watch } from "./m1.helpers";
import { ASKS, context, open } from "./states";

const btn = (p: Page, key: keyof typeof vi) => p.getByRole("button", { name: vi[key], exact: true });
const small = { width: 390, height: 844, motion: "off" } as const;
type Tug = { run: { n: number; right: number; ask: { n: number; prompt: string } } };
const at = (n: number, prompt: string) => { const v = ASKS.usual!.view() as Tug; return { ...v, run: { n, right: n, ask: { ...v.run.ask, n, prompt } } }; };

test("tug: the server forgot the last answer while its result was on the phone: that question again, not one it would refuse", async ({ browser }) => {
  const ctx = await context(browser, { ...small, theme: "dark", textScale: 1 }, false);
  const { page, push } = await open(ctx, "play", () => at(5, "Câu năm?"));
  await expect(page.getByTestId("ask")).toHaveAttribute("data-n", "5");
  await page.waitForTimeout(400);
  await page.locator("[data-pad]").first().click();
  await expect(page.locator("[data-next]")).toBeVisible();
  push({ ...at(5, "Câu năm?"), pos: 3 });
  await expect(page.locator("[data-next]")).toBeHidden();
  await expect(page.locator("[data-pad]").first()).toBeEnabled();
});

test("tug: a phone that slept from one match into the next shows the question of this match", async ({ browser }) => {
  const ctx = await context(browser, { ...small, theme: "dark", textScale: 1 }, false);
  const { page, push } = await open(ctx, "play", () => at(0, "Trận trước?"));
  await expect(page.getByText("Trận trước?")).toBeVisible();
  push(at(0, "Trận này?"));
  await expect(page.getByText("Trận này?")).toBeVisible();
});

/** a tug room at its end, and the projector's line to the room as slow as told */
async function finished(browser: Browser, wait: () => number) {
  const quiz = { harre: 1, title: "Kéo", questions: Array.from({ length: 5 }, (_, i) => ({ type: "choice", prompt: `Câu ${i}`, choices: [{ text: "Đúng", correct: true }, { text: "Sai" }] })) };
  const room = await createRoom({ mode: "tug", quiz });
  const bots = ["An", "Bình"].map((n, i) => new Bot(room.code, n, "silent", i));
  await Promise.all(bots.map((b) => b.connect()));
  const host = await hostPage(browser, room, { motion: "off" });
  await host.routeWebSocket(/\/ws\//, (ws) => {
    const srv = ws.connectToServer();
    ws.onMessage((m) => void setTimeout(() => srv.send(m), wait()));
    srv.onMessage((m) => ws.send(m));
  });
  await host.reload();
  await expect(btn(host, "lobby.hostStart")).toBeEnabled();
  return { room, bots, host };
}
async function toEnd(host: Page) {
  await btn(host, "lobby.hostStart").click();
  await expect(btn(host, "tug.pause")).toBeEnabled({ timeout: 10_000 });
  await btn(host, "tug.stop").click();
  for (let i = 0; i < 40 && !(await table(host).isVisible()); i++) { await host.locator("[data-primary]").click({ timeout: 1000 }).catch(() => {}); await host.waitForTimeout(250); }
}

test("play again: over a slow line the class stays in its room, and the settings of this mode come along, into a new room too", async ({ browser }) => {
  let ms = 0;
  const { room, host } = await finished(browser, () => ms);
  const minutes = host.locator("select").filter({ has: host.locator('option[value="5"]') }).first();
  await minutes.selectOption("1");
  await host.getByLabel(vi["team.self"]).click();
  await expect(host.getByLabel(vi["team.self"])).toBeChecked();
  await toEnd(host);
  ms = 2500;
  await atEnd(host, "end.again");
  await expect(btn(host, "lobby.hostStart")).toBeEnabled({ timeout: 10_000 });
  await expect(host.getByTestId("code")).toHaveText(new RegExp(room.code));
  await expect(minutes).toHaveValue("1");
  await expect(host.getByLabel(vi["team.self"])).toBeChecked();
  ms = 0;
  await btn(host, "room.leave").click();
  await host.getByRole("alertdialog").getByRole("button", { name: vi["end.close"] }).click();
  await host.getByRole("button", { name: `${vi["home.play"]} ${vi["home.sample"]}` }).click();
  await host.getByRole("button", { name: vi["mode.tug.name"] }).click();
  await expect(minutes).toHaveValue("1");
});

test("another quiz that is gone: the room stays and says so, and playing again still works", async ({ browser }) => {
  const { room, host } = await finished(browser, () => 0);
  await host.evaluate(() => localStorage.setItem("harre.quizzes", JSON.stringify([{ id: "gone1234", editKey: "x", title: "Bộ đã mất", n: 5, theme: {} }])));
  await toEnd(host);
  await atEnd(host, "end.otherQuiz");
  await host.getByRole("button", { name: /Bộ đã mất/ }).first().click();
  await host.getByRole("button", { name: vi["mode.classic.name"] }).click(); // the disc is in, the mode is pressed by hand
  await expect(host.getByText(vi["roster.failed"])).toBeVisible({ timeout: 4000 });
  expect((await fetch(`${BASE}/api/rooms/${room.code}`)).status).toBe(200);
  await btn(host, "editor.back").click();
  await atEnd(host, "end.again");
  await expect(btn(host, "lobby.hostStart")).toBeEnabled();
  await expect(host.getByTestId("code")).toHaveText(new RegExp(room.code));
});

/** a pupil in every mode of the lesson: nearly always right, so that a streak grows; what they answer is worked out from the frames alone */
class Kid {
  ws!: WebSocket;
  view: any = null; // eslint-disable-line @typescript-eslint/no-explicit-any
  ask: { n: number; choices: { id: string; text: string }[] } | null = null;
  /** `closed` is no fault: the answer was on its way when the host ended the match */
  bad: string[] = [];
  private did = "";
  constructor(private code: string, public name: string, private i: number) {}
  join() {
    return new Promise<void>((ok) => {
      this.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${this.code}?role=play`);
      this.ws.onopen = () => this.send({ t: "join", name: this.name });
      this.ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data));
        if (m.t === "error" || m.t === "kicked" || (m.t === "rejected" && m.reason !== "closed")) this.bad.push(`${this.name}: ${String(e.data)}`);
        if (m.t === "welcome") ok();
        if (m.t === "locked") this.view = { ...this.view, answered: true };
        if (m.view) { this.view = m.view; this.look(); }
        if (m.t === "judged") { this.ask = m.next; this.later("tug", 700 + this.i * 60); }
      };
    });
  }
  send(m: object) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  private later(kind: "tug" | "pad", ms: number, qid = "") {
    setTimeout(() => {
      const v = this.view;
      if (v.away || v.phase !== "open") return void (this.did = "");
      if (kind === "tug" && v.mode === "tug" && v.pausedAt == null && this.ask) this.send({ t: "answer", qid: String(this.ask.n), value: this.ask.choices.find((c) => (c.text === "Đúng") === (this.i % 4 > 0))!.id, elapsed: 600 });
      if (kind === "pad" && v.question?.qid === qid && !v.answered) this.send({ t: "answer", qid, value: "a", elapsed: 300 });
    }, ms);
  }
  private look() {
    const v = this.view, key = v.phase === "open" ? `${v.mode}:${v.mode === "tug" ? "" : v.question?.qid}` : "";
    if (v.phase === "hiding" && !v.mine) this.send({ t: "hide", spot: this.i });
    if (v.phase === "lobby") this.ask = null;
    if (key === this.did || v.away) return;
    this.did = key;
    if (!key) return;
    if (v.mode === "tug") { if (v.run?.ask) { this.ask = v.run.ask; this.later("tug", 700 + this.i * 60); } }
    else if (v.question) this.later("pad", Math.max(0, v.openAt - Date.now()) + 300 + this.i * 40, v.question.qid);
  }
}

async function lesson(browser: Browser, mode: string, kids: number) {
  const quiz = { harre: 1, title: "Một buổi học", questions: Array.from({ length: 5 }, (_, i) => ({ type: "choice", prompt: `Câu số ${i + 1}?`, choices: [{ text: "Đúng", correct: true }, { text: "Sai 1" }, { text: "Sai 2" }] })) };
  const errors: string[] = [];
  const room = await createRoom({ mode, quiz });
  const host = await hostPage(browser, room, { motion: "low" });
  watch(host, "host", errors);
  const all = Array.from({ length: kids }, (_, i) => new Kid(room.code, `Bạn ${i + 1}`, i));
  for (const k of all) await k.join();
  const page = async (name: string, o: object) => {
    const p = await (await browser.newContext(o)).newPage();
    watch(p, name, errors);
    await p.goto(`/#${room.code}`);
    await p.getByLabel(vi["join.nameLabel"]).fill(name);
    await btn(p, "join.nameSubmit").click();
    await expect(host.locator("body")).toContainText(name);
    return p;
  };
  return { room, host, all, errors, page };
}

test("one lesson in one room: hall, tug, duels, a quiz with a streak, hide-and-seek, out; the projector reloads in each", async ({ browser }) => {
  test.setTimeout(240_000);
  const { room, host, all, errors, page } = await lesson(browser, "hall", 6);
  const phone = await page("Lan", { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const laptop = await page("Minh", { viewport: { width: 1366, height: 768 } });
  const mode = async (m: "tug" | "cup" | "classic") => host.getByRole("button", { name: vi[`mode.${m}.name`] }).click();
  await host.reload();
  await btn(host, "hall.next").click();

  await mode("tug");
  await expect(btn(host, "lobby.hostStart")).toBeEnabled();
  await btn(host, "lobby.hostStart").click();
  await expect(laptop.getByTestId("ask")).toBeVisible({ timeout: 10_000 });
  const right = laptop.locator("[data-pad]", { hasText: "Đúng" });
  await laptop.waitForTimeout(500);
  await laptop.keyboard.press(String(1 + (await laptop.locator("[data-pad]").evaluateAll((l) => l.findIndex((x) => x.textContent!.includes("Đúng"))))));
  await expect(right).toHaveAttribute("data-state", "right");
  await expect(host.getByTestId("rope")).toBeVisible();
  await host.reload();
  await expect(btn(host, "tug.pause")).toBeEnabled();
  await expect(host.getByTestId("rope")).toBeVisible();
  await expect(phone.getByTestId("ask")).toBeVisible();
  await btn(host, "tug.stop").click();
  for (let i = 0; i < 60 && !(await table(host).isVisible()); i++) { await host.locator("[data-primary]").click({ timeout: 1000 }).catch(() => {}); await host.waitForTimeout(250); }
  await atEnd(host, "end.otherMode");

  await mode("cup");
  await expect(host.getByTestId("cup-draw")).toBeEnabled();
  for (let i = 0; i < 4; i++) await host.getByRole("button", { name: "−", exact: true }).click();
  await host.getByRole("radio", { name: "15s", exact: true }).click();
  await host.getByRole("radio", { name: "3s", exact: true }).click();
  await host.getByTestId("cup-draw").click();
  await expect(host.getByTestId("cup-count")).toHaveText("4");
  await btn(host, "cup.start").click();
  await expect(btn(host, "cup.go")).toBeVisible();
  await btn(host, "cup.go").click();
  await expect(btn(host, "cup.skip")).toBeVisible({ timeout: 10_000 });
  await host.reload();
  await expect(btn(host, "cup.stop")).toBeVisible();
  for (let i = 0; i < 400 && !(await btn(host, "end.otherMode").isVisible()); i++) {
    for (const k of ["cup.go", "cup.skipEnter", "q.hostNext"] as const) if (await btn(host, k).isVisible()) await btn(host, k).click({ timeout: 1000 }).catch(() => {});
    await warp(room, 60_000, (v) => v.mode === "cup" && !["open", "lobby"].includes(v.phase));
    await host.waitForTimeout(150);
  }
  await btn(host, "end.otherMode").click();

  await mode("classic");
  await expect(btn(host, "lobby.hostStart")).toBeEnabled();
  await btn(host, "lobby.hostStart").click();
  let reloaded = false;
  for (let i = 0; i < 300 && !(await table(host).isVisible()); i++) {
    if (!reloaded && (await btn(host, "q.hostEndQuestion").isVisible())) { await host.reload(); reloaded = true; await expect(host.locator("[data-primary]")).toBeVisible(); }
    if (await btn(host, "q.hostEndQuestion").isVisible() && all.every((k) => k.view.answered)) await btn(host, "q.hostEndQuestion").click({ timeout: 1000 }).catch(() => {});
    // the button may turn into "end the question" between the look and the press: that one is never meant here
    else await host.locator("[data-primary]").filter({ hasNotText: vi["q.hostEndQuestion"] }).click({ timeout: 1000 }).catch(() => {});
    await host.waitForTimeout(250);
  }
  expect(reloaded).toBe(true);
  const you = all.map((k) => k.view.you);
  expect(you.map((y) => y?.streak)).toEqual(all.map(() => 5));
  await atEnd(host, "end.otherMode");

  await host.getByRole("button", { name: vi["mode.picker.name"], exact: true }).click();
  await expect(host.locator("[data-primary]")).toBeEnabled();
  await host.locator("[data-primary]").click();
  await expect.poll(() => all[0]!.view.phase).toBe("hiding");
  await host.reload();
  await btn(host, "picker.hostStart").click();
  await expect.poll(async () => { await warp(room, 60_000, (v) => v.phase === "seeking"); return all[0]!.view.phase; }, { timeout: 60_000 }).toBe("caught");
  expect(all[0]!.view.me.name).toBe("Bạn 1");
  await expect(phone.getByText("Lan").first()).toBeVisible();

  await btn(host, "room.leave").click();
  await host.getByRole("alertdialog").getByRole("button", { name: vi["end.close"] }).click();
  for (const p of [phone, laptop]) await expect(p.getByText(vi["room.over"])).toBeVisible();
  expect((await fetch(`${BASE}/api/rooms/${room.code}`)).status).toBe(404);
  expect([...errors, ...all.flatMap((k) => k.bad)]).toEqual([]);
});

for (const mode of ["tug", "cup"] as const)
  test(`${mode}: a phone leaves in the middle, the projector goes and comes back, then the room is closed`, async ({ browser }) => {
    const { room, host, errors, page, all } = await lesson(browser, mode, mode === "cup" ? 1 : 3);
    const p = await page("Lan", { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    if (mode === "cup") {
      await host.getByTestId("cup-draw").click();
      await expect(host.getByTestId("cup-count")).toHaveText("2");
    }
    await btn(host, mode === "tug" ? "lobby.hostStart" : "cup.start").click();
    if (mode === "cup") await btn(host, "cup.go").click();
    const live = () => all[0]!.view.phase;
    await expect.poll(live, { timeout: 15_000 }).toBe("open");
    // the page of the projector is closed and opened again
    const ctx = host.context();
    await host.close();
    await expect(p.getByText(vi["net.hostLeft"])).toBeVisible({ timeout: 8000 });
    const back = await ctx.newPage();
    watch(back, "host again", errors);
    await back.goto("/host");
    await back.getByTestId("open-room").getByRole("button", { name: vi["room.back"] }).click();
    await expect(p.getByText(vi["net.hostLeft"])).toBeHidden();
    await expect.poll(() => !!all[0]!.view.away).toBe(false);
    await p.getByRole("button", { name: vi["room.leave"], exact: true }).click();
    await p.getByRole("alertdialog").getByRole("button", { name: vi["room.leave"], exact: true }).click();
    await expect(p.getByLabel(vi["join.codeLabel"])).toHaveValue("");
    if (mode === "cup") await expect.poll(() => all[0]!.view.won, { timeout: 5000 }).not.toBeNull(); // the other one has won
    else { await back.waitForTimeout(500); expect(live()).toBe("open"); }
    await btn(back, "room.leave").click();
    await back.getByRole("alertdialog").getByRole("button", { name: vi["end.close"] }).click();
    await expect.poll(() => all[0]!.view.shut).toBe(true);
    expect((await fetch(`${BASE}/api/rooms/${room.code}`)).status).toBe(404);
    expect([...errors, ...all.flatMap((k) => k.bad)]).toEqual([]);
  });
