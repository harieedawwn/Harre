/** Every row of docs/spec/tea.md, played through the real reducer (wrapped like in a room). */
import { describe, expect, it } from "vitest";
import { ServerMsg, TeaHostView as HostShape, TeaPlayerView as PlayerShape, type HostCmd, type TeaDo, type TeaHostView, type TeaPlayerView, type TeaShop } from "../../protocol.js";
import { parseQuiz } from "../../quiz/schema.js";
import { modes, switchRoom } from "../index.js";
import { newRun, playable, advance, rest } from "../tug/deck.js";
import type { Out, RoomEvent } from "../types.js";
import { cleanShop } from "./names.js";
import type { TeaState } from "./reducer.js";
import { BAGS, CUP_MIN_MS, JAM_MS, PACK_MS, priceOf, safeName, TANK_FULL, tanksOf, TEA_CLOSING_MS, TEA_DECIDER_MS, TEA_ENTER_MS, TEA_GRACE_MS, TEA_KEEP_MS, TEA_LAST_MS, TEA_LEN_MS, TEA_SETUP_MS, TEA_SKIP_MS, TEA_STATIONS, tipOf, WALK_MS, type Drink, type TeaStation } from "./rules.js";
import { HELP_AFTER_MS } from "./shop.js";

const choice = { type: "choice", prompt: "Câu hỏi", choices: [{ text: "phải", correct: true }, { text: "trái" }, { text: "giữa" }] };
const quizOf = (n: number, extra: object[] = []) => {
  const r = parseQuiz({ harre: 1, title: "T", questions: [...Array.from({ length: n }, () => choice), ...extra] });
  if (!r.ok) throw new Error("quiz");
  return r.quiz;
};
const tea = modes.tea!;
const drinkOf = (x: Drink): Drink => ({ tea: x.tea, top: x.top, cov: x.cov });

class G {
  s: TeaState;
  now = 1_000_000;
  out: Out[] = [];
  /** when the projector asks for the next step */
  soon: number | null = null;
  n: Record<string, number> = {};
  constructor(players: number, teams = Math.min(8, Math.floor(players / 3)), settings: object = {}, quiz = quizOf(12)) {
    this.s = tea.init({ code: "123456", quiz, settings, now: 0 });
    for (let i = 1; i <= players; i++) this.join(i);
    if (teams) this.host({ t: "teaTeams", teams: Array.from({ length: teams }, (_, k) => [1, 2, 3].map((i) => `p${k * 3 + i}`)) });
  }
  ev(e: RoomEvent) {
    const r = tea.reduce(this.s, e, this.now);
    this.s = r.state;
    this.out = r.out;
    this.soon = r.alarmAt;
    HostShape.parse(this.v);
    for (const p of this.s.players.slice(0, 8)) PlayerShape.parse(this.me(p.id));
    for (const o of r.out) if ("msg" in o) ServerMsg.parse(o.msg);
    // no wire tells what is right before somebody has answered
    expect(JSON.stringify([this.v, ...r.out.flatMap((o) => ("msg" in o && o.msg.t !== "judged" ? [o.msg] : []))])).not.toMatch(/"correct"|"answer"|"value"/);
    return r;
  }
  join(i: number) { return this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` }); }
  again(i: number) { return this.ev({ e: "join", name: "", token: `t${i}`, newId: "x", newToken: "x" }); }
  leave(i: number) { return this.ev({ e: "leave", playerId: `p${i}` }); }
  host(cmd: HostCmd) { return this.ev({ e: "host", cmd }); }
  get v() { return tea.hostView(this.s) as TeaHostView; }
  me(id: string) { return tea.playerView(this.s, id) as TeaPlayerView; }
  get alarm() { return tea.alarmAt(this.s); }
  tick(at = this.alarm!) { this.now = at; return this.ev({ e: "tick" }); }
  /** match time */
  get t() { return this.now - this.s.match!.openAt; }
  at(t: number) { this.now = this.s.match!.openAt + t; return this.ev({ e: "tick" }); }
  /** the match runs, everybody has the station of their place in the team */
  open() {
    if (this.s.phase === "lobby") {
      this.host({ t: "start" });
      for (const x of this.s.teams) x.ids.forEach((id, k) => this.ev({ e: "teaSeat", playerId: id, station: TEA_STATIONS[k]! }));
      this.host({ t: "next" });
    }
    if (this.s.phase === "tree") this.host({ t: "next" });
    this.tick();
    expect(this.s.phase).toBe("open");
    return this;
  }
  who(side: 0 | 1, st: TeaStation) { return this.s.teams[this.s.match!.pair[side]]!.seats[TEA_STATIONS.indexOf(st)]!; }
  do(id: string, d: TeaDo) { this.n[id] = (this.me(id).did ?? 0) + 1; this.ev({ e: "tea", playerId: id, n: this.n[id]!, do: d }); return this.no(id); }
  /** why the room said no to this phone in the last step */
  no(id: string) { const o = this.out.find((x) => "msg" in x && x.msg.t === "shop" && typeof x.to === "object" && x.to.player === id); return o && "msg" in o && o.msg.t === "shop" ? (o.msg.no ?? null) : undefined; }
  ask(id: string, ok = true, ms = 2000) {
    const a = this.me(id).run.ask!;
    return this.ev({ e: "answer", playerId: id, qid: String(a.n), value: a.choices.find((c) => c.text === (ok ? "phải" : "trái"))!.id, elapsed: ms });
  }
  said(t: string) { return this.out.flatMap((o) => ("msg" in o && o.msg.t === t ? [o.msg as Record<string, unknown>] : [])); }
  shop(side: 0 | 1 = 0) { return this.me(this.who(side, "pha")).shop as TeaShop; }
  /** one drink from the tap to the customer on this seat; tanks are kept full by magic */
  serve(side: 0 | 1, seat = 0) {
    const [kho, pha, giao] = TEA_STATIONS.map((st) => this.who(side, st)) as [string, string, string];
    void kho;
    this.s.match!.shops[side].tanks.fill(TANK_FULL);
    const g = this.shop(side).seats[seat]!, d = drinkOf(g);
    this.now = Math.max(this.now, this.s.match!.openAt + this.s.match!.shops[side].made * CUP_MIN_MS + 1);
    expect(this.do(pha, { a: "cup", ...d })).toBe(null);
    this.now += 400;
    this.ask(pha);
    const c = this.shop(side).cups.find((x) => x.at === "belt")!;
    this.do(giao, { a: "pack", cup: c.id });
    this.now += PACK_MS + 400;
    this.ask(giao);
    expect(this.do(giao, { a: "give", cup: c.id, guest: g.id })).toBe(null);
  }
  /** the three of both shops are at work, whatever this test lets them do: nobody steps in for somebody idle */
  busy() { for (const w of this.s.match!.watch.flat()) w.since = 1e9; return this; }
  close() { this.now = this.s.match!.closesAt + TEA_GRACE_MS; this.ev({ e: "tick" }); expect(this.s.phase).toBe("closing"); this.tick(); expect(this.s.phase).toBe("count"); }
  /** a whole match, this side sells one drink */
  win(side: 0 | 1) { this.open(); this.serve(side); this.close(); this.host({ t: "next" }); }
}

describe("tea: from the draw to the champion", () => {
  it("draws, takes stations, names, tree, every match by hand, champion", () => {
    const g = new G(14, 4);
    expect(g.v.teams.map((x) => x.ids.length)).toEqual([3, 3, 3, 3]);
    g.host({ t: "start" });
    expect([g.s.phase, g.v.until]).toEqual(["setup", g.now + TEA_SETUP_MS]);
    // the first tap has it
    g.ev({ e: "teaSeat", playerId: "p2", station: "pha" });
    g.ev({ e: "teaSeat", playerId: "p1", station: "pha" });
    expect(g.said("rejected")).toMatchObject([{ qid: "seat", reason: "dup" }]);
    g.ev({ e: "teaName", playerId: "p1", name: "Trà sữa Ngõ Nhỏ" });
    g.ev({ e: "teaName", playerId: "p4", name: "Trà sữa ngõ nhỏ" });
    expect(g.said("rejected")).toMatchObject([{ qid: "name", reason: "dup" }]);
    g.ev({ e: "teaName", playerId: "p4", name: "địt" });
    expect(g.said("rejected")).toMatchObject([{ qid: "name", reason: "invalid" }]);
    g.tick();
    expect(g.s.phase).toBe("tree");
    // the rest comes by chance: everybody has one station, every shop a name of its own
    for (const x of g.v.teams) expect([...x.seats].sort()).toEqual([...x.ids].sort());
    expect(g.v.teams[0]!.seats[1]).toBe("p2");
    expect(g.v.teams[0]!.name).toBe("Trà sữa Ngõ Nhỏ");
    expect(new Set(g.v.teams.map((x) => x.name)).size).toBe(4);
    expect(g.v.teams.slice(1).every((x) => safeName(x.name!) !== null)).toBe(true);
    expect(g.alarm).toBe(null);
    g.host({ t: "teaRename", team: 0 });
    expect(safeName(g.v.teams[0]!.name!)).not.toBe(null);
    expect(JSON.stringify(g.v.rounds)).not.toContain("Ngõ");
    expect(g.v.rounds.map((r) => r.matches.length)).toEqual([2, 1]);
    const sold = [0, 0, 0, 0], win = (side: 0 | 1) => { const pair = g.v.pair!; g.win(side); g.v.rounds.flatMap((r) => r.matches).filter((m) => m.a?.id === String(pair[0]) && m.b?.id === String(pair[1])).forEach((m) => { sold[pair[0]]! += m.a!.score; sold[pair[1]]! += m.b!.score; }); };
    win(0);
    expect([g.s.phase, g.v.last, g.v.cur]).toEqual(["tree", 0, 1]);
    win(1);
    expect(g.v.pair).toEqual([0, 3]);
    expect(g.me("p4").team!.alive).toBe(false);
    expect(g.me("p4").team!.cups).toBe(null);
    win(1);
    expect([g.s.phase, g.v.champion]).toEqual(["podium", 3]);
    expect([g.me("p10").champion, g.me("p1").champion]).toEqual([true, false]);
    // the end on the phone: the cups of the own shop, all matches together
    expect([1, 4, 7, 10].map((i) => g.me(`p${i}`).team!.cups)).toEqual(sold);
    expect(Math.max(...sold)).toBeGreaterThan(0);
  });
  it("byes as in the duels; 2 to 8 teams", () => {
    for (let n = 2; n <= 8; n++) {
      const g = new G(n * 3, n);
      let matches = 0;
      g.open();
      while (g.s.phase !== "podium") { if (g.s.phase === "tree") g.open(); g.serve(0); g.close(); g.host({ t: "next" }); matches++; }
      expect(matches).toBe(n - 1);
    }
  });
  it("does not start with one team, without questions to tap, or with a team nobody of is there", () => {
    const one = new G(6, 1);
    one.host({ t: "start" });
    expect(one.s.phase).toBe("lobby");
    const text = new G(6, 2, {}, quizOf(0, [{ type: "text", prompt: "?", accept: ["a"] }]));
    expect(text.v.fit).toBe(0);
    text.host({ t: "start" });
    expect(text.s.phase).toBe("lobby");
    const gone = new G(6, 2);
    [4, 5, 6].forEach((i) => gone.leave(i));
    gone.host({ t: "start" });
    expect(gone.s.phase).toBe("lobby");
  });
  it("host may skip the walk and stop; names off = all from the safe list", () => {
    const g = new G(6, 2, { names: false });
    g.host({ t: "start" });
    expect(g.me("p1").team).toMatchObject({ naming: false });
    expect(g.v.teams.every((x) => safeName(x.name!) !== null)).toBe(true);
    g.host({ t: "next" });
    g.host({ t: "next" });
    expect(g.v.openAt).toBe(g.now + TEA_ENTER_MS);
    g.host({ t: "next" });
    expect([g.v.openAt, g.v.closesAt]).toEqual([g.now + TEA_SKIP_MS, g.now + TEA_SKIP_MS + TEA_LEN_MS]);
    g.host({ t: "teaStop" });
    expect([g.s.phase, g.v.teams.length]).toEqual(["lobby", 2]);
  });
});

describe("tea: stations", () => {
  it("kho: one hose, +2 per right answer, wrong jams 2.5 s, no questions for a full tank", () => {
    const g = new G(6).open(), kho = g.who(0, "kho");
    g.at(1000);
    g.ask(kho);
    expect(g.said("rejected")).toMatchObject([{ reason: "stale" }]); // no hose anywhere
    expect(g.do(kho, { a: "plug", tank: 5 })).toBe(null);
    expect(g.shop().tanks[5]).toBe(4);
    g.ask(kho);
    expect(g.shop().tanks[5]).toBe(6);
    g.now += 1000;
    g.ask(kho, false);
    expect(g.said("judged")[0]).toMatchObject({ ok: false });
    expect([g.shop().tanks[5], g.shop().jam[0]]).toEqual([6, g.t + JAM_MS.kho]);
    g.now += 2000;
    g.ask(kho);
    expect(g.said("rejected")).toMatchObject([{ reason: "early" }]);
    g.now += 501;
    g.ask(kho);
    expect(g.shop().tanks[5]).toBe(TANK_FULL);
    g.now += 1000;
    g.ask(kho);
    expect(g.said("rejected")).toMatchObject([{ reason: "stale" }]);
  });
  it("pha: a cup takes its three portions; the lever sends the tray; wrong keeps everything; nobody ordered = the bin", () => {
    const g = new G(6).open(), pha = g.who(0, "pha");
    const [a, b] = g.shop().seats as unknown as [Drink, Drink];
    g.at(5000);
    g.do(pha, { a: "pour", tea: a.tea });
    expect(g.shop().brew).toBe(a.tea);
    g.do(pha, { a: "cup", ...drinkOf(a) });
    for (const i of tanksOf(a)) expect(g.shop().tanks[i]).toBe(3);
    expect([g.shop().brew, g.shop().seats[0]!.made]).toEqual([null, g.shop().cups[0]!.id]);
    g.do(pha, { a: "cup", ...drinkOf(b) });
    g.ask(pha, false);
    expect(g.shop().cups.map((c) => c.at)).toEqual(["tray", "tray"]);
    g.now += JAM_MS.pha;
    g.ask(pha);
    expect(g.shop().cups.map((c) => c.at)).toEqual(["belt", "belt"]);
    // the same once more: nobody waits for it any more
    g.now += 5000;
    const before = g.shop().tanks.reduce((n, x) => n + x);
    expect(g.do(pha, { a: "cup", ...drinkOf(a) })).toBe(null);
    expect([g.shop().cups.length, g.shop().bin!.at, g.shop().tanks.reduce((n, x) => n + x)]).toEqual([2, g.t, before - 3]);
    g.do(pha, { a: "trash", tea: a.tea });
    expect(g.shop().tanks.reduce((n, x) => n + x)).toBe(before - 4);
  });
  it("what is not possible is refused, and the phone is told why", () => {
    const g = new G(6).open(), pha = g.who(0, "pha"), kho = g.who(0, "kho"), giao = g.who(0, "giao");
    const d = drinkOf(g.shop().seats[0]!);
    g.at(200);
    expect(g.do(pha, { a: "plug", tank: 1 })).toBe("station");
    g.do(pha, { a: "cup", ...d });
    expect(g.do(pha, { a: "cup", ...d })).toBe("fast");
    g.at(20_000);
    g.s.match!.shops[0].tanks[d.tea] = 0;
    expect(g.do(pha, { a: "cup", ...d })).toBe("empty");
    expect(g.do(pha, { a: "pour", tea: d.tea })).toBe("empty");
    expect(g.do(giao, { a: "pack", cup: 99 })).toBe("gone");
    g.s.match!.shops[0].tanks.fill(TANK_FULL);
    for (const x of g.shop().seats.slice(1)) g.do(pha, { a: "cup", ...drinkOf(x!) });
    expect(g.do(pha, { a: "cup", ...drinkOf(g.shop().queue[0]!) })).toBe("busy");
    // sent twice counts once, and the answer says how things stand
    const cups = g.shop().cups.length;
    g.ev({ e: "tea", playerId: pha, n: g.me(pha).did, do: { a: "cup", ...d } });
    expect([g.no(pha), g.shop().cups.length]).toEqual([null, cups]);
    // somebody of the class has no station at all
    g.ev({ e: "tea", playerId: kho, n: 50, do: { a: "plug", tank: 2 } });
    expect(g.me(kho).did).toBe(50);
  });
  it("giao: the machine needs 1.3 s, right packs, wrong gives the cup back for 1 s, the wrong customer sends the bag back", () => {
    const g = new G(6).open(), pha = g.who(0, "pha"), giao = g.who(0, "giao");
    const [a] = g.shop().seats;
    g.at(5000);
    g.do(pha, { a: "cup", ...drinkOf(a!) });
    g.ask(pha);
    const id = g.shop().cups[0]!.id;
    expect(g.do(giao, { a: "pack", cup: id })).toBe(null);
    expect(g.shop().readyAt).toBe(g.t + PACK_MS);
    g.now += PACK_MS;
    g.ask(giao, false);
    expect([g.shop().cups[0]!.at, g.shop().jam[2]]).toEqual(["belt", g.t + JAM_MS.giao]);
    expect(g.do(giao, { a: "pack", cup: id })).toBe("busy");
    g.now += JAM_MS.giao;
    g.do(giao, { a: "pack", cup: id });
    g.now += PACK_MS;
    g.ask(giao);
    expect(g.shop().cups[0]!.at).toBe("bag");
    expect(g.do(giao, { a: "give", cup: id, guest: g.shop().seats[1]!.id })).toBe("wrong");
    expect([g.shop().cups.length, g.shop().no]).toEqual([1, { seat: 1, at: g.t }]);
    const next = g.shop().queue[0]!;
    g.do(giao, { a: "give", cup: id, guest: a!.id });
    expect([g.shop().sold, g.shop().cups.length]).toEqual([1, 0]);
    expect(g.shop().seats[0]).toMatchObject({ id: next.id, sat: g.t + WALK_MS });
    expect(g.shop().queue.length).toBe(3);
    expect(g.s.match!.shops[0].money).toBe(priceOf(a!) + 10_000);
  });
  it("bags for three people who are not here yet leave room for one who is", () => expect(BAGS).toBe(4));
  it("tips fall with the time at the counter", () => expect([5000, 30_000, 60_000].map(tipOf)).toEqual([10_000, 5000, 0]));
  it("both shops get the same people with the same orders", () => {
    const g = new G(6).open(), strip = (s: TeaShop) => [...s.seats, ...s.queue].map((x) => [drinkOf(x!), x!.avatar]);
    expect(strip(g.shop(0))).toEqual(strip(g.shop(1)));
    g.at(5000);
    g.serve(0);
    g.serve(1);
    expect(strip(g.shop(0))).toEqual(strip(g.shop(1)));
  });
});

describe("tea: the class", () => {
  const full = (g: G, id: string) => { for (let i = 0; i < 3; i++) { g.now += 2500; g.ask(id); } };
  it("three right answers, a drink at one of the shops, the counter, served, from the start", () => {
    const g = new G(8, 2).open();
    g.at(1000);
    g.ask("p7", false);
    expect(g.me("p7").guest!.bar).toBe(0);
    g.ev({ e: "teaOrder", playerId: "p7", shop: 0, drink: { tea: 0, top: 0, cov: 0 } });
    expect(g.said("rejected")).toMatchObject([{ qid: "order", reason: "closed" }]);
    full(g, "p7");
    expect(g.said("judged")[0]).toMatchObject({ bar: 3 });
    expect(g.said("free")).toMatchObject([{ free: [3, 3] }]);
    g.now += 1000;
    g.ask("p7");
    expect(g.said("rejected")).toMatchObject([{ reason: "closed" }]);
    const want = { tea: 2, top: 1, cov: 2 };
    g.ev({ e: "teaOrder", playerId: "p7", shop: 0, drink: want });
    expect(g.me("p7").guest!.order).toEqual({ shop: 0, ...want, sat: null });
    expect(g.shop().queue.find((x) => x.who === "p7")).toMatchObject({ name: "P7", avatar: g.me("p7").me.avatar });
    expect(g.shop(1).queue.every((x) => x.who === null)).toBe(true);
    for (let i = 0; i < 9 && g.me("p7").guest!.order; i++) g.serve(0);
    expect(g.me("p7").guest).toMatchObject({ bar: 0, order: null, drink: { n: 1, ...want, shop: g.v.teams[0]!.name } });
  });
  it("takes no order that is begun, says no when nothing is free, and the bar stays full", () => {
    const g = new G(12, 2).open();
    for (const id of ["p7", "p8", "p9", "p10"]) full(g, id);
    const q = g.shop().queue, pha = g.who(0, "pha");
    g.do(pha, { a: "pour", tea: q[0]!.tea });
    const open = q.filter((x) => x.tea !== q[0]!.tea).length;
    g.now += 1100;
    g.ev({ e: "tick" });
    for (const [i, id] of ["p7", "p8", "p9"].slice(0, open).entries()) { g.ev({ e: "teaOrder", playerId: id, shop: 0, drink: { tea: 3, top: i, cov: 0 } }); expect(g.me(id).guest!.order).not.toBe(null); }
    expect(g.shop().queue[0]).toEqual(q[0]);
    g.ev({ e: "teaOrder", playerId: "p10", shop: 0, drink: { tea: 3, top: 3, cov: 0 } });
    expect(g.said("rejected")).toMatchObject([{ qid: "order", reason: "cap" }]);
    expect(g.me("p10").guest!.bar).toBe(3);
    g.ev({ e: "teaOrder", playerId: "p10", shop: 1, drink: { tea: 3, top: 3, cov: 0 } });
    expect(g.me("p10").guest!.order).not.toBe(null);
  });
  it("last 24 s: no new customers, no orders, counts covered; not served at the gong = the bar is full again", () => {
    const g = new G(8, 2).open().busy();
    full(g, "p7");
    full(g, "p8");
    g.at(TEA_LEN_MS - TEA_LAST_MS - 1);
    g.ev({ e: "teaOrder", playerId: "p7", shop: 1, drink: { tea: 0, top: 0, cov: 0 } });
    expect(g.me("p7").guest!.order).not.toBe(null); // in the last moment
    expect(g.v.shops![0].sold).toBe(0);
    g.at(TEA_LEN_MS - TEA_LAST_MS);
    expect(g.v.shops!.map((x) => x.sold)).toEqual([null, null]);
    expect(g.said("shop").some((m) => (m.shop as TeaShop).sold === null)).toBe(true);
    g.ev({ e: "teaOrder", playerId: "p8", shop: 1, drink: { tea: 0, top: 0, cov: 0 } });
    expect(g.said("rejected")).toMatchObject([{ reason: "cap" }]);
    g.serve(0);
    expect([g.shop().queue.length, g.shop().sold, g.v.shops![0].money]).toEqual([2, 1, null]);
    g.close();
    expect(g.me("p7").guest).toMatchObject({ bar: 3, order: null, drink: null });
  });
  it("a fresh place is kept 4 s for who has had no drink yet, whoever waited longest first, and their phone says so", () => {
    const g = new G(10, 2).open().busy(), d = { tea: 0, top: 0, cov: 0 };
    g.s.drink.p7 = { n: 1, shop: "", ...d };
    g.at(10_000);
    for (const id of ["p7", "p8", "p9"]) full(g, id); // places are old by now: for everybody
    for (const id of ["p7", "p8", "p9"]) expect(g.me(id).guest).toMatchObject({ free: [3, 3], turn: false });
    // the computer's orders are begun, all but one place that has just come
    for (const shop of g.s.match!.shops) for (const x of shop.queue) x.made = 999;
    g.now += 1500;
    g.ev({ e: "tick" });
    expect(g.me("p8").guest).toMatchObject({ free: [0, 0], turn: false });
    g.now += 100;
    g.s.match!.shops[1].queue[2] = { ...g.s.match!.shops[1].queue[2]!, id: 500, made: null };
    g.ev({ e: "tick" });
    expect(g.said("free")).toMatchObject([{ free: [0, 1], turn: true }]); // one only, and at once
    expect(["p7", "p8", "p9"].map((id) => [g.me(id).guest!.free[1], g.me(id).guest!.turn])).toEqual([[0, false], [1, true], [0, false]]);
    g.ev({ e: "teaOrder", playerId: "p7", shop: 1, drink: d });
    expect(g.said("rejected")).toMatchObject([{ reason: "cap" }]);
    const from = g.now;
    for (let k = 0; k < 50 && !g.me("p7").guest!.free[1]; k++) g.tick(g.soon!);
    expect(g.now - from).toBe(TEA_KEEP_MS);
    for (const id of ["p7", "p8", "p9"]) expect(g.me(id).guest).toMatchObject({ free: [0, 1], turn: false });
    // nobody without a drink waits: nothing is kept
    for (const id of ["p8", "p9"]) g.s.drink[id] = { n: 1, shop: "", ...d };
    g.s.match!.shops[0].queue[0] = { ...g.s.match!.shops[0].queue[0]!, id: 501, made: null };
    g.ev({ e: "tick" });
    expect(g.me("p7").guest).toMatchObject({ free: [1, 1], turn: false });
  });
  it("late join and lock: who comes in the middle is a customer at once", () => {
    const g = new G(6).open();
    g.at(3000);
    g.join(9);
    expect(g.me("p9")).toMatchObject({ side: null, shop: null, guest: { bar: 0 } });
    full(g, "p9");
    expect(g.me("p9").guest!.bar).toBe(3);
    g.host({ t: "lockRoom", on: true });
    g.join(10);
    expect(g.said("error")).toMatchObject([{ code: "locked" }]);
    g.leave(9);
    g.again(9);
    expect(g.me("p9").guest!.bar).toBe(3);
  });
  it("teams that do not play are customers too, and nobody of the class sees a shop", () => {
    const g = new G(12, 4).open(), off = g.v.teams.flatMap((x, i) => (g.v.pair!.includes(i) ? [] : x.ids));
    expect(off.length).toBe(6);
    for (const id of off) expect(g.me(id)).toMatchObject({ shop: null, side: null, guest: { bar: 0 } });
  });
});

describe("tea: winning", () => {
  it("most cups; the projector and the phones hear it only after the count, a phone never who has won", () => {
    const g = new G(6).open();
    g.at(4000);
    g.serve(1);
    g.now = g.s.match!.closesAt + TEA_GRACE_MS;
    g.ev({ e: "tick" });
    expect([g.v.winner, g.v.shops![1].sold, g.v.rounds[0]!.matches[0]!.b!.score]).toEqual([null, null, 0]);
    expect(g.v.until).toBe(g.now + TEA_CLOSING_MS);
    g.tick();
    expect([g.v.winner, g.v.shops![1].sold, g.v.rounds[0]!.matches[0]!.b!.score]).toEqual([1, 1, 1]);
    const me = JSON.stringify(g.me(g.who(0, "kho")));
    expect(JSON.parse(me).shop).toMatchObject({ sold: 0, money: 0 });
    expect(me).not.toContain("winner");
    g.host({ t: "next" });
    expect(g.v.rounds[0]!.matches[0]).toMatchObject({ winner: 1, by: "score" });
  });
  it("equal cups: more tips", () => {
    const g = new G(6).open();
    g.at(4000);
    g.serve(0);
    g.at(60_000);
    g.serve(1);
    g.close();
    expect(g.v.winner).toBe(0);
    g.host({ t: "next" });
    expect(g.v.rounds[0]!.matches[0]).toMatchObject({ winner: 0, by: "time" });
  });
  it("equal again: one decider of 30 s, then it is over", () => {
    const g = new G(7, 2).open();
    g.close();
    expect(g.v.winner).toBe(null);
    g.host({ t: "next" });
    expect([g.s.phase, g.v.decider, g.v.closesAt - g.v.openAt]).toEqual(["enter", true, TEA_DECIDER_MS]);
    g.tick();
    g.at(1000);
    expect(g.v.shops![0].sold).toBe(0); // not covered
    full(g);
    expect(g.said("free")).toMatchObject([{ free: [0, 0] }]);
    g.serve(1);
    g.close();
    g.host({ t: "next" });
    expect([g.s.phase, g.v.champion, g.v.rounds[0]!.matches[0]!.by]).toEqual(["podium", 1, "tie"]);
    // nothing sold at all: still a winner
    const z = new G(6).open();
    z.close();
    z.host({ t: "next" });
    z.tick();
    z.close();
    expect(z.v.winner).not.toBe(null);
  });
  const full = (g: G) => { for (let i = 0; i < 3; i++) { g.now += 2500; g.ask("p7"); } };
  it("what was done before the gong may arrive a moment later, not more", () => {
    const g = new G(6).open(), kho = g.who(0, "kho");
    g.at(TEA_LEN_MS + TEA_GRACE_MS - 50);
    expect(g.do(kho, { a: "plug", tank: 3 })).toBe(null);
    expect(g.alarm).toBe(g.s.match!.closesAt + TEA_GRACE_MS);
    g.now += 50;
    g.ev({ e: "tick" });
    expect(g.s.phase).toBe("closing");
    g.do(kho, { a: "plug", tank: 4 });
    expect(g.shop().plug).toBe(3);
  });
});

describe("tea: people come and go", () => {
  it("a slow helper works for who is missing, and stops when they are back", () => {
    const g = new G(6).open().busy(), i = Number(g.who(0, "kho").slice(1));
    g.at(2000);
    g.leave(i);
    expect(g.shop().help).toEqual([true, false, false]);
    expect(g.s.match!.shops[0].hands[0]!.at).toBe(2000 + HELP_AFTER_MS);
    const sum = () => g.shop().tanks.reduce((n, x) => n + x);
    for (let t = 3000; t <= 80_000; t += 1000) g.at(t);
    expect(sum()).toBeGreaterThan(44 + 8);
    expect(g.shop(1).tanks.every((x) => x === 4)).toBe(true);
    // back: the helper goes on until they do something, and the line has held for 2 s
    g.again(i);
    g.at(85_000);
    expect(g.shop().help).toEqual([true, false, false]);
    g.leave(i);
    g.again(i);
    const plug = g.shop().plug === 3 ? 4 : 3;
    g.s.match!.shops[0].hands[0]!.at = g.t + 60_000;
    g.now += 500;
    expect(g.do(`p${i}`, { a: "plug", tank: plug })).toBe(null);
    expect(g.shop().help[0]).toBe(true);
    expect(g.soon).toBe(g.s.match!.openAt + 87_000);
    g.tick(g.soon!);
    expect(g.shop().help).toEqual([false, false, false]);
    expect(g.shop().plug).toBe(plug); // what they did meanwhile is not lost
    const now = sum();
    g.busy();
    for (let t = 88_000; t <= 100_000; t += 1000) g.at(t);
    expect(sum()).toBe(now);
  });
  it("idle for 15 s with something to do: a helper, until the player acts; off and on for less than 3 s: none", () => {
    const g = new G(6).open(), pha = g.who(0, "pha"), i = Number(pha.slice(1));
    g.at(2000);
    g.leave(i);
    g.at(4000);
    g.again(i);
    expect(g.shop().help).toEqual([false, false, false]);
    for (let k = 0; k < 20 && g.t < 15_000; k++) g.tick(g.soon!);
    expect(g.t).toBe(15_000);
    // Giao has had nothing to do: no cup was there
    expect(g.shop().help).toEqual([true, true, false]);
    g.s.match!.shops[0].hands.forEach((h) => h && (h.at = 60_000));
    const d = drinkOf(g.shop().seats[0]!);
    g.now += 300;
    g.do(pha, { a: "pour", tea: d.tea });
    expect(g.shop().help).toEqual([true, false, false]);
    expect(g.shop().brew).toBe(d.tea);
  });
  it("beside a helper a wrong answer shuts nothing", () => {
    const g = new G(6).open(), kho = g.who(0, "kho");
    g.do(kho, { a: "plug", tank: 2 });
    g.at(2000);
    g.ask(kho, false);
    expect(g.shop().jam[0]).toBe(2000 + JAM_MS.kho);
    for (let k = 0; k < 50 && !g.shop().help[0]; k++) g.tick(g.soon!);
    expect(g.t).toBeLessThanOrEqual(12_000);
    g.s.match!.shops[0].hands[0]!.at = 60_000;
    const jam = g.shop().jam[0];
    g.now += 3000;
    g.ask(kho, false);
    expect(g.said("judged")).toMatchObject([{ ok: false }]);
    expect([g.shop().jam[0], g.shop().help[0]]).toEqual([jam, true]);
  });
  it("a customer who leaves stays in the line and is served like anybody", () => {
    const g = new G(8, 2).open().busy();
    for (let i = 0; i < 3; i++) { g.now += 2500; g.ask("p7"); }
    g.ev({ e: "teaOrder", playerId: "p7", shop: 0, drink: { tea: 1, top: 1, cov: 1 } });
    g.leave(7);
    expect(g.shop().queue.some((x) => x.who === "p7")).toBe(true);
    for (let i = 0; i < 9 && g.me("p7").guest!.order; i++) g.serve(0);
    g.again(7);
    expect(g.me("p7").guest).toMatchObject({ bar: 0, drink: { n: 1 } });
  });
  it("six phones away: both shops go on; the projector asks for each step, the alarm stays at the gong", () => {
    const g = new G(7, 2).open();
    for (let i = 1; i <= 6; i++) g.leave(i);
    let asked = 0;
    while (g.s.phase === "open") {
      const r = tea.reduce(g.s, { e: "tick" }, g.now);
      expect(r.hardAlarmAt).toBe(g.s.match!.closesAt + TEA_GRACE_MS);
      g.now = Math.max(g.now + 20, r.alarmAt!);
      g.ev({ e: "tick" });
      asked++;
    }
    expect(asked).toBeLessThan(500);
    expect(g.s.match!.shops.every((x) => x.sold >= 3)).toBe(true);
  });
  it("kicked: a player's station goes to a helper, a customer's order stays without a name", () => {
    const g = new G(8, 2).open(), id = g.who(0, "giao");
    for (let i = 0; i < 3; i++) { g.now += 2500; g.ask("p7"); }
    g.ev({ e: "teaOrder", playerId: "p7", shop: 0, drink: { tea: 1, top: 1, cov: 1 } });
    g.host({ t: "kick", playerId: "p7" });
    expect(g.shop().queue.find((x) => x.tea === 1 && x.top === 1 && x.cov === 1)).toMatchObject({ who: null, name: null });
    g.ev({ e: "quit", playerId: id });
    expect(g.v.teams[0]!.seats[2]).toBe(null);
    expect(g.shop().help).toEqual([false, false, true]);
  });
  it("pause and a projector that is away: nothing runs, nothing counts, and the match is as long as before", () => {
    const g = new G(6).open(), kho = g.who(0, "kho");
    g.at(10_000);
    g.host({ t: "pause", on: true });
    expect(g.alarm).toBe(null);
    g.now += 50_000;
    expect(g.do(kho, { a: "plug", tank: 3 })).toBe("closed");
    expect(g.me(kho).did).toBe(0);
    g.host({ t: "pause", on: false });
    expect(g.t).toBe(10_000);
    g.ev({ e: "hostGone", clean: false });
    g.now += 30_000;
    g.ask(kho);
    expect(g.said("rejected")).toMatchObject([{ reason: "closed" }]);
    g.ev({ e: "hostBack" });
    expect(g.t).toBe(10_000);
    expect(g.v.closesAt).toBe(g.v.openAt + TEA_LEN_MS);
  });
  it("a room of the version before: another game goes on, and the next one may be this one, with the picked people as teams", () => {
    const quiz = quizOf(6), cup = modes.cup!;
    let s = cup.init({ code: "123456", quiz, now: 0 });
    for (let i = 1; i <= 9; i++) s = cup.reduce(s, { e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` }, 1).state;
    const ids = ["p3", "p4", "p5", "p6", "p7", "p8", "p9"], g = new G(0, 0);
    g.s = switchRoom(s, tea, quiz, {}, 5, { roster: ids, teams: [0, 0, 0, 0, 1, 1, 1] }) as TeaState;
    expect(g.v.teams.map((x) => x.ids)).toEqual([["p3", "p4", "p5"], ["p7", "p8", "p9"]]);
    expect(g.s.players.length).toBe(9);
    g.s = switchRoom(s, tea, quiz, {}, 5, { roster: ids.slice(0, 6) }) as TeaState;
    expect(g.v.teams.map((x) => x.ids.length)).toEqual([3, 3]);
    // asleep and back in the lobby: who joined without a save is there
    g.ev({ e: "wake", online: ["p3"], soft: [{ id: "n1", p: { id: "n1", name: "Mới", token: "tn", avatar: "00000000", connected: true, rtt: 200, picked: true } }], restarted: false });
    expect(g.s.players.find((p) => p.id === "n1")?.name).toBe("Mới");
  });
  it("asleep in the middle: the state is all there is, and a restart waits for who is really there", () => {
    const g = new G(6).open().busy();
    g.at(5000);
    g.serve(0);
    g.s = JSON.parse(JSON.stringify(g.s)) as TeaState;
    g.ev({ e: "wake", online: [], soft: [], restarted: true });
    g.now += 8000;
    g.ev({ e: "presence", online: ["p1", "p2", "p3", "p4", "p5"] });
    expect(g.shop(1).help).toEqual([false, false, true]);
    expect(g.shop().sold).toBe(1);
  });
  it("what nobody has saved yet is saved at the projector's next look", () => {
    const g = new G(6).open().busy(), kho = g.who(0, "kho");
    g.at(30_000);
    expect(tea.reduce(g.s, { e: "tick" }, g.now).persist).toBe(false);
    g.do(kho, { a: "plug", tank: 3 });
    expect(tea.reduce(g.s, { e: "tick" }, g.now + 4000).persist).toBe("soft");
  });
});

describe("tea: questions and names", () => {
  it("only what is tapped; known by heart = right at once twice, then it stays away for two rounds", () => {
    const quiz = quizOf(5, [{ type: "text", prompt: "?", accept: ["a"] }]);
    expect(playable(quiz).length).toBe(6);
    expect(playable(quiz, ["choice", "multi", "order"]).length).toBe(5);
    const r = newRun(quiz, "s", 0, true, ["choice"]), seen: number[] = [], star = r.deck[0]!;
    for (let i = 0; i < 40; i++) {
      const q = r.deck[0]!;
      seen.push(q);
      advance(r, true, "s", i);
      rest(r, q === star);
      expect(r.deck[0]).not.toBe(q);
      expect([...r.deck].sort()).toEqual([0, 1, 2, 3, 4]);
    }
    const times = (q: number) => seen.filter((x) => x === q).length, others = [0, 1, 2, 3, 4].filter((q) => q !== star).map(times);
    expect(times(star)).toBeLessThanOrEqual(Math.min(...others) - 3);
    expect(times(star)).toBeGreaterThanOrEqual(3);
  });
  it("one question only, and all known by heart: still something to ask", () => {
    for (const n of [1, 2, 3]) {
      const r = newRun(quizOf(n), "s", 0);
      for (let i = 0; i < 20; i++) { advance(r, true, "s", i); rest(r, true); expect(r.deck.length).toBe(n); }
    }
  });
  it("shop names: at most 22 letters, nothing rude, no safe name by hand", () => {
    for (const ok of ["Trà sữa Ngõ Nhỏ", "Tiệm Nhà Mình", "Các bạn 10A", "Bưởi Hồng", "Trà lon", "Tra Sua 9B", "Ngủ Ngon"]) expect(cleanShop(ok), ok).toBe(ok);
    for (const bad of ["", "  ", "!!!", "ĐỊT", "tiệm vcl", "Lồn", "đ.ị.t", "F.U.C.K", "dm", "quán óc chó", "con cặc"]) expect(cleanShop(bad), bad).toBe(null);
    expect([...cleanShop("x".repeat(40))!].length).toBe(22);
    expect(cleanShop("#3 quán")).toBe("3 quán");
  });
});
