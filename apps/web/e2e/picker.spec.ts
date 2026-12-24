import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import vi from "../src/text/vi.json" with { type: "json" };
import { startTool } from "./m1.helpers";
import { assertNoOverflowOrClip } from "../../../tools/qa-fixture";

const SHOTS = process.env.SHOTS ? "../../qa" : "";
const errors: string[] = [];
function watch(page: Page, who: string) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${who}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
}
async function phone(ctx: BrowserContext, who: string, code: string, name: string): Promise<Page> {
  const p = await ctx.newPage();
  watch(p, who);
  await p.goto("/");
  await p.getByLabel(vi["join.codeLabel"]).fill(code);
  await p.getByRole("button", { name: vi["join.codeSubmit"] }).click();
  await p.getByLabel(vi["join.nameLabel"]).fill(name);
  await p.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  await expect(p.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
  return p;
}
/** headless players over a raw socket: join, then hide somewhere when hiding opens */
function bot(code: string, name: string, i: number): WebSocket {
  const ws = new WebSocket(`ws://127.0.0.1:8787/ws/${code}?role=play`);
  let hid = false;
  ws.onopen = () => ws.send(JSON.stringify({ t: "join", name }));
  ws.onmessage = (ev) => {
    const m = JSON.parse(String(ev.data));
    const v = m.view;
    if (v && v.phase === "hiding" && v.inRound && !hid) {
      hid = true;
      ws.send(JSON.stringify({ t: "hide", spot: i % 9 === 0 ? null : (i * 7) % v.spots }));
    }
  };
  return ws;
}

test("picker: 45 players hide on a phone picture, the seeker searches and catches one", async ({ browser }) => {
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const host = await hostCtx.newPage();
  watch(host, "host");
  await host.goto("/host?gl");
  const code = await startTool(host, "picker");

  const small = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const p1 = await phone(small, "p1-360", code, "Nguyễn Thị Phương Thảo");
  const mid = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  const p2 = await phone(mid, "p2", code, "Lê Văn Bình");
  const bots = Array.from({ length: 43 }, (_, i) => bot(code, `Học sinh lớp 7A số ${i + 1}`, i + 1));
  await expect(host.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "45"), { exact: true })).toBeVisible({ timeout: 15_000 });

  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  await expect(p1.locator("[data-spot]")).toHaveCount(12);
  await p1.locator('[data-spot="4"]').click();
  await expect(p1.getByTestId("status")).toHaveText(vi["picker.phoneHiddenAt"].replace("{n}", "5"));
  await p2.getByRole("button", { name: vi["picker.phoneSitOut"] }).click();
  await assertNoOverflowOrClip(p1);
  await expect(host.getByTestId("hidden")).toContainText("40/45", { timeout: 10_000 });
  if (SHOTS) {
    await p1.screenshot({ path: `${SHOTS}/picker-phone-hiding.png` });
    await host.screenshot({ path: `${SHOTS}/picker-0-hiding.png` });
  }
  await host.getByRole("button", { name: vi["picker.hostSeek"] }).click();
  await expect(p1.getByText(vi["picker.phoneLookUp"])).toBeVisible();
  const t0 = Date.now();
  if (SHOTS) for (let i = 1; i <= 6; i++) {
    await host.waitForTimeout(Math.max(0, t0 + i * 1900 - Date.now()));
    await host.screenshot({ path: `${SHOTS}/picker-${i}-seek.png` });
  }
  await expect(host.getByTestId("caught")).toBeVisible({ timeout: 20_000 });
  await host.waitForTimeout(900);
  if (SHOTS) await host.screenshot({ path: `${SHOTS}/picker-7-caught.png` });
  await expect(p2.getByText(vi["picker.phoneOut"])).toBeVisible();
  const caughtName = (await host.getByTestId("caught").locator("[data-name]").first().textContent())!;
  if (caughtName.startsWith("Nguyễn")) await expect(p1.getByTestId("result")).toBeVisible();
  else await expect(p1.getByText(vi["picker.phoneSafe"])).toBeVisible();
  if (SHOTS) await p1.screenshot({ path: `${SHOTS}/picker-phone-result.png` });
  await assertNoOverflowOrClip(host);

  // another round goes back to hiding with fresh choices
  await host.getByRole("button", { name: vi["picker.hostAgain"] }).click();
  await expect(p1.getByText(vi["picker.phoneChoose"])).toBeVisible();
  bots.forEach((b) => b.close());
  expect(errors).toEqual([]);
});

/** a class with one phone: typed names, the host pulls shadows out. Same steps in 3D and in the plain fallback. */
for (const flat of [false, true])
  test(`picker: typed names and a manual seeker${flat ? " without WebGL" : ""}`, async ({ browser }) => {
    errors.length = 0;
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const host = await ctx.newPage();
    watch(host, "host");
    const frames: string[] = [];
    host.on("websocket", (ws) => ws.on("framereceived", (f) => String(f.payload).startsWith("{") && frames.push(String(f.payload))));
    await host.goto(flat ? "/host?flat" : "/host?gl");
    await host.getByRole("button", { name: vi["picker.hostCreate"] }).click();
    const code = (await host.getByTestId("code").textContent())!.trim();
    await host.getByRole("combobox", { name: vi["picker.seeker"] }).selectOption("manual");
    await host.getByRole("button", { name: vi["picker.mapHome"] }).click();
    await host.getByRole("button", { name: vi["picker.names"] }).click();
    const typed = ["Trần Gia Hân", "Đặng Quốc Huy", "Bùi Khánh Linh", "Võ Thành Đạt"];
    await host.getByRole("textbox").fill(typed.join("\n"));
    await host.getByRole("button", { name: vi["picker.namesSave"] }).click();
    await expect(host.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "4"))).toBeVisible();
    const small = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    const p1 = await phone(small, "p1", code, "Lê Văn Bình");
    await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
    await p1.locator('[data-spot="2"]').click();
    await expect(host.getByTestId("hidden")).toContainText("5/5");
    await host.getByRole("button", { name: vi["picker.hostSeek"] }).click();
    await expect(host.getByText(vi["picker.manualPrompt"])).toBeVisible({ timeout: 20_000 });
    if (!flat) await expect(host.getByTestId("dark")).toHaveCSS("opacity", "0"); // the dark moment is over
    const mark = frames.length;
    if (flat) await host.getByRole("button", { name: vi["picker.shadow"].replace("{n}", "3") }).click();
    else {
      // the shadows walk out first: wait until the third one stands still
      await host.waitForFunction(() => {
        const w = window as any;
        const q = w.__picker.shadows[2]?.root;
        if (!q?.visible) return false;
        const { x, z } = q.position;
        const still = w.__last && Math.hypot(w.__last.x - x, w.__last.z - z) < 0.001;
        w.__last = { x, z };
        return still;
      }, null, { polling: 700, timeout: 30_000 });
      const at = await host.evaluate(() => {
        const w = (window as any).__picker;
        const p = w.shadows[2].root.position.clone();
        p.y += 0.55;
        p.project(w.stage.camera);
        const r = document.querySelector("canvas")!.getBoundingClientRect();
        return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (0.5 - p.y * 0.5) * r.height };
      });
      await host.mouse.click(at.x, at.y);
    }
    await expect(host.getByTestId("caught").locator("[data-name]").first()).toBeVisible({ timeout: 30_000 });
    const name = (await host.getByTestId("caught").locator("[data-name]").first().textContent())!;
    expect([...typed, "Lê Văn Bình"]).toContain(name);
    // what the projector heard names nobody but the one pulled out
    for (const f of frames.slice(mark)) {
      const v = JSON.parse(f).view;
      if (v?.caught) expect(v.caught.map((c: { name: string }) => c.name)).toEqual([name]);
      if (v?.manual) expect(Object.keys(v.manual).sort()).toEqual(["count", "cur", "from", "gone"]);
    }
    await assertNoOverflowOrClip(host);
    expect(errors).toEqual([]);
  });
