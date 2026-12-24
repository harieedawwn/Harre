/** P06: phone memory stays flat and the host releases images across 20 image questions. */
import { test, expect } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { BASE, clickNextUntil, createRoom, hostPage, joinViaForm, vi, watch } from "./m1.helpers";

function crc32(b: Buffer) {
  let c, crc = ~0;
  for (let i = 0; i < b.length; i++) { c = (crc ^ b[i]!) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return ~crc >>> 0;
}
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
/** w×h RGB noise PNG (incompressible on purpose: a realistic worst case for decoded size is w*h*4, for download w*h*3) */
function noisePng(w: number, h: number, seed: number) {
  let x = seed * 2654435761 >>> 0;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let i = 0; i < w * 3; i++) { x = (x * 1664525 + 1013904223) >>> 0; raw[y * (w * 3 + 1) + 1 + i] = x >>> 24; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 1 })), chunk("IEND", Buffer.alloc(0))]);
}

test("20 image questions: phone never loads media and its heap stays flat; host fetches the pack once and frees images", async ({ browser }) => {
  test.setTimeout(170_000);
  const errors: string[] = [];
  const N = 20;
  const quiz = {
    harre: 1,
    title: "20 câu có ảnh",
    defaults: { timeSec: 8 },
    questions: Array.from({ length: N }, (_, i) => ({
      type: "choice",
      prompt: `Câu ${i + 1} có ảnh lớn`,
      image: `images/q${i + 1}.png`,
      choices: [{ text: "Một", correct: true }, { text: "Hai" }, { text: "Ba" }],
    })),
  };
  const created = (await (await fetch(`${BASE}/api/quiz`, { method: "POST", body: JSON.stringify(quiz) })).json()) as { id: string; editKey: string };
  let total = 0;
  for (let i = 0; i < N; i++) {
    const png = noisePng(480, 360, i + 1);
    total += png.length;
    const r = await fetch(`${BASE}/api/quiz/${created.id}/img?path=images/q${i + 1}.png`, { method: "PUT", headers: { "X-Edit-Key": created.editKey, "content-type": "image/png" }, body: png });
    expect(r.status).toBe(200);
  }
  console.log(`pack ≈ ${(total / 1048576).toFixed(1)} MB for ${N} images`);
  const room = await createRoom({ quizId: created.id, settings: { introMs: 600, closedMs: 300 } });
  const host = await hostPage(browser, room);
  watch(host, "host", errors);
  const hostMedia: string[] = [];
  host.on("request", (r) => r.url().includes("/m/") && hostMedia.push(r.url()));

  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const phone = await ctx.newPage();
  watch(phone, "phone", errors);
  const phoneReqs: { url: string; type: string }[] = [];
  phone.on("request", (r) => phoneReqs.push({ url: r.url(), type: r.resourceType() }));
  await joinViaForm(phone, room.code, "Memory");
  const heap = async (p: typeof phone) => {
    const c = await p.context().newCDPSession(p);
    await c.send("Performance.enable");
    await c.send("HeapProfiler.collectGarbage");
    const { metrics } = await c.send("Performance.getMetrics");
    await c.detach();
    return metrics.find((m) => m.name === "JSHeapUsedSize")!.value / 1048576;
  };
  const phone0 = await heap(phone);
  const host0 = await heap(host);
  await host.getByRole("button", { name: vi["lobby.hostStart"] }).click();

  let hostPeak = host0;
  let lastI = -1;
  const podium = host.getByText(vi["podium.title"]);
  await clickNextUntil(host, () => podium.isVisible(), 150_000, async () => {
    const pad = phone.locator("[data-pad]:enabled").first();
    if ((await pad.count()) > 0) await pad.click({ timeout: 1500 }).catch(() => {});
    const imgs = await host.locator('img[src^="blob:"]').count();
    expect(imgs, "host keeps at most one question image in the DOM").toBeLessThanOrEqual(1);
    const qn = await host.evaluate(() => document.querySelector("[data-prompt]")?.textContent ?? "");
    const m = qn.replace(/\n/g, " ").match(/Câu\s*(\d+)/);
    if (m && Number(m[1]) !== lastI) { lastI = Number(m[1]);  if (lastI % 5 === 0) hostPeak = Math.max(hostPeak, await heap(host)); }
  });
  const phone1 = await heap(phone);
  const host1 = await heap(host);
  console.log(`phone heap ${phone0.toFixed(1)} → ${phone1.toFixed(1)} MB; host heap ${host0.toFixed(1)} → ${host1.toFixed(1)} MB (peak sample ${hostPeak.toFixed(1)})`);
  expect(phone1 - phone0, "phone heap growth over 20 image questions (MB)").toBeLessThan(6);
  // the app's own ground, the picture of the hall and the player's model are fine; nothing of the quiz is
  expect(phoneReqs.filter((r) => r.url.includes("/m/") || (r.type === "image" && !/\/(icon\.svg|ground\/[a-z]+-m\.webp|3d\/(cut|sprite|map)\/[\w-]+\.webp)$/.test(r.url)) || r.type === "media")).toEqual([]);
  expect(hostMedia).toHaveLength(1); // one media pack per game
  // 20 decoded 480×360 bitmaps are ≈ 14 MB; keeping them would show here
  expect(host1 - host0, "host heap growth (MB)").toBeLessThan(25);
  await expect(host.locator('img[src^="blob:"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
