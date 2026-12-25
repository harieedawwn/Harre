/** What lies below the end of the page: a slow pull returns, a brisk one opens it, scrolling to the end never does, and upward nothing holds. */
import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 40_000 });
const box = (page: Page) => page.getByTestId("hare");
const top = (page: Page) => page.evaluate(() => Math.round(document.querySelector("main")!.scrollTop));
const shifted = (page: Page) => page.evaluate(() => [...document.querySelector("main")!.children].some((c) => (c as HTMLElement).style.translate));
const wheel = async (page: Page, n: number, gap: number, dy = 100) => { for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dy); await page.waitForTimeout(gap); } };
/** to the end of the page and at rest, with hare.ts there */
const atEnd = async (page: Page) => {
  await page.evaluate(() => { const m = document.querySelector("main")!; m.scrollTop = m.scrollHeight; });
  await page.mouse.wheel(0, 1);
  await page.waitForFunction(() => performance.getEntriesByType("resource").some((r) => /\/hare-[^/]*\.js/.test(r.name)));
  await page.waitForTimeout(400);
};
const swipe = async (page: Page, from: number, to: number, ms: number) => {
  const c = await page.context().newCDPSession(page), n = Math.max(4, Math.round(ms / 16)), x = 180;
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: from }] });
  for (let i = 1; i <= n; i++) { await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: from + ((to - from) * i) / n }] }); await page.waitForTimeout(ms / n); }
  await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
const seen = async (page: Page) => {
  await expect(box(page)).toBeInViewport({ ratio: 0.95 });
  await expect(box(page)).toContainText("Lepus saxatilis");
  await expect.poll(() => shifted(page)).toBe(false);
};

for (const [name, height] of [["long", 620], ["shorter than the window", 1800]] as const)
  test(`home, ${name}: wheel`, async ({ browser }) => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height } })).newPage(), pics: string[] = [];
    page.on("request", (r) => { if (/hare/.test(r.url())) pics.push(r.url()); });
    await page.goto("/host");
    await page.getByTestId("home-code").waitFor();
    expect(pics).toEqual([]);
    await page.mouse.move(600, 300);
    if (height < 1000) {
      // a fast turn from the top runs into the end and stops there
      await wheel(page, 25, 30);
      await page.waitForTimeout(500);
      await expect(box(page)).toHaveCount(0);
    }
    await atEnd(page);
    const end = await top(page);
    await wheel(page, 4, 650); // slowly: gives way, comes back
    await expect(box(page)).toHaveCount(0);
    await page.mouse.wheel(0, 100);
    await expect.poll(() => shifted(page)).toBe(true);
    await expect.poll(() => shifted(page), { timeout: 5000 }).toBe(false);
    expect(await top(page)).toBe(end);
    expect(pics.filter((u) => u.endsWith(".webp"))).toEqual([]);
    await wheel(page, 3, 120);
    await seen(page);
    await page.waitForTimeout(800);
    await wheel(page, 12, 40, -100);
    await expect(box(page)).toHaveCount(0);
    await expect.poll(() => top(page)).toBeLessThanOrEqual(end);
    // and again
    await atEndAgain(page);
    await wheel(page, 3, 120);
    await seen(page);
  });
const atEndAgain = async (page: Page) => { await page.evaluate(() => { const m = document.querySelector("main")!; m.scrollTop = m.scrollHeight; }); await page.waitForTimeout(500); };

test("home: End, then Page Down", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 620 } })).newPage();
  await page.goto("/host");
  await page.getByTestId("home-code").waitFor();
  await page.mouse.move(600, 300);
  await atEnd(page);
  await page.keyboard.press("End");
  await page.keyboard.press("PageDown");
  await page.waitForTimeout(1500);
  await expect(box(page)).toHaveCount(0); // once is what everybody does
  for (let i = 0; i < 3; i++) { await page.keyboard.press("PageDown"); await page.waitForTimeout(100); }
  await seen(page);
});

test("phone: a slow pull returns, a brisk swipe opens, back up it is gone", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })).newPage();
  await page.goto("/");
  await page.locator("#code").waitFor();
  await swipe(page, 400, 390, 60); // the first touch fetches it
  await page.waitForTimeout(500);
  await swipe(page, 560, 240, 1400);
  await page.waitForTimeout(300);
  await expect(box(page)).toHaveCount(0);
  await expect.poll(() => shifted(page), { timeout: 5000 }).toBe(false);
  await swipe(page, 540, 260, 130);
  await seen(page);
  await page.waitForTimeout(800);
  for (let i = 0; i < 4; i++) await swipe(page, 200, 560, 150);
  await expect(box(page)).toHaveCount(0);
  await expect.poll(() => top(page)).toBe(0);
  await expect(page.locator("#code")).toBeInViewport();
});
