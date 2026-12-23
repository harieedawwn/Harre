#!/usr/bin/env node
/**
 * Movement check in the real scene at 60 Hz: speed steps, turn rate and planted-foot drift of the seeker.
 * Limits (P12): speed change ≤ 1.5 m/s between frames, turn ≤ 540°/s, drift ≤ 6 cm per step.
 *   node tools/3d/seeker.mjs [rounds per map=3]
 */
import { open } from "./page.mjs";

const rounds = Number(process.argv[2] ?? 3);
const runs = ["yard", "home"].flatMap((map) => Array.from({ length: rounds }, (_, i) => ({ map, seed: i + 1, pace: i % 2 ? "cinematic" : "fast" })));
let bad = 0;
async function one({ map, seed, pace }) {
  const p = await open({ width: 160, height: 90, log: false });
  try {
    await p.go(`view=game&map=${map}&n=8&seed=${seed}&pace=${pace}&level=4`);
    await p.page.evaluate(async () => {
      const g = window.game;
      await g.cmd({ t: "start" });
      g.hide();
      await g.go(4500, 30);
      await g.cmd({ t: "seek", history: { recent: [], last: [] } });
    });
    const f = await p.page.evaluate(async () => {
      const g = window.game, a = [];
      const v = g.view();
      await g.go(v.endsAt - v.seekAt + 500, 60, (q) => a.push([q.x, q.z, q.h, q.v, q.y, ...q.l, ...q.r]));
      return a;
    });
    let jump = 0, turn = 0, top = 0, v0 = 0;
    for (let i = 1; i < f.length; i++) {
      const v = Math.hypot(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1]) * 60;
      jump = Math.max(jump, Math.abs(v - v0));
      top = Math.max(top, v);
      v0 = v;
      const d = f[i][2] - f[i - 1][2];
      turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 60 * (180 / Math.PI));
    }
    // a foot is planted while its toe is the lower one, on the ground (runs have a flight phase) and within 1.5 cm of the lowest point of this step
    const drifts = [];
    const stand = Math.min(...f.filter((r) => r[3] === 0).map((r) => Math.max(r[6], r[9]) - r[4]));
    for (const [o, other] of [[5, 8], [8, 5]]) {
      const toe = (i, k = o) => f[i][k + 1] - f[i][4];
      let from = -1;
      for (let i = 0; i <= f.length; i++) {
        const down = i < f.length && f[i][3] > 0.6 && toe(i) < toe(i, other);
        if (down && from < 0) from = i;
        if (!down && from >= 0) {
          const low = Math.min(...Array.from({ length: i - from }, (_, k) => toe(from + k)));
          // each unbroken contact on its own: a run can touch, fly and touch again with the same foot lower
          for (let a = from; a < i; a++) {
            if (toe(a) > low + 0.015) continue;
            let b = a;
            while (b + 1 < i && toe(b + 1) <= low + 0.015) b++;
            if (b - a >= 2 && low < stand + 0.02) drifts.push({ d: Math.hypot(f[b][o] - f[a][o], f[b][o + 2] - f[a][o + 2]), at: a, low: (low - stand) * 100, v: f[a][3], dv: f[b][3] - f[a][3] });
            a = b;
          }
          from = -1;
        }
      }
    }
    drifts.sort((a, b) => a.d - b.d);
    const worst = drifts.at(-1)?.d ?? 0;
    const ok = jump <= 1.5 && turn <= 540 && worst <= 0.06;
    if (!ok) bad++;
    return `${ok ? "ok  " : "FAIL"} ${map} ${pace} #${seed}: top ${top.toFixed(2)} m/s, speed step ${jump.toFixed(2)} m/s, turn ${turn.toFixed(0)}°/s, ${drifts.length} planted steps, drift median ${(drifts[drifts.length >> 1].d * 100).toFixed(1)} worst ${(worst * 100).toFixed(1)} cm${ok ? "" : ` ${JSON.stringify(drifts.slice(-4).map((x) => Object.fromEntries(Object.entries(x).map(([k, y]) => [k, +y.toFixed(2)]))))}`}`;
  } finally {
    await p.close();
  }
}
for (let i = 0; i < runs.length; i += 3) (await Promise.all(runs.slice(i, i + 3).map(one))).forEach((l) => console.log(l));
process.exit(bad ? 1 : 0);
