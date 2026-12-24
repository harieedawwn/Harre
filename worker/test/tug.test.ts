import type { ServerMsg, TugHostView, TugPlayerView } from "@harre/core";
import { abortAllDurableObjects, env, evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env.js";
import { roomStub } from "../src/room/RoomDO.js";
import { Client, createRoom, joinPlayer, tick, wire } from "./client.js";

const E = env as unknown as Env;
// every wrong text says so: a test client can answer like a pupil who knows it
const QUIZ = {
  harre: 1,
  title: "Kéo co",
  questions: [
    { type: "choice", prompt: "Chọn", explain: "BÍMẬT", choices: [{ text: "Đúng", correct: true }, { text: "Sai 1" }, { text: "Sai 2" }, { text: "Sai 3" }] },
    { type: "choice", prompt: "Chọn nữa", points: "quadruple", choices: [{ text: "Sai 1" }, { text: "Đúng", correct: true }] },
    { type: "text", prompt: "Gõ chữ Đúng", accept: ["Đúng", "BÍMẬT"] },
    { type: "info", prompt: "Trang tin", body: "đọc" },
  ],
};
type Judged = Extract<ServerMsg, { t: "judged" }>;
const LEAK = /BÍMẬT|"correct"|"accept"|"key"|"regions"/;

class Pupil {
  shown = 0;
  ask: NonNullable<TugPlayerView["run"]>["ask"];
  constructor(public c: Client) { this.see(); }
  get run() { return (this.c.view as TugPlayerView).run!; }
  see() { this.ask = (this.c.view as TugPlayerView).run?.ask ?? this.ask; }
  value(ok: boolean) { const a = this.ask!; return a.type === "text" ? (ok ? "đúng" : "sai") : a.choices.find((x) => x.text.startsWith(ok ? "Đúng" : "Sai"))!.id; }
  async answer(ok: boolean, wait = 380): Promise<Judged> {
    await tick(wait);
    const n = this.ask!.n, from = this.c.msgs.length;
    this.c.send({ t: "answer", qid: String(n), value: this.value(ok), elapsed: wait });
    const r = await this.c.wait<Judged>((m) => m.t === "judged" && m.n === n, from);
    this.ask = r.next;
    return r;
  }
}
async function room(n: number, settings: object = {}) {
  const { code, hostKey } = await createRoom({ mode: "tug", quiz: QUIZ, settings });
  const host = await Client.connect("host", code, "host", hostKey);
  const cs: Client[] = [];
  for (let i = 0; i < n; i++) cs.push(await joinPlayer(code, `P${i}`));
  await host.wait((m) => m.t === "host" && (m.view as TugHostView).players.length === n);
  host.send({ t: "start" });
  await host.waitPhase("open");
  await Promise.all(cs.map((c) => c.waitPhase("open")));
  return { code, hostKey, host, ps: cs.map((c) => new Pupil(c)) };
}
const hv = (c: Client) => c.view as TugHostView;

describe("tug over real sockets", () => {
  it("results come at once with the next question; answers stay on the server; stale and too fast ones are refused", async () => {
    const start = wire.length;
    const { host, ps } = await room(2);
    const [a, b] = ps as [Pupil, Pupil];
    for (const f of wire.slice(start)) expect(f.raw).not.toMatch(LEAK);
    const good = await a.answer(true);
    expect(good).toMatchObject({ ok: true, right: 1, next: { n: 1 } });
    expect(JSON.stringify(good)).not.toMatch(LEAK);
    const no = async (m: object) => { const from = a.c.msgs.length; a.c.send({ t: "answer", ...m }); return a.c.wait((x) => x.t === "rejected", from); };
    expect(await no({ qid: "1", value: a.value(true), elapsed: 900 })).toMatchObject({ reason: "early" });
    await tick(380);
    expect(await no({ qid: "0", value: "a", elapsed: 900 })).toMatchObject({ reason: "stale" });
    const mark = wire.length, bad = await a.answer(false);
    expect(bad.key).toBeDefined();
    expect(JSON.stringify(bad.next)).not.toMatch(LEAK);
    // what one phone may know now reaches nobody else
    for (const f of wire.slice(mark)) if (f.who !== a.c.who) expect(f.raw).not.toMatch(LEAK);
    // the projector hears of it without asking all the time
    await host.wait((m) => m.t === "rope" && m.right[0] + m.right[1] === 1);
    await b.answer(true);
    await host.wait((m) => m.t === "rope" && m.right[0] + m.right[1] === 2);
    host.send({ t: "endQuestion" });
    await host.waitPhase("podium");
    expect(["draw", 0, 1]).toContain(hv(host).winner);
  });

  it("hibernation loses nothing, a restart at most two seconds; saves stay under one every 2 s", async () => {
    const { code, hostKey, host, ps } = await room(4);
    let rows = 0;
    await runInDurableObject(roomStub(E, code), (_i, state) => {
      const put = state.storage.put.bind(state.storage) as (...a: unknown[]) => Promise<void>;
      state.storage.put = ((...a: unknown[]) => (rows++, put(...a))) as typeof state.storage.put;
    });
    const t0 = Date.now();
    for (let k = 0; k < 14; k++) await Promise.all(ps.map((p, i) => p.answer((k + i) % 2 === 0)));
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThanOrEqual(Math.ceil((Date.now() - t0) / 2000) + 1);
    const pos = async () => { const h = await Client.connect("late host", code, "host", hostKey); await h.wait((m) => m.t === "host"); const v = hv(h); h.close(); return [v.pos, v.right]; };
    const before = await pos();
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    expect(await pos()).toEqual(before);
    expect((await ps[0]!.answer(true)).n).toBe(14);
    // the object is saved with the first answer after a while, then loses its memory and its sockets
    await tick(2100);
    await ps[1]!.answer(true);
    await abortAllDurableObjects();
    const back = new Pupil(await joinPlayer(code, "P1", ps[1]!.c.token!));
    expect(back.run).toMatchObject({ n: 15, ask: { n: 15 } });
    expect((await back.answer(true)).n).toBe(15);
    host.close();
  });
});
