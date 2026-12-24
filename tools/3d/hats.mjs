#!/usr/bin/env node
/** node tools/3d/hats.mjs [out.png]: one picture, a row per hat (0 = none), nine hairstyles from the front and the back. Compare with docs/ref/hats-2026-12-24.webp (before the repair). */
import { writeFileSync } from "node:fs";
import { open } from "./page.mjs";
const p = await open({ width: 600, height: 600 });
await p.page.goto("http://127.0.0.1:5199/src/three/dev/cut.html");
await p.page.waitForFunction("window.ready", null, { timeout: 60000 });
const url = await p.page.evaluate(async () => {
  const H = [[0, 1, 0], [0, 2, 2], [0, 6, 5], [0, 9, 3], [1, 10, 1], [1, 12, 3], [1, 13, 0], [1, 14, 2], [1, 17, 5]], C = 92, rows = 20;
  const cv = document.createElement("canvas"); cv.width = H.length * 2 * C + 24; cv.height = rows * C;
  const g = cv.getContext("2d"); g.fillStyle = "#3b5f8f"; g.fillRect(0, 0, cv.width, cv.height); g.font = "14px sans-serif";
  for (let h = 0; h < rows; h++) {
    g.fillStyle = "#fff"; g.fillText(String(h), 2, h * C + 50);
    for (let i = 0; i < H.length; i++) for (let s = 0; s < 2; s++) {
      const [bd, ha, co] = H[i], im = new Image();
      im.src = window.shot(`x${h}-${i}`, `${bd}1${ha.toString(36)}${co}0${h.toString(36)}00`, "Idle", 0.1, "neutral", s ? 2.6 : 0.45, true);
      await im.decode(); g.drawImage(im, 24, 0, 432, 432, 24 + (i * 2 + s) * C, h * C, C, C);
    }
  }
  return cv.toDataURL("image/png");
});
const out = process.argv[2] ?? "qa/hats.png";
writeFileSync(out, Buffer.from(url.split(",")[1], "base64"));
console.log(out);
process.exit(0);
