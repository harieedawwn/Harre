/** Rules that hold in every mode of a real class: rooms expire, switching brings only people with phones, the host learns nothing early. */
import { describe, expect, it } from "vitest";
import type { HostView, TeamHostView } from "../protocol.js";
import { parseQuiz } from "../quiz/schema.js";
import { modes, switchRoom } from "./index.js";
import type { Mode, RoomEvent } from "./types.js";

const quizOf = (q: object) => {
  const r = parseQuiz({ harre: 1, title: "T", questions: [q, q] });
  if (!r.ok) throw new Error("quiz");
  return r.quiz;
};
const CHOICE = { type: "choice", prompt: "?", choices: [{ text: "a", correct: true }, { text: "b" }] };
const TEXT = { type: "text", prompt: "?", accept: ["Huế"] };
const start = (m: Mode<any>, quiz: ReturnType<typeof quizOf>, n: number) => {
  let s = m.init({ code: "123456", quiz, settings: { introMs: 0, closedMs: 0 }, now: 0 });
  const ev = (e: RoomEvent, now = 1000) => (s = m.reduce(s, e, now).state);
  for (let i = 0; i < n; i++) ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` });
  return { ev, get s() { return s; } };
};

describe("every mode", () => {
  for (const [id, m] of Object.entries(modes))
    it(`${id}: waking up is not activity, so an empty room still expires`, () => {
      const g = start(m, quizOf(CHOICE), 1);
      expect(g.s.lastActivity).toBe(1000);
      g.ev({ e: "wake", online: [], soft: [], restarted: false }, 9_000_000);
      g.ev({ e: "presence", online: [] }, 9_000_000);
      expect(g.s.lastActivity).toBe(1000);
    });

  for (const id of ["picker", "poll", "wall", "split"])
    it(`${id}: phones that never came back after a restart are shown offline`, () => {
      const g = start(modes[id]!, quizOf(CHOICE), 2);
      g.ev({ e: "presence", online: ["p1"] });
      expect(g.s.players.map((p: { connected: boolean }) => p.connected)).toEqual([false, true]);
    });

  for (const id of ["classic", "team", "tug", "race", "cup"])
    it(`${id}: the host's frame before the reveal does not tell who was right`, () => {
      const m = modes[id]!;
      const g = start(m, quizOf(CHOICE), 2);
      g.ev({ e: "host", cmd: { t: "start" } });
      g.ev({ e: "host", cmd: { t: "next" } });
      const before = m.hostView(g.s) as TeamHostView;
      g.ev({ e: "answer", playerId: "p0", qid: "q1", value: "a", elapsed: 100 }, g.s.openAt + 100);
      g.ev({ e: "answer", playerId: "p1", qid: "q1", value: "b", elapsed: 100 }, g.s.openAt + 100);
      expect(g.s.phase).toBe("closed");
      const closed = m.hostView(g.s) as TeamHostView;
      expect(closed.players.map((p) => p.score)).toEqual([0, 0]);
      expect(closed.teams).toEqual(before.teams);
      g.ev({ e: "host", cmd: { t: "next" } });
      expect((m.hostView(g.s) as HostView).players[0]!.score).toBeGreaterThan(900);
    });
});

it("names typed for the picker have no phone: they stay out of the next game, which would wait for them forever", () => {
  const p = start(modes.picker!, quizOf(CHOICE), 1);
  p.ev({ e: "host", cmd: { t: "pickerNames", names: ["Lan", "Minh"] } });
  expect(p.s.players).toHaveLength(3);
  const s = switchRoom(p.s, modes.classic!, quizOf(CHOICE), undefined, 2000);
  expect(s.players.map((x: { name: string }) => x.name)).toEqual(["P0"]);
});

it("typed answers that are also names of object properties are counted like any other", () => {
  const g = start(modes.classic!, quizOf(TEXT), 2);
  g.ev({ e: "host", cmd: { t: "start" } });
  g.ev({ e: "host", cmd: { t: "next" } });
  g.ev({ e: "answer", playerId: "p0", qid: "q1", value: "constructor", elapsed: 1 }, g.s.openAt);
  g.ev({ e: "answer", playerId: "p1", qid: "q1", value: "__proto__", elapsed: 1 }, g.s.openAt);
  g.ev({ e: "host", cmd: { t: "next" } });
  expect(Object.entries((modes.classic!.hostView(g.s) as HostView).reveal!.distribution).sort()).toEqual([["__proto__", 1], ["constructor", 1]]);
});
