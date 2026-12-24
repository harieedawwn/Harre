// Screens without playing a game: node tools/ui_shots.mjs <outdir> <WxH> <light|dark> host:lobby,play:pads,page:home [textScale]
// Needs a build and a server on :8787 (npm run dev, in the background). Then tile with tools/contact_sheet.py.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { HOST, PLAY, PAGES, context, open } from "../apps/web/e2e/states.ts";
const { chromium } = createRequire(new URL("../apps/web/package.json", import.meta.url))("@playwright/test");
const [out, size, theme, list, textScale = "1"] = process.argv.slice(2);
const [width, height] = size.split("x").map(Number);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
const names = list.split(",").flatMap((n) => (n === "host:*" ? Object.keys(HOST).map((k) => `host:${k}`) : n === "play:*" ? Object.keys(PLAY).map((k) => `play:${k}`) : [n]));
const one = async (n) => {
  const [kind, id] = n.split(":");
  const ctx = await context(b, { width, height, theme, textScale: Number(textScale) }, kind === "host", id !== "home");
  try {
    let page;
    if (kind === "page") {
      page = await ctx.newPage();
      if (id === "name") await page.routeWebSocket(/\/ws\//, () => {});
      await page.goto(PAGES[id]);
      if (id === "chooser") await page.locator("[data-primary]").click();
    } else page = (await open(ctx, kind, (kind === "host" ? HOST : PLAY)[id])).page;
    page.on("pageerror", (e) => console.log(n, e.message));
    await page.waitForTimeout(Number(process.env.WAIT ?? 700));
    await page.screenshot({ path: `${out}/${kind}-${id}.png` });
  } catch (e) { console.log("FAIL", n, String(e).slice(0, 200)); }
  await ctx.close();
};
for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map(one));
await b.close();
