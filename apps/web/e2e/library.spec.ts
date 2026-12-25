/** Question library: filled by itself, a selection plays with its pictures, answers stay hidden, a copy moves to another computer, fast with 2,000 questions. */
import { atEnd, table } from "./m1.helpers";
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { Bot, noHScroll, vi, watch } from "./m1.helpers";

const t = (k: keyof typeof vi, v: Record<string, string | number> = {}) => vi[k].replace(/\{(\w+)\}/g, (_, x: string) => String(v[x]));
const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
/** one plain colour, 40 × 30 */
function png([r, g, b]: number[]): Uint8Array {
  const chunk = (type: string, data: Buffer) => { const d = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc(d)); return Buffer.concat([n, d, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(40, 0); head.writeUInt32BE(30, 4); head[8] = 8; head[9] = 2;
  const line = Buffer.concat([Buffer.from([0]), ...Array.from({ length: 40 }, () => Buffer.from([r!, g!, b!]))]);
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.concat(Array(30).fill(line)))), chunk("IEND", Buffer.alloc(0))]));
}
const q = (prompt: string, more: object = {}) => ({ type: "choice", prompt, choices: ["Đúng rồi", "Sai một", "Sai hai"], answer: "A", ...more });
const ZIP = zipSync({
  "quiz.json": strToU8(JSON.stringify({ harre: 1, title: "Bộ có ảnh", theme: { color: "wine", ground: "hill" }, questions: [
    q("Ảnh màu đỏ", { image: "images/r.png", points: "double", timeSec: 60, explain: { text: "Vì thế đấy" } }), q("Ảnh màu xanh", { image: "images/b.png" }), { type: "order", prompt: "Xếp lại", items: ["Một", "Hai", "Ba", "Bốn"] }] })),
  "images/r.png": png([220, 20, 20]), "images/b.png": png([20, 20, 220]),
});
const JSON2 = JSON.stringify({ harre: 1, title: "Bộ chữ", questions: [q("Thủ đô nước Đức?"), q("Tính $\\frac{1}{2}+x^2$"), { type: "text", prompt: "Gõ số ba", accept: ["bí mật ba"] }] });

async function newHost(browser: Browser, errors: string[], size = { width: 1366, height: 768 }) {
  const ctx = await browser.newContext({ viewport: size, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15_000);
  watch(page, "host", errors);
  return page;
}
async function upload(page: Page, name: string, body: Uint8Array | string) {
  await page.goto("/host?edit");
  await page.getByTestId("file").setInputFiles({ name, mimeType: name.endsWith("zip") ? "application/zip" : "application/json", buffer: Buffer.from(body) });
  await expect(page.getByLabel(t("editor.quizTitle"))).not.toHaveValue("");
  await page.getByRole("button", { name: t("editor.save"), exact: true }).click();
  await expect(page.getByTestId("status")).toHaveText(t("editor.saved"));
}
const open = async (page: Page) => { await page.goto("/host"); await page.getByRole("link", { name: t("lib.title") }).click(); };
const rows = (page: Page) => page.getByTestId("lib-row");
const tick = (page: Page, prompt: string) => page.getByRole("checkbox", { name: t("lib.tick", { q: prompt }) });
const btn = (page: Page, k: keyof typeof vi, v = {}) => page.getByRole("button", { name: t(k, v), exact: true });
const quizzesAtHome = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("harre.quizzes") ?? "[]") as unknown[]).length);

test("three questions of two quizzes play in the chosen order with their pictures and points, then stay as a quiz", async ({ browser }) => {
  const errors: string[] = [], page = await newHost(browser, errors);
  await upload(page, "a.zip", ZIP);
  await upload(page, "b.json", JSON2);
  const asked: string[] = [];
  page.on("request", (r) => /\/(api|m)\//.test(r.url()) && asked.push(r.url()));
  await open(page);
  await expect(rows(page)).toHaveCount(6);
  await page.getByLabel(t("lib.search")).fill("thu do nuoc duc");
  await expect(rows(page)).toHaveCount(1);
  await tick(page, "Thủ đô nước Đức?").check();
  await page.getByLabel(t("lib.search")).fill("");
  await tick(page, "Ảnh màu xanh").check();
  await tick(page, "Ảnh màu đỏ").check();
  await btn(page, "lib.chosen").click();
  const chosen = page.getByTestId("lib-chosen").getByRole("listitem");
  await btn(page, "lib.up", { n: 3 }).click(); // Đức, đỏ, xanh
  await expect(chosen.nth(1)).toContainText("đỏ");
  // the same by dragging: the last one goes to the top
  const a = (await chosen.nth(2).locator("[aria-hidden]").first().boundingBox())!, b = (await chosen.nth(0).boundingBox())!;
  await page.mouse.move(a.x + 10, a.y + 20);
  await page.mouse.down();
  await page.mouse.move(a.x + 10, b.y + 15, { steps: 6 });
  await expect(chosen.nth(0)).toContainText("xanh");
  await page.mouse.up();
  expect(asked, "browsing asks the server for nothing").toEqual([]);

  await btn(page, "lib.play").click();
  await page.getByRole("button", { name: t("mode.classic.name") }).click();
  const code = (await page.getByTestId("code").textContent())!.trim();
  expect(asked.filter((u) => u.includes("/api/pick"))).toHaveLength(1);
  const bot = new Bot(code, "An", "silent", 1);
  await bot.connect();
  await btn(page, "lobby.hostStart").click();
  const want = [["Ảnh màu xanh", 2], ["Thủ đô nước Đức?", -1], ["Ảnh màu đỏ", 0]] as const;
  for (const [i, [prompt, channel]] of want.entries()) {
    await expect.poll(() => bot.view?.phase === "open" && bot.view.question?.qid, { timeout: 30_000 }).toBe(`q${i + 1}`);
    await expect(page.locator("[data-prompt]")).toContainText(prompt);
    if (channel >= 0) {
      const img = page.locator('img[src^="blob:"]').first();
      await expect(img).toBeVisible();
      const rgb = await img.evaluate((e: HTMLImageElement) => { const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d")!; x.drawImage(e, 0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; });
      expect(rgb.slice(0, 3).indexOf(Math.max(...rgb.slice(0, 3)))).toBe(channel);
    }
    if (i === 2) expect(bot.view.question.timeMs).toBe(60000);
    bot.ws.send(JSON.stringify({ t: "answer", qid: `q${i + 1}`, value: "a", elapsed: 300 }));
    const end = Date.now() + 40_000;
    while (Date.now() < end && bot.view?.phase !== "podium" && !(bot.view?.phase !== "open" && bot.view?.question?.qid === `q${i + 2}`)) {
      const next = btn(page, "q.hostNext");
      if (await next.isVisible() && bot.view?.phase !== "open") await next.click({ timeout: 500 }).catch(() => {});
      if (i < 2 && bot.view?.question?.qid === `q${i + 2}`) break;
      await page.waitForTimeout(120);
    }
  }
  const pts = [...new Map(bot.you.filter((x) => x.points > 0).map((x) => [x.qid, x.points])).entries()];
  expect(pts).toHaveLength(3);
  expect(pts.find(([k]) => k === "q3")![1]).toBeGreaterThan(1500); // ×2 came along
  expect(await quizzesAtHome(page)).toBe(2);

  // to the end: "Lưu thành bộ" keeps it
  const save = page.getByRole("menuitem", { name: t("lib.save") });
  for (const end = Date.now() + 60_000; Date.now() < end && !(await table(page).isVisible()); await page.waitForTimeout(150))
    for (const k of ["film.skip", "q.hostNext"] as const) if (await btn(page, k).isVisible()) await btn(page, k).click({ timeout: 500 }).catch(() => {});
  await atEnd(page, "lib.save");
  await page.getByLabel(t("lib.quizName")).fill("Ôn tập tổng hợp");
  await btn(page, "lib.saveNow").click();
  await expect(save).toHaveCount(0);
  expect(await quizzesAtHome(page)).toBe(3);
  bot.close();
  await page.evaluate(() => localStorage.removeItem("harre.host.room"));
  await open(page);
  await expect(rows(page)).toHaveCount(6); // the same six questions, none doubled
  await btn(page, "lib.unplayed").click();
  await expect(rows(page)).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("answers are not in the page before they are asked for, and hidden again on the next visit", async ({ browser }) => {
  const errors: string[] = [], page = await newHost(browser, errors);
  await upload(page, "a.zip", ZIP);
  await upload(page, "b.json", JSON2);
  for (let visit = 0; visit < 2; visit++) {
    await open(page);
    for (const [prompt, secret] of [["Gõ số ba", "bí mật ba"], ["Ảnh màu đỏ", "Vì thế đấy"]] as const) {
      await page.getByRole("button", { name: prompt }).click();
      const pane = page.getByTestId("lib-question");
      await expect(pane).toContainText(prompt);
      const html = await page.content();
      expect(html).not.toContain(secret);
      expect(html).not.toContain("data-ok");
      expect(html).not.toContain("data-answer");
    }
    await page.getByRole("button", { name: "Xếp lại" }).click();
    const items = page.getByTestId("lib-question").getByRole("listitem");
    expect((await items.allTextContents()).join()).not.toBe("Một,Hai,Ba,Bốn");
    await btn(page, "lib.showAnswer").click();
    expect((await items.allTextContents()).join()).toBe("1Một,2Hai,3Ba,4Bốn");
    await page.getByRole("button", { name: "Ảnh màu đỏ" }).click();
    await expect(page.getByTestId("lib-question")).toContainText("Vì thế đấy");
    await expect(page.locator("[data-ok]")).toHaveText(/Đúng rồi/);
  }
  expect(errors).toEqual([]);
});

test("delete with undo, copy to another computer, wiped storage, into the editor", async ({ browser }) => {
  const errors: string[] = [], page = await newHost(browser, errors);
  await upload(page, "a.zip", ZIP);
  await upload(page, "b.json", JSON2);
  await open(page);
  await page.getByRole("button", { name: "Gõ số ba" }).click();
  await btn(page, "lib.delete").click();
  await expect(rows(page)).toHaveCount(5);
  await btn(page, "editor.undo").click();
  await expect(rows(page)).toHaveCount(6);
  const [file] = await Promise.all([page.waitForEvent("download"), btn(page, "lib.copyOut").click()]);
  const copy = readFileSync((await file.path())!);

  const other = await newHost(browser, errors, { width: 360, height: 640 });
  await open(other);
  await expect(other.getByRole("link", { name: t("home.newQuiz") })).toBeVisible(); // empty: one thing to do
  for (const n of [6, 0]) {
    await other.getByTestId("lib-load").setInputFiles({ name: "x.zip", mimeType: "application/zip", buffer: copy });
    await expect(other.getByText(t("lib.loaded", { n }))).toBeVisible();
    await expect(other.getByTestId("lib-count")).toHaveText(t("lib.count", { n: 6 }));
  }
  await other.getByTestId("lib-load").setInputFiles({ name: "y.zip", mimeType: "application/zip", buffer: Buffer.from("nope") });
  await expect(other.getByText(t("lib.errCopyIn"))).toBeVisible();
  await tick(other, "Ảnh màu đỏ").check();
  await btn(other, "lib.play").click();
  await expect(other.getByRole("button", { name: t("mode.classic.name") })).toBeVisible();

  // storage wiped: rebuilt from the quiz list, and it says so
  await page.goto("/host");
  await page.evaluate(() => new Promise((ok) => { const r = indexedDB.deleteDatabase("harre-library"); r.onsuccess = r.onerror = ok; }));
  await open(page);
  await expect(page.getByText(t("lib.wiped"))).toBeVisible();
  await expect(rows(page)).toHaveCount(6);

  await page.goto("/host?edit");
  await btn(page, "lib.fromLibrary").click();
  await tick(page, "Ảnh màu đỏ").check();
  await tick(page, "Thủ đô nước Đức?").check();
  await btn(page, "lib.addTo").click();
  await expect(page.getByTestId("qitem")).toHaveCount(2);
  await expect(page.getByTestId("qitem").first()).toContainText("Ảnh màu đỏ");
  await expect(page.locator("[data-testid=question] img")).toBeVisible();
  expect(errors.filter((e) => !e.includes("404"))).toEqual([]);
});

test("2,000 questions: a letter in the search answers within 100 ms at 4x slower CPU", async ({ browser }) => {
  const errors: string[] = [], page = await newHost(browser, errors);
  const words = "sông núi biển rừng vua nước dân làng trường lớp học bài toán hình số phản ứng chất khí ánh sáng".split(" ");
  const w = (i: number, n: number) => Array.from({ length: n }, (_, k) => words[(i * 7 + k * k * 3 + k) % words.length]).join(" ");
  const entries = Array.from({ length: 2000 }, (_, i) => ({ q: { type: "choice", prompt: `${w(i, 14)} ${i}${i % 3 ? "" : ` $\\frac{${i}}{x^2+1}$`}`, choices: [0, 1, 2, 3].map((k) => ({ text: w(i + k, 6) + k, ...(k ? {} : { correct: true }) })) }, src: [{ quiz: `big${i % 40}`, id: `n${i}` }], from: "", at: 1, n: i, played: 0 }));
  const copy = zipSync({ "library.json": strToU8(JSON.stringify({ harreLibrary: 1, quizzes: Array.from({ length: 40 }, (_, i) => ({ id: `big${i}`, title: `Bộ số ${i}` })), entries })) });
  await open(page);
  await page.getByTestId("lib-load").setInputFiles({ name: "x.zip", mimeType: "application/zip", buffer: Buffer.from(copy) });
  await expect(page.getByTestId("lib-count")).toHaveText(t("lib.count", { n: 2000 }));
  await page.reload();
  await expect(page.getByTestId("lib-count")).toHaveText(t("lib.count", { n: 2000 }));
  await expect(page.locator("[data-testid=lib-row] .katex").first()).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const times = await page.evaluate(async () => {
    const el = document.querySelector<HTMLInputElement>("input[type=search]")!, set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    const out: number[] = [];
    for (const text of ["s", "so", "son", "song", "song n", "song nu", "song nui", "song nu", "song", "s", "", "ph", "phan", "phan ung 1", "bo so 7", ""]) {
      const a = performance.now();
      set.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((ok) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = ok; c.port2.postMessage(0); })); // after the paint
      out.push(Math.round(performance.now() - a));
      await new Promise((ok) => setTimeout(ok, 60));
    }
    return out;
  });
  console.log("search ms at 4x:", times.join(" "));
  expect(Math.max(...times)).toBeLessThanOrEqual(100);
  expect(errors).toEqual([]);
});

const LONG = { harre: 1, title: "Bộ câu hỏi ôn tập học kì hai môn Khoa học tự nhiên lớp tám dành cho học sinh cả khối", questions: [
  q("Cho phương trình $\\ce{2KMnO4 + 16HCl -> 2KCl + 2MnCl2 + 5Cl2 + 8H2O}$ và $\\int_0^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}$, hãy cho biết tổng hệ số tối giản của các chất tham gia phản ứng là bao nhiêu khi cân bằng xong toàn bộ phương trình?", { choices: ["$\\frac{a+b+c+d+e+f+g+h}{\\sqrt{x^2+y^2+z^2+t^2}} + \\frac{a+b+c+d}{x}$", "Mười tám phần tử chất tham gia tính cả hai chất ở vế trái của phương trình sau khi đã cân bằng xong hết", "C", "D", "E", "F"], explain: { text: "Vì $$\\sum_{i=1}^{n} \\frac{a_i^2+b_i^2+c_i^2+d_i^2+e_i^2}{\\sqrt{x_i+y_i+z_i+t_i}}$$ nên như vậy" } }),
  q("Nghiêngngảnghiêngngảnghiêngngảnghiêngngảnghiêngngảnghiêngngảnghiêngngảnghiêngngả"), { type: "order", prompt: "Sắp xếp", items: ["Khởi nghĩa Lam Sơn chống quân Minh xâm lược nước ta đầu thế kỉ mười lăm", "Hai", "Ba"] }, { type: "text", prompt: "Gõ", accept: ["một đáp án khá dài để xem có tràn không", "hai"] }] };
for (const [width, height] of [[1366, 768], [360, 640]] as const)
  test(`nothing overflows at ${width}x${height}`, async ({ browser }) => {
    const errors: string[] = [], page = await newHost(browser, errors, { width, height });
    const check = async (name: string) => { await page.waitForTimeout(250); const why = (await noHScroll(page)).why.split("; ").filter((x) => x && !x.startsWith("wide")); if (why.length) errors.push(`${name}: ${why}`); // formulas end inside boxes that clip or scroll
      // a button or a line of text that pokes out of the pane, the sheet or the bar
      errors.push(...await page.evaluate((name) => [...document.querySelectorAll<HTMLElement>("main button,main select,main input,dialog button,dialog input,footer button,footer span,main p,main h1,main h2")].filter((e) => {
        if (!e.checkVisibility() || e.closest(".katex")) return false;
        const r = e.getBoundingClientRect(), box = e.closest("dialog,section,footer,main")!.getBoundingClientRect();
        return r.width > 0 && (r.left < box.left - 1 || r.right > box.right + 1 || (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === "visible" && getComputedStyle(e).display !== "inline"));
      }).slice(0, 3).map((e) => `${name}: ${e.tagName} "${e.textContent!.slice(0, 40)}" ${e.scrollWidth}>${e.clientWidth}`), name)); };
    await open(page);
    await expect(page.getByText(t("lib.empty"))).toBeVisible();
    await check("empty");
    await upload(page, "l.json", JSON.stringify(LONG));
    await open(page);
    await expect(page.locator(".katex").first()).toBeVisible();
    await check("list");
    await btn(page, "lib.selectAll").click();
    await check("ticked");
    for (const p of ["Cho phương", "Nghiêng", "Sắp xếp"]) {
      await page.getByRole("button", { name: p }).click();
      await check(`question ${p}`);
      if (p === "Cho phương") { await btn(page, "lib.showAnswer").click(); await check("answer"); }
      await page.keyboard.press("Escape");
    }
    await btn(page, "lib.chosen").click();
    await check("chosen");
    await page.getByTestId("lib-chosen").getByRole("button", { name: t("lib.close"), exact: true }).click();
    await btn(page, "lib.save").click();
    await check("save");
    await btn(page, "lib.close").click();
    await page.getByLabel(t("lib.search")).fill("không có gì đâu");
    await expect(page.getByText(t("lib.none"))).toBeVisible();
    await check("none");
    expect(errors).toEqual([]);
  });
