/** The quiz screens of host/live with mock rooms: opens one case, stopped at 0 s. `window.liveStep(s)` runs the world on. Used by scenes.mjs and flicker.mjs. */
import { browse, serve } from "./page.mjs";

process.env.BASE_URL = new URL(await serve()).origin;
process.env.HOST_PAGE = "/host.html";
const { HOST, context, open, people } = await import("../../apps/web/e2e/states.ts");
const W = [1600, 900], N = [1024, 768], P = [820, 1180];
/** a real class list: family name, middle, given name; two pairs share the last word */
const GIVEN = "Bảo An,Quỳnh Anh,Minh Châu,Đức Duy,Thuỳ Dương,Tiến Đạt,Hương Giang,Gia Hân,Trung Hiếu,Khánh Hoà,Gia Huy,Quốc Khánh,Đăng Khoa,Tuấn Kiệt,Thanh Lam,Khánh Linh,Phương Linh,Hoàng Long,Xuân Mai,Nhật Minh,Trà My,Hoài Nam,Kim Ngân,Bảo Ngọc,Thảo Nguyên,Yến Nhi,Tâm Như,Tấn Phát,Hồng Phúc,Minh Quân,Diễm Quỳnh,Thái Sơn,Anh Tài,Phương Thảo,Thu Thảo,Minh Thư,Cẩm Tiên,Quang Trí,Bảo Trân,Thanh Trúc,Anh Tuấn,Phương Uyên,Quang Vinh,Tường Vy,Như Ý".split(",");
const FAMILY = "Nguyễn,Trần,Lê,Phạm,Huỳnh,Võ,Đặng,Bùi".split(",");
const pupils = (n) => people(n).map((p, i) => ({ ...p, name: `${FAMILY[i % 8]} ${GIVEN[i % 45]}` }));
const crowd = (n) => () => ({ ...HOST.lobby(), players: pupils(n) });
export { HOST, pupils };
const { CASES } = await import("./scenes-cases.mjs");
export const cases = CASES({ HOST, people, pupils, crowd, W, N, P });
export const browser = browse;

/** `c` = a case or its name */
export async function openCase(browser, c, { scale = 1, size } = {}) {
  if (typeof c === "string") c = cases.find((x) => x.name === c);
  const [width, height] = size ?? c.size ?? W;
  const ctx = await context(browser, { width, height, dpr: scale, motion: c.motion ?? "high", theme: c.theme ?? "dark" }, true);
  try {
    // a rare moment leaves by itself after 3 s: here it waits for the picture
    if (c.hold) await ctx.addInitScript(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => (ms === 3000 || ms === 5000 ? 0 : st(f, ms, ...a)); });
    // `from` = the view before, or a list of them
    const before = c.from ? [c.from].flat() : [];
    const { page, push } = await open(ctx, "host", before[0] ?? c.view, "?gl");
    if (before.length) {
      await page.locator("[data-primary]").first().waitFor(); // the room is connected: a push before that would be lost
      for (const v of [...before.slice(1), c.view]) {
        await page.waitForTimeout(c.settle ?? 900);
        push(v());
      }
    }
    await page.waitForFunction((k) => window.live?.kind === k, c.kind, { timeout: 60_000 });
    await page.evaluate(() => {
      window.live.stage.run(false);
      window.live.scene.free = true; // the race follows the room's clock: here it is moved by hand
      if (devicePixelRatio > 2) window.live.stage.renderer.setPixelRatio(devicePixelRatio); // the stage itself stops at its own limit
      window.liveStep = (dt, draw = true) => {
        const st = window.live.stage;
        for (let i = 0, n = Math.round(dt * 30); i < n; i++) st.time += 1 / 30, st.hooks.forEach((f) => f(1 / 30, st.time)), st.director.update(1 / 30);
        if (draw) st.step(0); // draw once
        else st.hooks.forEach((f) => f(0, st.time)), st.director.update(0);
      };
    });
    await page.waitForTimeout(c.dom ?? 500);
    return { page, width, height, close: () => ctx.close() };
  } catch (e) {
    await ctx.close();
    throw e;
  }
}
