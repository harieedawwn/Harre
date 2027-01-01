import { gzipSync } from "node:zlib";
import { test, expect, type Browser } from "@playwright/test";
import { BASE, createRoom, hostPage, joinViaForm, vi, watch } from "./m1.helpers";

test("wardrobe: dress on the phone, the projector follows, the next room starts dressed", async ({ browser }) => {
  const errors: string[] = [];
  const room = await createRoom();
  const host = await hostPage(browser, room, { motion: "low" });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  watch(p, "phone", errors);
  const scripts: string[] = [];
  let sprites = 0;
  p.on("response", async (r) => {
    if (r.request().resourceType() === "script") scripts.push(r.url());
    if (r.url().includes("/3d/sprite/")) sprites += Number(r.headers()["content-length"] ?? 0) || (await r.body().catch(() => Buffer.alloc(0))).length;
  });
  await joinViaForm(p, room.code, "Lan");
  const me = p.getByTestId("wardrobe").locator("canvas"), wear = () => p.getByRole("button", { name: vi["hall.wear"] }).click();
  await wear();
  await expect(me).toHaveAttribute("data-ready", /^[0-9a-z]{8}$/);
  await p.waitForLoadState("networkidle");
  expect(sprites, "pictures of the first look and the first tab").toBeLessThan(150 * 1024);
  expect(scripts.join(), "no 3D engine on the phone").not.toMatch(/three|avatars|stage/i);

  await p.getByRole("tab", { name: vi["avatar.hat"] }).click();
  await p.getByRole("button", { name: `${vi["avatar.hat"]} 2`, exact: true }).click(); // the cone hat
  await p.getByRole("tab", { name: vi["avatar.body"] }).click();
  await p.getByRole("button", { name: `${vi["avatar.skin"]} 4`, exact: true }).click();
  await expect(me).toHaveAttribute("data-ready", /^.3...1..$/);
  const code = (await me.getAttribute("data-ready"))!;
  await expect(host.locator(`[data-avatar="${code}"]`).first()).toBeAttached();
  await p.reload();
  await wear();
  await expect(me).toHaveAttribute("data-ready", code);
  await p.getByRole("button", { name: vi["avatar.random"] }).click();
  await expect(me).not.toHaveAttribute("data-ready", code);
  const last = (await me.getAttribute("data-avatar"))!;

  const next = await createRoom();
  await joinViaForm(p, next.code, "Lan");
  await wear();
  await expect(me).toHaveAttribute("data-ready", last);
  expect(errors).toEqual([]);
});

/** `?gl` lets the software renderer of the test browser through; the rest is what a phone does */
async function dress(browser: Browser, o: { init?: () => void; slow?: number } = {}) {
  const room = await createRoom(), ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true }), p = await ctx.newPage();
  const got = { bytes: 0, engine: false };
  p.on("response", async (r) => {
    if (!/\/3d\/(wear|avatar)\/|dressing|avatars|preload/.test(r.url())) return;
    if (/dressing|avatars/.test(r.url())) got.engine = true;
    got.bytes += gzipSync(await r.body().catch(() => Buffer.alloc(0))).length;
  });
  await p.addInitScript(() => { const w = window as unknown as { long: { at: number; ms: number }[] }; w.long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) w.long.push({ at: e.startTime, ms: e.duration }); }).observe({ type: "longtask", buffered: true }); });
  if (o.init) await p.addInitScript(o.init);
  if (o.slow) await (await ctx.newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: o.slow });
  await p.goto(`/?gl#${room.code}`);
  await p.getByLabel(vi["join.nameLabel"]).fill("Lan");
  await p.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  await p.getByRole("button", { name: vi["hall.wear"] }).click();
  await expect(p.getByTestId("wardrobe")).toBeVisible();
  return { room, ctx, p, got, turn: p.locator("[data-code]") };
}

test("wardrobe in 3D: a finger turns the figure, it comes back by itself, clothes change on it, the game takes it away", async ({ browser }) => {
  const { room, ctx, p, got, turn } = await dress(browser);
  await expect(turn).toHaveAttribute("data-on", "true", { timeout: 30_000 });
  const yaw = async () => Number(await turn.getAttribute("data-yaw")), b = (await turn.boundingBox())!, y = b.y + b.height / 2;
  await expect(turn).toHaveAttribute("data-yaw", /\d/);
  const from = await yaw();
  await p.mouse.move(b.x + 60, y);
  await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(b.x + 60 + i * 22, y);
  await expect.poll(yaw).toBeGreaterThan(from + 1);
  await p.mouse.up();
  // back to three quarters, whichever way round is shorter
  await expect.poll(async () => { const a = await yaw(); return Math.abs(a - 0.38 - Math.round((a - 0.38) / (2 * Math.PI)) * 2 * Math.PI); }, { timeout: 25_000 }).toBeLessThan(0.06);
  await p.getByRole("tab", { name: vi["avatar.hat"] }).click();
  await p.getByRole("button", { name: `${vi["avatar.hat"]} 9`, exact: true }).click();
  await expect(turn).toHaveAttribute("data-code", /^.....8..$/);
  await expect(turn).toHaveAttribute("data-on", "true");
  expect(got.bytes, "3D on the phone, all of it").toBeLessThan(900 * 1024);
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`);
  ws.onopen = () => ws.send('{"t":"start"}');
  await expect(p.locator("canvas")).toHaveCount(0, { timeout: 15_000 });
  ws.close();
  await ctx.close();
});

for (const [name, init] of [
  ["no WebGL", () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...a: unknown[]) { return /webgl/.test(k) ? null : (g as (...x: unknown[]) => unknown).call(this, k, ...a); } as never; }],
  ["data saver", () => Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true })],
  ["a machine that failed before", () => localStorage.setItem("harre.turn", "no")],
] as const)
  test(`wardrobe, ${name}: the picture stays and no engine is fetched`, async ({ browser }) => {
    const { ctx, p, got, turn } = await dress(browser, { init });
    await expect(turn.locator("canvas")).toHaveAttribute("data-ready", /^[0-9a-z]{8}$/);
    await p.waitForTimeout(5500); // the engine would have come after 1.2 to 5.2 s
    expect(got.engine).toBe(false);
    await expect(turn.locator("canvas")).toBeVisible();
    await ctx.close();
  });

test("wardrobe on a phone 6× slower: nothing blocks for 200 ms", async ({ browser }) => {
  const { ctx, p, turn } = await dress(browser, { slow: 6 });
  const paint = await p.evaluate(() => performance.now());
  await expect(turn).toHaveAttribute("data-on", "true", { timeout: 60_000 });
  await p.waitForTimeout(1500);
  await p.getByRole("tab", { name: vi["avatar.hair"] }).click();
  await p.getByRole("button", { name: `${vi["avatar.hair"]} 14`, exact: true }).click();
  await p.waitForTimeout(1500);
  const long = (await p.evaluate(() => (window as unknown as { long: { at: number; ms: number }[] }).long)).filter((x) => x.at > paint).map((x) => Math.round(x.ms)).sort((a, b) => b - a);
  console.log("long tasks in the wardrobe, 6×:", long.slice(0, 6).join(" "), "ms");
  expect(long[0] ?? 0).toBeLessThanOrEqual(200);
  await ctx.close();
});
