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

async function act(p: Page) {
  const input = p.getByPlaceholder(vi["q.typePlaceholder"]);
  if ((await input.count()) > 0 && (await input.isEnabled())) {
    await input.fill("Hà Nội");
    await p.getByRole("button", { name: vi["q.typeSubmit"] }).click();
    return;
  }
  const pad = p.locator("[data-pad]:enabled").first();
  if ((await pad.count()) === 0) return;
  await pad.click({ timeout: 5000 }).catch(() => {});
  const confirm = p.getByRole("button", { name: vi["q.multiSubmit"] });
  if ((await confirm.count()) > 0 && (await confirm.isEnabled())) await confirm.click().catch(() => {});
}

test("host + 3 phones play the sample to the podium; one phone reloads and resumes", async ({ browser }) => {
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const host = await hostCtx.newPage();
  watch(host, "host");
  await host.goto("/host");
  await host.getByRole("button", { name: vi["home.play"], exact: true }).first().click();
  const code = (await host.getByTestId("code").textContent())!.trim();
  expect(code).toMatch(/^\d{6}$/);

  const small = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const mid = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  const p1 = await phone(small, "p1-360", code, "Nguyễn Thị Thuỳ Dương");
  const cdp = await small.newCDPSession(p1);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const p2 = await phone(mid, "p2", code, "Lê Văn B");
  const mid2 = await browser.newContext({ viewport: { width: 412, height: 700 }, hasTouch: true, isMobile: true });
  const p3 = await phone(mid2, "p3", code, "Trần C");
  await expect(host.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "3"))).toBeVisible();
  await assertNoOverflowOrClip(host);
  await assertNoOverflowOrClip(p1);
  if (SHOTS) await host.screenshot({ path: `${SHOTS}/host-lobby.png` });

  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  const phones = [p1, p2, p3];
  let reloaded = false;
  let shot = false;
  let lockedShot = false;
  const deadline = Date.now() + 130_000;
  const podium = host.getByText(vi["podium.title"]);
  while (Date.now() < deadline) {
    if (await podium.isVisible()) break;
    if (!shot && SHOTS && (await p1.locator("[data-pad]:enabled").count()) > 0) {
      shot = true;
      await host.screenshot({ path: `${SHOTS}/host-question.png` });
      await p1.screenshot({ path: `${SHOTS}/phone-pads.png` });
    }
    for (const p of phones) await act(p);
    if (SHOTS && shot && !lockedShot) for (const p of phones) if (await p.getByText(vi["q.phoneLocked"]).isVisible()) { lockedShot = true; await p.screenshot({ path: `${SHOTS}/phone-locked.png` }); break; }
    const next = host.getByRole("button", { name: vi["q.hostNext"] });
    if (await next.isVisible()) {
      await next.click().catch(() => {});
      if (!reloaded) {
        reloaded = true;
        await p2.reload();
        await expect(p2.getByLabel(vi["join.nameLabel"])).toHaveCount(0);
        await expect(p2.getByText("Lê Văn B")).toBeVisible();
      }
    }
    await host.waitForTimeout(150);
  }
  await expect(podium).toBeVisible();
  expect(reloaded).toBe(true);
  await host.getByRole("button", { name: vi["podium.hostShowAwards"] }).click();
  await expect(host.getByText(vi["awards.fastest"])).toBeVisible();
  expect(errors).toEqual([]);
});
