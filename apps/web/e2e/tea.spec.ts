/** The bubble tea shop: three real phones sell a cup by hand, and a tournament of four teams from the draw to "Chơi gì tiếp?". */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { BASE, createRoom, hostPage, noHScroll, vi, watch } from "./m1.helpers";
import { teaStep } from "../src/host/lab/tea";

const QUIZ = { harre: 1, title: "Trà sữa", questions: Array.from({ length: 9 }, (_, k) => ({ type: "choice", prompt: `Câu số ${k + 1}`, choices: [{ text: "Đúng", correct: true }, { text: "Sai 1" }, { text: "Sai 2" }, { text: "Sai 3" }] })) };
test.use({ actionTimeout: 8000 });
const SHOTS = process.env.TEA_SHOTS;
const shot = async (p: Page, name: string) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }); };

/** a pupil without a page; plays whatever it is asked to */
class Pupil {
  ws!: WebSocket; view: any; id = ""; private hands = 0; private doing = ""; private timer: any;
  constructor(private code: string, readonly name: string) {}
  open() {
    return new Promise<this>((ok) => {
      this.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${this.code}?role=play`);
      this.ws.onopen = () => this.say({ t: "join", name: this.name });
      this.ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data));
        if (m.view) { this.view = m.view; this.hands = 0; }
        if (m.t === "welcome") { this.id = m.playerId; ok(this); }
        if (m.t === "judged") { this.view.run.ask = m.next; if (this.view.guest) this.view.guest.bar = m.bar; }
        if (m.t === "shop") Object.assign(this.view, { shop: m.shop, did: m.did });
        if (m.t === "free") this.view.guest.free = m.free;
        if (m.t === "rejected") { this.doing = ""; setTimeout(() => this.act(), 700); return; }
        this.act();
      };
    });
  }
  private say(m: object) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  private act() {
    const v = this.view;
    if (!v || v.phase === "lobby" || this.hands > v.did) return;
    const s = teaStep(v, Date.now() - v.openAt, () => 700 + Math.random() * 600, ["wave", "jump"]);
    if (!s) { clearTimeout(this.timer); this.doing = ""; return; }
    if (this.doing === s.key) return;
    clearTimeout(this.timer);
    this.doing = s.key;
    this.timer = setTimeout(() => {
      this.doing = "";
      if (s.k === "do") this.say({ t: "tea", n: (this.hands = v.did + 1), do: s.do });
      else if (s.k === "send") this.say(s.msg);
      else this.say({ t: "answer", qid: String(v.run.ask.n), value: v.run.ask.choices.find((c: any) => c.text === "Đúng").id, elapsed: 800 });
    }, s.ms);
  }
  close() { clearTimeout(this.timer); this.ws.close(); }
}
/** @param flat a phone without WebGL until its next load: the stations in pictures, where the test can name what it touches (the 3D ones: station.spec.ts) */
async function phone(browser: Browser, code: string, name: string, errors: string[], flat = false) {
  const p = await (await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })).newPage();
  if (flat) await p.addInitScript(() => {
    if (sessionStorage.getItem("gl")) return;
    sessionStorage.setItem("gl", "next time");
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...a: unknown[]) { return kind.startsWith("webgl") ? null : (get as (...x: unknown[]) => unknown).call(this, kind, ...a); } as typeof get;
  });
  watch(p, name, errors);
  await p.goto(`/#${code}`);
  await p.getByLabel(vi["join.nameLabel"]).fill(name);
  await p.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  await expect(p.getByTestId("hall-play")).toBeVisible();
  return p;
}
/** the question on the phone, answered right; waits until the next one may come */
async function right(p: Page) {
  const ask = p.getByTestId("ask");
  await expect(ask).toBeVisible();
  const n = await ask.getAttribute("data-n");
  await p.waitForTimeout(450);
  await ask.getByRole("button", { name: /Đúng/ }).click();
  await expect.poll(async () => (await ask.count()) === 0 || (await ask.getAttribute("data-n").catch(() => "")) !== n || (await ask.getAttribute("data-done").catch(() => "")) !== null).toBe(true);
}
/** the same room seen and steered by a second projector: what the page itself cannot be asked for */
async function eye(room: { code: string; hostKey: string }) {
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`), e = { v: null as any, send: (m: object) => ws.send(JSON.stringify(m)), close: () => ws.close() };
  ws.onmessage = (x) => { const m = JSON.parse(String(x.data)); if (m.t === "host") e.v = m.view; if (m.t === "shop" && e.v?.shops) e.v.shops[m.side] = m.shop; };
  await expect.poll(() => !!e.v).toBe(true);
  return e;
}

test("three phones sell a cup by hand; a wrong name, a lost line, a pause", async ({ browser }) => {
  test.setTimeout(200_000);
  const errors: string[] = [], room = await createRoom({ mode: "tea", quiz: QUIZ }), host = await hostPage(browser, room), see = await eye(room);
  watch(host, "host", errors);
  const [kho, pha, giao] = [await phone(browser, room.code, "Kho", errors, true), await phone(browser, room.code, "Pha", errors, true), await phone(browser, room.code, "Giao", errors, true)];
  const guest = await phone(browser, room.code, "Khách", errors);
  const bots = await Promise.all(["Bot 1", "Bot 2", "Bot 3"].map((n) => new Pupil(room.code, n).open()));
  await expect.poll(() => see.v.players.length).toBe(7);
  const id = (n: string) => see.v.players.find((p: any) => p.name === n).id;
  see.send({ t: "teaTeams", teams: [["Kho", "Pha", "Giao"].map(id), bots.map((b) => b.id)] });
  await expect(host.getByTestId("tea-count")).toHaveText("2");
  await expect(kho.getByTestId("tea-drawn")).toBeVisible();
  await host.getByRole("button", { name: vi["tea.start"] }).click();
  for (const [p, st] of [[kho, "kho"], [pha, "pha"], [giao, "giao"]] as const) {
    await p.locator(`[data-seat=${st}]`).click();
    await expect(p.locator(`[data-seat=${st}]`)).toHaveAttribute("aria-pressed", "true");
  }
  await expect(pha.locator("[data-seat=kho]")).toBeDisabled();
  // a name one must not say aloud is refused, a good one is on every phone of the team; the projector shows it only when asked
  await kho.getByLabel(vi["tea.nameLabel"]).fill("Tiệm đồ ngu");
  await kho.getByRole("button", { name: vi["tea.nameSend"] }).click();
  await expect(kho.getByRole("alert")).toHaveText(vi["tea.nameBad"]);
  await kho.getByLabel(vi["tea.nameLabel"]).fill("Tiệm Ba Bạn");
  await kho.getByRole("button", { name: vi["tea.nameSend"] }).click();
  await expect(giao.getByText("Tiệm Ba Bạn")).toBeVisible();
  await expect(host.getByText("Tiệm Ba Bạn")).toHaveCount(0);
  await host.getByRole("button", { name: vi["tea.seeNames"] }).click();
  await expect(host.getByTestId("tea-names")).toContainText("Tiệm Ba Bạn");
  await shot(host, "1-setup"); await shot(kho, "p1-setup");
  await host.getByRole("button", { name: vi["tea.hideNames"] }).click();
  await host.getByRole("button", { name: vi["tea.done"] }).click();
  await expect(host.getByTestId("tea-tree")).toBeVisible();
  await host.getByRole("button", { name: vi["tea.go"] }).click();
  await expect(host.getByTestId("tea-street")).toHaveAttribute("data-phase", "enter");
  await host.waitForTimeout(1000);
  await host.getByRole("button", { name: vi["tea.opening"], exact: true }).click();
  await expect(host.getByTestId("tea-street")).toHaveAttribute("data-phase", "open");

  // Kho: the hose, a right answer, two more portions
  for (const p of [kho, pha, giao]) await expect(p.getByTestId("station")).toHaveAttribute("data-look", "flat");
  const tank = kho.locator("[data-act=tank][data-i='5']");
  await expect(tank).toHaveAttribute("data-v", "4");
  await tank.tap();
  await kho.locator("[data-act=pump]").tap();
  // the question leaves every tank in reach
  await expect(kho.getByTestId("ask")).toBeVisible();
  const top = (await kho.getByTestId("ask").boundingBox())!.y;
  for (const i of [3, 7, 10]) { const b = (await kho.locator(`[data-act=tank][data-i='${i}']`).boundingBox())!; expect(b.y + b.height).toBeLessThanOrEqual(top); expect(b.height).toBeGreaterThanOrEqual(44); }
  await right(kho);
  await expect(tank).toHaveAttribute("data-v", "6");
  await shot(kho, "p2-kho");
  // Pha chế: what the first one at the counter has ordered
  const order = (await pha.getByTestId("orders").locator("[data-cup]").first().getAttribute("data-cup"))!;
  const hold = async (act: string, i: string, ms: number) => { const el = pha.locator(`[data-act=${act}][data-i='${i}']`); await el.dispatchEvent("pointerdown", { button: 0, pointerId: 1 }); await pha.waitForTimeout(ms); await el.dispatchEvent("pointerup", { pointerId: 1 }); };
  await hold("tap", order[0]!, 1500);
  await pha.locator(`[data-act=bowl][data-i='${order[1]}']`).tap();
  await hold("bottle", order[2]!, 1100);
  await expect(pha.locator("[data-act=lever]")).toHaveAttribute("data-on", "true");
  await shot(pha, "p3-pha");
  await pha.locator("[data-act=lever]").tap();
  await shot(pha, "p4-ask");
  await right(pha);
  // Giao: into the machine, the button, the question, the bag, the customer
  await giao.locator("[data-act=cup]").first().tap();
  await expect(giao.locator("[data-act=button]")).toHaveAttribute("data-on", "true");
  await giao.locator("[data-act=button]").tap();
  await right(giao);
  await giao.locator("[data-act=bag]").first().tap();
  await shot(giao, "p5-giao");
  await giao.locator(`[data-act=seat][data-drink='${order}']`).tap();
  for (const p of [kho, pha, giao]) await expect(p.getByTestId("sold")).toHaveText("1");
  await expect(host.getByTestId("tea-sold-0")).toHaveText("1");

  // the class: three right answers, a drink at the shop of the three bots, the counter
  for (let i = 0; i < 3; i++) { await right(guest); if (i < 2) { await guest.waitForTimeout(400); await guest.getByRole("button", { name: vi["ask.next"] }).click(); } }
  await expect(guest.getByTestId("tea-menu")).toBeVisible();
  await guest.locator("[data-shop='1']").click();
  for (const i of [1, 6, 10]) await guest.locator(`[data-part='${i}']`).click();
  await shot(guest, "p6-menu");
  await guest.getByRole("button", { name: vi["tea.order"] }).click();
  await expect(guest.getByTestId("tea-order")).toBeVisible();
  await expect(host.locator("[data-testid=tea-shop-1] [data-who]")).toContainText("Khách", { timeout: 50_000 }); // as soon as it is their turn at the counter
  // a note that is done runs off to the side, inside a room that clips it
  for (const p of [kho, pha]) await expect(p.getByTestId("orders").locator("[data-gone]")).toHaveCount(0);
  for (const p of [kho, pha, giao, guest]) expect(await noHScroll(p)).toEqual({ ok: true, why: "" });
  await shot(host, "2-street"); await shot(guest, "p7-wait");

  // a reload comes back to the same station, and this time the phone has WebGL; a pause holds the hand still
  await pha.reload();
  await expect(pha.getByTestId("station")).toHaveAttribute("data-room", "pha");
  await expect(pha.getByTestId("station")).toHaveAttribute("data-look", "3d", { timeout: 20_000 });
  await expect(pha.getByTestId("sold")).toHaveText("1");
  await shot(pha, "p8-3d");
  await host.getByRole("button", { name: vi["tea.pause"] }).click();
  await expect(pha.getByText(vi["tea.paused"])).toBeVisible();
  await expect(pha.getByTestId("digit")).toHaveCount(4);
  const held = await host.getByTestId("tea-clock").textContent();
  await host.waitForTimeout(1300);
  await expect(host.getByTestId("tea-clock")).toHaveText(held!);
  await host.getByRole("button", { name: vi["tea.resume"] }).click();
  // served: the drink in the hand, held until it is empty, and the bar begins again
  const drink = guest.getByTestId("drink");
  await expect(drink).toBeVisible({ timeout: 60_000 });
  await drink.dispatchEvent("pointerdown", { pointerId: 1 }).catch(() => {});
  await expect(guest.getByTestId("tea-bar")).toHaveAttribute("data-n", "0", { timeout: 15_000 });
  await expect(drink).toHaveCount(0);
  await expect(pha.getByText(vi["tea.paused"])).toHaveCount(0);
  await host.getByRole("button", { name: vi["tea.closeNow"] }).click();
  await host.getByRole("button", { name: vi["tea.stopSure"] }).first().click();
  await expect(host.getByTestId("tea-count")).toBeVisible({ timeout: 10_000 });
  await expect(pha.getByTestId("tea-count")).toContainText("1 ly");
  await shot(host, "3-count");
  expect(errors).toEqual([]);
  bots.forEach((b) => b.close()); see.close();
});

test("four teams: draw, names, matches, tree, champion, what next", async ({ browser }) => {
  test.setTimeout(240_000);
  const errors: string[] = [], room = await createRoom({ mode: "tea", quiz: QUIZ }), host = await hostPage(browser, room), see = await eye(room);
  watch(host, "host", errors);
  const bots = await Promise.all(Array.from({ length: 14 }, (_, i) => new Pupil(room.code, `Bạn ${i + 1}`).open()));
  await expect(host.getByText(vi["tea.needTeams"])).toBeVisible();
  await expect(host.getByRole("button", { name: vi["tea.start"] })).toBeDisabled();
  await expect.poll(() => see.v.players.length).toBe(14);
  await host.getByTestId("tea-draw").click();
  await expect(host.getByTestId("tea-teams").locator("[data-line]")).toHaveCount(12);
  await expect(host.getByTestId("tea-count")).toHaveText("4");
  await shot(host, "0-lobby");
  await host.getByRole("button", { name: vi["tea.start"] }).click();
  await expect.poll(() => see.v.phase === "setup" && see.v.teams.every((x: any) => x.name && x.seats.every(Boolean)), { timeout: 25_000 }).toBe(true);
  await host.getByRole("button", { name: vi["tea.done"] }).click();
  for (let k = 0; k < 3; k++) {
    await expect(host.getByTestId("tea-tree")).toBeVisible({ timeout: 10_000 });
    expect(see.v.cur).toBe(k);
    if (k === 2) await shot(host, "4-tree");
    await host.getByRole("button", { name: vi["tea.go"] }).click();
    await expect(host.getByTestId("tea-street")).toHaveAttribute("data-phase", "enter");
    await host.waitForTimeout(900);
    // the projector goes away in the middle of the opening and comes back into it
    if (k === 1) { await host.reload(); await expect(host.getByTestId("tea-street")).toBeVisible(); }
    await host.getByRole("button", { name: vi["tea.opening"], exact: true }).click({ timeout: 4000 }).catch(async (e) => { if (see.v.phase !== "open") throw e; });
    for (let more = true; more; ) {
      await expect(host.getByTestId("tea-street")).toHaveAttribute("data-phase", "open", { timeout: 10_000 });
      await host.waitForTimeout(k ? 2500 : 16_000);
      if (k === 2) {
        // a reload in the middle: the same shops, the same counts, no opening again
        await host.reload();
        await expect(host.getByTestId("tea-street")).toBeVisible();
        // gone for a while, the shops sell on
        await host.goto("/3d/cut/mode-tea.webp");
        await host.waitForTimeout(3000);
        await host.goBack();
        const back = host.getByTestId("open-room").getByRole("button", { name: vi["room.back"] });
        await expect(host.getByTestId("tea-street").or(back).first()).toBeVisible();
        if (await back.isVisible()) await back.click();
        for (const i of [0, 1]) await expect.poll(async () => (await host.getByTestId(`tea-sold-${i}`).textContent()) === String(see.v.shops[i].sold)).toBe(true);
        await expect(host.getByTestId("tea-street")).toHaveAttribute("data-phase", "open");
      }
      await host.getByRole("button", { name: vi["tea.closeNow"] }).click();
      await host.getByRole("button", { name: vi["tea.stopSure"] }).first().click();
      // the quiet after the gong can be skipped as well
      if (k === 1) { await expect(host.getByTestId("tea-street")).toHaveAttribute("data-phase", "closing"); await host.getByRole("button", { name: vi["q.hostNext"] }).click(); }
      await expect(host.locator("main[data-testid=tea-count]")).toBeVisible({ timeout: 10_000 });
      more = see.v.winner === null;
      if (!k) expect(see.v.shops[0].sold + see.v.shops[1].sold).toBeGreaterThan(0);
      await host.getByRole("button", { name: vi[more ? "tea.more" : "q.hostNext"] }).click();
    }
  }
  await expect(host.getByTestId("tea-champion")).toBeVisible();
  const won = see.v.teams[see.v.champion];
  await expect(host.getByTestId("tea-champion").locator("li")).toHaveCount(won.ids.length);
  expect(bots.filter((b) => b.view.champion).map((b) => b.id).sort()).toEqual([...won.ids].sort());
  await shot(host, "5-champion");
  await host.getByRole("button", { name: vi["end.otherMode"] }).click();
  await expect(host.getByRole("heading", { name: vi["hall.next"] })).toBeVisible();
  await expect(host.getByRole("button", { name: vi["mode.tea.name"] })).toHaveCount(1);
  expect(errors).toEqual([]);
  bots.forEach((b) => b.close()); see.close();
});
