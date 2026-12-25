#!/usr/bin/env node
/** Frames of a real round (real reducer and host screen, fixed clock): node tools/3d/hunt.mjs <outDir> [map=yard] [n=45] [size=1280x720] [seeker=bot] [pace=fast] [motion=high] [catches=1] [only=lobby,hide,seek,caught] */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { open } from "./page.mjs";

const [dir, ...rest] = process.argv.slice(2);
const o = { map: "yard", n: "45", size: "1280x720", seeker: "bot", pace: "fast", motion: "high", catches: "1", only: "lobby,hide,seek,caught", ...Object.fromEntries(rest.map((a) => a.split("="))) };
const [width, height] = o.size.split("x").map(Number);
mkdirSync(dir, { recursive: true });
const p = await open({ width, height });
const shot = async (name) => (await p.page.waitForTimeout(260), p.page.screenshot({ path: join(dir, `${name}.png`) }));
const go = (ms, fps = 30) => p.page.evaluate(([a, b]) => window.game.go(a, b), [ms, fps]);
const cmd = (c) => p.page.evaluate((x) => window.game.cmd(x), c);
const want = o.only.split(",");
try {
  await p.go(`gl&view=game&map=${o.map}&n=${o.n}&seeker=${o.seeker}&pace=${o.pace}&motion=${o.motion}&catches=${o.catches}`);
  await go(2500, 20);
  await p.page.waitForTimeout(700);
  if (want.includes("lobby")) await shot("0-lobby");
  await cmd({ t: "start" });
  await go(2100);
  if (want.includes("hide")) await shot("1-scatter");
  await p.page.evaluate(() => window.game.hide());
  await go(5500, 20);
  if (want.includes("hide")) await shot("2-hidden");
  await cmd({ t: "seek", history: { recent: [], last: [] } });
  if (o.seeker === "manual") {
    await go(4500, 20);
    await shot("3-shadows");
    await cmd({ t: "seekPick", slot: 4 });
    const ms = await p.page.evaluate(() => window.game.view().endsAt - window.game.view().seekAt);
    await go(ms - 500);
    await shot("4-grab");
    await go(2200);
    await p.page.waitForTimeout(700);
    await shot("5-revealed");
    await go(6000, 20);
    await shot("6-again");
  } else {
    const steps = await p.page.evaluate(() => window.game.view().path);
    console.log(steps.map((s) => `${s.kind}@${s.at}+${s.hold}`).join(" "));
    const end = steps.at(-1).at + steps.at(-1).hold + 600;
    // eight moments: leaving, walking, every kind of stop, the pull
    const marks = new Set([500, 1500]);
    for (const [i, s] of steps.entries()) {
      marks.add(600 + s.at + s.hold * (s.kind === "fake" ? 0.6 : s.kind === "catch" ? 0.45 : 0.5));
      if (i) marks.add(600 + (steps[i - 1].at + steps[i - 1].hold + s.at) / 2);
    }
    const all = [...marks].sort((a, b) => a - b);
    const must = all.slice(-1);
    const keep = [...all.slice(0, -1).filter((_, i, a) => a.length <= 7 || i % Math.ceil(a.length / 7) === 0 || i > a.length - 3), ...must].slice(-8);
    let t = 0, i = 3;
    for (const m of keep) {
      await go(m - t);
      t = m;
      if (want.includes("seek")) await shot(`${String(i++).padStart(2, "0")}-seek`);
    }
    await go(end - t + 700);
    await p.page.waitForTimeout(800);
    if (want.includes("caught")) await shot("90-caught");
    await go(2200);
    if (want.includes("caught")) await shot("91-pose");
  }
} finally {
  await p.close();
}
