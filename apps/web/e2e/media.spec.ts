import { table } from "./m1.helpers";
import { test, expect, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import vi from "../src/text/vi.json" with { type: "json" };

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const quiz = {
  harre: 1,
  title: "Ảnh minh hoạ: Trần Quốc Toản",
  defaults: { timeSec: 5 },
  questions: [
    { type: "choice", prompt: "Câu có ảnh $x^2$", image: "images/q1.png", choices: [{ text: "A", correct: true }, { text: "B", image: "images/q2.png" }] },
    { type: "info", prompt: "Hết", image: "images/q2.png" },
  ],
};

async function phone(page: Page, code: string, name: string) {
  await page.goto("/");
  await page.getByLabel(vi["join.codeLabel"]).fill(code);
  await page.getByRole("button", { name: vi["join.codeSubmit"] }).click();
  await page.getByLabel(vi["join.nameLabel"]).fill(name);
  await page.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  await expect(page.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
}

test("zip with images imports, saves, plays; phones make no media request, host at most 1", async ({ browser }) => {
  const errors: string[] = [];
  const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  host.on("pageerror", (e) => errors.push(e.message));
  await host.goto("/host?edit");
  const zip = zipSync({ "quiz.json": strToU8(JSON.stringify(quiz)), "images/q1.png": new Uint8Array(PNG), "images/q2.png": new Uint8Array(PNG) });
  await host.getByTestId("file").setInputFiles({ name: "bo.zip", mimeType: "application/zip", buffer: Buffer.from(zip) });
  await expect(host.getByLabel(vi["editor.quizTitle"])).toHaveValue(quiz.title);
  await expect(host.getByTestId("qitem")).toHaveCount(2);
  await host.getByRole("button", { name: vi["editor.play"] }).click();
  await host.waitForURL("**/host");
  const code = (await host.getByTestId("code").textContent())!.trim();

  const hostMedia: string[] = [];
  host.on("request", (r) => r.url().includes("/m/") && hostMedia.push(r.url()));
  const phones: Page[] = [];
  const media: string[][] = [];
  for (const n of ["An", "Bình"]) {
    const p = await (await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })).newPage();
    const list: string[] = [];
    p.on("request", (r) => r.url().includes("/m/") && list.push(r.url()));
    await phone(p, code, n);
    phones.push(p);
    media.push(list);
  }
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline && !(await table(host).isVisible())) {
    for (const p of phones) await p.locator("[data-pad]:enabled").first().click({ timeout: 300 }).catch(() => {});
    const next = host.getByRole("button", { name: vi["q.hostNext"] });
    if (await next.isVisible()) await next.click().catch(() => {});
    await host.waitForTimeout(150);
  }
  await expect(host.locator('img[src^="blob:"]')).toHaveCount(0); // quiz pictures are gone (the models of the board are plain files): object URLs released after leaving the question
  for (const list of media) expect(list).toHaveLength(0); // P04: phones show letter pads only, so they never load the media pack
  expect(hostMedia.length).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test("a broken zip lists errors with paths and copies the report", async ({ browser }) => {
  const ctx = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  await page.goto("/host?edit");
  const bad = { ...quiz, questions: [{ type: "info", prompt: "p", image: "images/none.png" }] };
  await page.getByTestId("file").setInputFiles({ name: "x.zip", mimeType: "application/zip", buffer: Buffer.from(zipSync({ "quiz.json": strToU8(JSON.stringify(bad)) })) });
  await expect(page.getByTestId("issues")).toContainText("questions[0].image");
  await page.getByRole("button", { name: vi["editor.copyReport"] }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("questions[0].image");
});
