import { test, expect, type Browser, type Page } from "@playwright/test";
import { Bot, hostPage, joinViaForm, startTool, vi, watch, createRoom } from "./m1.helpers";

const phone = async (browser: Browser) => (await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true })).newPage();
const button = (p: Page, key: keyof typeof vi) => p.getByRole("button", { name: vi[key], exact: true });
type Where = { x: number; z: number; walking: boolean; h: number };
/** where a figure of the 3D hall is */
const where = (host: Page, name: string) => host.evaluate((n) => {
  const sc = (window as unknown as { live?: { kind: string; scene: { ones: Map<string, { av: { name: string } }>; plan: { flock: { all: Map<string, Where> } } } } }).live?.scene;
  const id = [...(sc?.ones ?? [])].find(([, o]) => o.av.name === n)?.[0];
  const w = id ? sc!.plan.flock.all.get(id) : null;
  return w ? { x: w.x, z: w.z, walking: w.walking } : null;
}, name);

test("hall in 3D: a tap walks the figure, sit, raise a hand, speak, back, reload, on to a quiz", async ({ browser }) => {
  const errors: string[] = [];
  const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  watch(host, "host", errors);
  await host.goto("/host?gl");
  const code = await startTool(host, "hall");
  const p = await phone(browser);
  watch(p, "phone", errors);
  await p.goto(`/#${code}`);
  await p.getByLabel(vi["join.nameLabel"]).fill("Lan");
  await p.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  const map = p.getByTestId("hall-map");
  await expect(map).toBeVisible();
  const bots = await Promise.all(["Nam", "Minh"].map(async (n) => { const b = new Bot(code, n, "silent", 0); await b.connect(); return b; }));
  await expect.poll(() => where(host, "Lan"), { timeout: 60_000 }).not.toBeNull();

  // left front, then right front: the figure goes there
  const box = (await map.boundingBox())!;
  await map.tap({ position: { x: box.width * 0.4, y: box.height * 0.9 } });
  await expect.poll(async () => { const w = await where(host, "Lan"); return !!w && !w.walking && w.x < -0.6 && w.z > 2; }, { timeout: 30_000 }).toBe(true);
  await map.tap({ position: { x: box.width * 0.66, y: box.height * 0.62 } });
  await expect.poll(async () => { const w = await where(host, "Lan"); return !!w && !w.walking && w.x > 1.4 && w.x < 2.9; }, { timeout: 30_000 }).toBe(true);
  await p.locator("[data-emote=twist]").tap();
  await expect.poll(() => host.evaluate(() => [...(window as unknown as { live: { scene: { ones: Map<string, { dance: string | null }> } } }).live.scene.ones.values()].map((o) => o.dance).join())).toContain("twist");

  await host.reload();
  await expect.poll(async () => { const w = await where(host, "Lan"); return !!w && w.x > 1.4 && w.x < 2.9; }, { timeout: 60_000 }).toBe(true);

  // the teacher looks closer and back
  const dist = () => host.evaluate(() => (window as unknown as { live: { stage: { director: { now: { d: number } } } } }).live.stage.director.now.d);
  const far = await dist(), floor = (await host.locator("[data-crowd]").boundingBox())!;
  await host.mouse.move(floor.x + floor.width / 2, floor.y + floor.height / 2);
  for (let i = 0; i < 4; i++) await host.mouse.wheel(0, -120);
  await expect.poll(dist, { timeout: 15_000 }).toBeLessThan(far * 0.5);
  await host.getByRole("button", { name: vi["hall.whole"] }).click();
  await expect.poll(dist, { timeout: 15_000 }).toBeGreaterThan(far * 0.85);

  await host.getByTestId("hall-sit").click();
  await expect(p.getByText(vi["hall.listen"])).toBeVisible();
  await button(p, "hall.raise").tap();
  await expect(button(p, "hall.lower")).toBeVisible();
  await host.getByRole("button", { name: vi["hall.call"].replace("{name}", "Lan") }).click();
  await expect(p.getByText(vi["hall.mic"])).toBeVisible();
  await expect(host.getByTestId("speaker")).toHaveText("Lan");
  await expect.poll(async () => (await where(host, "Lan"))!.x, { timeout: 20_000 }).toBeGreaterThan(3.5);
  await host.getByRole("button", { name: vi["hall.backOne"].replace("{name}", "Lan") }).click();
  await expect(p.getByText(vi["hall.listen"])).toBeVisible();
  await expect(host.getByTestId("speaker")).toHaveCount(0);

  // on to a quiz with the same people
  await button(host, "hall.next").click();
  await host.getByRole("button", { name: `${vi["home.play"]} ${vi["home.sample"]}` }).click();
  await host.getByRole("button", { name: vi["mode.classic.name"] }).click();
  await expect(p.getByText(vi["hall.listen"])).toBeVisible(); // still seated
  await button(host, "lobby.hostStart").click();
  await expect(p.getByText(vi["hall.listen"])).toBeHidden();
  await expect.poll(() => bots.every((b) => b.view?.phase !== "lobby")).toBe(true);
  bots.forEach((b) => b.ws.close());
  expect(errors).toEqual([]);
});

test("hall without 3D: portraits glide, sit down, come to the microphone by a click on them", async ({ browser }) => {
  const errors: string[] = [], room = await createRoom();
  const host = await hostPage(browser, room);
  watch(host, "host", errors);
  const p = await phone(browser);
  await joinViaForm(p, room.code, "Lan");
  const me = host.locator("[data-person]").first();
  await expect(me).toBeVisible();
  const at = async () => { const b = (await me.boundingBox())!, f = (await host.getByTestId("flat-hall").boundingBox())!; return { u: (b.x + b.width / 2 - f.x) / f.width, v: (b.y + b.height * 0.88 - f.y) / f.height }; };
  const map = p.getByTestId("hall-map"), box = (await map.boundingBox())!;
  await map.tap({ position: { x: box.width * 0.75, y: box.height * 0.8 } });
  await expect.poll(async () => { const w = await at(); return Math.abs(w.u - 0.75) < 0.05 && Math.abs(w.v - 0.8) < 0.09; }).toBe(true);
  const wide = async () => (await host.getByTestId("flat-hall").boundingBox())!.width, w0 = await wide();
  await host.getByRole("button", { name: vi["hall.closer"] }).click();
  await expect.poll(wide).toBeGreaterThan(w0 * 1.4);
  await host.getByRole("button", { name: vi["hall.whole"] }).click();
  await expect.poll(wide).toBeLessThan(w0 * 1.01);
  await host.getByTestId("hall-sit").click();
  await expect(p.getByText(vi["hall.listen"])).toBeVisible();
  await expect.poll(async () => (await at()).v).toBeLessThan(0.5);
  await me.click();
  await expect(p.getByText(vi["hall.mic"])).toBeVisible();
  await expect(host.getByTestId("speaker")).toHaveText("Lan");
  await host.getByTestId("hall-sit").click();
  await expect(map).toBeVisible();
  expect(errors).toEqual([]);
});
