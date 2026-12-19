import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import vi from "../src/text/vi.json" with { type: "json" };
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

test("picker: 42 players hide, the seeker searches and catches one", async ({ browser }) => {
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const host = await hostCtx.newPage();
  watch(host, "host");
  await host.goto("/host");
  await host.getByRole("button", { name: vi["picker.hostCreate"] }).click();
  const code = (await host.getByTestId("code").textContent())!.trim();

  const small = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const p1 = await phone(small, "p1-360", code, "Nguyễn Thị Phương Thảo");
  const mid = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  const p2 = await phone(mid, "p2", code, "Lê Văn Bình");
  const bots = Array.from({ length: 40 }, (_, i) => bot(code, `Học sinh lớp 7A số ${i + 1}`, i + 1));
  await expect(host.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "42"))).toBeVisible({ timeout: 15_000 });

  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  await expect(p1.locator("[data-spot]")).toHaveCount(12);
  await p1.locator('[data-spot="4"]').click();
  await expect(p1.getByTestId("status")).toHaveText(vi["picker.phoneHiddenAt"].replace("{n}", "5"));
  await p2.getByRole("button", { name: vi["picker.phoneSitOut"] }).click();
  await assertNoOverflowOrClip(p1);
  await expect(host.getByTestId("hidden")).toContainText("37/42", { timeout: 10_000 });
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
