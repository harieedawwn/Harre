// Avatar cut-outs as transparent WebP: npx vite --port 5199 (in apps/web, background), then node tools/3d/cut.mjs [id…]
// Add a line to CAST for a new picture. No need to look at each file: tile them with tools/contact_sheet.py.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, unlinkSync } from "node:fs";
const { chromium } = createRequire(new URL("../../apps/web/package.json", import.meta.url))("@playwright/test");
const OUT = new URL("../../apps/web/public/3d/cut/", import.meta.url).pathname;
// id, avatar code, clip, seconds into it, expression, heading
const CAST = [
  ["aodai", "11h08000", "Pose_Cool", 1.2, "smug", 0.25],
  ["bomber", "02104030", "Pose_Hero", 1.2, "smile", -0.2],
  ["ninja", "0310d300", "Pose_Peace", 1.2, "wink", 0.2],
  ["hanbok", "10e1i000", "Pose_Proud", 1.2, "smile", -0.3],
  ["rock", "0165u006", "Dance_B", 0.8, "laugh", 0.2],
  ["gam", "13g0h000", "Wave", 0.6, "smile", 0],
  ["king", "0203zi00", "Victory_Jump", 0.55, "laugh", 0],
  ["uncle", "0350c090", "Pose_Silly", 1.2, "laugh", -0.25],
];
mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage();
p.on("pageerror", (e) => console.log(e.message));
await p.goto("http://127.0.0.1:5199/src/three/dev/cut.html");
await p.waitForFunction("window.ready", null, { timeout: 60000 });
const jobs = CAST.flatMap((c) => [[c[0], c], [`${c[0]}-bust`, [c[0], c[1], "Idle", 0.6, c[4], c[5] * 0.6, true]]]);
for (const [name, a] of jobs.filter(([, c]) => !only.length || only.includes(c[0]))) {
  const png = `${OUT}${name}.png`;
  writeFileSync(png, Buffer.from((await p.evaluate((x) => window.shot(...x), a)).split(",")[1], "base64"));
  execFileSync("python3", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],quality=84,method=6)", png, png.replace(".png", ".webp")]);
  unlinkSync(png);
}
await b.close();
