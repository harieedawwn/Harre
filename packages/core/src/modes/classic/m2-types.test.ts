import { describe, expect, it } from "vitest";
import { parseQuiz, quizToInput, type OrderQuestion, type PinpointQuestion, type Quiz } from "../../index.js";
import { judge, parsePoint } from "../../scoring.js";
import { longestRun, orderCorrect, orderShown, seedQuiz, shuffleFor } from "../../quiz/order.js";
import type { HostCmd, HostView, PlayerView } from "../../protocol.js";
import type { RoomEvent } from "../types.js";
import { classic, type ClassicState } from "./reducer.js";

const raw = {
  harre: 1,
  title: "M2",
  questions: [
    { type: "order", prompt: "Xếp theo thứ tự thời gian", items: ["Ngô Quyền", "Lý Thái Tổ", "Trần Hưng Đạo", "Lê Lợi"], timeSec: 20, explain: "Đáp án cuối" },
    { type: "pinpoint", prompt: "Chỉ vào Hà Nội", image: "images/map.webp", regions: [{ x: 0.4, y: 0.1, w: 0.1, h: 0.1 }, { x: 0.7, y: 0.7, w: 0.1, h: 0.1 }] },
    { type: "choice", prompt: "x", choices: [{ text: "a", correct: true }, { text: "b" }] },
  ],
};
const quiz = (() => {
  const r = parseQuiz(raw);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.quiz;
})();
const oq = quiz.questions[0] as OrderQuestion;
const pq = quiz.questions[1] as PinpointQuestion;

describe("order + pinpoint: schema", () => {
  it("round-trips through the file format", () => {
    const again = parseQuiz(quizToInput(quiz));
    expect(again.ok && again.quiz.questions.slice(0, 2)).toEqual(quiz.questions.slice(0, 2));
  });
  it("rejects bad shapes with precise codes", () => {
    const bad = (q: object) => {
      const r = parseQuiz({ harre: 1, title: "t", questions: [q] });
      return r.ok ? [] : r.issues.map((i) => `${i.path}:${i.code}`);
    };
    expect(bad({ type: "order", prompt: "p", items: ["a", "b"] })).toContain("questions[0].items:items_count");
    expect(bad({ type: "order", prompt: "p", items: ["1", "2", "3", "4", "5", "6", "7"] })).toContain("questions[0].items:items_count");
    expect(bad({ type: "order", prompt: "p", items: ["a", "b", "x".repeat(121)] }).some((x) => x.includes("items[2]"))).toBe(true);
    expect(bad({ type: "pinpoint", prompt: "p", regions: [{ x: 0, y: 0, w: 0.1, h: 0.1 }] })).toContain("questions[0].image:pinpoint_image");
    expect(bad({ type: "pinpoint", prompt: "p", image: "i.png", regions: [{ x: 0.95, y: 0, w: 0.2, h: 0.1 }] }).some((x) => x.endsWith("region_invalid"))).toBe(true);
    expect(bad({ type: "pinpoint", prompt: "p", image: "i.png", regions: [{ x: 0, y: 0, w: 0, h: 0.1 }] }).some((x) => x.endsWith("region_invalid"))).toBe(true);
    expect(bad({ type: "pinpoint", prompt: "p", image: "i.png", regions: Array.from({ length: 11 }, () => ({ x: 0, y: 0, w: 0.1, h: 0.1 })) })).toContain("questions[0].regions:regions_count");
  });
  it("a pinpoint image must exist in the upload", () => {
    const r = parseQuiz(raw, { files: new Set() });
    expect(!r.ok && r.issues.map((i) => i.code)).toContain("image_missing");
  });
});

describe("order: shuffle and scoring", () => {
  it("shuffle is deterministic, never the identity, differs per seed", () => {
    for (let n = 3; n <= 6; n++) for (let i = 0; i < 40; i++) expect(shuffleFor(n, `s${i}`).every((v, k) => v === k)).toBe(false);
    expect(shuffleFor(5, "x")).toEqual(shuffleFor(5, "x"));
    expect(new Set(Array.from({ length: 30 }, (_, i) => shuffleFor(6, `k${i}`).join())).size).toBeGreaterThan(10);
  });
  it("public letters map back to the right item order", () => {
    const seeded = seedQuiz(quiz, "123456").questions[0] as OrderQuestion;
    const shown = orderShown(seeded);
    const right = orderCorrect(seeded);
    // letter at display position i shows items[shown[i]]; walking `right` must yield items in order
    expect(right.map((id) => seeded.items[shown["abcdef".indexOf(id)]!])).toEqual(seeded.items);
  });
  it("judge: full only when exactly right; partial = longest run / n; invalid shapes rejected", () => {
    const right = orderCorrect(oq);
    expect(judge(oq, right, 0)).toEqual({ correct: true, points: 1000 });
    const wrong = [...right].reverse();
    expect(judge(oq, wrong, 0)).toEqual({ correct: false, points: 0 });
    const swap = [right[1]!, right[0]!, right[2]!, right[3]!]; // run of 2 at the end
    expect(judge(oq, swap, 0, { partial: true })).toEqual({ correct: false, points: 500 });
    expect(judge(oq, swap, 0)).toEqual({ correct: false, points: 0 });
    expect(judge(oq, right.slice(0, 3), 0)).toBeNull();
    expect(judge(oq, [right[0]!, right[0]!, right[1]!, right[2]!], 0)).toBeNull();
    expect(judge(oq, [...right.slice(0, 3), "e"], 0)).toBeNull(); // only a–d exist for 4 items
    expect(judge(oq, "a", 0)).toBeNull();
    expect(judge({ ...oq, points: "double" }, right, 0)).toEqual({ correct: true, points: 2000 });
  });
  it("longestRun", () => {
    expect(longestRun(["a", "b", "c"], ["a", "b", "c"])).toBe(3);
    expect(longestRun(["b", "a", "c"], ["a", "b", "c"])).toBe(1);
    expect(longestRun(["a", "x", "c", "d"], ["a", "b", "c", "d"])).toBe(2);
  });
});

describe("pinpoint: scoring", () => {
  it("point parsing", () => {
    expect(parsePoint("0.5,0.25")).toEqual([0.5, 0.25]);
    for (const bad of ["1.2,0.1", "a,b", "0.5", "0.5,0.5,0.5", " 0.5,0.5", "-0.1,0.2", "0.1234567,0.2", ["0.1,0.2"]]) expect(parsePoint(bad as string)).toBeNull();
  });
  it("hit inside any region (edges inclusive), miss outside, invalid rejected", () => {
    expect(judge(pq, "0.45,0.15", 0)).toEqual({ correct: true, points: 1000 });
    expect(judge(pq, "0.75,0.75", 5000)).toMatchObject({ correct: true });
    expect(judge(pq, "0.4,0.1", 0)?.correct).toBe(true);
    expect(judge(pq, "0.5,0.2", 0)?.correct).toBe(true);
    expect(judge(pq, "0.3,0.3", 0)).toEqual({ correct: false, points: 0 });
    expect(judge(pq, "2,2", 0)).toBeNull();
    expect(judge(pq, ["0.1,0.1"], 0)).toBeNull();
  });
});

class Room {
  s: ClassicState;
  now = 1_000_000;
  out: ReturnType<typeof classic.reduce>["out"] = [];
  constructor(settings = {}, q: Quiz = quiz) {
    this.s = classic.init({ code: "424242", quiz: q, settings: { introMs: 0, closedMs: 0, ...settings }, now: this.now });
  }
  ev(e: RoomEvent, dt = 0) {
    this.now += dt;
    const r = classic.reduce(this.s, e, this.now);
    this.s = r.state;
    this.out = r.out;
    return r;
  }
  host(cmd: HostCmd, dt = 0) {
    return this.ev({ e: "host", cmd }, dt);
  }
  join(n: string) {
    this.ev({ e: "join", name: n, newId: n, newToken: `t-${n}` });
  }
  open() {
    this.host({ t: "next" });
    this.now = this.s.openAt;
  }
  blob() {
    return JSON.stringify([this.out, classic.hostView(this.s), ...this.s.players.map((p) => classic.playerView(this.s, p.id))]);
  }
}

describe("order + pinpoint in the classic room", () => {
  it("no answer leaks before reveal: order sequence, regions, taps", () => {
    const r = new Room();
    r.join("A");
    r.join("B");
    r.host({ t: "start" });
    const right = orderCorrect(r.s.quiz.questions[0] as OrderQuestion);
    r.host({ t: "next" }); // open (introMs 0 -> host)
    const phone = classic.playerView(r.s, "A") as PlayerView;
    expect(phone.question!.choices.map((c) => c.text)).toEqual(Array(4).fill(""));
    expect(JSON.stringify(phone)).not.toContain("Ngô Quyền");
    const host = classic.hostView(r.s) as HostView;
    expect(host.reveal).toBeNull();
    // the host sees the shuffled items (letters) but never the correct sequence field
    expect(host.question!.choices.map((c) => c.text).sort()).toEqual([...oq.items].sort());
    expect(r.blob()).not.toMatch(/"correct"|"regions"|"taps"/);
    r.now = r.s.openAt;
    r.ev({ e: "answer", playerId: "A", qid: "q1", value: right, elapsed: 0 });
    r.ev({ e: "answer", playerId: "B", qid: "q1", value: [...right].reverse(), elapsed: 0 });
    expect(r.s.phase).toBe("closed");
    expect(r.blob()).not.toMatch(/"correct"|"regions"|"taps"/);
    r.host({ t: "next" });
    const rev = (classic.hostView(r.s) as HostView).reveal!;
    expect(rev.correct).toEqual(right);
    expect(rev.correctCount).toBe(1);
    // distribution: players with that letter in its right position
    expect(rev.distribution[right[0]!]).toBe(1);
    expect(classic.playerView(r.s, "A")!.question).toBeNull();
    expect(classic.playerView(r.s, "A")!.answered).toBe(true); // still known at reveal (phone shows "look up", not "too late")
    expect(classic.playerView(r.s, "B")!.answered).toBe(true);
  });

  it("pinpoint: phone gets the image path only, reveal has regions and taps", () => {
    const r = new Room();
    for (const n of ["A", "B", "C"]) r.join(n);
    r.host({ t: "start" });
    r.host({ t: "next" });
    r.host({ t: "skip" }); // q1 → q2 intro
    expect(r.s.qi).toBe(1);
    r.open();
    const phone = classic.playerView(r.s, "A") as PlayerView;
    expect(phone.question).toMatchObject({ type: "pinpoint", media: "images/map.webp", prompt: "" });
    expect(r.blob()).not.toMatch(/"correct"|"regions"|"taps"|0\.45/);
    r.ev({ e: "answer", playerId: "A", qid: "q2", value: "0.45,0.15", elapsed: 0 });
    r.ev({ e: "answer", playerId: "B", qid: "q2", value: "0.9,0.9", elapsed: 100 });
    r.ev({ e: "answer", playerId: "C", qid: "q2", value: "0.75,0.75", elapsed: 200 });
    expect(r.s.phase).toBe("closed");
    r.host({ t: "next" });
    const rev = (classic.hostView(r.s) as HostView).reveal!;
    expect(rev.regions).toHaveLength(2);
    expect(rev.taps).toHaveLength(3);
    expect(rev.correctCount).toBe(2);
    expect(r.s.players.find((p) => p.id === "A")!.score).toBeGreaterThan(900);
    expect(r.s.players.find((p) => p.id === "B")!.score).toBe(0);
  });

  it("bad tap and bad sequence are rejected, state untouched; reconnect keeps the lock", () => {
    const r = new Room();
    r.join("A");
    r.host({ t: "start" });
    r.open();
    r.ev({ e: "answer", playerId: "A", qid: "q1", value: ["a", "b"], elapsed: 0 });
    expect(JSON.stringify(r.out)).toContain("invalid");
    expect(r.s.answers.A).toBeUndefined();
    r.ev({ e: "answer", playerId: "A", qid: "q1", value: orderCorrect(r.s.quiz.questions[0] as OrderQuestion), elapsed: 0 });
    r.ev({ e: "leave", playerId: "A" });
    r.ev({ e: "join", name: "A", token: "t-A", newId: "x", newToken: "y" });
    expect(classic.playerView(r.s, "A")!.answered).toBe(true);
  });

  it("partial setting gives the longest run, otherwise 0", () => {
    for (const partial of [false, true]) {
      const r = new Room({ partial });
      r.join("A");
      r.host({ t: "start" });
      r.open();
      const right = orderCorrect(r.s.quiz.questions[0] as OrderQuestion);
      r.ev({ e: "answer", playerId: "A", qid: "q1", value: [right[1]!, right[0]!, right[2]!, right[3]!], elapsed: 0 });
      expect(r.s.players[0]!.score).toBe(partial ? 500 : 0);
    }
  });
});
