/** Every host and phone state (mock views, 45 long Vietnamese names) × theme × size: axe (contrast, names, roles), overflow, console. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { assertNoOverflowOrClip } from "../../../tools/qa-fixture";
import { watch } from "./m1.helpers";
import { ASKS, HOST, PAGES, PANELS, PLAY, context, open } from "./states";

test.describe.configure({ mode: "parallel" });
const SIZES = [[1920, 1080], [1600, 900], [1366, 768], [1024, 768], [820, 1180], [320, 568], [360, 640], [640, 360], [390, 844]] as const;

/** text cut by a box that clips it, or painted outside the screen with no way to scroll to it */
const cut = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      if (!n.textContent!.trim() || el.closest("[inert],svg,.katex,[aria-hidden=true],script,style,option,textarea") || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      if (getComputedStyle(el).clipPath.startsWith("inset(50%")) continue; // screen readers only
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect(), slack = r.height * 0.2 + 1; // line boxes are taller than the glyphs
      if (!r.width) continue;
      let box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, ok = false;
      for (let p: HTMLElement | null = el; p && !ok; p = p.tagName === "DIALOG" ? null : p.parentElement) { // a dialog is in the top layer: nothing around it cuts it
        const cs = getComputedStyle(p);
        if (cs.textOverflow === "ellipsis" || cs.webkitLineClamp !== "none" || /auto|scroll/.test(cs.overflowX + cs.overflowY)) ok = true;
        else if (/hidden|clip/.test(cs.overflowX + cs.overflowY)) {
          const b = p.getBoundingClientRect();
          box = { left: Math.max(box.left, b.left), top: Math.max(box.top, b.top), right: Math.min(box.right, b.right), bottom: Math.min(box.bottom, b.bottom) };
        }
      }
      if (!ok && (r.left < box.left - 2 || r.right > box.right + 2 || r.top < box.top - slack || r.bottom > box.bottom + slack)) out.push(`cut "${n.textContent!.slice(0, 40)}" text ${[r.left, r.top, r.right, r.bottom].map(Math.round)} box ${[box.left, box.top, box.right, box.bottom].map(Math.round)}`);
    }
    return out.slice(0, 4);
  });

async function check(page: Page, name: string, bad: string[]) {
  await page.waitForTimeout(90);
  await page.locator("[data-testid=prints],[data-stage],main").first().waitFor({ timeout: 5000 }).catch(() => {}); // lazy screens
  const blank = await page.evaluate(() => !(document.querySelector<HTMLElement>("[data-testid=prints],[data-stage],main")?.innerText.trim()));
  if (blank) bad.push(`${name}: blank`);
  await assertNoOverflowOrClip(page).catch((e: Error) => bad.push(`${name}: ${e.message.replace(/\s+/g, " ").slice(0, 260)}`));
  for (const c of await cut(page)) bad.push(`${name}: ${c}`);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).exclude("[inert]").analyze();
  for (const v of r.violations) bad.push(`${name}: ${v.id} ${v.nodes.slice(0, 2).map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" | ").slice(0, 300)}`);
}

for (const [width, height] of SIZES)
  for (const theme of ["light", "dark"] as const)
    for (const [kind, views] of [["host", HOST], ["play", PLAY]] as const) {
      const scales = kind === "host" && width === 1600 ? [1, 1.5] : [1];
      for (const textScale of scales)
        test(`${kind} ${width}x${height} ${theme}${textScale > 1 ? " big text" : ""}`, async ({ browser }) => {
          const bad: string[] = [];
          const ctx = await context(browser, { width, height, theme, textScale }, kind === "host");
          const names = Object.keys(views).filter((n) => n.startsWith(process.env.SWEEP ?? "")); // SWEEP=cup: only these states
          const { page, push } = await open(ctx, kind, views[names[0]!]!);
          watch(page, kind, bad);
          await page.waitForTimeout(700); // fonts and lazy screens
          for (const n of names) {
            push(views[n]!());
            await page.waitForTimeout(n === names[0] ? 0 : 60);
            await check(page, n, bad);
          }
          await ctx.close();
          expect(bad).toEqual([]);
        });
    }

// tug: every kind of question in full on the phone, then a wrong answer with the right one shown
for (const [width, height] of [...SIZES, [568, 320]] as const)
  test(`questions on the phone ${width}x${height}`, async ({ browser }) => {
    const bad: string[] = [];
    const ctx = await context(browser, { width, height }, false);
    const { page, push } = await open(ctx, "play", ASKS.short!.view);
    page.setDefaultTimeout(4000);
    watch(page, "phone", bad);
    await page.getByTestId("ask").waitFor();
    const fits = async (n: string) => bad.push(...(await page.evaluate((n) => {
      const out: string[] = [], box = document.querySelector<HTMLElement>("[data-testid=ask] > :nth-child(2)")!;
      if (box.scrollHeight > box.clientHeight + 1) out.push(`${n}: answers scroll, ${box.scrollHeight} in ${box.clientHeight}`);
      for (const b of document.querySelectorAll("[data-testid=ask] button")) { const r = b.getBoundingClientRect(); if (r.height < 43.5) out.push(`${n}: a button ${r.height} px high`); }
      return out;
    }, n)));
    for (const [n, x] of Object.entries(ASKS)) {
      push(x.view());
      await page.waitForTimeout(500); // KaTeX, pictures; taps in the first 0.35 s do not count
      await check(page, n, bad);
      if (x.normal) await fits(n);
      const pads = page.locator("[data-pad]"), img = page.getByTestId("ask-img"), type = await page.getByTestId("ask").getAttribute("data-type");
      if (type === "text") await page.getByRole("textbox").fill("Nghệ An");
      else if (type === "pinpoint") await img.click({ position: { x: 20, y: 20 } });
      else if (type === "order") for (const i of [3, 1, 0, 2]) await pads.nth(i).click();
      else await pads.nth(1).click();
      if (type !== "choice") await page.locator("[data-confirm]").click();
      await page.locator("[data-next]").waitFor().catch(() => bad.push(`${n}: no result`));
      await check(page, `${n} wrong`, bad);
      if (x.normal) await fits(`${n} wrong`);
      const next = await page.locator("[data-next]").boundingBox();
      if (!next || next.y + next.height > height) bad.push(`${n}: "next" outside`);
      await page.waitForTimeout(100);
      await page.locator("[data-next]").click();
      await page.locator("[data-next]").waitFor({ state: "detached" }).catch(() => bad.push(`${n}: "next" does nothing`));
    }
    await ctx.close();
    expect(bad).toEqual([]);
  });

// panels, dialogs and what a press opens; the picker plays its flat version here
for (const [width, height] of [[1600, 900], [1366, 768], [1024, 768], [360, 640]] as const)
  test(`panels ${width}x${height}`, async ({ browser }) => {
    const bad: string[] = [];
    for (const [n, x] of Object.entries(PANELS)) {
      const ctx = await context(browser, { width, height }, x.kind === "host");
      const { page } = await open(ctx, x.kind, x.view, "?flat");
      page.setDefaultTimeout(6000);
      watch(page, n, bad);
      await page.waitForTimeout(500);
      await x.act?.(page).catch((e: Error) => bad.push(`${n}: ${e.message.slice(0, 200)}`));
      await page.waitForTimeout(200);
      await check(page, n, bad);
      await ctx.close();
    }
    expect(bad).toEqual([]);
  });

for (const [width, height] of SIZES)
  for (const theme of ["light", "dark"] as const)
    test(`pages ${width}x${height} ${theme}`, async ({ browser }) => {
      const bad: string[] = [];
      const ctx = await context(browser, { width, height, theme }, false);
      for (const [n, url] of Object.entries(PAGES)) {
        const page = await ctx.newPage();
        watch(page, n, bad);
        if (n === "name") await page.routeWebSocket(/\/ws\//, () => {});
        await page.goto(url);
        await page.waitForTimeout(500);
        if (n === "chooser") await page.locator("[data-primary]").click();
        await check(page, n, bad);
        await page.close();
      }
      await ctx.close();
      expect(bad).toEqual([]);
    });
