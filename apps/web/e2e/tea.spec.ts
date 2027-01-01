/** The bubble tea shop: three real phones sell a cup by hand, and a tournament of four teams from the draw to "Chơi gì tiếp?". */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { BASE, createRoom, hostPage, noHScroll, rejoin, vi, watch } from "./m1.helpers";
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
  await guest.locator("button[data-turn]").click();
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
  // the pitch of the music: whoever sets another speed than 1 is caught, over every reload
  await host.addInitScript(() => {
    const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "playbackRate")!;
    Object.defineProperty(HTMLMediaElement.prototype, "playbackRate", { ...d, set(v: number) { if (v !== 1) console.error(`playbackRate ${v}`); d.set!.call(this, v); } });
  });
  await host.reload();
  await expect(host.getByTestId("tea-count").or(host.getByTestId("open-room")).first()).toBeVisible();
  if (await host.getByTestId("open-room").isVisible()) await rejoin(host);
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
  // the five everybody knows first, this one on page 2, and the page is remembered
  const pages = host.getByTestId("mode-pages"), tea = host.getByRole("button", { name: vi["mode.tea.name"] });
  await expect(pages.locator("li")).toHaveCount(5);
  await expect(tea).toHaveCount(0);
  await host.keyboard.press("ArrowRight");
  await expect(tea).toHaveCount(1);
  await host.keyboard.press("ArrowLeft");
  await expect(pages.locator("li")).toHaveCount(5);
  // while the screens change, the browser lays a picture of both over the page
  await host.waitForTimeout(900);
  const box = (await pages.locator("ul").boundingBox())!;
  await host.mouse.move(box.x + box.width * 0.7, box.y + 40); await host.mouse.down(); await host.mouse.move(box.x + box.width * 0.4, box.y + 46, { steps: 4 }); await host.mouse.up();
  await expect(tea).toHaveCount(1);
  expect(await host.evaluate(() => localStorage.getItem("harre.modes.page"))).toBe("1");
  expect(errors).toEqual([]);
  bots.forEach((b) => b.close()); see.close();
});

/** what the tree shows from the moment it comes, frame by frame: how far the line through the loser is drawn, how far the winner is from its new place */
const filmTree = (p: Page) => p.evaluate(() => new Promise<{ t: number; struck: number; away: number }[]>((ok) => {
  const all: { t: number; struck: number; away: number }[] = [];
  let t0 = 0;
  const look = () => {
    const tree = document.querySelector<HTMLElement>("[data-testid=tea-tree] [data-phase]"), just = tree?.querySelector<HTMLElement>("[data-just][data-state=out]"), goal = tree?.querySelector<HTMLElement>("[data-goal]");
    if (tree?.dataset.phase === "advance") t0 ||= performance.now();
    if (t0) {
      const line = just?.querySelector("svg"), path = just?.querySelector("path"), card = goal?.querySelector<HTMLElement>("[data-card]"), m = card && new DOMMatrix(getComputedStyle(card).transform);
      all.push({ t: Math.round(performance.now() - t0), struck: line && path && getComputedStyle(line).opacity !== "0" ? 1 - Math.min(1, Math.abs(parseFloat(getComputedStyle(path).strokeDashoffset))) : 0, away: m ? Math.hypot(m.e, m.f) : 0 });
      if (performance.now() - t0 > 5500) return ok(all);
    }
    requestAnimationFrame(look);
  };
  look();
}));

test("the loser is struck out on the tree, then the winner moves on, whatever the class does meanwhile", async ({ browser }) => {
  test.setTimeout(90_000);
  const room = await createRoom({ mode: "tea", quiz: QUIZ }), host = await hostPage(browser, room), see = await eye(room);
  const bots = await Promise.all(Array.from({ length: 12 }, (_, i) => new Pupil(room.code, `Bạn ${i + 1}`).open()));
  await expect.poll(() => see.v.players.length).toBe(12);
  await host.getByTestId("tea-draw").click();
  await expect(host.getByTestId("tea-count")).toHaveText("4");
  await host.getByRole("button", { name: vi["tea.start"] }).click();
  await expect.poll(() => see.v.phase === "setup" && see.v.teams.every((x: any) => x.name && x.seats.every(Boolean)), { timeout: 25_000 }).toBe(true);
  see.send({ t: "next" });
  await expect.poll(() => see.v.phase).toBe("tree");
  see.send({ t: "next" });
  await expect.poll(() => see.v.phase).toBe("enter");
  see.send({ t: "next" });
  await expect.poll(() => see.v.phase).toBe("open");
  await expect.poll(() => see.v.shops[0].sold !== see.v.shops[1].sold, { timeout: 40_000 }).toBe(true);
  see.send({ t: "endQuestion" });
  await expect.poll(() => see.v.phase).toBe("count");
  const film = filmTree(host);
  see.send({ t: "next" });
  await expect.poll(() => see.v.phase).toBe("tree");
  // pupils come and go: the projector gets a new picture of the room each time
  for (let i = 0; i < 4; i++) { bots[i]!.close(); await host.waitForTimeout(350); }
  const f = await film, full = f.find((x) => x.struck > 0.98), moved = f.find((x) => full && x.t > full.t && f.find((y) => y.t >= full.t)!.away - x.away > 2), there = f.find((x) => moved && x.t > moved.t && x.away === 0);
  console.log(JSON.stringify({ full, moved, there, frames: f.length }));
  expect(f.find((x) => x.struck > 0.1 && x.struck < 0.9), "the line is drawn, not simply there").toBeTruthy();
  expect(moved, "the winner sets out").toBeTruthy();
  expect(moved!.t - full!.t, "nothing moves in between").toBeGreaterThan(1300);
  expect(there, "the winner arrives").toBeTruthy();
  bots.forEach((b) => b.close()); see.close();
});

test("customers face the counter, turn round on their feet, and leave on their own side", async ({ browser }) => {
  test.setTimeout(150_000);
  // a small picture: the test machine draws it on the processor
  const room = await createRoom({ mode: "tea", quiz: QUIZ }), host = await hostPage(browser, room, {}, { width: 960, height: 540 }), see = await eye(room);
  await host.goto("/host?gl");
  const back = host.getByTestId("open-room").getByRole("button", { name: vi["room.back"] });
  await expect(host.getByTestId("tea-count").or(back).first()).toBeVisible();
  if (await back.isVisible()) await back.click();
  const bots = await Promise.all(Array.from({ length: 12 }, (_, i) => new Pupil(room.code, `Bạn ${i + 1}`).open()));
  await expect.poll(() => see.v.players.length).toBe(12);
  see.send({ t: "teaTeams", teams: [bots.slice(0, 3).map((b) => b.id), bots.slice(3, 6).map((b) => b.id)] });
  await expect.poll(() => see.v.teams?.length).toBe(2);
  see.send({ t: "start" });
  await expect.poll(() => see.v.phase === "setup" && see.v.teams.every((x: any) => x.name && x.seats.every(Boolean)), { timeout: 25_000 }).toBe(true);
  see.send({ t: "next" });
  await expect.poll(() => see.v.phase).toBe("tree");
  await expect.poll(() => host.evaluate(() => (window as any).live?.kind), { timeout: 30_000 }).toBe("tea");
  see.send({ t: "next" });
  await expect.poll(() => see.v.phase).toBe("enter");
  see.send({ t: "next" });
  await expect.poll(() => see.v.phase, { timeout: 15_000 }).toBe("open");
  await host.evaluate(() => {
    const w = window as any, t0 = performance.now();
    w.film = [];
    const look = () => { w.film.push({ t: performance.now() - t0, edge: w.live.scene.edge, a: w.live.scene.probe().flatMap((s: any) => s.actors) }); w.filming = requestAnimationFrame(look); };
    look();
  });
  const at = () => [0, 1].flatMap((i) => see.v.shops[i].seats.filter((g: any) => g?.who).map((g: any) => g.who));
  const standing = (who: string) => host.evaluate((id) => (window as any).live.scene.standing(id).length > 0, who);
  // the picture stands still in the middle of the turn, long enough to be looked at
  const hold = (half: boolean) => host.waitForFunction((half) => { const { scene, stage } = (window as any).live, a = scene.shops.flatMap((x: any) => x.actors); if (half ? !a.some((x: any) => x.spin?.t > 0.25 && x.spin.t < 0.5) : !a.some((x: any) => x.until && !x.spin)) return false; stage.run(false); return true; }, half, { timeout: 60_000, polling: "raf" });
  const go = () => host.evaluate(() => (window as any).live.stage.run(true));
  const mid = hold(true);
  // whoever of the class stands there presses the button
  let busy = false;
  const ask = setInterval(async () => {
    if (busy) return;
    busy = true;
    for (const id of at()) if (await standing(id).catch(() => false)) bots.find((b) => b.id === id)!.ws.send(JSON.stringify({ t: "emote", id: "turn" }));
    busy = false;
  }, 900);
  await mid;
  clearInterval(ask);
  await shot(host, "c2-turn");
  await go();
  await hold(false);
  await shot(host, "c3-class");
  await go();
  await host.waitForFunction(() => (window as any).live.scene.probe().flatMap((s: any) => s.actors).some((a: any) => a.state === "go" && Math.abs(a.x) > 3.4), null, { timeout: 40_000, polling: 50 });
  await shot(host, "c4-leave");
  await host.waitForTimeout(8000);
  type A = { id: number; state: string; x: number; z: number; h: number; out: boolean; spin: boolean; on: 0 | 1 | null; up: number; side: number; feet: number[][] };
  const film = (await host.evaluate(() => { cancelAnimationFrame((window as any).filming); return (window as any).film; })) as { t: number; edge: number; a: A[] }[];
  const by = new Map<string, (A & { t: number; edge: number })[]>();
  for (const f of film) for (const a of f.a) { const k = `${a.side}:${a.id}`; by.set(k, [...(by.get(k) ?? []), { ...a, t: f.t, edge: f.edge }]); }
  const slips: number[] = [], spun: number[] = [], gone: number[] = [], low: number[] = [];
  for (const l of by.values()) {
    for (const a of l) if (a.state === "stand" && !a.out && !a.spin && l.some((b) => b.t < a.t - 800 && b.state === "stand")) expect(Math.cos(a.h), `${a.id} faces the counter`).toBeLessThan(-0.9);
    for (let i = 1; i < l.length; i++) { const k = l[i]!.on; if (k !== null && l[i - 1]!.on === k) slips.push(Math.hypot(l[i]!.feet[k]![0]! - l[i - 1]!.feet[k]![0]!, l[i]!.feet[k]![2]! - l[i - 1]!.feet[k]![2]!)); }
    const first = l.find((a) => a.spin), still = first && l.find((a) => a.t > first.t && !a.spin);
    if (first && still) spun.push(still.t - first.t);
    const out = l.filter((a) => a.state === "go"), d = l[0]!.side ? 1 : -1;
    for (const a of l) { expect(a.x * d, "never on the other side").toBeGreaterThan(0); low.push(a.z); }
    if (out.length > 5 && l.at(-1)!.t < film.at(-1)!.t - 500) gone.push(out.at(-1)!.x * d - out.at(-1)!.edge);
  }
  console.log(JSON.stringify({ frames: film.length, people: by.size, slip: Math.max(...slips), spun, gone, up: Math.min(...film.flatMap((f) => f.a.filter((a) => a.spin).map((a) => a.up))), walk: Math.min(...film.flatMap((f) => f.a.filter((a) => a.state !== "stand").map((a) => a.up))), z: [Math.min(...low), Math.max(...low)] }));
  expect(Math.max(...slips), "one foot stands while the other steps").toBeLessThan(0.05);
  expect(Math.min(...film.flatMap((f) => f.a.filter((a) => a.spin).map((a) => a.up))), "upright while turning").toBeGreaterThan(0.93);
  expect(gone.length).toBeGreaterThan(0);
  for (const g of gone) expect(g, "out of the picture").toBeGreaterThan(-0.3);
  expect(Math.min(...low), "nobody walks into the depth").toBeGreaterThan(1.2);
  bots.forEach((b) => b.close()); see.close();
});
