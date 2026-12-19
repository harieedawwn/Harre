// Prints every text/background pair of the locked design in both themes; exits 1 if any < 4.5:1 (3:1 for large text).
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const css = readFileSync(new URL("../apps/web/src/ui/tokens.css", import.meta.url), "utf8");
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const p = await b.newPage();
await p.setContent(`<style>${css}</style><body></body>`);
const pairs = [
  ["ink on bg", "var(--ink)", "var(--bg)"], ["ink-2 (header) on bg", "var(--ink-2)", "var(--bg)"], ["muted on bg", "var(--muted)", "var(--bg)"], ["ink on surf", "var(--ink)", "var(--surf)"], ["muted on surf", "var(--muted)", "var(--surf)"],
  ["red timer on bg", "var(--c1)", "var(--bg)", 3],
  ...[1, 2].map((i) => [`white on c${i} (lit tile 32px/600 = large)`, "#fff", `var(--c${i})`, 3]),
  ["on3 on c4 (green tile, dark theme)", "var(--on3)", "var(--c4)", 3],
  ["on3 on c3 (amber tile)", "var(--on3)", "var(--c3)"],
  ...[1, 2, 3, 4].map((i) => [`ink on idle tile c${i}`, "var(--ink)", `color-mix(in oklch,var(--c${i}) 16%,var(--bg))`]),
  ["white on tag bg (win darkened 30%)", "#fff", "color-mix(in oklch,var(--win) 70%,black)"],
  ["ink on player chip", "var(--ink)", "color-mix(in oklch,var(--c2) 14%,var(--bg))"],
];
let bad = 0;
for (const theme of ["light", "dark"]) {
  await p.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
  for (const [name, fg, bg, min = 4.5] of pairs) {
    const r = await p.evaluate(([fg, bg]) => {
      const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const el = document.createElement("div"); document.body.append(el);
      const rgb = (v) => { el.style.color = v; const col = getComputedStyle(el).color; c.clearRect(0, 0, 1, 1); c.fillStyle = "#000"; c.fillStyle = col; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
      const lum = ([r, g, b]) => { const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const a = lum(rgb(fg)), d = lum(rgb(bg)); el.remove();
      return (Math.max(a, d) + 0.05) / (Math.min(a, d) + 0.05);
    }, [fg, bg]);
    const ok = r >= min; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${theme.padEnd(5)} ${r.toFixed(2).padStart(5)} (min ${min}) ${name}`);
  }
}
await b.close(); process.exit(bad ? 1 : 0);
