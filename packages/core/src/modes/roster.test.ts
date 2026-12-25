/** P21: who plays (caught list, roster, watchers, typed names), team sizes, and the final rank that waits for the film. */
import { describe, expect, it } from "vitest";
import type { HostCmd, HostView, PickerHostView, PlayerView, SplitHostView, TeamHostView, TeamPlayerView } from "../protocol.js";
import { parseClientMsg } from "../protocol.js";
import { parseQuiz } from "../quiz/schema.js";
import { TELL_MS } from "./classic/reducer.js";
import { missingPlayers, modes, switchRoom, type RosterPick } from "./index.js";
import type { Mode, Out, RoomEvent } from "./types.js";

const quiz = (() => {
  const q = { type: "choice", prompt: "?", choices: [{ text: "a", correct: true }, { text: "b" }] };
  const r = parseQuiz({ harre: 1, title: "T", questions: [q, q] });
  if (!r.ok) throw new Error("quiz");
  return r.quiz;
})();
const SET = { introMs: 0, closedMs: 0 };
const QUIZ_MODES = ["classic", "team", "tug"]; // the race draws its people itself: race/race.test.ts

class G {
  m: Mode<any>;
  s: any;
  now = 1000;
  out: Out[] = [];
  constructor(mode: string, n: number, settings: object = SET) {
    this.m = modes[mode]!;
    this.s = this.m.init({ code: "123456", quiz, settings: { ...settings }, now: 0 });
    for (let i = 1; i <= n; i++) this.join(i);
  }
  ev(e: RoomEvent) {
    const r = this.m.reduce(this.s, e, this.now);
    this.s = r.state;
    this.out = r.out;
    return r;
  }
  join(i: number) { return this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` }); }
  host(cmd: HostCmd) { return this.ev({ e: "host", cmd }); }
  to(mode: string, pick?: RosterPick, settings: Record<string, unknown> = { ...SET }) {
    this.s = switchRoom(this.s, modes[mode]!, quiz, settings, this.now, pick);
    this.m = modes[mode]!;
    return this;
  }
  v<T = HostView>(): T { return this.m.hostView(this.s) as T; }
  me<T = PlayerView>(id: string): T { return this.m.playerView(this.s, id) as T; }
  until(phase: string) { for (let i = 0; i < 9 && this.s.phase !== phase; i++) this.host({ t: "next" }); expect(this.s.phase).toBe(phase); }
  answer(id: string, ok = true) { this.now = this.s.openAt; this.ev({ e: "answer", playerId: id, qid: this.s.quiz.questions[this.s.qi].qid, value: ok ? "a" : "b", elapsed: 0 }); }
  sizes() { return this.v<TeamHostView>().teams.map((t) => t.members.length); }
  teamOf(id: string) { return this.v<TeamHostView>().teams.findIndex((t) => t.members.some((m) => m.id === id)); }
  /** a round of hide-and-seek with the computer seeker; returns who was caught */
  hunt(catches = 1) {
    this.host({ t: "pickerSettings", settings: { catches } });
    this.host({ t: this.s.phase === "lobby" ? "start" : "next" });
    for (const p of this.s.players) if (!p.typed) this.ev({ e: "hide", playerId: p.id, spot: 1 });
    this.host({ t: "seek", history: { recent: [], last: [] } });
    expect(this.v<PickerHostView>().bag.length).toBe(this.s.bag.length); // nothing new before the catch is shown
    const before = [...this.s.bag];
    this.now = this.s.endsAt;
    this.ev({ e: "tick" });
    expect(before.every((id) => this.s.bag.includes(id))).toBe(true);
    return this.v<PickerHostView>().caught!.map((c) => c.id);
  }
}

describe("caught list", () => {
  it("grows over rounds, each person once, survives other games, and can be cleared", () => {
    const g = new G("picker", 6);
    g.host({ t: "pickerNames", names: ["Lan"] });
    const seen = new Set<string>();
    for (let k = 0; k < 6; k++) {
      for (const id of g.hunt(3)) seen.add(id);
      const bag = g.v<PickerHostView>().bag;
      expect(new Set(bag)).toEqual(seen);
      expect(bag).toHaveLength(seen.size);
    }
    expect(seen.size).toBeGreaterThan(3);
    const bag = g.v<PickerHostView>().bag;
    g.to("classic", { roster: bag.slice(0, 2) }).to("poll").to("picker");
    expect(g.v<PickerHostView>().bag).toEqual(bag); // typed people keep their id too
    g.host({ t: "kick", playerId: bag.find((id) => id.startsWith("p"))! });
    expect(g.v<PickerHostView>().bag).toHaveLength(bag.length - 1);
    g.host({ t: "bagClear" });
    expect(g.v<PickerHostView>().bag).toEqual([]);
  });
});

describe("roster", () => {
  for (const mode of QUIZ_MODES.filter((m) => m !== "tug")) // tug asks nobody at the same time: tug/tug.test.ts
    it(`${mode}: only the chosen play; the others watch and are never counted or waited for`, () => {
      const g = new G("picker", 6).to(mode, { roster: ["p2", "p3", "p5"] }, { ...SET, count: 2 });
      expect(g.v().players.map((p) => p.id)).toEqual(["p2", "p3", "p5"]);
      expect(g.v().watchers.map((p) => p.id)).toEqual(["p1", "p4", "p6"]);
      expect(g.me("p1")).toMatchObject({ eligible: false, watch: { top: [] } });
      expect(g.me("p2").watch).toBeUndefined();
      g.join(7); // late joiners watch, in the lobby and later
      g.host({ t: "start" });
      g.until("open");
      g.join(8);
      expect(g.v().watchers).toHaveLength(5);
      expect(g.v().connected).toBe(3);
      expect(g.me("p1").question).toBeNull();
      g.answer("p1");
      expect(g.v().answered).toBe(0);
      for (const id of ["p2", "p3", "p5"]) g.answer(id, id !== "p5");
      expect(g.s.phase).toBe("closed"); // waited for three, not eight
      g.until("reveal");
      expect(g.v().reveal).toMatchObject({ answered: 3, correctCount: 2 });
      g.until("board");
      const shown = JSON.stringify([g.v().board, g.v().moment]);
      for (const w of ["P1", "P4", "P6", "P7", "P8"]) expect(shown).not.toContain(`"${w}"`);
      expect(g.me("p1").watch!.top.length).toBeGreaterThan(0);
      for (const m of [1, 2, 7]) expect(JSON.stringify(g.me(`p${m}`)).length).toBeLessThan(1000);
      g.until("open");
      for (const id of ["p2", "p3", "p5"]) g.answer(id, id !== "p5");
      g.until("podium");
      expect(g.me("p1").watch!.top).toEqual([]);
      g.until("awards");
      expect(g.me("p1").watch!.top.length).toBeGreaterThan(0);
      expect(JSON.stringify([g.v().podium, g.v().awards])).not.toMatch(/"P(1|4|6|7|8)"/);
      // a watcher that lost its line comes back as one
      g.ev({ e: "leave", playerId: "p4" });
      g.ev({ e: "join", name: "", token: "t4", newId: "x", newToken: "x" });
      expect(g.v().watchers.find((p) => p.id === "p4")!.connected).toBe(true);
      // next game: everybody again
      g.to(mode);
      expect(g.v().players).toHaveLength(8);
      expect(g.v().watchers).toEqual([]);
      g.join(9);
      expect(g.v().players).toHaveLength(9);
    });

  it("tools and a roster nobody is left of take everybody", () => {
    const g = new G("picker", 3);
    expect(g.to("poll", { roster: ["p1"] }).s.players).toHaveLength(3);
    expect(g.to("classic", { roster: ["gone"] }).v().players).toHaveLength(3);
  });

  it("a watcher kept only in its socket is still a watcher after the object slept", () => {
    const g = new G("picker", 2).to("classic", { roster: ["p1"] });
    const saved = structuredClone(g.s);
    g.join(3);
    const soft = [g.m.soft!(g.s, "p1")!, g.m.soft!(g.s, "p3")!];
    g.s = saved;
    g.ev({ e: "wake", online: ["p1", "p3"], soft, restarted: false });
    expect(g.v().players.map((p) => p.id)).toEqual(["p1"]);
    expect(g.v().watchers.map((p) => p.id)).toEqual(["p2", "p3"]);
  });

  it("typed names stand in a team, count for nothing and are never waited for", () => {
    const g = new G("picker", 3);
    g.host({ t: "pickerNames", names: ["Lan", "Minh"] });
    const [lan, minh] = g.s.players.filter((p: any) => p.typed).map((p: any) => p.id);
    g.to("team", { roster: ["p1", "p2", lan], teams: [0, 1, 1] }, { ...SET, count: 2 });
    const teams = g.v<TeamHostView>().teams;
    expect(teams.map((t) => t.members.map((m) => m.name))).toEqual([["P1"], ["P2", "Lan"]]);
    expect(teams[1]!.members[1]).toMatchObject({ typed: true });
    expect(JSON.stringify(teams)).not.toContain(minh);
    g.host({ t: "start" });
    expect(g.sizes()).toEqual([1, 2]);
    g.until("open");
    g.answer("p1");
    g.answer("p2");
    expect(g.s.phase).toBe("closed");
    g.until("board");
    expect(g.v<TeamHostView>().teams.map((t) => t.score)).toEqual([1000, 1000]); // Lan does not pull the average down
    g.join(4); // the name is taken by a typed person
    g.ev({ e: "join", name: "Lan", newId: "p5", newToken: "t5" });
    expect(g.v().watchers.at(-1)!.name).toBe("Lan 2");
  });

  it("teams of a split go along, typed names included", () => {
    const g = new G("split", 5);
    g.host({ t: "split", params: { who: "all", ids: [], n: 1, by: "count", value: 3, manual: ["Lan"], seed: 4 } });
    const teams = g.v<SplitHostView>().teams!;
    const roster = teams.flatMap((t) => t.ids);
    g.to("team", { roster, teams: teams.flatMap((t) => t.ids.map(() => t.index)) }, { ...SET, count: 3 });
    expect(g.v<TeamHostView>().teams.map((t) => t.members.map((m) => m.name).sort())).toEqual(teams.map((t) => [...t.members].sort()));
    // three teams don't fit on one rope: dealt again
    g.to("split").to("tug", { roster, teams: roster.map((_, i) => i % 3) });
    expect(g.sizes()).toEqual([3, 3]);
  });

  it("200 people with their teams fit into one message", () => {
    const roster = Array.from({ length: 200 }, (_, i) => `id${String(i).padStart(8, "0")}`);
    const m = parseClientMsg(JSON.stringify({ t: "switch", mode: "team", quizId: "sample", settings: { count: 6 }, roster, teams: roster.map((_, i) => i % 6) }));
    expect(m).toMatchObject({ t: "switch", quizId: "sample" });
  });

  it("says how many phones are missing", () => {
    expect([missingPlayers("classic", 0), missingPlayers("team", 1), missingPlayers("cup", 0), missingPlayers("tug", 7)]).toEqual([1, 1, 2, 0]);
  });
});

describe("team sizes", () => {
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  it("+ and − keep the total, the others give or take one by one, no team drops below 1", () => {
    const g = new G("team", 12, { ...SET, count: 4 });
    expect(g.sizes()).toEqual([3, 3, 3, 3]);
    for (let k = 1; k <= 3; k++) { g.host({ t: "teamSize", team: 0, by: 1 }); expect(sum(g.sizes())).toBe(12); }
    expect(g.sizes()).toEqual([6, 2, 2, 2]);
    for (let k = 0; k < 9; k++) g.host({ t: "teamSize", team: 0, by: 1 });
    expect(g.sizes()).toEqual([9, 1, 1, 1]);
    g.host({ t: "teamSize", team: 1, by: -1 });
    expect(g.sizes()).toEqual([9, 1, 1, 1]);
    g.host({ t: "reshuffle" });
    expect(g.sizes()).toEqual([9, 1, 1, 1]); // "Xáo lại" keeps the sizes
    g.host({ t: "teamSettings", settings: { self: true } });
    expect(g.sizes()).toEqual([9, 1, 1, 1]);
    const s = g.s;
    g.host({ t: "start" });
    expect(g.sizes()).toEqual([9, 1, 1, 1]); // and so does the start
    g.s = s;
    g.host({ t: "teamEven" });
    expect(g.sizes()).toEqual([3, 3, 3, 3]);
  });
  it("a moved portrait stays where the host put it", () => {
    const g = new G("team", 4, { ...SET, count: 2 });
    const id = "p1", to = 1 - g.teamOf(id);
    g.host({ t: "teamMove", playerId: id, team: to });
    expect(g.teamOf(id)).toBe(to);
    expect([...g.sizes()].sort()).toEqual([1, 3]);
    g.host({ t: "start" });
    expect(g.teamOf(id)).toBe(to);
    g.host({ t: "teamMove", playerId: id, team: 1 - to }); // not during the game
    expect(g.teamOf(id)).toBe(to);
  });
  for (const mode of ["team"])
    it(`${mode}: 1 against 5, all right on both sides, is a draw`, () => {
      const g = new G("picker", 6).to(mode, { roster: ["p1", "p2", "p3", "p4", "p5", "p6"], teams: [0, 1, 1, 1, 1, 1] }, { ...SET, count: 2 });
      g.host({ t: "start" });
      g.until("open");
      for (let i = 1; i <= 6; i++) g.answer(`p${i}`);
      g.until("board");
      const [a, b] = g.v<TeamHostView>().teams;
      expect(a!.score).toBe(b!.score);
    });
  it("a phone that was away at the opening second and answers still counts for its team", () => {
    const g = new G("picker", 3).to("team", { roster: ["p1", "p2", "p3"], teams: [0, 1, 1] }, { ...SET, count: 2 });
    g.host({ t: "start" });
    g.ev({ e: "leave", playerId: "p1" });
    g.until("open");
    g.ev({ e: "join", name: "", token: "t1", newId: "x", newToken: "x" });
    for (const id of ["p1", "p2", "p3"]) g.answer(id);
    expect(g.s.teamDelta).toEqual([1000, 1000]);
  });
});

describe("pupils change teams", () => {
  const room = (self: boolean) => new G("team", 6, { ...SET, count: 2, self });
  const go = (g: G, id: string, team: number) => g.ev({ e: "team", playerId: id, team });
  it("off: the phone only shows its team", () => {
    const g = room(false), at = g.teamOf("p1");
    go(g, "p1", 1 - at);
    expect(g.teamOf("p1")).toBe(at);
    expect(g.me<TeamPlayerView>("p1").free).toBeUndefined();
  });
  it("on: into any place nobody has chosen, sizes stay, a full team refuses, nothing after the start", () => {
    const g = room(true);
    expect(g.me<TeamPlayerView>("p1").free).toEqual([3, 3]);
    for (const id of ["p1", "p2", "p3"]) { go(g, id, 0); expect(g.teamOf(id)).toBe(0); expect(g.sizes()).toEqual([3, 3]); }
    expect(g.me<TeamPlayerView>("p4").free).toEqual([0, 3]);
    go(g, "p4", 0);
    expect(g.teamOf("p4")).toBe(1);
    expect(g.out).toContainEqual({ to: "self", msg: { t: "error", code: "teamTaken" } });
    go(g, "p1", 1); // there and back while there is room
    go(g, "p1", 0);
    expect(g.teamOf("p1")).toBe(0);
    g.host({ t: "teamSize", team: 0, by: -1 }); // the host's sizes win over a choice
    expect(g.sizes()).toEqual([2, 4]);
    const at = g.teamOf("p2");
    g.host({ t: "start" });
    go(g, "p2", 1 - at);
    expect(g.teamOf("p2")).toBe(at);
  });
});

describe("final rank", () => {
  for (const mode of QUIZ_MODES.filter((m) => m !== "tug"))
    it(`${mode}: phones tell the place only after the projector has, or when time is up`, () => {
      const end = () => {
        const g = new G(mode, 3, { ...SET, count: 2 });
        g.host({ t: "start" });
        g.until("open");
        for (const i of [1, 2, 3]) g.answer(`p${i}`, i === 1);
        g.until("board");
        g.until("open");
        for (const i of [1, 2, 3]) g.answer(`p${i}`, i === 1);
        g.until("podium");
        expect(g.out.some((o) => "msg" in o && o.msg.t === "you")).toBe(false);
        expect(g.me("p1")).toMatchObject({ held: true, you: null });
        return g;
      };
      let g = end();
      const step = g.host({ t: "told" });
      expect(step.out.filter((o) => "msg" in o && o.msg.t === "you")).toHaveLength(3);
      expect(g.me("p1").held).toBeUndefined();
      expect(g.me("p1").you!.total).toBeGreaterThan(0);
      expect(g.m.alarmAt(g.s)).toBeNull();
      expect(g.host({ t: "told" }).out).toEqual([]); // once
      // the host is gone
      g = end();
      const at = g.m.alarmAt(g.s)!;
      expect(at).toBe(g.s.phaseAt + TELL_MS);
      g.now = at;
      g.ev({ e: "tick" });
      expect(g.me("p1").you).not.toBeNull();
      // the host skips ahead
      g = end();
      g.host({ t: "next" });
      expect(g.s.phase).toBe("awards");
      expect(g.me("p1").you).not.toBeNull();
    });
});
