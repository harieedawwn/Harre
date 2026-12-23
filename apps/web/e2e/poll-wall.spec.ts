import { test, expect, type Browser, type Page } from "@playwright/test";
import vi from "../src/text/vi.json" with { type: "json" };
import { startTool } from "./m1.helpers";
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
async function newRoom(browser: Browser, tool: "poll" | "wall") {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const host = await ctx.newPage();
  watch(host, "host");
  await host.goto("/host");
  const code = await startTool(host, tool);
  return { host, code };
}

test("poll: 3 phones vote, host sees live bars and the final", async ({ browser }) => {
  const { host, code } = await newRoom(browser, "poll");
  const ps = await Promise.all(["Nguyễn Thị Phương Thảo", "Lê Văn Bình", "Trần Ánh"].map((n, i) => phone(browser, `p${i}`, code, n, vi["poll.phoneWait"])));
  await expect(host.getByText(vi["lobby.hostPlayerCount"].replace("{count}", "3"), { exact: true })).toBeVisible();

  await host.getByRole("button", { name: vi["poll.new"] }).click();
  const form = host.locator("form");
  await form.getByLabel(vi["poll.prompt"]).fill("Bạn chọn đáp án nào cho câu hỏi dài dòng về phương trình bậc hai?");
  await form.getByRole("button", { name: vi["poll.presetABCD"] }).click();
  await host.getByRole("button", { name: vi["poll.open"] }).click();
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
  const { host, code } = await newRoom(browser, "wall");
  const ps = await Promise.all(["An", "Bình", "Chi"].map((n, i) => phone(browser, `w${i}`, code, n, vi["wall.phoneWait"])));
  await host.getByRole("button", { name: vi["wall.new"] }).click();
  await host.locator("form").getByLabel(vi["wall.prompt"]).fill("Một từ về Hà Nội?");
  await host.getByRole("button", { name: vi["wall.open"] }).click();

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

test("wall with approval: a waiting post is only a number until the teacher opens the list and shows it", async ({ browser }) => {
  const { host, code } = await newRoom(browser, "wall");
  const p = await phone(browser, "wa", code, "An", vi["wall.phoneWait"]);
  await host.getByRole("button", { name: vi["wall.new"] }).click();
  await host.locator("form").getByLabel(vi["wall.prompt"]).fill("Một từ về Huế?");
  await host.locator("form").getByLabel(vi["wall.approve"]).check();
  await host.getByRole("button", { name: vi["wall.open"] }).click();
  await p.getByTestId("wall-input").fill("Sông Hương");
  await p.getByRole("button", { name: vi["wall.phoneSend"] }).click();
  await expect(host.getByText(vi["wall.pendingCount"].replace("{n}", "1"))).toBeVisible();
  await expect(host.getByText("Sông Hương")).toHaveCount(0);
  await host.getByRole("button", { name: vi["wall.review"].replace("{n}", "1") }).click();
  await host.getByTestId("wall-pending").getByRole("button", { name: vi["wall.approveBtn"], exact: true }).click();
  await expect(host.getByTestId("wall-card")).toHaveText(/Sông Hương/);
  await expect(host.getByTestId("wall-pending")).toHaveCount(0);
  expect(errors).toEqual([]);
});
