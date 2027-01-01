/** Editor: draft survives a reload, undo brings a deleted question back, dropped files import, the preview is the projector tile. */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { Bot, vi, warp, watch } from "./m1.helpers";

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

/** silence with a click at each of these seconds */
function clicks(secs: number, at: number[]): Buffer {
  const rate = 44100, n = secs * rate, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (const t of at) for (let i = 0; i < 130; i++) b.writeInt16LE(Math.round(26000 * Math.cos(i / 4) * (1 - i / 130)), 44 + (Math.round(t * rate) + i) * 2);
  return b;
}
test("a song: cut where it was chosen, saved, heard twice, gong with the answer, heard again", async ({ browser }) => {
  const errors: string[] = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // every sound longer than the effects, with its place on the audio clock
  await ctx.addInitScript(() => {
    const w = window as unknown as { __rec: number[][] }, P = AudioBufferSourceNode.prototype, start = P.start;
    w.__rec = [];
    P.start = function (when = 0, offset = 0, secs?: number) { if (this.buffer!.duration > 3) w.__rec.push([when, offset, secs ?? this.buffer!.duration]); return start.call(this, when, offset, secs); };
  });
  const page = await ctx.newPage(), rec = () => page.evaluate(() => (window as unknown as { __rec: number[][] }).__rec);
  watch(page, "editor", errors);
  await page.goto("/host?edit");
  const form = page.getByTestId("question"), save = page.getByRole("button", { name: vi["editor.save"], exact: true });
  await page.getByLabel(vi["editor.quizTitle"]).fill("Nhạc");
  await form.getByLabel(vi["editor.type"]).selectOption("song");
  for (const n of [1, 2, 3, 4]) await form.getByRole("textbox", { name: vi["editor.choice"].replace("{n}", String(n)) }).fill(`Bài ${n}`);
  await page.getByTestId("song-file").setInputFiles({ name: "short.wav", mimeType: "audio/wav", buffer: clicks(6, [1]) });
  await expect(form.getByRole("alert")).toHaveText(vi["song.errShort"]);
  await page.getByTestId("song-file").setInputFiles({ name: "clicks.wav", mimeType: "audio/wav", buffer: clicks(16, [1, 3.3, 9]) });
  const start = page.getByTestId("song-start");
  await expect(start).toHaveValue("0:00,0");
  await expect(form.getByRole("button", { name: "20", exact: true })).toBeDisabled();
  await form.getByRole("button", { name: "10", exact: true }).click();
  await start.fill("0:03,1");
  await start.press("Enter");
  await page.getByTestId("song-all").press("ArrowRight");
  await expect(start).toHaveValue("0:03,2");
  await expect(page.getByTestId("song-cut")).toHaveAttribute("data-ready");
  await save.click();
  await expect(page.getByTestId("status")).toHaveText(vi["editor.saved"]);
  const first = await page.evaluate(async () => {
    const id = new URL(location.href).searchParams.get("edit"), quiz = await (await fetch(`/api/quiz/${id}`)).json(), { hash } = await (await fetch(`/api/quiz/${id}/media`)).json();
    const b = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await (await fetch(`/m/${id}/${hash}/${quiz.questions[0].audio}`)).arrayBuffer()), d = b.getChannelData(0);
    const top = d.reduce((a, x) => Math.max(a, Math.abs(x)), 0);
    return d.findIndex((x) => Math.abs(x) > top / 2) / 44100;
  });
  expect(Math.abs(first - 1105 / 44100 - 0.1)).toBeLessThan(0.03);

  await page.getByRole("button", { name: vi["editor.play"] }).click();
  await expect(page.getByTestId("code")).toBeVisible();
  const room = await page.evaluate(() => JSON.parse(localStorage.getItem("harre.host.room")!)) as { code: string; hostKey: string };
  const bot = new Bot(room.code, "An", "silent", 0);
  await bot.connect();
  const go = page.getByRole("button", { name: vi["lobby.hostStart"] });
  await go.click();
  await go.click(); // the name of the quiz has been read
  await expect(page.getByTestId("song-bar")).toBeVisible();
  await expect.poll(async () => (await rec()).length, { timeout: 15_000 }).toBe(2);
  const [a, b] = await rec() as [number[], number[]];
  expect(b[0]! - a[0]! - a[2]! - 2).toBeCloseTo(0, 1); // two seconds of silence
  expect(b[2]).toBeCloseTo(10, 1);
  await expect(page.getByTestId("song-why")).toHaveCount(0);
  expect(JSON.stringify(bot.view)).not.toMatch(/audio|mp3|Bài/);
  await warp(room, 30_000, (v) => v.phase === "open");
  const again = page.getByRole("button", { name: vi["song.again"] });
  await expect(again).toBeEnabled();
  await expect.poll(async () => (await rec()).some((x) => x[1] === 0 && x[2]! > 3.5 && x[2]! < 4)).toBe(true); // the gong
  const before = (await rec()).length;
  await again.click();
  await expect.poll(async () => (await rec()).length).toBe(before + 1);
  await page.getByRole("button", { name: vi["song.stop"] }).click();
  await expect(again).toBeVisible();
  bot.close();
  expect(errors).toEqual([]);
});
