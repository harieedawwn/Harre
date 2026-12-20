import { expect, test, type Page } from "@playwright/test";
import { crc32, deflateSync } from "node:zlib";
import { BASE, hostPage, joinViaForm, noHScroll, vi, watch } from "./m1.helpers";

/** solid-colour RGB PNG with a lighter block, so the image has an obvious spot */
function png(w: number, h: number): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * (w * 3 + 1) + 1 + x * 3;
    const spot = x > w * 0.4 && x < w * 0.5 && y > h * 0.1 && y < h * 0.2;
    raw[o] = spot ? 250 : 60; raw[o + 1] = spot ? 220 : 120; raw[o + 2] = spot ? 60 : 160;
  }
  const chunk = (t: string, d: Buffer) => {
    const b = Buffer.concat([Buffer.from(t), d]);
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc32(b) >>> 0);
    return Buffer.concat([len, b, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const ITEMS = ["Ngô Quyền năm 938", "Đinh Bộ Lĩnh dẹp loạn 12 sứ quân", "Lê Hoàn đánh Tống", "Lý Thái Tổ dời đô ra Thăng Long"];
const quiz = {
  harre: 1,
  title: "Sắp xếp và chỉ điểm",
  defaults: { timeSec: 20 },
  questions: [
    { type: "order", prompt: "Sắp xếp các sự kiện theo thứ tự thời gian", items: ITEMS },
    { type: "pinpoint", prompt: "Chỉ vào vùng sáng trên bản đồ", image: "images/map.png", regions: [{ x: 0.4, y: 0.1, w: 0.1, h: 0.1 }] },
  ],
};

async function savedRoom() {
  let r = await fetch(`${BASE}/api/quiz`, { method: "POST", body: JSON.stringify(quiz) });
  const { id, editKey } = (await r.json()) as { id: string; editKey: string };
  r = await fetch(`${BASE}/api/quiz/${id}/img?path=images/map.png`, { method: "PUT", headers: { "X-Edit-Key": editKey, "content-type": "image/png" }, body: new Uint8Array(png(640, 360)) });
  expect(r.status).toBe(200);
  r = await fetch(`${BASE}/api/rooms`, { method: "POST", body: JSON.stringify({ quizId: id, settings: { introMs: 800, closedMs: 800 } }) });
  expect(r.status).toBe(201);
  return (await r.json()) as { code: string; hostKey: string };
}

const openPads = (p: Page) => p.locator("[data-pad]:enabled").first().waitFor({ timeout: 20_000 });

test("order + pinpoint: host and 3 phones; one image request on phones, no pack, nothing leaks, heat and regions at reveal", async ({ browser }) => {
  const errors: string[] = [];
  const room = await savedRoom();
  const host = await hostPage(browser, room);
  watch(host, "host", errors);
  const hostReq: string[] = [];
  host.on("request", (r) => r.url().includes("/m/") && hostReq.push(new URL(r.url()).pathname));
  const phones: Page[] = [];
  const phoneReq: string[][] = [];
  for (const n of ["An", "Bình", "Chi"]) {
    const p = await (await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })).newPage();
    watch(p, n, errors);
    const list: string[] = [];
    p.on("request", (r) => r.url().includes("/m/") && list.push(new URL(r.url()).pathname));
    await joinViaForm(p, room.code, n);
    phones.push(p);
    phoneReq.push(list);
  }
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();

  // ---- order
  await expect(host.locator("[data-tile]")).toHaveCount(4);
  await Promise.all(phones.map(openPads));
  const letters = await host.locator("[data-tile]").evaluateAll((els) => els.map((e) => ({ i: Number(e.getAttribute("data-i")), text: e.querySelector("[data-tx]")!.textContent ?? "" })));
  const right = ITEMS.map((it) => letters.find((l) => l.text.includes(it.slice(0, 8)))!.i);
  expect(letters.map((l) => l.i)).toEqual([0, 1, 2, 3]);
  expect(right).not.toEqual([0, 1, 2, 3]); // shuffled
  expect(await phones[0]!.locator("body").innerText()).not.toContain("Ngô Quyền"); // no item text on phones
  const tap = async (p: Page, order: number[]) => { for (const i of order) await p.locator(`[data-pad][data-i="${i}"]`).click(); };
  // An: right order (with an undo in the middle); Bình: reversed; Chi: partially wrong
  await tap(phones[0]!, [right[0]!, right[2]!]);
  await phones[0]!.locator(`[data-pad][data-i="${right[2]}"]`).click(); // undo the last one
  await expect(phones[0]!.getByTestId("order-seq")).toHaveText("ABCD"[right[0]!]!);
  await tap(phones[0]!, [right[1]!, right[2]!, right[3]!]);
  await expect(phones[0]!.getByTestId("order-seq")).toHaveText(right.map((i) => "ABCD"[i]).join(" "));
  await phones[0]!.screenshot({ path: "/tmp/m2-phone-order.png" });
  await phones[0]!.getByRole("button", { name: vi["q.orderSubmit"] }).click();
  await tap(phones[1]!, [...right].reverse());
  await phones[1]!.getByRole("button", { name: vi["q.orderSubmit"] }).click();
  await tap(phones[2]!, [right[1]!, right[0]!, right[2]!, right[3]!]);
  await phones[2]!.getByRole("button", { name: vi["q.orderSubmit"] }).click();
  await expect(host.locator("[data-tile][data-win]")).toHaveCount(4, { timeout: 15_000 });
  const tags = await host.locator("[data-tile]").evaluateAll((els) => els.map((e) => e.textContent ?? ""));
  for (const n of ["1", "2", "3", "4"]) expect(tags.some((t) => t.includes(n))).toBe(true);
  await host.screenshot({ path: "/tmp/m2-order.png" });
  await expect(phones[0]!.getByText(vi["q.phoneLookUp"])).toBeVisible(); // answered phones are told to look up, not "too late"

  // ---- pinpoint
  await host.getByRole("button", { name: vi["q.hostNext"] }).click(); // → board
  await host.getByRole("button", { name: vi["q.hostNext"] }).click(); // → q2 intro
  await Promise.all(phones.map((p) => p.getByTestId("pin-img").waitFor({ timeout: 20_000 })));
  await expect(phones[0]!.getByTestId("pin-img")).toBeVisible();
  const box = async (p: Page) => (await p.getByTestId("pin-img").boundingBox())!;
  const at = async (p: Page, fx: number, fy: number) => { const b = await box(p); await p.mouse.click(b.x + b.width * fx, b.y + b.height * fy); };
  await expect(phones[0]!.getByRole("button", { name: vi["q.pinSubmit"] })).toBeDisabled();
  await phones[0]!.waitForTimeout(1500); // pads open after the intro
  await at(phones[0]!, 0.45, 0.15);
  await expect(phones[0]!.getByTestId("pin-mark")).toBeVisible();
  await phones[0]!.screenshot({ path: "/tmp/m2-phone-pin.png" });
  await phones[0]!.getByRole("button", { name: vi["q.pinSubmit"] }).click();
  await at(phones[1]!, 0.9, 0.9);
  await phones[1]!.getByRole("button", { name: vi["q.pinSubmit"] }).click();
  await at(phones[2]!, 0.42, 0.12);
  await phones[2]!.getByRole("button", { name: vi["q.pinSubmit"] }).click();
  await expect(host.getByTestId("pin-region")).toHaveCount(1, { timeout: 15_000 });
  expect(await host.getByTestId("pin-heat").locator("i").count()).toBe(3);
  await host.screenshot({ path: "/tmp/m2-pin-host.png" });

  // phones: exactly one image request for the whole game, never the pack; the host loaded the pack once
  const imgs = phoneReq.map((l) => l.filter((u) => /\/m\/\w{8}\/[0-9a-f]{16}\/map\.png$/.test(u)).length);
  expect(imgs).toEqual([1, 1, 1]);
  for (const l of phoneReq) expect(l.filter((u) => /\/m\/\w{8}\/[0-9a-f]{16}$/.test(u))).toHaveLength(0);
  expect(hostReq.filter((u) => /\/m\/\w{8}\/[0-9a-f]{16}$/.test(u)).length).toBeLessThanOrEqual(1);
  for (const p of phones) expect((await noHScroll(p)).ok).toBe(true);
  expect(errors).toEqual([]);
});

test("editor: build an order question and a pinpoint question (draw a region), save, and the server has them", async ({ browser }) => {
  const errors: string[] = [];
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
  watch(page, "editor", errors);
  await page.goto("/host?edit");
  await page.getByLabel(vi["editor.quizTitle"]).fill("Bộ câu hỏi chỉ điểm và sắp xếp");
  const cards = page.getByTestId("question");
  // q1: order
  await cards.nth(0).getByLabel(vi["editor.type"]).selectOption("order");
  await cards.nth(0).getByLabel(vi["editor.prompt"]).fill("Sắp xếp theo thời gian");
  // converting from the default 4-choice question keeps 4 slots; the add button grows to 6, delete shrinks to 3
  const items = ["Một", "Hai", "Ba", "Bốn"];
  for (const [j, it] of items.entries()) await cards.nth(0).getByLabel(vi["editor.orderItem"].replace("{n}", String(j + 1))).fill(it);
  await cards.nth(0).getByRole("button", { name: vi["editor.addItem"] }).click();
  await cards.nth(0).getByRole("button", { name: vi["editor.delete"] }).nth(5).click(); // the empty 5th item (nth 0 is the question delete)
  // q2: pinpoint with an image and one drawn region
  await page.getByRole("button", { name: vi["editor.addQuestion"] }).click();
  await cards.nth(1).getByLabel(vi["editor.type"]).selectOption("pinpoint");
  await cards.nth(1).getByLabel(vi["editor.prompt"]).fill("Chỉ vào vùng sáng");
  await expect(cards.nth(1).getByText(vi["editor.pinNeedImage"])).toBeVisible();
  await cards.nth(1).locator('input[type="file"]').first().setInputFiles({ name: "map.png", mimeType: "image/png", buffer: png(320, 180) });
  const draw = cards.nth(1).getByTestId("region-draw");
  await expect(draw.locator("img")).toBeVisible();
  await draw.scrollIntoViewIfNeeded();
  const b = (await draw.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.1);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.3, { steps: 5 });
  await page.mouse.up();
  await expect(cards.nth(1).getByText(vi["editor.regionN"].replace("{n}", "1"))).toBeVisible();
  await page.getByRole("button", { name: vi["editor.save"] }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("harre.quizzes")), { timeout: 20_000 }).not.toBeNull();
  const saved = JSON.parse((await page.evaluate(() => localStorage.getItem("harre.quizzes")))!) as { id: string }[];
  const q = (await (await fetch(`${BASE}/api/quiz/${saved[0]!.id}`)).json()) as { questions: { type: string; items?: string[]; regions?: { x: number; y: number; w: number; h: number }[]; image?: string }[] };
  expect(q.questions.map((x) => x.type)).toEqual(["order", "pinpoint"]);
  expect(q.questions[0]!.items).toEqual(["Một", "Hai", "Ba", "Bốn"]);
  const r = q.questions[1]!.regions![0]!;
  expect(r.x).toBeCloseTo(0.4, 1);
  expect(r.y).toBeCloseTo(0.1, 1);
  expect(r.w).toBeCloseTo(0.3, 1);
  expect(r.h).toBeCloseTo(0.2, 1);
  expect(q.questions[1]!.image).toMatch(/^images\//);
  expect(errors).toEqual([]);
});
