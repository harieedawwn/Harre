// Text against what is really painted behind it, in 8 colours × 5 grounds: the built app's own stylesheet and pictures, pixels read from screenshots.
// Needs the app on $BASE_URL (default http://127.0.0.1:8787). Exits 1 when the worst 1% of pixels under a text falls under 4.5:1.
import { chromium } from "playwright";
import { THEME_COLORS, THEME_GROUNDS } from "../packages/core/src/theme.ts";
const B = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const lab = await b.newPage();
const c2 = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const SOLID = [["ink on tile", "--ink", "--g1"], ["ink on panel", "--ink", "--g2"], ["ink-2 on sheet", "--ink-2", "--g0"], ["ink-2 on panel", "--ink-2", "--g1"], ["muted on sheet", "--muted", "--g0"], ["low timer on sheet", "--low", "--g0"], ["button", "--bg", "--ink"],
  ...[1, 2, 4, 5, 6].map((i) => [`white on answer ${i}`, "#fff", `--c${i}`]), ["white on right answer", "#fff", "--win-solid"]];
let bad = 0, n = 0, low = 99, lowName = "";
const seen = (name, r, min = 4.5) => { n++; if (r < low) { low = r; lowName = name; } if (r < min) { bad++; console.log(`FAIL ${r.toFixed(2)} ${name}`); } };
/** contrast of `fg` with the 1st and 99th percentile of the picture's luminance, whichever is worse */
const worst = (buf, fg) => lab.evaluate(async ([src, fg]) => {
  const im = new Image(); im.src = src; await im.decode();
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), L = (d, i) => 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]);
  const d = x.getImageData(0, 0, c.width, c.height).data, all = [];
  for (let i = 0; i < d.length; i += 16) all.push(L(d, i));
  all.sort((a, b) => a - b);
  const t = L(fg, 0), r = (l) => (Math.max(t, l) + 0.05) / (Math.min(t, l) + 0.05);
  return Math.min(r(all[Math.floor(all.length * 0.01)]), r(all[Math.floor(all.length * 0.99)]));
}, [`data:image/png;base64,${buf.toString("base64")}`, fg]);
await Promise.all([["wide", 960, 540, "/host"], ["tall", 360, 640, "/"]].map(async ([size, width, height, url]) => {
  const p = await b.newPage({ viewport: { width, height } });
  await p.goto(B + url);
  await p.evaluate(() => { document.body.innerHTML = '<div id="t" class="lite gr" style="position:fixed;inset:0"><div id="dm" class="dim"></div><i id="s"></i></div>'; });
  for (const theme of ["dark", "light"]) for (const color of THEME_COLORS) for (const ground of THEME_GROUNDS) {
    if (theme === "light" && size === "tall") continue; // the light sheet is a projector setting
    const rgb = await p.evaluate(([theme, color, ground, solid]) => {
      const d = document.documentElement.dataset; d.color = color; d.ground = ground; if (theme === "light") d.theme = theme; else delete d.theme;
      const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), el = document.getElementById("s");
      const read = (v) => { el.style.color = v.startsWith("--") ? `var(${v})` : v; c.clearRect(0, 0, 1, 1); c.fillStyle = getComputedStyle(el).color; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
      return { g0: read("--g0"), ink: read("--ink"), ink2: read("--ink-2"), solid: solid.map(([k, a, b]) => [k, read(a), read(b)]), amber: read("--c3") };
    }, [theme, color, ground, SOLID]);
    if ((rgb.g0[1] > 200) !== (theme === "light")) { bad++; console.log(`FAIL ${theme} sheet is rgb(${rgb.g0})`); } // the switch really switches
    const name = `${size} ${theme} ${color}/${ground}`;
    if (ground === THEME_GROUNDS[0] && size === "wide") for (const [k, a, z] of rgb.solid) {
      const l = (q) => 0.2126 * c2(q[0] / 255) + 0.7152 * c2(q[1] / 255) + 0.0722 * c2(q[2] / 255), [x, y] = [l(a), l(z)];
      seen(`${name}: ${k}`, (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), k.startsWith("low") ? 3 : 4.5); // the timer is 64px
    }
      // answer C is the one yellow: white on its tile (700 weight, soft shadow) 2.6, on its letter block (20% black over it) 4
      const amber = rgb.amber, l = (q) => 0.2126 * c2(q[0] / 255) + 0.7152 * c2(q[1] / 255) + 0.0722 * c2(q[2] / 255), white = (q) => 1.05 / (l(q) + 0.05);
      seen(`${name}: white on answer 3 tile`, white(amber), 2.6);
      seen(`${name}: white on answer 3 letter block`, white(amber.map((v) => v * 0.8)), 4);
    await p.waitForLoadState("networkidle");
    for (const soft of [false, true]) {
      if (soft && theme === "light") continue;
      await p.evaluate((soft) => document.getElementById("dm").toggleAttribute("data-soft", soft), soft);
      const clip = theme === "light" ? { x: 40, y: 40, width: width - 80, height: height - 80 } : undefined;
      const shot = await p.screenshot({ clip });
      seen(`${name}${soft ? " soft" : ""}: ink on ground`, await worst(shot, rgb.ink));
      seen(`${name}${soft ? " soft" : ""}: ink-2 on ground`, await worst(shot, rgb.ink2));
    }
  }
}));
console.log(`${n} pairs, ${bad} under the limit, lowest ${low.toFixed(2)} (${lowName})`);
await b.close();
process.exit(bad ? 1 : 0);
