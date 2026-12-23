import { test, expect, type Browser, type Page } from "@playwright/test";
import vi from "../src/text/vi.json" with { type: "json" };
import { assertNoOverflowOrClip } from "../../../tools/qa-fixture";

const SHOTS = process.env.SHOTS ? "../../qa/pw" : "";
const shot = async (p: Page, n: string) => (SHOTS ? (await p.waitForTimeout(800), p.screenshot({ path: `${SHOTS}-${n}.png` })) : undefined);
const errors: string[] = [];
function watch(page: Page, who: string) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${who}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
}
async function phone(browser: Browser, who: string, code: string, name: string, waiting: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }); // own storage per phone
  const p = await ctx.newPage();
  watch(p, who);
  await p.goto("/");
  await p.getByLabel(vi["join.codeLabel"]).fill(code);
  await p.getByRole("button", { name: vi["join.codeSubmit"] }).click();
  await p.getByLabel(vi["join.nameLabel"]).fill(name);
  await p.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  await expect(p.getByText(waiting)).toBeVisible();
  return p;
}
async function newRoom(browser: Browser, label: string) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const host = await ctx.newPage();
  watch(host, "host");
  await host.goto("/host");
  await host.getByRole("button", { name: label }).click();
  const code = (await host.getByTestId("code").textContent())!.trim();
  return { host, code };
}

test("poll: 3 phones vote, host sees live bars and the final", async ({ browser }) => {
  const { host, code } = await newRoom(browser, vi["poll.hostCreate"]);
  const ps = await Promise.all(["Nguyễn Thị Phương Thảo", "Lê Văn Bình", "Trần Ánh"].map((n, i) => phone(browser, `p${i}`, code, n, vi["poll.phoneWait"])));
  await expect(host.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "3"))).toBeVisible();

  await host.getByRole("button", { name: vi["poll.open"] }).click();
  const form = host.locator("form");
  await form.getByLabel(vi["poll.prompt"]).fill("Bạn chọn đáp án nào cho câu hỏi dài dòng về phương trình bậc hai?");
  await form.getByRole("button", { name: vi["poll.presetABCD"] }).click();
  await form.getByRole("button", { name: vi["poll.open"] }).click();
  await expect(host.getByTestId("poll-row")).toHaveCount(4);

  await ps[0]!.getByRole("button", { name: "A", exact: true }).click();
  await ps[1]!.getByRole("button", { name: "A", exact: true }).click();
  await ps[2]!.getByRole("button", { name: "B", exact: true }).click();
  await expect(ps[0]!.getByText(vi["poll.phoneDone"])).toBeVisible();
  await expect(host.getByTestId("poll-count")).toHaveText(["2", "1", "0", "0"]);
  await assertNoOverflowOrClip(ps[0]!);
  await shot(host, "poll-live");
  await shot(ps[0]!, "poll-phone");

  await host.getByRole("button", { name: vi["poll.close"] }).click();
  await expect(host.getByTestId("poll-stage")).toHaveAttribute("data-phase", "closed");
  await expect(ps[0]!.getByText(vi["poll.phoneDone"])).toBeVisible();
  await shot(host, "poll-final");
  expect(errors).toEqual([]);
});

test("wall: 3 phones post, host hides one and switches cards to cloud", async ({ browser }) => {
  const { host, code } = await newRoom(browser, vi["wall.hostCreate"]);
  const ps = await Promise.all(["An", "Bình", "Chi"].map((n, i) => phone(browser, `w${i}`, code, n, vi["wall.phoneWait"])));
  await host.getByRole("button", { name: vi["wall.open"] }).click();
  await host.locator("form").getByLabel(vi["wall.prompt"]).fill("Một từ về Hà Nội?");
  await host.locator("form").getByRole("button", { name: vi["wall.open"] }).click();

  const words = ["Hà Nội", "hà nội!", "Phở"];
  for (const [i, p] of ps.entries()) {
    await p.getByTestId("wall-input").fill(words[i]!);
    await p.getByRole("button", { name: vi["wall.phoneSend"] }).click();
  }
  await expect(host.getByTestId("wall-card")).toHaveCount(3);
  await assertNoOverflowOrClip(ps[0]!);

  await shot(host, "wall-cards");
  await shot(ps[1]!, "wall-phone");
  await host.getByTestId("wall-card").nth(2).hover();
  await host.getByTestId("wall-card").nth(2).getByRole("button", { name: vi["wall.hide"] }).click();
  await expect(host.getByTestId("wall-card")).toHaveCount(2);

  await host.getByRole("button", { name: vi["wall.cloud"] }).click();
  await expect(host.getByTestId("cloud-word")).toHaveCount(1);
  await shot(host, "wall-cloud"); // "hà nội" counted twice, "phở" hidden
  expect(errors).toEqual([]);
});
