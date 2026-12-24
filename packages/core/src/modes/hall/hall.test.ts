import { describe, expect, it } from "vitest";
import { modes, switchRoom, type HostCmd, type Out } from "../../index.js";
import { parseQuiz } from "../../quiz/schema.js";

const quiz = (() => {
  const q = { type: "choice", prompt: "?", choices: [{ text: "a", correct: true }, { text: "b" }] };
  const r = parseQuiz({ harre: 1, title: "T", questions: [q, q] });
  if (!r.ok) throw new Error("quiz");
  return r.quiz;
})();

/** a room of one mode with n phones */
function room(mode: string, n = 6) {
  const m = modes[mode]!;
  const r = {
    m,
    s: m.init({ code: "123456", quiz: quiz, now: 0 }),
    out: [] as Out[],
    persist: undefined as unknown,
    ev(ev: Parameters<typeof m.reduce>[1]) {
      const step = r.m.reduce(r.s, ev, 1000);
      r.s = step.state;
      r.out = step.out;
      r.persist = step.persist;
      return r;
    },
    host: (cmd: HostCmd) => r.ev({ e: "host", cmd }),
    join: (i: number, token?: string) => r.ev({ e: "join", name: `HS ${i}`, newId: `p${i}`, newToken: `t${i}`, token }),
    hall: () => (r.m.hostView(r.s) as { hall?: { seated: boolean; hands: string[]; speakers: string[] } }).hall,
    me: (i: number) => (r.m.playerView(r.s, `p${i}`) as { hall?: unknown } | null)?.hall,
  };
  for (let i = 0; i < n; i++) r.join(i);
  return r;
}
const FREE = { seated: false, hands: [], speakers: [] };

describe.each(Object.keys(modes))("hall in the lobby of %s", (mode) => {
  it("sits, raises hands, calls up to four", () => {
    const r = room(mode);
    expect(r.hall()).toEqual(FREE);
    expect(r.me(0)).toBeUndefined();
    r.ev({ e: "hand", playerId: "p0", up: true });
    expect(r.hall()).toEqual(FREE); // nothing to raise a hand for while everybody runs about
    r.host({ t: "hallSit", on: true });
    expect(r.persist).toBe(true);
    expect(r.me(0)).toEqual({ hand: false, mic: false });
    r.ev({ e: "hand", playerId: "p2", up: true }).ev({ e: "hand", playerId: "p0", up: true });
    expect(r.persist).toBe("soft");
    expect(r.hall()!.hands).toEqual(["p2", "p0"]);
    r.host({ t: "hallCall", playerId: "p2" });
    expect(r.hall()).toEqual({ seated: true, hands: ["p0"], speakers: ["p2"] });
    expect(r.me(2)).toEqual({ hand: false, mic: true });
    for (const i of [1, 3, 4, 5]) r.host({ t: "hallCall", playerId: `p${i}` });
    expect(r.hall()!.speakers).toEqual(["p2", "p1", "p3", "p4"]);
    r.host({ t: "hallBack", playerId: "p1" }).host({ t: "hallCall", playerId: "p5" });
    expect(r.hall()!.speakers).toEqual(["p2", "p3", "p4", "p5"]);
    r.host({ t: "hallBack" });
    expect(r.hall()!.speakers).toEqual([]);
    r.host({ t: "hallSit", on: false });
    expect(r.hall()).toEqual(FREE);
    expect(r.me(0)).toBeUndefined();
  });

  it("late joiner sits too; leaving lowers the hand, a kick frees the microphone", () => {
    const r = room(mode, 3);
    r.host({ t: "hallSit", on: true }).join(9);
    const hello = r.out.find((o) => "msg" in o && o.msg.t === "welcome");
    expect(hello && "msg" in hello && (hello.msg as { view: { hall?: unknown } }).view.hall).toEqual({ hand: false, mic: false });
    r.ev({ e: "hand", playerId: "p0", up: true }).host({ t: "hallCall", playerId: "p1" });
    r.ev({ e: "leave", playerId: "p0" }).ev({ e: "leave", playerId: "p1" });
    expect(r.hall()).toEqual({ seated: true, hands: [], speakers: ["p1"] }); // a dark phone does not end a speech
    r.host({ t: "kick", playerId: "p1" });
    expect(r.hall()!.speakers).toEqual([]);
  });

  it("is carried over by switch, and a hand on a socket survives a sleep", () => {
    const r = room(mode, 4);
    r.host({ t: "hallSit", on: true });
    const saved = structuredClone(r.s);
    r.ev({ e: "hand", playerId: "p3", up: true });
    const soft = r.m.soft!(r.s, "p3")!;
    const woke = r.m.reduce(saved, { e: "wake", online: ["p0", "p1", "p2", "p3"], soft: [soft], restarted: false }, 2000).state;
    expect(woke.hall.hands).toEqual(["p3"]);
    r.host({ t: "hallCall", playerId: "p0" });
    for (const to of ["hall", "classic", "poll"]) {
      const s = switchRoom(r.s, modes[to]!, quiz, undefined, 3000);
      expect(s.hall).toEqual({ seated: true, hands: ["p3"], speakers: ["p0"] });
    }
  });
});

it("a game that starts stands everybody up", () => {
  const r = room("classic", 3);
  r.host({ t: "hallSit", on: true }).host({ t: "start" });
  expect(r.hall()).toBeUndefined();
  expect(r.me(0)).toBeUndefined();
  expect(r.s.hall).toBeUndefined();
});
