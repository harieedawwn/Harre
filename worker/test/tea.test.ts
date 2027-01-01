import type { ServerMsg, TeaDo, TeaHostView, TeaPlayerView, TeaShop } from "@harre/core";
import { abortAllDurableObjects, env, evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env.js";
import { roomStub } from "../src/room/RoomDO.js";
import { Client, createRoom, joinPlayer, tick, wire } from "./client.js";

const E = env as unknown as Env;
const QUIZ = {
  harre: 1,
  title: "Trà sữa",
  questions: [
    ...[1, 2, 3, 4].map((k) => ({ type: "choice", prompt: `Câu ${k}`, explain: "BÍMẬT", choices: [{ text: "Đúng", correct: true }, { text: "Sai 1" }, { text: "Sai 2" }, { text: "Sai 3" }] })),
    { type: "text", prompt: "Gõ", accept: ["BÍMẬT"] },
  ],
};
type Judged = Extract<ServerMsg, { t: "judged" }>;
type ShopMsg = Extract<ServerMsg, { t: "shop" }>;
const LEAK = /BÍMẬT|"correct"|"accept"|"key"|"regions"/;
const hv = (c: Client) => c.view as TeaHostView;
const pv = (c: Client) => c.view as TeaPlayerView;

class Pupil {
  ask: NonNullable<TeaPlayerView["run"]["ask"]>;
  n: number;
  constructor(public c: Client) { this.ask = pv(c).run.ask!; this.n = pv(c).did; }
  async answer(ok: boolean): Promise<Judged> {
    await tick(380);
    const n = this.ask.n, from = this.c.msgs.length;
    this.c.send({ t: "answer", qid: String(n), value: this.ask.choices.find((x) => x.text.startsWith(ok ? "Đúng" : "Sai"))!.id, elapsed: 380 });
    const r = await this.c.wait<ServerMsg>((m) => (m.t === "judged" && m.n === n) || m.t === "rejected", from);
    if (r.t !== "judged") throw new Error(JSON.stringify(r));
    this.ask = r.next;
    return r;
  }
  async do(d: TeaDo): Promise<ShopMsg> {
    const from = this.c.msgs.length, n = ++this.n;
    this.c.send({ t: "tea", n, do: d });
    return this.c.wait<ShopMsg>((m) => m.t === "shop" && m.did === n, from);
  }
}
/** two teams of three and the others as the class, the match is open */
async function match(extra: number) {
  const { code, hostKey } = await createRoom({ mode: "tea", quiz: QUIZ });
  const host = await Client.connect("host", code, "host", hostKey), cs: Client[] = [];
  for (let i = 0; i < 6 + extra; i++) cs.push(await joinPlayer(code, `P${i}`));
  await host.wait((m) => m.t === "host" && (m.view as TeaHostView).players.length === cs.length);
  host.send({ t: "teaTeams", teams: [cs.slice(0, 3), cs.slice(3, 6)].map((l) => l.map((c) => c.playerId)) });
  await host.wait((m) => m.t === "host" && (m.view as TeaHostView).teams.length === 2);
  host.send({ t: "start" });
  await Promise.all(cs.map((c) => c.waitPhase("setup")));
  (["kho", "pha", "giao"] as const).forEach((station, i) => [0, 3].forEach((k) => cs[k + i]!.send({ t: "teaSeat", station })));
  await host.wait((m) => m.t === "host" && (m.view as TeaHostView).teams.every((x) => x.seats.every(Boolean)));
  const no = cs[0]!.msgs.length;
  cs[0]!.send({ t: "teaName", name: "vcl" });
  expect(await cs[0]!.wait((m) => m.t === "rejected", no)).toMatchObject({ qid: "name", reason: "invalid" });
  for (const p of ["tree", "enter"]) { host.send({ t: "next" }); await host.waitPhase(p); }
  host.send({ t: "next" }); // the walk is skipped
  await Promise.all(cs.map((c) => c.waitPhase("open")));
  return { code, hostKey, host, cs, ps: cs.map((c) => new Pupil(c)) };
}
async function sell(pha: Pupil, giao: Pupil): Promise<TeaShop> {
  const g = pv(pha.c).shop!.seats[0]!, d = { tea: g.tea, top: g.top, cov: g.cov };
  const id = (await pha.do({ a: "cup", ...d })).shop.cups[0]!.id;
  await pha.answer(true);
  await giao.c.wait((m) => m.t === "shop" && m.shop.cups.some((c) => c.id === id && c.at === "belt"));
  await giao.do({ a: "pack", cup: id });
  await tick(1350);
  await giao.answer(true);
  return (await giao.do({ a: "give", cup: id, guest: g.id })).shop;
}

describe("tea over real sockets", () => {
  it("a cup from the tap to the customer, an order of the class; nobody hears what is not for them", async () => {
    const start = wire.length, { host, cs, ps } = await match(2), [kho, pha, giao, , , , guest, other] = ps as Pupil[];
    for (const f of wire.slice(start)) expect(f.raw).not.toMatch(LEAK);
    await kho!.do({ a: "plug", tank: 2 });
    const before = pv(kho!.c).shop!.tanks[2]!, mark = wire.length, from = kho!.c.msgs.length;
    await kho!.answer(true);
    expect((await kho!.c.wait<ShopMsg>((m) => m.t === "shop" && m.shop.tanks[2] === before + 2, from)).side).toBe(0);
    const bad = await kho!.answer(false);
    expect(bad.key).toBeDefined();
    expect(JSON.stringify(bad.next)).not.toMatch(LEAK);
    for (const f of wire.slice(mark)) if (f.who !== kho!.c.who) expect(f.raw).not.toMatch(LEAK);
    expect((await sell(pha!, giao!)).sold).toBe(1);
    await host.wait((m) => m.t === "shop" && m.side === 0 && m.shop.sold === 1);
    // sent twice counts once; another one's station is refused
    const again = giao!.c.msgs.length;
    giao!.c.send({ t: "tea", n: giao!.n, do: { a: "plug", tank: 0 } });
    expect(await giao!.c.wait<ShopMsg>((m) => m.t === "shop", again)).toMatchObject({ did: giao!.n, shop: { sold: 1 } });
    expect((await giao!.do({ a: "plug", tank: 0 })).no).toBe("station");
    // the class
    other!.c.send({ t: "teaOrder", shop: 1, tea: 0, top: 0, cov: 0 });
    expect(await other!.c.wait((m) => m.t === "rejected" && m.qid === "order")).toMatchObject({ reason: "closed" });
    for (let i = 1; i <= 3; i++) expect((await guest!.answer(true)).bar).toBe(i);
    guest!.c.send({ t: "teaOrder", shop: 1, tea: 3, top: 2, cov: 1 });
    await guest!.c.wait((m) => m.t === "view" && (m.view as TeaPlayerView).guest?.order?.shop === 1);
    await host.wait((m) => m.t === "shop" && m.side === 1 && m.shop.queue.some((g) => g.who === guest!.c.playerId));
    guest!.c.send({ t: "emote", id: "wave" });
    await host.wait((m) => m.t === "emote" && m.id === guest!.c.playerId);
    // each phone its own shop and nothing of the other one; the class no shop at all
    for (const [i, c] of cs.entries()) for (const m of c.msgs) if (m.t === "shop") expect([i < 6, m.side]).toEqual([true, i < 3 ? 0 : 1]);
    host.send({ t: "endQuestion" });
    await host.waitPhase("count");
    expect(hv(host)).toMatchObject({ winner: 0 });
    const after = await cs[3]!.waitPhase("count");
    expect(JSON.stringify(after)).not.toMatch(/"winner"|"rounds"|"shops"/);
  });

  it("asleep after the projector's look: nothing is lost; a restart costs at most the last seconds; few rows", async () => {
    const { code, hostKey, host, ps } = await match(0), [kho, pha, giao] = ps as [Pupil, Pupil, Pupil];
    let rows = 0;
    await runInDurableObject(roomStub(E, code), (_i, state) => {
      const put = state.storage.put.bind(state.storage) as (...a: unknown[]) => Promise<void>;
      state.storage.put = ((...a: unknown[]) => (rows++, put(...a))) as typeof state.storage.put;
    });
    const t0 = Date.now();
    await sell(pha, giao);
    await kho.do({ a: "plug", tank: 7 });
    for (let i = 0; i < 2; i++) await kho.answer(true);
    expect(rows).toBeLessThanOrEqual(Math.ceil((Date.now() - t0) / 2000) + 1);
    const look = async () => { const h = await Client.connect("late host", code, "host", hostKey); await h.wait((m) => m.t === "host"); const v = hv(h); h.close(); return [v.shops![0].sold, v.shops![0].tanks, v.openAt]; };
    // the room falls asleep after 10 s without a message at the earliest; until then the projector has looked (every 4 s, host/App.tsx), which saves
    await tick(2100);
    host.send({ t: "flush" });
    const before = await look();
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    expect(await look()).toEqual(before);
    await tick(2100);
    await kho.do({ a: "plug", tank: 8 });
    await abortAllDurableObjects();
    const back = await joinPlayer(code, "P0", kho.c.token!);
    expect(pv(back)).toMatchObject({ side: 0, did: kho.n, shop: { sold: 1, plug: 8 } });
    host.close();
  });
});
