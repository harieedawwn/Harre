/** /cine.html for the tools: a scene (film.classic …, SCENES in host/film/page.tsx), who is in it, how many, which nature. */
export const FILMS = ["classic", "close", "even", "comeback", "runaway", "team", "none"];
import { serve } from "./page.mjs";

/** opens /cine.html stopped at 0 s; `window.live` as on the quiz screens */
export async function openCine(browser, { scene = "film.classic", n = 12, as = "confident", p = 0, code, color = "plum", size = [1600, 900], four = false, dpr = 1, weak = false } = {}) {
  const url = new URL(await serve()).origin;
  // the page has a bar of controls under the picture: the window is taller, the picture is what is asked for
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr }), page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("  pageerror:", String(e.stack ?? e).slice(0, 600)));
  page.on("console", (m) => { if (m.type() === "error" || /THREE/.test(m.text())) console.log("  page:", m.text().slice(0, 600)); });
  await page.goto(`${url}/cine.html?gl&hold&scene=${scene}&n=${n}&slow=${weak ? "on" : "off"}&as=${as}&p=${p}&color=${color}${code ? `&code=${code}` : ""}${four ? "&size=4:3" : ""}`);
  // tools look at the picture alone
  await page.addStyleTag({ content: "main{padding:0!important;gap:0!important;grid-template-rows:1fr!important}main>:not(:first-child){display:none!important}" });
  await page.waitForFunction(() => !!window.live && document.querySelector("[data-live][data-on]"), null, { timeout: 60_000 });
  await page.evaluate(() => {
    window.live.stage.run(false);
    window.liveStep = (dt) => { const st = window.live.stage; for (let i = 0, n = Math.round(dt * 60); i < n; i++) st.hooks.forEach((f) => f(1 / 60, st.time)); st.step(0); };
    // straight to a second, words and all
    window.liveAt = (t) => { const s = window.live.scene; s.t = t; s.next = 1e9; s.show(t); s.s.onTime(t, s.shot, s.x); s.done = true; window.live.stage.step(0); };
  });
  await page.waitForTimeout(400);
  return { page, close: () => ctx.close() };
}
