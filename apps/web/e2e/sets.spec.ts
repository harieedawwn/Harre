/** The library of whole quizzes: search without marks, play, delete with undo. */
import { expect, test } from "@playwright/test";
import { noHScroll, vi } from "./m1.helpers";
import { BASE } from "./m1.helpers";

test("library of quizzes", async ({ page }) => {
  const made = [];
  for (const [title, color] of [["Địa lý Việt Nam và Đồng Tháp", "emerald"], ["Lịch sử 12", "brick"], ["Kỷ luật bản thân và thói quen tự học", "plum"]] as const) {
    const quiz = { harre: 1, title, theme: { color, ground: "hill" }, questions: [{ type: "choice", prompt: "?", choices: ["a", "b"], answer: "a" }] };
    const r = await (await fetch(`${BASE}/api/quiz`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(quiz) })).json() as { id: string; editKey: string };
    made.push({ ...r, title, n: 1, theme: quiz.theme });
  }
  await page.addInitScript((x) => { if (!localStorage.getItem("harre.quizzes")) localStorage.setItem("harre.quizzes", x); }, JSON.stringify(made));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/host");
  await page.getByRole("link", { name: vi["sets.title"], exact: true }).click();
  const cards = page.getByTestId("sets").locator("li");
  await expect(cards).toHaveCount(4);
  await page.waitForTimeout(600);
  await page.screenshot({ path: "/tmp/sets.png" });
  await page.getByLabel(vi["sets.search"]).fill("dia ly");
  await expect(cards).toHaveCount(1);
  await page.getByRole("button", { name: `${vi["sets.more"]} Địa lý Việt Nam và Đồng Tháp` }).click();
  await page.getByRole("menuitem", { name: vi["sets.delete"] }).click();
  await expect(page.getByText(vi["sets.none"])).toBeVisible();
  await page.getByRole("button", { name: vi["sets.undo"] }).click();
  await expect(cards).toHaveCount(1);
  for (const width of [360, 768]) { await page.setViewportSize({ width, height: 740 }); expect((await noHScroll(page)).ok).toBe(true); }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: `${vi["home.play"]} Địa lý Việt Nam và Đồng Tháp` }).click();
  await expect(page.getByRole("heading", { name: vi["home.chooseMode"] })).toBeVisible();
  await page.getByRole("button", { name: vi["host.create"] }).click();
  await expect(page.getByRole("button", { name: vi["lobby.hostStart"] })).toBeVisible();
});

test("three dots on home: delete, undo", async ({ page }) => {
  const list = ["Một", "Hai", "Ba"].map((title, i) => ({ id: `quiz000${i}`, editKey: "x", title, n: 20, theme: {} }));
  await page.addInitScript((x) => localStorage.setItem("harre.quizzes", x), JSON.stringify(list));
  await page.goto("/host");
  const ids = () => page.evaluate(() => (JSON.parse(localStorage.getItem("harre.quizzes")!) as { id: string }[]).map((x) => x.id));
  const dots = page.getByRole("button", { name: `${vi["sets.more"]} Hai` }), menu = page.getByRole("menu");
  await dots.press("Enter");
  await expect(page.getByRole("menuitem", { name: vi["home.play"] })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await dots.click();
  await page.mouse.click(5, 5);
  await expect(menu).toBeHidden();
  await dots.click();
  await page.getByRole("menuitem", { name: vi["sets.delete"] }).click();
  expect(await ids()).toEqual(["quiz0000", "quiz0002"]);
  await page.getByRole("button", { name: vi["sets.undo"] }).click();
  expect(await ids()).toEqual(["quiz0000", "quiz0001", "quiz0002"]);
});
