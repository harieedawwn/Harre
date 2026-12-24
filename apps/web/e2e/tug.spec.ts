/** Kéo co with two real phones on a slow line: question after question, the next one without waiting, then the winner. */
import { expect, test, type Page } from "@playwright/test";
import { createRoom, hostPage, vi, watch } from "./m1.helpers";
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
  await host.getByRole("button", { name: vi["podium.hostShowAwards"] }).click();
  await expect(host.getByText(vi["awards.mostRight"])).toBeVisible();
  expect(errors).toEqual([]);
});
