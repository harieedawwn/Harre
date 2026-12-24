// Which font really draws each text? node tools/fonts_check.mjs   (build + server on :8787, like tools/ui_shots.mjs)
// Lists every element whose glyphs come from a font that is not ours: every mock state, what a press opens (PANELS), the wardrobe's
// tabs, the notes over a lost line, and with 3D the name tags, a rare moment and the film. Exit 1 when any is found.
//   --slow   the font files arrive 3 s late; looks after they have arrived
//   --title  also lists native tooltips (title="…"), which the system draws in its own font
import { createRequire } from "node:module";
import { HOST, PANELS, PLAY, PAGES, context, open } from "../apps/web/e2e/states.ts";
const { chromium } = createRequire(new URL("../apps/web/package.json", import.meta.url))("@playwright/test");
const OK = /^(Archivo|KaTeX)/;
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
const bad = new Map();
const slow = process.argv.includes("--slow"), titles = process.argv.includes("--title");
const LIVE = {
  tags: { kind: "host", view: PANELS.pickerLobby.view, query: "?gl", wait: "[data-ready=true]" },
  rare3d: { kind: "host", view: HOST.rare_solo, query: "?gl", wait: "[data-live][data-on]" },
  film: { kind: "host", view: HOST.lobby, then: HOST.podium, query: "?gl", wait: "[data-live=film][data-on]" },
  wardrobe: { kind: "play", view: PLAY.lobby, act: async (p) => { await p.getByRole("button", { name: "Đổi đồ" }).click(); for (const b of await p.getByRole("tab").all()) await b.click(); } },
  lostLine: { kind: "host", view: HOST.lobbyWatch, act: (p) => p.context().setOffline(true) },
};
const names = [...Object.keys(PANELS).map((k) => ["panel", k]), ...Object.keys(LIVE).map((k) => ["live", k]),...Object.keys(HOST).map((k) => ["host", k]), ...Object.keys(PLAY).map((k) => ["play", k]), ...Object.keys(PAGES).map((k) => ["page", k])];
const one = async ([kind, id]) => {
  const x = kind === "panel" ? { ...PANELS[id], query: "?flat" } : kind === "live" ? LIVE[id] : null;
  const phone = (x?.kind ?? kind) === "play", gl = kind === "live" && !phone;
  const ctx = await context(b, { width: phone ? 390 : gl ? 640 : 1440, height: gl ? 400 : 844, theme: "dark", textScale: 1, motion: gl ? "high" : "off" }, !phone && kind !== "page", id !== "home");
  if (slow) await ctx.route("**/*.woff2", async (r) => { await new Promise((ok) => setTimeout(ok, 3000)); await r.continue(); });
  try {
    let page;
    if (kind === "page") { page = await ctx.newPage(); await page.goto(PAGES[id]); if (id === "chooser") await page.locator("[data-primary]").click(); }
    else if (x) {
      const o = await open(ctx, x.kind, x.view, x.query);
      page = o.page;
      await page.waitForTimeout(500);
      if (x.then) { await page.locator("[data-primary]").waitFor(); o.push(x.then()); }
      if (x.wait) await page.locator(x.wait).first().waitFor({ timeout: 25000 });
      await x.act?.(page);
    } else page = (await open(ctx, kind, (kind === "host" ? HOST : PLAY)[id])).page;
    if (slow) await page.waitForTimeout(3300);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900);
    if (titles) for (const s of await page.evaluate(() => [...document.querySelectorAll("[title]")].map((e) => `${e.tagName.toLowerCase()} "${e.title.slice(0, 40)}"`))) bad.set(`tooltip ${s}`, { text: "", at: new Set([`${kind}:${id}`]) });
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
  } catch (e) { bad.set(`FAIL ${kind} ${id}`, { text: String(e).slice(0, 160), at: new Set() }); }
  await ctx.close();
};
// a pool: one slow 3D state does not hold up the others; late files are mostly waiting
const queue = [...names];
await Promise.all(Array.from({ length: slow ? 9 : 5 }, async () => { for (let n = queue.shift(); n; n = queue.shift()) await one(n); }));
await b.close();
for (const [k, e] of bad) console.log(`${k}  "${e.text}"  [${[...e.at].slice(0, 4).join(" ")}${e.at.size > 4 ? ` +${e.at.size - 4}` : ""}]`);
console.log(`${bad.size} wrong fonts in ${names.length} states`);
process.exit(bad.size ? 1 : 0);
