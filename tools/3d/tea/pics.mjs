#!/usr/bin/env node
/** node tools/3d/tea/pics.mjs: pictures of the shop from its own models → public/3d/tea/{cups,stages,things}.webp (vite on 5199) */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../lib.mjs";
import { open } from "../page.mjs";
const OUT = join(ROOT, "apps/web/public/3d/tea"), tmp = mkdtempSync(join(tmpdir(), "tea-"));
/** sheet: columns, rows, size of a cell on the page; twice that is drawn and made small again */
const only = process.argv[2]; // cups | stages | things | drink
for (const [view, file, nx, ny, w, h, q] of [["sheet", "cups", 12, 4, 120, 192, 72], ["stagesheet", "stages", 5, 5, 150, 240, 72], ["things", "things", 11, 1, 112, 112, 80]].filter((x) => !only || x[1] === only)) {
  const p = await open({ width: nx * w, height: ny * h }), png = join(tmp, `${file}.png`), out = join(OUT, `${file}.webp`);
  try {
    await p.page.goto(`http://127.0.0.1:${process.env.VITE_PORT ?? 5199}/src/three/tea/dev.html?view=${view}&clear&dpr=2`);
    await p.page.waitForFunction(() => window.ready === true, null, { timeout: 60_000 });
    await p.page.addStyleTag({ content: "html,body{background:transparent!important}" });
    const url = await p.page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"));
    (await import("node:fs")).writeFileSync(png, Buffer.from(url.split(",")[1], "base64"));
  } finally { await p.close(); }
  execFileSync(process.platform === "win32" ? "python" : "python3", ["-c", "import sys;from PIL import Image;i=Image.open(sys.argv[1]).convert('RGBA').resize((int(sys.argv[3]),int(sys.argv[4])),Image.LANCZOS);i.save(sys.argv[2],quality=int(sys.argv[5]),alpha_quality=88,method=6)", png, out, String(nx * w), String(ny * h), String(q)]);
  console.log(`${file}.webp`, nx * w, "x", ny * h, Math.round(statSync(out).size / 1024), "KB");
}
// the layers of the drink screen, one file each: a phone loads the five it needs
if (!only || only === "drink") {
  const p = await open({ width: 360, height: 576 }), { writeFileSync, mkdirSync } = await import("node:fs"); let sum = 0;
  mkdirSync(join(OUT, "drink"), { recursive: true });
  const jobs = [["cup", "of=cup"], ["lid", "of=lid"], ...[0, 1, 2].map((i) => [`c${i}`, `of=cover&i=${i}`]), ...Array.from({ length: 16 }, (_, i) => [`t${i >> 2}${i & 3}`, `of=in&tea=${i >> 2}&top=${i & 3}`])];
  for (const [file, q] of jobs) {
    const png = join(tmp, `${file}.png`), out = join(OUT, "drink", `${file}.webp`), py = process.platform === "win32" ? "python" : "python3";
    for (const [to, more] of file[0] === "c" && file !== "cup" ? [[png, ""], [`${png}.w.png`, "&white"]] : [[png, ""]]) {
      await p.page.goto(`http://127.0.0.1:${process.env.VITE_PORT ?? 5199}/src/three/tea/dev.html?view=layer&clear&dpr=2&${q}${more}`);
      await p.page.waitForFunction(() => window.ready === true, null, { timeout: 60_000 });
      writeFileSync(to, Buffer.from((await p.page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"))).split(",")[1], "base64"));
      // what changes with the tea is tea; what stays is cream
      if (more) execFileSync(py, ["-c", "import sys;from PIL import Image,ImageChops,ImageFilter;a=Image.open(sys.argv[1]).convert('RGBA');b=Image.open(sys.argv[2]).convert('RGBA');d=ImageChops.difference(a.convert('RGB'),b.convert('RGB')).convert('L').point(lambda v:max(0,255-int(v*3.2)));a.putalpha(ImageChops.multiply(a.getchannel('A'),d));a.save(sys.argv[1])", png, to]);
    }
    execFileSync(process.platform === "win32" ? "python" : "python3", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGBA').resize((360,576),Image.LANCZOS).save(sys.argv[2],quality=70,alpha_quality=75,method=6)", png, out]);
    sum += statSync(out).size;
  }
  console.log("drink/*.webp", jobs.length, Math.round(sum / 1024), "KB", JSON.stringify(await p.page.evaluate(() => window.marks)));
  await p.close();
}
rmSync(tmp, { recursive: true, force: true });
process.exit(0);
