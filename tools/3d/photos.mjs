#!/usr/bin/env node
/**
 * The people on the trees (apps/web/src/three/photos.ts).
 *   node tools/3d/photos.mjs check      every squad over every outfit, hat, hairstyle and thing on a back: nobody inside anybody, no face covered, faces and the tallest hats in the picture (a wide brim may be cut at the side)
 *   node --experimental-transform-types tools/3d/photos.mjs sheet OUT.png
 */
import { writeFileSync } from "node:fs";
import { browse, serve } from "./page.mjs";
const [cmd = "check", to] = process.argv.slice(2), url = new URL(await serve()).origin, b = await browse();
let bad = 0;
const open = async () => { const p = await b.newPage(); p.on("pageerror", (e) => { bad++; console.log("pageerror", e.message); }); await p.goto(`${url}/src/three/dev/photos.html`); await p.waitForFunction("window.ready", null, { timeout: 60_000 }); return p; };
try {
  if (cmd === "check") {
    const first = await open(), n = await first.evaluate("window.squads"), tight = await first.evaluate(() => window.check(0, 0.5)); console.log(`standing half as far apart they ${tight.inside.length ? "are inside each other, as they should be" : "are NOT found inside each other: the check is blind"}`); if (!tight.inside.length) bad++; await first.close();
    await Promise.all([0, 1, 2, 3].map(async (w) => { const p = await open(); for (let i = w; i < n; i += 4) { const r = await p.evaluate((i) => window.check(i), i), wide = r.edge.face > 0.95 || r.edge.top > 1, no = r.inside.length || r.covered.length || wide; if (no) bad++; console.log(`squad ${i}: ${no ? "BAD" : "ok"}, a face behind is covered by ${r.worst}% at most, faces reach ${r.edge.face.toFixed(2)} of the frame, arms and brims ${r.edge.x.toFixed(2)}, top ${r.edge.top.toFixed(2)}${r.inside.length ? `\n   inside ${r.inside.join("\n   inside ")}` : ""}${r.covered.length ? `\n   covered ${r.covered.join(", ")}` : ""}`); } }));
  } else {
    const { people } = await import("../../apps/web/e2e/states.ts"), p = await open(), r = await p.evaluate((c) => window.sheet(c), people(45).map((x) => x.avatar));
    writeFileSync(to, Buffer.from(r.url.split(",")[1], "base64")); console.log(`${to}, ${Math.round(r.ms)} ms for 17 pictures (drawn by the processor)`);
  }
} finally { await b.close(); }
console.log(bad ? `${bad} problems` : "all good");
process.exit(bad ? 1 : 0);
