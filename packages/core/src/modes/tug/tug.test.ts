/** Kéo co: every rule of docs/spec/modes.md "tug", played through the real reducer. */
import { describe, expect, it } from "vitest";
import type { HostCmd, ServerMsg, TugAsk, TugHostView, TugPlayerView } from "../../protocol.js";
import { ServerMsg as ServerMsgSchema } from "../../protocol.js";
import { orderCorrect } from "../../quiz/order.js";
import { parseQuiz, type Question } from "../../quiz/schema.js";
import { seededRng } from "../../teams.js";
import { modes, switchRoom } from "../index.js";
import type { RoomEvent, Soft, Step } from "../types.js";
import { advance, askOf, keyOf, newRun } from "./deck.js";
import { tugLate } from "../../protocol.js";
import { TUG_STEP, tugHead, tugPull, type TugState } from "./reducer.js";

const pick = (n: number, x = {}) => ({ type: "choice", prompt: `chọn ${n}`, choices: Array.from({ length: n }, (_, i) => ({ text: `c${i}`, correct: i === 0 })), ...x });
const MULTI = { type: "multi", prompt: "nhiều", choices: [{ text: "m0", correct: true }, { text: "m1", correct: true }, { text: "m2" }, { text: "m3" }] };
const TEXT = { type: "text", prompt: "gõ", accept: ["Hà Nội"] };
const ORDER = { type: "order", prompt: "xếp", items: ["i0", "i1", "i2", "i3"] };
const PIN = { type: "pinpoint", prompt: "chấm", image: "images/map.webp", regions: [{ x: 0.4, y: 0.4, w: 0.2, h: 0.2 }] };
const INFO = { type: "info", prompt: "tin", body: "đọc" };
const quizOf = (questions: object[]) => {
  const r = parseQuiz({ harre: 1, title: "T", questions });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.quiz;
};
const M = modes.tug!;

class G {
  s: TugState;
  now = 1_000_000;
  last!: Step<TugState>;
  constructor(sides: number[], questions: object[] = [pick(4), pick(4), pick(4), pick(4)], settings = {}) {
    this.s = M.init({ code: "123456", quiz: quizOf(questions), settings, now: this.now });
    sides.forEach((_, i) => this.join(i));
    if (this.s.cfg.device === "person") this.s.teamOf = Object.fromEntries(sides.map((t, i) => [`p${i}`, t]));
    this.s.custom = true;
  }
  ev(e: RoomEvent) {
    this.last = M.reduce(this.s, e, this.now);
    this.s = this.last.state;
    for (const o of this.last.out) if ("msg" in o) expect(ServerMsgSchema.safeParse(o.msg).success).toBe(true);
    return this;
  }
  join(i: number) { return this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}`, token: `t${i}` }); }
  host(cmd: HostCmd) { return this.ev({ e: "host", cmd }); }
  play() {
    this.host({ t: "start" });
    expect(this.s.phase).toBe("intro");
    this.now = this.last.alarmAt!;
    this.ev({ e: "tick" });
    expect(this.s.phase).toBe("open");
    this.now += 1000;
    return this;
  }
  get h() { return M.hostView(this.s) as TugHostView; }
  me(i: number) { return M.playerView(this.s, `p${i}`) as TugPlayerView; }
  ask(i: number): TugAsk { return this.me(i).run!.ask!; }
  q(i: number): Question { const r = this.s.runs[`p${i}`]!; return this.s.quiz.questions[r.deck[r.i]!]!; }
  send(i: number, value: string | string[], n = this.ask(i).n, elapsed = 900): ServerMsg | undefined {
    this.ev({ e: "answer", playerId: `p${i}`, qid: String(n), value, elapsed });
    return this.last.out.flatMap((o) => ("msg" in o && o.to === "self" ? [o.msg] : []))[0];
  }
  /** what a pupil who knows it (or not) sends, from what their phone shows */
  value(i: number, ok: boolean): string | string[] {
    const q = this.q(i), a = this.ask(i);
    const id = (text: string) => a.choices.find((c) => c.text === text)!.id;
    switch (q.type) {
      case "choice": return id(q.choices.find((c) => c.correct === ok)!.text);
      case "multi": return ok ? q.choices.filter((c) => c.correct).map((c) => id(c.text)) : [id(q.choices.find((c) => !c.correct)!.text)];
      case "order": return ok ? q.items.map(id) : [...q.items].reverse().map(id);
      case "text": return ok ? " hà nội" : "Huế";
      default: return ok ? "0.5,0.5" : "0.1,0.1";
    }
  }
  /** nobody wins while the questions are looked at */
  calm() { for (const r of Object.values(this.s.runs)) r.pull = 0; return this; }
  go(i: number, ok: boolean) { this.now += 400; return this.send(i, this.value(i, ok)) as Extract<ServerMsg, { t: "judged" }>; }
}

describe("tug: questions", () => {
  it("everybody has all questions in their own order, letters shuffled; info pages are skipped", () => {
    const g = new G([0, 1, 0, 1, 0, 1], [INFO, pick(4), MULTI, TEXT, ORDER, PIN, INFO]).play();
    expect(g.h.total).toBe(5);
    const decks = [0, 1, 2, 3, 4, 5].map((i) => g.s.runs[`p${i}`]!.deck);
    for (const d of decks) expect([...d].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(decks.map(String)).size).toBeGreaterThan(1);
    const orders = new Set<string>();
    for (let k = 0; k < 30; k++) { if (g.q(0).type === "choice") orders.add(g.ask(0).choices.map((c) => c.text).join()); g.calm().go(0, true); }
    expect(orders.size).toBeGreaterThan(1);
  });
  it("judges all five types on the shuffled letters and shows the right answer only when wrong", () => {
    const g = new G([0, 1], [pick(6), MULTI, TEXT, ORDER, PIN]).play();
    const seen = new Set<string>();
    for (let k = 0; k < 40; k++) {
      const q = g.q(0), a = g.ask(0), ok = k % 2 === 0;
      seen.add(`${q.type}${ok}`);
      const texts = (ids: string[]) => ids.map((id) => a.choices.find((c) => c.id === id)!.text);
      if (q.type === "order") expect(a.choices.map((c) => c.text)).not.toEqual(q.items);
      const r = g.calm().go(0, ok);
      expect(r).toMatchObject({ t: "judged", n: a.n, ok, next: { n: a.n + 1 } });
      if (ok) expect(r.key).toBeUndefined();
      else if (q.type === "choice") expect(texts(r.key!.ids!)).toEqual(["c0"]);
      else if (q.type === "multi") expect(texts(r.key!.ids!).sort()).toEqual(["m0", "m1"]);
      else if (q.type === "order") expect(texts(r.key!.ids!)).toEqual(q.items);
      else if (q.type === "text") expect(r.key).toEqual({ accept: ["Hà Nội"] });
      else expect(r.key!.regions).toHaveLength(1);
    }
    expect(seen.size).toBe(10);
  });
  /** which questions a player gets, `ok(n, q)` = how they answer */
  const walk = (size: number, n: number, ok: (k: number, q: number) => boolean, seed = "s") => {
    const quiz = quizOf(Array.from({ length: size }, () => pick(4))), r = newRun(quiz, seed, 0), seen: number[] = [];
    for (let k = 0; k < n; k++) { const q = r.deck[r.i]!; seen.push(q); advance(r, ok(k, q), seed, k); expect([...r.deck].sort((a, b) => a - b)).toEqual(quiz.questions.map((_, i) => i)); }
    return seen;
  };
  const gaps = (seen: number[], from: (k: number) => boolean) => seen.flatMap((q, k) => { const next = seen.indexOf(q, k + 1); return from(k) && next > 0 ? [next - k - 1] : []; });
  it("a wrong one comes back after 6 to 10 others, whatever goes wrong in between", () => {
    for (const seed of ["a", "b", "c", "d"]) for (const ok of [(k: number) => k % 3 > 0, () => false, (k: number) => (k * 7) % 5 > 2]) {
      const g = gaps(walk(20, 300, ok, seed), (k) => !ok(k));
      expect(Math.min(...g)).toBeGreaterThanOrEqual(6);
      expect(Math.max(...g)).toBeLessThanOrEqual(10);
      expect(new Set(g).size).toBeGreaterThan(1);
    }
  });
  it("a right one goes to the end: everything else first or nearly so, no round like the one before", () => {
    const seen = walk(12, 120, () => true), rounds = Array.from({ length: 10 }, (_, i) => seen.slice(i * 12, i * 12 + 12).join());
    expect(new Set(seen.slice(0, 12)).size).toBe(12);
    expect(Math.min(...gaps(seen, () => true))).toBeGreaterThanOrEqual(8);
    expect(new Set(rounds).size).toBe(10);
  });
  it("short quizzes: never twice in a row, a wrong one waits for at least half of the others; a single question comes again and again", () => {
    for (let size = 2; size <= 8; size++) {
      const ok = (k: number) => (k * 5) % 7 > 3, seen = walk(size, 200, ok), g = gaps(seen, (k) => !ok(k));
      seen.forEach((q, k) => { if (k) expect(q).not.toBe(seen[k - 1]); });
      expect(Math.min(...g)).toBeGreaterThanOrEqual(size === 2 ? 1 : Math.min(6, Math.ceil((size - 1) / 2)) - 1);
      expect(new Set(seen).size).toBe(size);
    }
    expect(walk(1, 3, () => false)).toEqual([0, 0, 0]);
  });
  it("a run of the version before (half way through its deck) goes on with what it has not had", () => {
    const quiz = quizOf(Array.from({ length: 5 }, () => pick(4))), r = { ...newRun(quiz, "s", 0), deck: [3, 1, 4, 0, 2], i: 2 }, next: number[] = [];
    for (let k = 0; k < 3; k++) { next.push(r.deck[r.i]!); advance(r, true, "s", k); }
    expect(next).toEqual([4, 0, 2]);
  });
  it("letters stay where they are when an answer speaks about the others", () => {
    const quiz = quizOf([{ type: "choice", prompt: "?", choices: [{ text: "x" }, { text: "y" }, { text: "Cả A và B", correct: true }] }]);
    for (let n = 0; n < 20; n++) {
      const r = { ...newRun(quiz, "s", 0), n };
      expect(askOf(quiz, r, "s").choices.map((c) => c.text)).toEqual(["x", "y", "Cả A và B"]);
      expect(keyOf(quiz.questions[0]!, "s", n)).toEqual({ ids: ["c"] });
    }
  });
  it("without shuffling everybody goes through the quiz in its order, again and again", () => {
    const quiz = quizOf(Array.from({ length: 4 }, () => pick(4))), r = newRun(quiz, "s", 0, false), seen: number[] = [];
    for (let k = 0; k < 9; k++) { seen.push(r.deck[r.i]!); advance(r, k % 2 === 0, "s", k, false); }
    expect(seen).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0]);
  });
  it("the switch of the lobby: off = everybody in the order of the quiz, latecomers too; kept by the settings", () => {
    const g = new G([0, 1]);
    expect(g.h.shuffle).toBe(true);
    g.host({ t: "tugSettings", shuffle: false }).host({ t: "tugSettings", minutes: 5 });
    expect(g.h).toMatchObject({ shuffle: false, minutes: 5 });
    g.play().join(2);
    for (let k = 0; k < 9; k++) for (const i of [0, 1, 2]) { expect(g.q(i).prompt).toBe(g.s.quiz.questions[k % 4]!.prompt); g.calm().go(i, k % 2 === 0); }
    expect(new G([0, 1], undefined, { shuffle: false }).h.shuffle).toBe(false);
  });
  it("how everybody did is told to the projector from the podium on, never to a phone", () => {
    const g = new G([0, 1, 1]).play();
    g.go(0, true); g.go(0, false); g.go(1, true);
    expect(g.h.tally).toBeUndefined();
    expect(g.h.players.map((p) => p.score)).toEqual([0, 0, 0]);
    g.host({ t: "endQuestion" });
    const tally = [{ id: "p0", right: 1, answered: 2 }, { id: "p1", right: 1, answered: 1 }, { id: "p2", right: 0, answered: 0 }];
    expect(g.h.tally).toEqual(tally);
    g.host({ t: "next" });
    expect(g.h.tally).toEqual(tally);
    expect(JSON.stringify(g.me(0))).not.toContain("tally");
  });
  it("no answer leaves before the question is answered: views, frames, pictures ahead", () => {
    const g = new G([0, 1], [pick(4), MULTI, TEXT, ORDER, PIN, pick(3, { image: "images/x.webp", explain: { text: "BÍMẬT" } })]);
    const clean = (x: unknown) => expect(JSON.stringify(x)).not.toMatch(/correct"|accept|regions|BÍMẬT|"key"|Hà Nội/);
    clean([g.h, g.me(0)]);
    g.play();
    for (let k = 0; k < 12; k++) {
      clean([g.h, g.me(0), g.me(1)]);
      clean(g.calm().go(0, true));
      clean(g.last.out);
    }
    const r = g.go(0, false);
    clean(r.next);
    expect(g.me(0).run!.was).toMatchObject({ ok: false, n: r.n }); // a phone that lost its line gets the result again
    clean([g.h, g.me(1), g.me(0).run!.ask]);
  });
});

describe("tug: the rope", () => {
  it("a right answer pulls STEP / members, wrong ones 0.6, 0.8 and 1 of that the other way, for every type", () => {
    const g = new G([0, 0, 0, 1], [pick(4)]).play(), step = TUG_STEP / 3;
    let pos = 0;
    for (const [ok, by] of [[true, 1], [false, -0.6], [false, -0.8], [false, -1], [false, -1], [true, 1], [false, -0.6]] as const) {
      g.go(0, ok);
      expect(g.h.pos).toBeCloseTo((pos -= by * step), 2);
    }
    g.go(1, false); // the row is the player's own
    expect(g.h.pos).toBeCloseTo((pos += 0.6 * step), 2);
    g.go(3, true);
    expect(g.h.pos).toBeCloseTo(pos + TUG_STEP, 2);
    expect(g.h.right).toEqual([2, 1]);
    for (const q of [pick(2), MULTI, TEXT, ORDER, PIN]) {
      const t = new G([0, 1], [q]).play();
      t.go(1, false);
      expect(t.h.pos).toBeCloseTo(-TUG_STEP * 0.6, 2);
    }
  });
  it("everything counts more near the end, up to double; a pause does not eat that time", () => {
    for (const [minutes, last] of [[3, 30_000], [1, 20_000]] as const) {
      const at = (left: number, ok: boolean, pause = false) => {
        const g = new G([0, 1], undefined, { minutes }).play();
        if (pause) { g.now = g.s.closesAt - 50_000; g.host({ t: "pause", on: true }); g.now += 400_000; g.host({ t: "pause", on: false }); }
        g.now = g.s.closesAt - left - 400;
        g.go(1, ok);
        return g.h.pos / TUG_STEP;
      };
      expect(at(last + 1000, true)).toBeCloseTo(1, 2);
      expect(at(last, true)).toBeCloseTo(1, 2);
      expect(at(last / 2, true)).toBeCloseTo(1.5, 2);
      expect(at(last / 2, false)).toBeCloseTo(-0.9, 2);
      expect(at(last / 2, true, true)).toBeCloseTo(1.5, 2);
      expect(at(1, true)).toBeCloseTo(2, 2);
    }
  });
  it("only phones that are there count as members", () => {
    const g = new G([0, 0, 1]).play();
    g.ev({ e: "leave", playerId: "p1" });
    g.go(0, true);
    expect(g.h.pos).toBeCloseTo(-TUG_STEP, 2);
  });
  it("who never answered is no member after 30 s, who falls silent for 45 s counts less, until the next answer; a pause is no silence", () => {
    const g = new G([0, 0, 0, 1]).play(), t0 = g.s.openAt;
    /** members as the pull of p0 shows them, `s` seconds into the match */
    const members = (s: number, i = 0) => { g.now = t0 + s * 1000; const was = g.s.runs[`p${i}`]!.pull; g.send(i, g.value(i, true)); return -TUG_STEP / (g.s.runs[`p${i}`]!.pull - was); };
    g.now = t0 + 5000;
    g.send(1, g.value(1, false));
    expect(members(29)).toBeCloseTo(3, 5);
    expect(members(31)).toBeCloseTo(2, 5); // p2 is there but has not begun
    expect(members(49)).toBeCloseTo(2, 5);
    expect(members(51)).toBeCloseTo(1.8, 5); // p1 silent since 0:05
    expect(members(52, 1)).toBeCloseTo(2, 5); // … and back
    expect(members(53, 2)).toBeCloseTo(3, 5);
    g.host({ t: "pause", on: true });
    g.now += 300_000;
    g.host({ t: "pause", on: false });
    g.now += 1000;
    const was = g.s.runs.p0!.pull;
    g.send(0, g.value(0, true));
    expect(-TUG_STEP / (g.s.runs.p0!.pull - was)).toBeCloseTo(3, 5);
  });
  it("3 against 9 is fair: everybody right equally often leaves the rope in the middle", () => {
    const g = new G([0, 0, 0, ...Array(9).fill(1)], [pick(4), pick(4), pick(4)]).play();
    for (let k = 0; k < 6; k++) for (let i = 0; i < 12; i++) g.go(i, k % 3 !== 0);
    expect(g.s.phase).toBe("open");
    expect(g.h.pos).toBeCloseTo(0, 2);
  });
  it("tapping at random pulls the own team back, from three choices on", () => {
    const rnd = seededRng(7);
    for (const n of [3, 4, 6]) {
      let sum = 0;
      const g = new G([0, 1], [pick(n), pick(n), pick(n)]).play();
      g.s.closesAt += 600_000;
      for (let k = 0; k < 1000; k++) {
        g.now += 400;
        const c = g.ask(1).choices;
        g.send(1, c[Math.floor(rnd() * c.length)]!.id);
        if (g.s.phase !== "open") throw new Error("ended");
        sum += g.s.runs.p1!.pull;
        g.s.runs.p1!.pull = 0; // the rope would end the match by chance
      }
      expect(sum / 1000, `${n} choices`).toBeLessThan(-TUG_STEP * 0.1);
    }
  });
  it("|pos| = 100 wins at once; the clock decides otherwise; the middle is a draw", () => {
    const g = new G([0, 1]).play();
    for (let k = 0; k < 20 && g.s.phase === "open"; k++) g.go(1, true);
    expect(g.h).toMatchObject({ phase: "podium", pos: 100, winner: 1 });
    expect(g.me(0)).toMatchObject({ held: true, winner: null });
    g.host({ t: "told" });
    expect(g.me(0).winner).toBe(1);

    const c = new G([0, 1]).play();
    c.go(0, true);
    expect(c.last.hardAlarmAt).toBe(c.s.closesAt);
    c.now = c.s.closesAt - 1;
    c.ev({ e: "tick" });
    expect(c.s.phase).toBe("open");
    c.now++;
    expect(c.send(1, "a")).toMatchObject({ t: "rejected", reason: "closed" });
    c.ev({ e: "tick" });
    expect(c.h).toMatchObject({ phase: "podium", winner: 0 });

    const d = new G([0, 1]).play();
    d.host({ t: "endQuestion" });
    expect(d.h).toMatchObject({ phase: "podium", winner: "draw" });
  });
  it("a quiz with ×4 behaves like one without", () => {
    const run = (points: string) => { const g = new G([0, 1], [pick(4, { points }), pick(4, { points })]).play(); g.go(0, true); g.go(1, false); g.go(0, true); return [g.h.pos, g.h.boost, g.h.nextBoost, g.me(0).boosts, g.h.players]; };
    expect(run("quadruple")).toEqual(run("standard"));
    expect(new G([0, 1], [pick(4, { points: "quadruple" })]).h.nextBoost).toBeNull();
  });
});

describe("tug: the match", () => {
  it("1, 2, 3 or 5 minutes, chosen in the lobby", () => {
    const g = new G([0, 1]);
    expect(g.h.minutes).toBe(3);
    g.host({ t: "tugSettings", minutes: 1 }).play().host({ t: "tugSettings", minutes: 5 });
    expect(g.s.closesAt - g.s.openAt).toBe(60_000);
    expect(new G([0, 1], undefined, { minutes: 5 }).h.minutes).toBe(5);
    expect(new G([0, 1], undefined, { minutes: 4 }).h.minutes).toBe(3);
  });
  it("starts only with two teams that can answer, and something to ask", () => {
    const g = new G([0, 0, 1]);
    g.ev({ e: "leave", playerId: "p2" }).host({ t: "start" }).host({ t: "next" });
    expect(g.s.phase).toBe("lobby");
    g.join(2).play();
    expect(new G([0, 1], [INFO]).host({ t: "start" }).s.phase).toBe("lobby");
    expect(new G([], undefined, { device: "team" }).join(0).ev({ e: "team", playerId: "p0", team: 0 }).host({ t: "start" }).s.phase).toBe("lobby");
  });
  it("stale, doubled, too fast and odd answers change nothing", () => {
    const g = new G([0, 1]).play();
    const v = g.value(0, true);
    expect(g.send(0, v, 0, 200)).toMatchObject({ t: "rejected", reason: "early" });
    expect(g.send(0, "z", 0)).toMatchObject({ reason: "invalid" });
    expect(g.send(0, v, 1)).toMatchObject({ reason: "stale" });
    expect(g.s.runs.p0).toMatchObject({ n: 0, pull: 0 });
    expect(g.send(0, v, 0)).toMatchObject({ t: "judged", ok: true });
    expect(g.send(0, v, 0)).toMatchObject({ reason: "stale" }); // the second tap
    g.now += 200; // the result has hardly left the server
    expect(g.send(0, g.value(0, false))).toMatchObject({ reason: "early" });
    expect(g.s.runs.p0).toMatchObject({ n: 1, right: 1 });
  });
  it("pause stops the clock and the answers", () => {
    const g = new G([0, 1]).play();
    const left = g.s.closesAt - g.now;
    g.host({ t: "pause", on: true });
    expect(g.h.pausedAt).toBe(g.now);
    expect(g.last.hardAlarmAt).toBeNull();
    g.now += 500_000;
    g.ev({ e: "tick" });
    expect(g.send(0, "a")).toMatchObject({ reason: "closed" });
    g.host({ t: "pause", on: true }).host({ t: "pause", on: false });
    expect(g.s).toMatchObject({ phase: "open", pausedAt: null, closesAt: g.now + left });
    expect(g.go(0, true).ok).toBe(true);
  });
  it("latecomers play at once with their own deck, and who comes back goes on where they were", () => {
    const g = new G([0, 1]).play();
    g.join(2);
    expect(g.last.out[0]).toMatchObject({ msg: { t: "welcome", view: { mode: "tug", run: { n: 0, ask: { n: 0 } } } } });
    expect(g.go(2, true).ok).toBe(true);
    g.go(0, true); g.go(0, false);
    const ask = g.ask(0);
    g.ev({ e: "leave", playerId: "p0" }).join(0);
    expect(g.me(0).run).toMatchObject({ n: 2, right: 1, ask });
  });
  it("one phone per team works; a phone without a team chooses one in the middle", () => {
    const g = new G([], undefined, { device: "team", allowSecond: true });
    for (const i of [0, 1, 2]) g.join(i);
    g.ev({ e: "team", playerId: "p0", team: 0 }).ev({ e: "team", playerId: "p1", team: 1 }).play();
    expect(g.me(2)).toMatchObject({ team: null, eligible: false });
    expect(g.me(2).run).toBeUndefined();
    g.ev({ e: "team", playerId: "p2", team: 1 });
    expect(g.go(2, true).ok).toBe(true);
    expect(g.h.pos).toBeCloseTo(TUG_STEP / 2, 2);
  });
  it("what the sockets kept puts the rope back after a sleep; a kicked player's pull stays", () => {
    const g = new G([0, 0, 1]).play();
    const saved = structuredClone(g.s);
    g.go(0, true); g.go(1, false); g.go(2, true); g.go(2, true);
    const pos = g.h.pos, soft = [0, 1, 2].map((i) => M.soft!(g.s, `p${i}`) as Soft);
    expect(Math.max(...soft.map((x) => JSON.stringify(x).length))).toBeLessThan(1500);
    const n = g.s;
    g.s = saved;
    g.ev({ e: "wake", online: ["p0", "p1", "p2"], soft, restarted: false });
    expect(g.h).toMatchObject({ pos, right: [1, 2] });
    expect(g.s.runs).toEqual(n.runs);
    g.host({ t: "kick", playerId: "p2" });
    expect(g.h).toMatchObject({ pos, right: [1, 2] });
  });
  it("the projector hears of the rope at most 5 times a second, phones once; a held one is asked for", () => {
    const g = new G(Array.from({ length: 40 }, (_, i) => i % 2)).play();
    let host = 0, phones = 0;
    const t0 = g.now;
    for (let k = 0; g.now < t0 + 10_000; k++) {
      g.now += 50;
      g.send(k % 40, g.value(k % 40, k % 3 > 0));
      if (g.s.phase !== "open") throw new Error("ended");
      for (const o of g.last.out) if ("msg" in o && o.msg.t === "rope") o.to === "host" ? host++ : phones++;
      expect(g.last.persist).toBe("soft");
    }
    expect([host, phones]).toEqual([50, 10]);
    g.now += 10;
    g.send(1, g.value(1, true));
    expect(g.last.alarmAt).toBeLessThan(g.last.hardAlarmAt!);
    g.now = g.last.alarmAt!;
    g.ev({ e: "tick" });
    expect(g.last.out[0]).toMatchObject({ to: "host", msg: { t: "rope", pos: g.h.pos } });
  });
  it("awards: most right answers and best share; watchers are not asked", () => {
    const g = new G([0, 1, 1]).play();
    for (let k = 0; k < 6; k++) { g.go(0, k % 2 === 0); g.go(1, true); g.go(2, k > 0); }
    g.host({ t: "endQuestion" });
    if (g.s.phase === "podium") g.host({ t: "next" });
    expect(g.h.awards).toEqual([{ id: "mostRight", playerId: "p1", name: "P1", value: 6 }, { id: "accurate", playerId: "p2", name: "P2", value: 83 }]);
    const w = new G([0, 1, 1]);
    w.s = switchRoom(w.s, M, w.s.quiz, undefined, w.now, { roster: ["p0", "p1"], teams: [0, 1] });
    w.play();
    expect(w.me(2)).toMatchObject({ eligible: false, watch: { top: [] } });
    expect(w.me(2).run).toBeUndefined();
    expect(w.send(2, "a", 0)).toBeUndefined();
  });
  it("a room saved by the version before goes back to its lobby", () => {
    const g = new G([0, 1]);
    const { runs: _r, gone: _g, minutes: _m, ...old } = { ...g.s, phase: "board" as const, qi: 2, move: 3, pos: 4 };
    g.s = old as unknown as TugState;
    g.ev({ e: "wake", online: ["p0", "p1"], soft: [], restarted: false });
    expect(g.h).toMatchObject({ phase: "lobby", pos: 0, minutes: 3 });
    g.play();
  });
});

describe("tug: simulated matches (tune TUG_STEP)", () => {
  interface Pupil { /** from this second on they say nothing */ stop?: number; /** last answer */ seen?: number; side: number; skill: number; at: number; miss: number; gap: () => number; rnd: () => number }
  /** 3 minutes with the real pull */
  const match = (p: Pupil[]) => {
    const teams = [0, 1].map((side) => p.filter((x) => x.side === side));
    let pos = 0;
    for (let t = 0; t < 180; t += 0.25)
      for (const x of p) {
        if (t < x.at || t >= (x.stop ?? Infinity)) continue;
        x.at += x.gap();
        const ok = x.rnd() < x.skill;
        x.seen = t * 1000;
        let heads = 0;
        for (const o of teams[x.side]!) heads += tugHead(o.seen, t * 1000);
        pos += (x.side ? 1 : -1) * tugPull(ok, heads, x.miss, tugLate(3, (180 - t) * 1000));
        x.miss = ok ? 0 : x.miss + 1;
        if (Math.abs(pos) >= 100) return { t, pos };
      }
    return { t: 180, pos };
  };
  /** a class: the skill of a pupil is spread around that of the team, everybody has a pace of their own around 3–8 s */
  const klass = (a: number, b: number, per: number, seed: number) => {
    const rnd = seededRng(seed);
    return match(Array.from({ length: 2 * per }, (_, i) => {
      const every = 3 + rnd() * 5;
      return { side: i % 2, skill: Math.min(0.98, Math.max(0.2, (i % 2 ? b : a) + (rnd() + rnd() - 1) * 0.35)), gap: () => every * (0.6 + rnd() * 0.8), at: rnd() * 5, miss: 0, rnd };
    }));
  };
  /** everybody 75 % right, 3–8 s from answer to answer; one of the left team is always wrong */
  const oneWrong = (per: number, seed: number) => {
    const rnd = seededRng(seed), gap = () => 3 + rnd() * 5;
    return match(Array.from({ length: 2 * per }, (_, i) => ({ side: i % 2, skill: i ? 0.75 : 0, gap, at: rnd() * 5, miss: 0, rnd })));
  };
  const N = 200, play = (f: (seed: number) => { t: number; pos: number }) => Array.from({ length: N }, (_, i) => f(i + 1)).sort((x, y) => x.t - y.t);
  const many = (a: number, b: number) => {
    const all = play((i) => klass(a, b, 15, i));
    return { quick: all[N / 10]!.t, mid: all[N / 2]!.t, right: all.filter((x) => x.pos * (b - a) > 0).length / N };
  };
  /** teams of any size; `same` = everybody equally good and quick, else spread as in `klass`. `hush` = the weaker half of the left team stops after so many seconds */
  const mixed = (sizes: [number, number], skill: number, seed: number, same: boolean, hush?: number) => {
    const rnd = seededRng(seed * 7919), all: Pupil[] = [0, 1].flatMap((side) => Array.from({ length: sizes[side]! }, () => {
      const every = 3 + rnd() * 5;
      return { side, skill: same ? skill : Math.min(0.98, Math.max(0.2, skill + (rnd() + rnd() - 1) * 0.35)), gap: same ? () => 3 + rnd() * 5 : () => every * (0.6 + rnd() * 0.8), at: rnd() * 5, miss: 0, rnd };
    }));
    if (hush !== undefined) for (const x of all.filter((x) => !x.side).sort((a, b) => a.skill - b.skill).slice(0, sizes[0] >> 1)) x.stop = hush;
    // neither side answers first
    return match(seed % 2 ? all : all.reverse());
  };
  const share = (n: number, f: (seed: number) => { pos: number }) => Array.from({ length: n }, (_, i) => f(i + 1)).reduce((a, x) => a + (x.pos < 0 ? 1 : x.pos ? 0 : 0.5), 0) / n;
  it.each([[1, 10], [3, 9], [5, 20], [15, 27]] as [number, number][])("fair with any numbers: %i against %i of the same skill win 46 to 54 %% of 2,000 matches each", (...sizes) => {
    for (const same of [true, false]) {
      const left = share(2000, (i) => mixed(sizes, 0.7, i, same));
      expect(left, same ? "all alike" : "a class").toBeGreaterThanOrEqual(0.46);
      expect(left, same ? "all alike" : "a class").toBeLessThanOrEqual(0.54);
    }
  }, 30_000);
  it("a team gains nothing by telling its weaker half to stop", () => {
    for (const skill of [0.6, 0.7, 0.8]) for (const hush of [10, 60]) {
      const left = share(1000, (i) => mixed([15, 15], skill, i, false, hush));
      expect(left, `${skill} from ${hush} s`).toBeLessThanOrEqual(0.5);
    }
  }, 30_000);
  it("equal teams play to the end or nearly, a clearly better team wins earlier", () => {
    const even = many(0.7, 0.7), better = many(0.6, 0.8), far = many(0.5, 0.85);
    expect(even.quick).toBeGreaterThan(150);
    expect(even.mid).toBe(180);
    expect(better.mid).toBeGreaterThan(90);
    expect(better.mid).toBeLessThan(120);
    expect(better.right).toBeGreaterThan(0.95);
    expect(far.mid).toBeLessThan(90);
    expect(far.quick).toBeGreaterThan(30);
  });
  it("the team with somebody who is always wrong loses: 95 % of the matches of 15, 99 % of 4", () => {
    for (const [per, least] of [[15, 0.95], [4, 0.99]] as const)
      expect(play((i) => oneWrong(per, i)).filter((x) => x.pos > 0).length / N, `${per} a side`).toBeGreaterThanOrEqual(least);
  });
  it("few matches between equal classes end in the middle", () => {
    for (const per of [15, 4]) expect(play((i) => klass(0.75, 0.75, per, i)).filter((x) => Math.abs(x.pos) < 5).length / N, `${per} a side`).toBeLessThan(0.08);
  });
});
