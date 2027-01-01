/** `warp` (tests only): the clock runs ahead by so much, up to the next deadline and never over it. */
import { expect, it } from "vitest";
import { parseQuiz } from "../quiz/schema.js";
import { modes } from "./index.js";
import type { RoomEvent } from "./types.js";

const q = { type: "choice", prompt: "?", timeSec: 20, choices: [{ text: "a", correct: true }, { text: "b" }] };
const quiz = (() => { const r = parseQuiz({ harre: 1, title: "T", questions: Array.from({ length: 6 }, () => q) }); if (!r.ok) throw new Error("quiz"); return r.quiz; })();
const ids = ["p0", "p1", "p2", "p3", "p4", "p5"];
/** commands that lead from the lobby into a step with a clock */
const INTO: Record<string, object[]> = {
  classic: [{ t: "start" }], team: [{ t: "start" }], tug: [{ t: "start" }], race: [{ t: "raceLine", ids }, { t: "start" }],
  cup: [{ t: "cupLine", ids: ids.slice(0, 2) }, { t: "start" }, { t: "next" }], tea: [{ t: "teaTeams", teams: [ids.slice(0, 3), ids.slice(3)] }, { t: "start" }, { t: "next" }, { t: "next" }],
  picker: [{ t: "start" }, { t: "seek", history: { recent: [], last: [] } }],
};

for (const mode of Object.keys(INTO))
  it(`${mode}: nearer by so much, never past the next deadline, nothing while it is paused`, () => {
    const m = modes[mode]!;
    let s: any = m.init({ code: "123456", quiz, now: 1_000_000 }), now = 1_000_000; // eslint-disable-line @typescript-eslint/no-explicit-any
    const ev = (e: RoomEvent) => { const x = m.reduce(s, e, now); s = x.state; return x; };
    const cmd = (c: object) => ev({ e: "host", cmd: c } as RoomEvent);
    for (const id of ids) ev({ e: "join", name: id, newId: id, newToken: `t${id}` });
    cmd({ t: "warp", ms: 5000 });
    expect(s.phase).toBe("lobby");
    for (const c of INTO[mode]!) {
      if (mode === "picker" && (c as { t: string }).t === "seek") ev({ e: "hide", playerId: "p0", spot: 1 });
      cmd(c);
    }
    now += 300;
    const phase = s.phase, left = m.alarmAt(s)! - now;
    expect(left).toBeGreaterThan(1000);
    cmd({ t: "warp", ms: 700, phase: "elsewhere" });
    expect(m.alarmAt(s)! - now).toBe(left);
    const x = cmd({ t: "warp", ms: 700, phase });
    expect(x.alarmAt! - now).toBe(left - 700);
    expect(x.out).toContainEqual({ to: "views" });
    cmd({ t: "pause", on: true });
    const held = JSON.stringify(s);
    cmd({ t: "warp", ms: 700 });
    expect(JSON.stringify(s)).toBe(held);
    cmd({ t: "pause", on: false });
    cmd({ t: "warp", ms: 3_000_000 });
    expect([s.phase, m.alarmAt(s), s.lastActivity, s.pausedAt]).toEqual([phase, now, now, null]);
    ev({ e: "tick" });
    expect(s.phase).not.toBe(phase);
  });
