#!/usr/bin/env node
/** Is the code on the wall of the hall readable? Brightest patch of the picture behind it, as contrast with white (large text needs 3:1). */
import { browser as launch, cases, openCase } from "./scenes-open.mjs";
import { execFileSync } from "node:child_process";
const b = await launch();
let bad = 0;
await Promise.all([[0, "lobby-1"], [1, "lobby-3"], [2, "lobby-7"], [0, "lobby-20"], [1, "lobby-45"], [2, "hall-hands"], [0, "hall-speak"], [1, "cup-lobby"]].map(async ([, name]) => {
  const o = await openCase(b, cases.find((c) => c.name === name));
  await o.page.evaluate(() => window.liveStep(3));
  const box = await o.page.getByTestId("code").boundingBox(), foot = await o.page.locator("[data-stage] p").last().boundingBox();
  await o.page.addStyleTag({ content: "[data-stage]{visibility:hidden}" });
  const png = await o.page.screenshot({ clip: { x: Math.max(0, box.x), y: box.y, width: box.width, height: box.height } });
  const low = await o.page.screenshot({ clip: { x: foot.x, y: foot.y, width: foot.width, height: foot.height } });
  const c = [png, low].map((x) => Number(execFileSync("python3", ["-c", "import sys,io\nfrom PIL import Image\nim=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB').reduce(8)\nf=lambda v:(v/255/12.92 if v/255<=.04045 else ((v/255+.055)/1.055)**2.4)\nprint(1.05/(.05+max(.2126*f(r)+.7152*f(g)+.0722*f(b) for r,g,b in im.getdata())))"], { input: x })));
  const ok = c[0] >= 3 && c[1] >= 3;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: code ${c[0].toFixed(1)}:1, line below ${c[1].toFixed(1)}:1`);
  await o.close();
}));
process.exit(bad ? 1 : 0);
