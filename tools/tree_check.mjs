#!/usr/bin/env node
/**
 * The tree of the duels on the built app, 2 to 32 people, at the start of every round and at the end, with the longest names:
 * nothing overlaps, nothing is cut off or outside, names keep their size. node tools/tree_check.mjs [n,n…]   Needs `npm run build` and the server on :8787.
 */
import { createRequire } from "node:module";
const { context, open, cup, cupTree } = await import("../apps/web/e2e/states.ts");
const { chromium } = createRequire(new URL("../apps/web/package.json", import.meta.url))("@playwright/test");
const only = process.argv[2]?.split(",").map(Number), SIZES = [[1280, 720], [1024, 768], [1920, 1080]];
/** as names come in a class: long ones, some who share the given name (then more of the name is shown), one without a space, one with a number */
const NAMES = ["Nguyễn Hoàng Phương Uyên", "Trần Thị Phương Uyên", "Nguyễn Trường Giang", "Khuất Duy Nghiêng", "Alexandrovichkonstantin", "Lê Ngọc Khánh Quỳnh", "Phạm Đức Minh Trường", "Huỳnh Nguyễn Khương", "Bùi Gia Huy", "Vũ An", "Đỗ Quỳnh Như", "Đặng Vũ Thiên Phước", "Lương Thuỳ Trang", "Trịnh Trường Giang", "Nguyễn Thị Thuỳ Trang", "Học sinh số 12", "Phan Thanh Thương", "Hồ Nguyễn Phương Nghi", "Ngô Quang Khương", "Dương Thị Mỹ Nhung", "Tạ Quang Thắng", "Mai Khánh Quỳnh", "Đoàn Nhật Trường", "Lý Thành Phượng", "Châu Ngọc Hương", "Võ Hoàng Thương", "Hoàng Gia Huy", "Nguyễn Bảo Châu", "Cao Minh Triết", "Từ Thiện Nhân", "Đinh Thị Hồng Nhung", "Quách Tuấn Nghĩa"];
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
let bad = 0, seen = 0, least = 99;
await Promise.all(SIZES.map(async ([width, height]) => {
  const ctx = await context(b, { width, height, motion: "off" }, true), { page, push } = await open(ctx, "host", () => cup("bracket"));
  page.on("pageerror", (e) => (bad++, console.log("ERROR", e.message)));
  await page.getByTestId("bracket").waitFor();
  await page.waitForTimeout(500);
  for (let n = 2; n <= 32; n++) {
    if (only && !only.includes(n)) continue;
    const tree = cupTree(n, 0), sizes = tree.rounds.map((r) => r.matches.filter((m) => m.by !== "bye").length), stops = [0];
    for (const x of sizes) stops.push(stops.at(-1) + x);
    for (const third of n > 3 ? [false, true] : [false])
      for (const done of stops) {
        const end = done === stops.at(-1), v = cup(end ? "advance" : "bracket", { ...cupTree(n, done + Number(third && end), { third }) }), nm = (x) => { if (x) x.name = NAMES[Number(/pl(\d+)x/.exec(x.id)[1]) % NAMES.length] ; };
        for (const r of v.rounds) for (const m of r.matches) nm(m.a), nm(m.b);
        if (v.third) nm(v.third.a), nm(v.third.b);
        push(v);
        await page.waitForFunction((k) => document.querySelectorAll("[data-spot] [data-card]").length === k, [...v.rounds.flatMap((r) => r.matches.flatMap((m) => (m.by === "bye" ? [] : [m.a, m.b]))), v.third?.a, v.third?.b, end || null].filter(Boolean).length, { timeout: 5000 }).catch(() => (bad++, console.log(`${width} n=${n} done=${done}: wrong number of portraits`)));
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const res = await page.evaluate(() => {
          const out = [], items = [], world = document.querySelector("[data-testid=bracket]").getBoundingClientRect(), k = world.width / document.querySelector("[data-testid=bracket]").offsetWidth;
          const add = (id, kind, r) => items.push({ id, kind, l: r.left, t: r.top, r: r.right, b: r.bottom });
          let px = 99;
          for (const el of document.querySelectorAll("[data-spot]")) {
            add(el.dataset.spot, "frame", el.getBoundingClientRect());
            const name = el.querySelector("[data-name]");
            if (!name) continue;
            const g = document.createRange();
            px = Math.min(px, parseFloat(getComputedStyle(name).fontSize) * k);
            const box = name.getBoundingClientRect();
            for (const line of name.firstElementChild.children) { g.selectNodeContents(line); const r = g.getBoundingClientRect(), pad = r.height * 0.12; add(el.dataset.spot, "name", { left: r.left, right: r.right, top: r.top + pad, bottom: r.bottom - pad }); if (r.top < box.top - 3 || r.bottom > box.bottom + 3 || r.left < box.left - 3 || r.right > box.right + 3) out.push(`name leaves its box: ${el.dataset.spot} "${name.textContent.trim()}"`); }
          }
          for (const el of document.querySelectorAll("[data-testid=bracket] :is(header h1,header p,h2)")) add(el.textContent.slice(0, 20), "head", el.getBoundingClientRect());
          for (const a of items) if (a.l < world.left - 1 || a.r > world.right + 1 || a.t < world.top - 1 || a.b > world.bottom + 1) out.push(`outside: ${a.kind} ${a.id}`);
          for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i], c = items[j]; if (a.id === c.id && a.kind === c.kind) continue; const w = Math.min(a.r, c.r) - Math.max(a.l, c.l), h = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (w > 1.5 && h > 1.5) out.push(`${a.kind} ${a.id} over ${c.kind} ${c.id} (${w.toFixed(0)}×${h.toFixed(0)})`); }
          // a line may touch the frame it belongs to, never a name
          for (const p of document.querySelectorAll("[data-way]")) { const m = p.getScreenCTM(), len = p.getTotalLength(); for (let d = 0; d <= len; d += 8) { const q = p.getPointAtLength(d).matrixTransform(m), hit = items.find((x) => x.kind !== "frame" && q.x > x.l + 1 && q.x < x.r - 1 && q.y > x.t + 1 && q.y < x.b - 1); if (hit) { out.push(`line ${p.dataset.way} through ${hit.kind} ${hit.id}`); break; } } }
          const f = (s) => document.querySelector(`[data-spot="${s}"]`)?.offsetWidth ?? 0, all = [...document.querySelectorAll("[data-spot]")].filter((e) => e.dataset.spot !== "top").map((e) => e.offsetWidth);
          if (f("top") < Math.max(...all)) out.push("the middle is not the largest");
          return { out, px };
        });
        seen++;
        if (width === 1280) least = Math.min(least, res.px);
        if (width === 1280 && res.px < 16) res.out.push(`names only ${res.px.toFixed(1)} px`);
        if (res.out.length) bad++, console.log(`${width}×${height} n=${n} done=${done}${third ? " third" : ""}: ${res.out.length}: ${res.out.slice(0, 4).join(" | ")}`);
      }
  }
  await ctx.close();
}));
await b.close();
console.log(`${seen} trees, smallest name at 1280 × 720: ${least.toFixed(1)} px, ${bad ? `${bad} with problems` : "ok"}`);
process.exit(bad ? 1 : 0);
