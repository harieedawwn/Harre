// Which font really draws each text? node tools/fonts_check.mjs   (build + server on :8787, like tools/ui_shots.mjs)
// Lists every element whose glyphs come from a font that is not ours, on every mock state. Exit 1 when any is found.
import { createRequire } from "node:module";
import { HOST, PLAY, PAGES, context, open } from "../apps/web/e2e/states.ts";
const { chromium } = createRequire(new URL("../apps/web/package.json", import.meta.url))("@playwright/test");
const OK = /^(Archivo|KaTeX)/;
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
const bad = new Map();
const names = [...Object.keys(HOST).map((k) => ["host", k]), ...Object.keys(PLAY).map((k) => ["play", k]), ...Object.keys(PAGES).map((k) => ["page", k])];
const one = async ([kind, id]) => {
  const ctx = await context(b, { width: kind === "play" ? 390 : 1440, height: 844, theme: "dark", textScale: 1 }, kind === "host", id !== "home");
  try {
    let page;
    if (kind === "page") { page = await ctx.newPage(); await page.goto(PAGES[id]); if (id === "chooser") await page.locator("[data-primary]").click(); }
    else page = (await open(ctx, kind, (kind === "host" ? HOST : PLAY)[id])).page;
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
    const walk = async (n) => {
      if ((n.children ?? []).some((c) => c.nodeType === 3 && c.nodeValue.trim())) {
        const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: n.nodeId }).catch(() => ({ fonts: [] }));
        for (const f of fonts) if (!OK.test(f.familyName)) {
          const cls = n.attributes?.[n.attributes.indexOf("class") + 1] ?? "", text = n.children.filter((c) => c.nodeType === 3).map((c) => c.nodeValue).join("").trim().slice(0, 28);
          const { computedStyle: cs } = await cdp.send("CSS.getComputedStyleForNode", { nodeId: n.nodeId });
          const v = (k) => cs.find((c) => c.name === k)?.value;
          const key = `${n.nodeName.toLowerCase()}.${cls.slice(0, 30)} | ${v("font-weight")} ${v("font-family")?.slice(0, 26)} → ${f.familyName}`;
          const e = bad.get(key) ?? { text, at: new Set() }; e.at.add(`${kind}:${id}`); bad.set(key, e);
        }
      }
      for (const c of n.children ?? []) if (!["SCRIPT", "STYLE", "HEAD"].includes(c.nodeName)) await walk(c);
    };
    await walk(root);
  } catch (e) { console.log("FAIL", kind, id, String(e).slice(0, 120)); }
  await ctx.close();
};
for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map(one));
await b.close();
for (const [k, e] of bad) console.log(`${k}  "${e.text}"  [${[...e.at].slice(0, 4).join(" ")}${e.at.size > 4 ? ` +${e.at.size - 4}` : ""}]`);
console.log(`${bad.size} wrong fonts in ${names.length} states`);
process.exit(bad.size ? 1 : 0);
