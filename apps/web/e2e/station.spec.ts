/** Trà sữa, the three stations of a player, by touch and without a server (src/play/station/dev.html on a vite of its own): right, wrong, an empty tank, the wrong customer, clear bags, closing; 3D and flat. */
import { spawn, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

type W = { tea: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Cup = { tea: number; top: number; cov: number };
/** STATION_PORT: a vite that already runs (several halves of this file side by side) */
const PORT = Number(process.env.STATION_PORT ?? 5297), URL0 = `http://127.0.0.1:${PORT}/src/play/station/dev.html`;
let vite: ChildProcess | null = null;
test.beforeAll(async () => {
  if (process.env.STATION_PORT) return;
  const bin = join(dirname(createRequire(import.meta.url).resolve("vite/package.json")), "bin/vite.js");
  vite = spawn(process.execPath, [bin, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
  await expect.poll(() => fetch(URL0).then((r) => r.ok, () => false), { timeout: 30_000 }).toBe(true);
});
test.afterAll(() => { vite?.kill(); });

/** a room, one finger, and what the desk says */
async function enter(page: Page, query: string) {
  const errors: string[] = [], cdp = await page.context().newCDPSession(page);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${URL0}?nohelp&taught&dpr=.5&${query}`);
  await page.waitForFunction(() => (window as unknown as W).tea?.ready, null, { timeout: 60_000 });
  const flat = query.includes("flat");
  const ask = <T,>(f: string) => page.evaluate((x) => new Function("tea", `const d = tea.desk, s = d.shop(), m = d.make; return (${x})`)((window as unknown as W).tea), f) as Promise<T>;
  const until = (f: string, what: string, ms = 12_000) => expect.poll(() => ask(f), { timeout: ms, intervals: [40], message: what }).toBeTruthy();
  const where = async (act: string, i = 0) => {
    const f = () => page.evaluate(([a, n, fl]) => {
      if (!fl) return (window as unknown as W).tea.world.where(a, n) as { x: number; y: number } | null;
      const b = document.querySelector(`[data-act="${a}"][data-i="${n}"]`)?.getBoundingClientRect();
      return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
    }, [act, i, flat] as const);
    // the view moves after a question: a finger aims at what stands still
    let last: { x: number; y: number } | null = null;
    await expect.poll(async () => { const p = last; last = await f(); return !!p && !!last && Math.hypot(p.x - last.x, p.y - last.y) < 1.5; }, { message: `${act} ${i} can be touched`, intervals: [90] }).toBe(true);
    return last!;
  };
  let at = { x: 0, y: 0 };
  const finger = {
    down: async (act: string, i = 0) => {
      at = await where(act, i);
      const v = page.viewportSize()!;
      expect(at.x > 0 && at.x < v.width && at.y > 0 && at.y < v.height, `${act} ${i} is on the screen`).toBe(true);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    },
    to: async (act: string, i = 0, dy = 0) => {
      const b = await where(act, i), from = at;
      at = { x: b.x, y: b.y + dy };
      for (let k = 1; k <= 6; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((at.x - from.x) * k) / 6, y: from.y + ((at.y - from.y) * k) / 6 }] });
    },
    up: () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }),
    tap: async (act: string, i = 0) => { await finger.down(act, i); await page.waitForTimeout(40); await finger.up(); },
    /** carries it there; flat: the thing is only tapped */
    carry: async (act: string, i: number, to: string, j = 0, dy = 0) => { await finger.down(act, i); if (!flat) { await finger.to(to, j, dy); await page.waitForTimeout(120); } await finger.up(); },
  };
  const gate = page.getByTestId("gate");
  const answer = async (good: boolean) => {
    await expect(gate).toBeVisible();
    await page.waitForTimeout(400); // sooner than 350 ms is a double tap
    const k = "abcd".indexOf(await ask<string>("tea.room.right()"));
    await gate.locator("[data-pad]").nth(good ? k : (k + 1) % 4).tap();
  };
  const end = async () => {
    expect(errors).toEqual([]);
    if (flat) return;
    const x = await ask<{ calls: number; tris: number }>("tea.world.stats()");
    console.log(query, page.viewportSize()!.width, JSON.stringify(x));
    expect(x.calls).toBeLessThanOrEqual(60);
    expect(x.tris).toBeLessThanOrEqual(60_000);
  };
  /** the arm never grows, and one never sees where it ends */
  const arm = async () => { if (!flat) expect(await ask<number>("tea.world.sleeve()"), "the sleeve leaves the picture").toBeLessThanOrEqual(0.02); };
  return { ask, until, finger, gate, answer, end, arm, flat };
}

async function kho(page: Page, more: string) {
  const { ask, until, finger, gate, answer, end } = await enter(page, `st=kho${more}`);
  await finger.tap("pump"); // nothing plugged: it does not give way
  await expect(gate).toBeHidden();
  await finger.tap("tank", 5);
  await until("s.plug === 5", "the hose is in the pudding");
  const before = await ask<number>("s.tanks[5]");
  await finger.tap("pump");
  await answer(true);
  await until(`tea.room.shop().tanks[5] === ${before + 2}`, "two portions more");
  await expect(gate).toBeVisible(); // the next one comes by itself
  await answer(false);
  await until("d.jammed()", "jammed");
  await expect(gate).toBeHidden({ timeout: 3000 });
  expect(await ask("tea.room.shop().tanks[5]")).toBe(before + 2);
  await until("!d.jammed()", "free again");
  await finger.tap("pump");
  await answer(true);
  await until("tea.room.shop().tanks[5] === 8", "full");
  await expect(gate).toBeHidden({ timeout: 2000 });
  await end();
}
async function pha(page: Page, more: string) {
  const { ask, until, finger, gate, answer, end, arm, flat } = await enter(page, `st=pha${more}`);
  const o = await ask<Cup>("d.orders()[0]"), empty = (o.tea + 1) % 4;
  await page.evaluate((i) => (window as unknown as W).tea.room.set((s: { tanks: number[] }) => { s.tanks[i] = 0; }), empty);
  await finger.tap("tap", empty);
  expect(await ask("m.tea")).toBeNull();
  const make = async (d: Cup) => {
    await finger.down("tap", d.tea); await until("m.level > .3", "tea runs"); await arm(); await until("m.level >= 1", "up to the line"); await finger.up();
    await finger.carry("bowl", d.top, "cup"); await until(`m.top === ${d.top}`, "the topping is in it");
    const n = await ask<number>("m.id");
    await finger.down("bottle", d.cov); await until("m.covered > .2", "cream runs"); await arm(); await until(`m.id !== ${n}`, "covered, and the next cup"); await finger.up();
  };
  await make(o);
  await until("tea.room.shop().cups.filter((c) => c.at === 'tray').length === 1", "on the tray");
  await finger.tap("lever"); await answer(false);
  await until("d.jammed()", "the hatch is stuck");
  expect(await ask("d.cups('tray').length")).toBe(1);
  await until("!d.jammed() && !d.gate", "free again");
  await finger.tap("lever"); await answer(true);
  await until("d.cups('tray').length === 0 && tea.room.shop().cups.some((c) => c.at === 'belt')", "through the hatch");
  // begun and thrown away
  const was = await ask<number>(`s.tanks[${o.tea}]`);
  await finger.down("tap", o.tea); await until("m.level > .2", "tea runs"); await finger.up();
  if (flat) await finger.tap("cup"); else { await finger.down("cup"); await finger.to("lever", 0, -120); await finger.up(); }
  await until(`m.tea === null && tea.room.shop().tanks[${o.tea}] === ${was - 1}`, "in the bin");
  // nobody ordered this one
  const odd = await ask<Cup>(`(() => { for (let i = 0; i < 48; i++) { const r = { tea: i >> 2 & 3, top: i & 3, cov: i >> 4 }; if (d.stock(r.tea) > 0 && d.stock(4 + r.top) > 0 && d.stock(8 + r.cov) > 0 && ![...s.seats, ...s.queue].some((g) => g && g.made === null && g.tea === r.tea && g.top === r.top && g.cov === r.cov)) return r; } })()`);
  await make(odd);
  await until("tea.room.shop().bin !== null && d.cups('tray').length === 0", "thrown away");
  await expect(gate).toBeHidden();
  await end();
}
async function giao(page: Page, more: string) {
  const { ask, until, finger, gate, answer, end, arm, flat } = await enter(page, `st=giao${more}`);
  await page.evaluate(() => (window as unknown as W).tea.room.set((s: any) => { s.seats.forEach((g: any, i: number) => { g.made = 900 + i; s.cups.push({ id: 900 + i, tea: g.tea, top: g.top, cov: g.cov, at: "belt", slot: 0 }); }); })); // eslint-disable-line @typescript-eslint/no-explicit-any
  await finger.tap("button");
  await expect(gate).toBeHidden(); // the machine is empty
  if (!flat) { await finger.carry("cup", 901, "button"); expect(await ask("d.cups('belt').length")).toBe(3); } // let go beside the machine: back to the belt
  await finger.carry("cup", 901, "machine");
  await until("d.cups('mach').length === 1", "in the machine");
  await until("d.ready()", "the button lights up");
  await finger.tap("button"); await answer(false);
  await until("d.cups('mach').length === 0 && d.cups('belt').length === 3", "it comes out again");
  await until("!d.jammed() && !d.gate", "free again");
  await finger.tap("cup", 901); await until("d.ready()", "the button lights up");
  await finger.tap("button"); await answer(true);
  await until("d.cups('bag').length === 1", "packed");
  const give = async (k: number) => {
    if (flat) { await finger.tap("bag", 901); await finger.tap("seat", k); return; }
    await finger.down("bag", 901); await finger.to("seat", k); await page.waitForTimeout(200); await arm(); await finger.up();
  };
  await give(0);
  await until("tea.room.shop().no !== null", "not theirs");
  expect(await ask("d.cups('bag').length")).toBe(1);
  await give(1);
  await until("tea.room.shop().sold === 1", "sold");
  await expect(page.getByTestId("sold")).toHaveText("1");
  await end();
}
const STATIONS = { kho, pha, giao };
for (const [width, height] of [[360, 640], [390, 844]] as const) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
  for (const st of ["kho", "pha", "giao"] as const) test(st, ({ page }) => STATIONS[st](page, width === 390 && st === "giao" ? "&clear" : ""));
});
test("a coarser picture does not blink", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await enter(page, "st=kho");
  const lit = await page.evaluate(() => {
    const w = (window as unknown as W).tea.world, c: HTMLCanvasElement = w.re.domElement, g = Object.assign(document.createElement("canvas"), { width: 20, height: 20 }).getContext("2d")!;
    w.dpr = 0.4; w.size(); // as the loop does when it gets slow: what is on the canvas now is what the screen shows
    g.drawImage(c, 0, 0, 20, 20);
    const d = g.getImageData(0, 0, 20, 20).data;
    return d.filter((_, i) => i % 4 === 3 && d[i]! > 200).length;
  });
  expect(lit).toBeGreaterThan(300);
});
test.describe("flat", () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  for (const st of ["kho", "pha", "giao"] as const) test(st, ({ page }) => STATIONS[st](page, "&flat"));
  test("the picture is lost in the middle: the same cup goes on", async ({ page }) => {
    const { ask, until, finger } = await enter(page, "st=pha");
    await finger.down("tap", 0); await until("m.level >= 1", "poured"); await finger.up();
    await page.evaluate(() => document.querySelector("canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
    await expect(page.getByTestId("station")).toHaveAttribute("data-look", "flat");
    expect(await ask("m.tea")).toBe(0);
    await page.locator('[data-act="bowl"][data-i="1"]').tap();
    await until("m.top === 1", "the topping is in it");
  });
  test("closing: what is open is gone, nothing can be done any more", async ({ page }) => {
    const { until, finger, gate } = await enter(page, "st=kho&len=6000");
    await finger.tap("tank", 2); await until("s.plug === 2", "plugged");
    await finger.tap("pump"); await expect(gate).toBeVisible();
    await expect(gate).toBeHidden({ timeout: 9000 });
    await finger.tap("pump"); await expect(gate).toBeHidden();
  });
});
test("the drink: hold, it sinks, done", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`${URL0}?drink=2,1,2`);
  const b = page.getByTestId("drink"), left = async () => Number(await b.getAttribute("data-left"));
  await expect(b).toBeVisible();
  await page.mouse.move(180, 320); await page.mouse.down(); await expect.poll(left).toBeLessThan(0.6); await page.mouse.up();
  await page.waitForTimeout(60); const x = await left(); await page.waitForTimeout(300); expect(await left()).toBe(x); // stops with the finger
  await page.mouse.down(); await expect.poll(() => page.evaluate(() => document.title)).toBe("drunk"); await page.mouse.up();
});
