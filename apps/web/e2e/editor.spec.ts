/** Editor: draft survives a reload, undo brings a deleted question back, dropped files import, the preview is the projector tile. */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { vi, watch } from "./m1.helpers";

test("draft, undo, drop import, live preview, AI guide", { tag: "@smoke" }, async ({ browser }) => {
  const errors: string[] = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  watch(page, "editor", errors);
  await page.goto("/host?edit");
  const form = page.getByTestId("question"), items = page.getByTestId("qitem");
  await page.getByLabel(vi["editor.quizTitle"]).fill("Bản nháp");
  await form.getByLabel(vi["editor.prompt"]).fill("Câu đầu tiên");
  await form.getByRole("textbox", { name: vi["editor.choice"].replace("{n}", "2") }).fill("Đáp án hai");
  await expect(page.locator("[data-prompt]")).toContainText("Câu đầu tiên");
  await expect(page.locator("[data-tile]").nth(1)).toContainText("Đáp án hai");
  await form.getByTestId("q-keep").selectOption("final");
  await page.getByRole("button", { name: vi["editor.addQuestion"] }).click();
  await form.getByLabel(vi["editor.prompt"]).fill("Câu thứ hai");
  await expect(page.getByTestId("status")).toHaveText(vi["editor.draftSaved"]);
  await page.waitForTimeout(700); // the last pause in typing is written
  await page.reload();
  await expect(items).toHaveCount(2);
  await expect(items.nth(1)).toContainText("Câu thứ hai");
  await expect(page.getByLabel(vi["editor.quizTitle"])).toHaveValue("Bản nháp");

  await items.nth(0).click();
  await form.getByRole("button", { name: vi["editor.delete"], exact: true }).click();
  await expect(items).toHaveCount(1);
  await page.getByRole("button", { name: vi["editor.undo"] }).click();
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("Câu đầu tiên");
  await expect(form.getByTestId("q-keep")).toHaveValue("final");

  await page.getByRole("button", { name: vi["editor.aiGuide"] }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: vi["editor.aiGuideFile"] }).click()]);
  expect(file.suggestedFilename()).toBe("huong-dan-ra-de-harre.txt");
  expect(readFileSync(await file.path(), "utf8")).toBe(readFileSync(new URL("../../../docs/spec/ai-guide.md", import.meta.url), "utf8"));
  const quiz = { harre: 1, title: "Thả vào", questions: [{ type: "info", prompt: "Một" }, { type: "info", prompt: "Hai" }, { type: "info", prompt: "Ba" }] };
  const dt = await page.evaluateHandle((text) => { const d = new DataTransfer(); d.items.add(new File([text], "quiz.json", { type: "application/json" })); return d; }, JSON.stringify(quiz));
  await page.dispatchEvent("main", "drop", { dataTransfer: dt });
  await expect(items).toHaveCount(3);
  await expect(page.getByLabel(vi["editor.quizTitle"])).toHaveValue("Thả vào");
  await page.getByRole("button", { name: vi["editor.undo"] }).click(); // the replaced quiz comes back too
  await expect(page.getByLabel(vi["editor.quizTitle"])).toHaveValue("Bản nháp");
  expect(errors).toEqual([]);
});
