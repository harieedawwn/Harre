/** Kéo co with two real phones on a slow line: question after question, the next one without waiting, then the winner. */
import { expect, test, type Page } from "@playwright/test";
import { BASE, createRoom, hostPage, vi, watch, atEnd } from "./m1.helpers";
import { HOST, context, open } from "./states";
import { assertNoOverflowOrClip } from "../../../tools/qa-fixture";

const quiz = { harre: 1, title: "Kéo co", questions: Array.from({ length: 8 }, (_, i) => ({ type: "choice", prompt: `Câu số ${i + 1}: đâu là đáp án?`, choices: [{ text: "Đúng", correct: true }, { text: "Sai 1" }, { text: "Sai 2" }, { text: "Sai 3" }] })) };

async function slow4G(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 170, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 });
  // the browser's own throttle leaves WebSockets alone
  await page.routeWebSocket(/\/ws\//, (ws) => {
    const srv = ws.connectToServer();
    ws.onMessage((m) => void setTimeout(() => srv.send(m), 85));
    srv.onMessage((m) => void setTimeout(() => ws.send(m), 85));
  });
}
/** from the tap to the new question on the screen, measured in the page */
const next = (page: Page) => page.evaluate(() => new Promise<number>((ok) => {
  const n = () => document.querySelector("[data-testid=ask]")?.getAttribute("data-n"), was = n(), t = performance.now();
  document.querySelector<HTMLButtonElement>("[data-next]")!.click();
  const look = () => (n() !== was ? ok(performance.now() - t) : requestAnimationFrame(look));
  look();
}));

test("tug: two phones on slow 4G, pause, a winner", async ({ browser }) => {
  test.setTimeout(70_000);
  const errors: string[] = [];
  const room = await createRoom({ mode: "tug", quiz, settings: { minutes: 5 } });
  const host = await hostPage(browser, room, { motion: "low" });
  watch(host, "host", errors);
  const phones: Page[] = [];
  for (const [i, name] of ["Nguyễn Thị Thuỳ Dương", "Bình"].entries()) {
    const ctx = await browser.newContext(i ? { viewport: { width: 1366, height: 768 } } : { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    watch(page, name, errors);
    await slow4G(page);
    await page.goto(`/#${room.code}`);
    await page.getByLabel(vi["join.nameLabel"]).fill(name);
    await page.getByRole("button", { name: vi["join.nameSubmit"] }).click();
    await expect(page.getByTestId("tug-side")).toBeVisible();
    page.setDefaultTimeout(8000);
    phones.push(page);
    if (!i) await expect(host.getByRole("button", { name: vi["lobby.hostStart"] })).toBeDisabled();
  }
  const [a, b] = phones as [Page, Page];
  await expect(a.getByTestId("tug-side")).toBeVisible();
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  await expect(host.getByText(vi["tug.ready"])).toBeVisible();
  await expect(a.getByTestId("ask")).toBeVisible({ timeout: 10_000 });
  const waits: number[] = [];
  for (let k = 0; k < 5; k++) {
    await a.waitForTimeout(400);
    // the second tap of a double tap counts for nothing
    await a.locator("[data-pad]", { hasText: k ? "Đúng" : "Sai 1" }).dblclick({ delay: 5 }).catch(() => {});
    await a.locator("[data-next]").waitFor();
    if (!k) await expect(a.locator('[data-pad][data-state="right"]')).toContainText("Đúng");
    await assertNoOverflowOrClip(a);
    await a.waitForTimeout(150);
    waits.push(await next(a));
  }
  console.log(`"Câu tiếp" → next question: ${waits.map((x) => x.toFixed(0)).join(", ")} ms`);
  expect(Math.max(...waits)).toBeLessThan(100);
  await expect(a.getByTestId("tug-right")).toHaveText("4 đúng");
  // a laptop plays with keys
  const at = await b.locator("[data-pad]").evaluateAll((l) => l.findIndex((x) => x.textContent!.includes("Đúng")));
  await b.keyboard.press(String(at + 1));
  await expect(b.getByTestId("tug-right")).toHaveText("1 đúng");
  await b.waitForTimeout(350);
  await b.keyboard.press("Enter");
  await expect(b.getByTestId("ask")).toHaveAttribute("data-n", "1");
  await expect(host.getByTestId("rope")).not.toHaveAttribute("data-pos", "0");
  await assertNoOverflowOrClip(host);
  // a reload goes on where it was
  await a.reload();
  await expect(a.getByTestId("ask")).toHaveAttribute("data-n", "5");
  await host.getByRole("button", { name: vi["tug.pause"] }).click();
  await expect(a.getByTestId("tug-wait")).toContainText(vi["tug.paused"]);
  await host.getByRole("button", { name: vi["tug.resume"] }).click();
  await expect(a.getByTestId("ask")).toBeVisible();
  await host.getByRole("button", { name: vi["tug.stop"] }).click();
  await expect(host.getByTestId("rope")).toHaveAttribute("data-winner", /0|1/);
  await expect(a.getByTestId("tug-line")).toBeVisible({ timeout: 20_000 });
  await atEnd(host, "board.title");
  await expect(host.getByText(vi["awards.mostRight"])).toBeVisible();
  expect(errors).toEqual([]);
});

/** a phone without a browser: keeps every frame, answers when told */
class Phone {
  frames: string[] = [];
  asks: { n: number; prompt: string; choices: { id: string; text: string }[] }[] = [];
  private ws: WebSocket;
  constructor(code: string, name: string) {
    this.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${code}?role=play`);
    this.ws.onopen = () => this.ws.send(JSON.stringify({ t: "join", name }));
    this.ws.onmessage = (e) => {
      this.frames.push(String(e.data));
      if (e.data === "q") return; // the keepalive
      const m = JSON.parse(String(e.data)), ask = m.next ?? m.view?.run?.ask;
      if (ask && ask.n === this.asks.length) this.asks.push(ask);
    };
  }
  answer(ok: boolean) {
    const a = this.asks.at(-1)!;
    this.ws.send(JSON.stringify({ t: "answer", qid: String(a.n), value: a.choices.find((c) => (c.text === "Đúng") === ok)!.id, elapsed: 900 }));
  }
}

test("tug: questions in the order of the quiz, and how everybody did only at the end", async ({ browser }) => {
  test.setTimeout(70_000);
  const errors: string[] = [], room = await createRoom({ mode: "tug", quiz });
  const host = await hostPage(browser, room, { motion: "low" }), seen: string[] = [];
  watch(host, "host", errors);
  host.on("websocket", (ws) => ws.on("framereceived", (f) => seen.push(String(f.payload))));
  await host.reload(); // from here on every frame is written down
  const phones = ["An", "Bình"].map((n) => new Phone(room.code, n));
  const box = host.getByLabel(vi["tug.shuffle"]);
  await expect(box).toBeChecked();
  await box.click();
  await expect(box).not.toBeChecked();
  expect(await host.evaluate(() => JSON.parse(localStorage.getItem("harre.sets")!).tug)).toEqual({ shuffle: false });
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  await expect(host.getByTestId("tug-clock")).toHaveText("2:58", { timeout: 15_000 });
  for (let k = 0; k < 5; k++) {
    for (const [i, p] of phones.entries()) { await expect.poll(() => p.asks.length).toBe(k + 1); if (!i || k < 3) p.answer(i ? k === 0 : k < 4); else p.asks.push(p.asks.at(-1)!); }
    await host.waitForTimeout(450);
  }
  const order = quiz.questions.map((q) => q.prompt);
  expect(phones[0]!.asks.map((a) => a.prompt)).toEqual(order.slice(0, 6));
  expect(phones[1]!.asks.slice(0, 4).map((a) => a.prompt)).toEqual(order.slice(0, 4));
  // a new view in the middle (pause) must not tell either
  await host.getByRole("button", { name: vi["tug.pause"] }).click();
  await expect(host.getByRole("button", { name: vi["tug.resume"] })).toBeVisible();
  const before = seen.filter((x) => x !== "q").map((x) => JSON.parse(x)).filter((m) => m.view);
  expect(before.some((m) => m.view.paused !== null)).toBe(true);
  for (const m of before) { expect(m.view.tally).toBeUndefined(); expect(m.view.players.every((p: { score: number }) => p.score === 0)).toBe(true); }
  await host.getByRole("button", { name: vi["tug.stop"] }).click();
  await atEnd(host, "board.title");
  const rows = () => host.locator("[data-tally] tbody tr").evaluateAll((l) => l.map((r) => [...r.children].map((c) => c.textContent)));
  expect((await rows()).sort()).toEqual([["An", "4", "5", "80%"], ["Bình", "1", "3", "33%"]]);
  for (const p of phones) expect(p.frames.join()).not.toMatch(/tally|"score":[1-9]/);
  await assertNoOverflowOrClip(host);
  expect(errors).toEqual([]);
});

test("tug: the list at the end sorts by the column that is pressed", async ({ browser }) => {
  const ctx = await context(browser, { width: 1280, height: 720, motion: "low" }, true), { page } = await open(ctx, "host", HOST.tugEnd!);
  await atEnd(page, "board.title");
  const left = page.locator("[data-tally='0']"), col = (n: number) => left.locator(`tbody td:nth-child(${n})`).evaluateAll((l) => l.map((x) => parseInt(x.textContent!) || 0));
  const down = (l: number[]) => expect(l).toEqual([...l].sort((a, b) => b - a));
  down(await col(2));
  await left.getByRole("button", { name: vi["tug.answered"] }).click();
  down(await col(3));
  await left.getByRole("button", { name: vi["tug.share"] }).click();
  down(await col(4));
  await expect(left.locator("th[aria-sort]")).toHaveText(vi["tug.share"]);
  expect(await left.locator("tbody tr").evaluateAll((l) => new Set(l.map((r) => getComputedStyle(r.children[1]!).color + getComputedStyle(r).backgroundColor)).size)).toBe(1);
  await assertNoOverflowOrClip(page);
  await ctx.close();
});

for (const [name, width, height] of [["16x9", 1280, 720], ["4x3", 1024, 768], ["upright", 720, 1100]] as const)
  test(`tug: a ball is round in the prints, ${name}`, async ({ browser }) => {
    test.setTimeout(100_000);
    const ctx = await context(browser, { width, height, motion: "high" }, true), { page, push } = await open(ctx, "host", () => HOST.tugMatch!(), "?gl");
    await expect(page.locator("[data-live=tug][data-on]")).toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => {
      const { stage, scene } = (window as any).live, Mesh = scene.flag.constructor, Geo = Object.getPrototypeOf(scene.flag.geometry.constructor).name ? scene.flag.geometry.constructor : null;
      let Attr: any, Mat: any;
      stage.scene.traverse((o: any) => { Attr ??= o.geometry?.attributes?.position?.constructor; if (o.material?.type === "ShaderMaterial") Mat ??= o.material.constructor; });
      const N = 48, at = (i: number, j: number) => { const a = (i / N) * Math.PI, b = (j / N) * 2 * Math.PI; return [0.3 * Math.sin(a) * Math.cos(b), 0.3 * Math.cos(a), 0.3 * Math.sin(a) * Math.sin(b)]; }, xyz: number[] = [];
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) xyz.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1));
      for (const x of [-4, 4]) {
        const g = new Geo(); g.setAttribute("position", new Attr(new Float32Array(xyz), 3));
        const ball = new Mesh(g, new Mat({ side: 2, vertexShader: "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "void main(){gl_FragColor=vec4(1.,0.,1.,1.);}" }));
        ball.position.set(x, 0.75, 1.6);
        ball.frustumCulled = false;
        stage.scene.add(ball);
      }
    });
    push(HOST.tugEnd!());
    await page.getByRole("button", { name: vi["film.skip"] }).click();
    await expect(page.locator("[data-testid=prints][data-still]")).toBeVisible({ timeout: 40_000 });
    const balls = await page.locator("[data-pic] canvas").evaluateAll((l) => l.map((c) => {
      const { width: w, height: h } = c as HTMLCanvasElement, d = (c as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, w, h).data;
      let x0 = w, x1 = 0, y0 = h, y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 4 * (y * w + x); if (d[i]! > 240 && d[i + 1]! < 15 && d[i + 2]! > 240) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y)); }
      return { w: x1 - x0 + 1, h: y1 - y0 + 1, inside: x0 > 0 && y0 > 0 && x1 < w - 1 && y1 < h - 1 };
    }));
    console.log(name, JSON.stringify(balls));
    expect(balls).toHaveLength(2);
    for (const b of balls) { expect(b.inside).toBe(true); expect(Math.abs(b.w / b.h - 1)).toBeLessThanOrEqual(0.02); }
    await ctx.close();
  });

test("tug: a class on one rope: camera by keys and panel, one joins, one leaves, a reload, the end", async ({ browser }) => {
  test.setTimeout(110_000);
  const ctx = await context(browser, { width: 1280, height: 720, motion: "high" }, true), m = HOST.tugMatch!() as any, left = new Set<string>(["late"]);
  const at = (x: object = {}) => {
    const on = (p: any) => ({ ...p, connected: p.connected && !left.has(p.id) }), more = left.has("late") ? [] : [{ ...m.players[0], id: "late", name: "Tô Lâm Oanh", connected: true }];
    return { ...m, pos: 0, players: [...m.players.map(on), ...more], teams: m.teams.map((t: any, i: number) => ({ ...t, members: [...t.members.map(on), ...(i ? [] : more)] })), openAt: Date.now() - 20_000, closesAt: Date.now() + 160_000, ...x };
  };
  let v: object = at();
  const { page, push } = await open(ctx, "host", () => v, "?gl"), next = (x: object) => push((v = x)), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const live = page.locator("[data-live=tug][data-on]"), shot = (x: string) => expect(live).toHaveAttribute("data-shot", x), who = async () => (await live.getAttribute("data-who"))!;
  const crew = () => page.evaluate(() => (window as any).live.scene.men.map((x: any) => x.id) as string[]);
  await expect(live).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("tug-line-host")).toBeVisible();
  for (const [i, x] of ["whole", "flag", "row", "low", "anchor", "face"].entries()) { await page.keyboard.press(String(i + 1)); await shot(x); }
  const first = await who();
  await page.keyboard.press("ArrowRight");
  await expect.poll(who).not.toBe(first);
  await page.keyboard.press("0");
  await page.getByTestId("race-camera").click();
  await page.getByRole("button", { name: vi["tug.shot.flag"] }).click();
  await shot("flag");
  await page.keyboard.press("Escape");
  const n = (await crew()).length, gone = (await crew())[4]!;
  left.delete("late");
  next(at());
  await expect.poll(crew).toContain("late");
  left.add(gone);
  next(at());
  await expect.poll(crew, { timeout: 25_000 }).not.toContain(gone);
  expect((await crew()).length).toBe(n);
  await page.reload();
  const back = page.getByTestId("open-room").getByRole("button", { name: vi["room.back"] });
  if (await back.isVisible().catch(() => false)) await back.click();
  await expect(live).toBeVisible({ timeout: 60_000 });
  await expect.poll(crew).toContain("late");
  expect(await crew()).not.toContain(gone);
  next({ ...(HOST.tugEnd!() as object), players: (v as any).players, teams: (v as any).teams });
  await page.getByRole("button", { name: vi["film.skip"] }).click();
  await expect(page.locator("[data-testid=prints][data-still]")).toBeVisible({ timeout: 40_000 });
  expect(errors).toEqual([]);
  await ctx.close();
});

test("tug: the music goes along with the clock of the match", async ({ browser }) => {
  test.setTimeout(80_000);
  const ctx = await context(browser, { width: 1280, height: 720, motion: "low" }, true);
  await ctx.addInitScript(() => {
    const w = window as any, M = AudioContext.prototype.createMediaElementSource;
    w.media = [];
    AudioContext.prototype.createMediaElementSource = function (el) { w.media.push(el); return M.call(this, el); };
  });
  const files: string[] = [];
  ctx.on("request", (r) => files.push(r.url()));
  const start = Date.now(), at = (left: number, x: object = {}) => ({ ...(HOST.tugMatch!() as object), minutes: 5, openAt: Date.now() + left - 300_000, closesAt: Date.now() + left, ...x });
  let v: object = { ...(HOST.tugLobby!() as object), minutes: 5 };
  const { page, push } = await open(ctx, "host", () => v), next = (x: object) => push((v = x));
  await page.mouse.click(5, 5); // sound needs a press
  await page.waitForTimeout(1000);
  const el = () => page.evaluate(() => { const m = (window as any).media.at(-1) as HTMLAudioElement | undefined; return m ? { src: m.src, t: m.currentTime, on: !m.paused } : null; });
  const near = async (secs: () => number) => { await expect.poll(async () => { const m = await el(); return !!m?.on && Math.abs(m.t - secs()) < 1.6; }, { timeout: 8000 }).toBe(true); };
  // the start
  const closes = Date.now() + 300_000;
  next(at(300_000));
  await near(() => (Date.now() - closes + 300_000) / 1000);
  expect(files.filter((u) => u.endsWith("/music/rope.mp3"))).toHaveLength(1);
  // a pause of a minute, one minute into the match: `openAt` stays, the end moves
  next(at(240_000, { paused: 240_000 }));
  await expect.poll(async () => (await el())!.on, { timeout: 5000 }).toBe(false);
  let from = Date.now();
  next(at(240_000, { openAt: Date.now() - 120_000 }));
  await near(() => 60 + (Date.now() - from) / 1000);
  // 2:51 into the match: the track goes out and starts anew
  next(at(129_000, { paused: 129_000 }));
  await expect.poll(async () => (await el())!.on, { timeout: 5000 }).toBe(false);
  next(at(129_000));
  await near(() => 171);
  await expect.poll(async () => { const m = (await el())!; return m.on && m.t > 0.2 && m.t < 6; }, { timeout: 12_000 }).toBe(true);
  // a reload in the second round
  v = at(100_000);
  from = Date.now();
  await page.reload();
  const back = page.getByTestId("open-room").getByRole("button", { name: vi["room.back"] });
  if (await back.isVisible().catch(() => false)) await back.click();
  await expect(page.getByTestId("tug-clock")).toBeVisible({ timeout: 15_000 });
  await page.mouse.click(5, 5);
  await near(() => 200 - 174 + (Date.now() - from) / 1000);
  // a win before the end
  next(HOST.tugEnd!());
  await expect.poll(async () => (await el())!.on, { timeout: 5000 }).toBe(false);
  expect(Date.now() - start).toBeLessThan(75_000);
  await ctx.close();
});
