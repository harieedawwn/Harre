/** P06 evaluator pass: invariants of milestone 1 not covered by game.test.ts. */
import { parseQuiz, type HostView } from "@harre/core";
import sample from "@harre/core/quiz/samples/sample-vi.json";
import { describe, expect, it } from "vitest";
import { Client, createRoom, joinPlayer, wire } from "./client.js";

const parsed = parseQuiz(sample);
if (!parsed.ok) throw new Error("sample");
const quiz = parsed.quiz;
const q2 = quiz.questions[1]!; // first real choice question (qid q2)

async function hostNext(host: Client, phase: string, qi?: number) {
  const from = host.msgs.length;
  host.send({ t: "next" });
  return (await host.waitPhase(phase, qi, from)) as { view: HostView };
}
async function toOpen(host: Client, players: Client[]) {
  host.send({ t: "start" });
  await host.waitPhase("intro", 0);
  await hostNext(host, "intro", 1);
  const froms = players.map((p) => p.msgs.length);
  await hostNext(host, "open", 1);
  await Promise.all(players.map((p, i) => p.waitPhase("open", 1, froms[i])));
}

describe("M1 invariants (worker)", () => {
  it("host refresh mid-question: new host socket resumes the same question, answers keep counting", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 0, closedMs: 0 } });
    let host = await Client.connect("host", code, "host", hostKey);
    const ps = [await joinPlayer(code, "An"), await joinPlayer(code, "Bình"), await joinPlayer(code, "Chi")];
    await toOpen(host, ps);
    ps[0]!.send({ t: "answer", qid: q2.qid, value: "a", elapsed: 400 });
    await ps[0]!.wait((m) => m.t === "locked");
    const before = host.view as HostView;
    expect(before.phase).toBe("open");
    // refresh: the old socket dies, a new one comes in with the same key
    host.close();
    host = await Client.connect("host2", code, "host", hostKey);
    const resumed = (await host.waitPhase("open", 1)) as { view: HostView };
    expect(resumed.view.question!.qid).toBe(q2.qid);
    // the clock stood still while nobody could read the question, and lost nothing
    expect(resumed.view.closesAt - resumed.view.openAt).toBe(before.closesAt - before.openAt);
    expect(resumed.view.closesAt).toBeGreaterThanOrEqual(before.closesAt);
    expect(resumed.view.answered).toBe(1);
    ps[1]!.send({ t: "answer", qid: q2.qid, value: "b", elapsed: 400 });
    ps[2]!.send({ t: "answer", qid: q2.qid, value: "a", elapsed: 400 });
    await host.waitPhase("closed", 1); // everyone answered → closes without the host
    const rev = await hostNext(host, "reveal", 1);
    expect(rev.view.reveal!.correctCount).toBe(2);
  });

  it("two host sockets at once both follow the game (second tab) and a bad key never gets a view", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 0 } });
    const a = await Client.connect("h1", code, "host", hostKey);
    const b = await Client.connect("h2", code, "host", hostKey);
    await joinPlayer(code, "An");
    await a.wait((m) => m.t === "host" && m.view.players.length === 1);
    await b.wait((m) => m.t === "host" && m.view.players.length === 1);
    await expect(Client.connect("x", code, "host", "")).rejects.toThrow(/403/);
    await expect(Client.connect("x", code, "host")).rejects.toThrow(/403/);
  });

  it("all 42 phones drop and come back with tokens: names, scores and answered state survive", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 0, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    let ps: Client[] = [];
    for (let i = 0; i < 42; i++) ps.push(await joinPlayer(code, `HS ${i + 1}`));
    await toOpen(host, ps);
    ps.slice(0, 20).forEach((p, i) => p.send({ t: "answer", qid: q2.qid, value: "a", elapsed: 500 + i }));
    await Promise.all(ps.slice(0, 20).map((p) => p.wait((m) => m.t === "locked")));
    const tokens = ps.map((p) => [p.who, p.token!, p.playerId!] as const);
    ps.forEach((p) => p.close());
    await host.wait((m) => m.t === "host" && m.view.players.every((p) => !p.connected));
    ps = await Promise.all(tokens.map(([who, tok]) => joinPlayer(code, "x", tok).then((c) => ((c.who = who), c))));
    for (const [i, p] of ps.entries()) {
      const w = p.msgs[0]!;
      expect(w.t).toBe("welcome");
      if (w.t !== "welcome" || !("me" in w.view)) throw new Error("view");
      expect(w.playerId).toBe(tokens[i]![2]);
      expect(w.view.me.name).toBe(`HS ${i + 1}`);
      expect((w.view as { answered: boolean }).answered).toBe(i < 20);
    }
    // the 22 who had not answered can still answer after returning
    ps.slice(20).forEach((p) => p.send({ t: "answer", qid: q2.qid, value: "b", elapsed: 900 }));
    await host.waitPhase("closed", 1);
    const rev = await hostNext(host, "reveal", 1);
    expect(rev.view.reveal!.correctCount).toBe(20);
    expect(rev.view.players).toHaveLength(42);
  });

  it("no correctness and no explain text on any wire frame before reveal / explain", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 0, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const ps = [await joinPlayer(code, "An"), await joinPlayer(code, "Bình")];
    const mark = wire.length;
    await toOpen(host, ps);
    ps.forEach((p) => p.send({ t: "answer", qid: q2.qid, value: "b", elapsed: 800 }));
    await host.waitPhase("closed", 1);
    const explain = (q2 as { explain?: { text: string } }).explain!.text;
    const prefix = wire.slice(mark);
    // the answer is in no frame yet: not as a flag, and the (spoiling) explanation not as text
    expect(prefix.filter((w) => /"(correct|accept|correctCount|distribution)"\s*:/.test(w.raw) && !/"correct":null/.test(w.raw)).map((w) => w.who + w.raw.slice(0, 100))).toEqual([]);
    expect(prefix.some((w) => w.raw.includes(explain.slice(0, 30)))).toBe(false);
    // phones: still nothing after the host reveals; only `you` at board carries a verdict
    const pFrom = ps.map((p) => p.msgs.length);
    await hostNext(host, "reveal", 1);
    for (const [i, p] of ps.entries()) expect(p.msgs.slice(pFrom[i]).some((m) => JSON.stringify(m).match(/"correct"/))).toBe(false);
    // and the explain text appears on the host only at explain
    const hFrom = host.msgs.length;
    await hostNext(host, "explain", 1);
    expect(JSON.stringify(host.msgs.slice(hFrom))).toContain(explain.slice(0, 30));
  });

  it("answers: duplicate, wrong qid, in intro and after close are rejected and never change the score", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 0, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const p = await joinPlayer(code, "An");
    const other = await joinPlayer(code, "Bình");
    host.send({ t: "start" });
    await host.waitPhase("intro", 0);
    await hostNext(host, "intro", 1);
    // intro: pads not open yet
    let from = p.msgs.length;
    p.send({ t: "answer", qid: q2.qid, value: "a", elapsed: 0 });
    expect(await p.wait((m) => m.t === "rejected", from)).toMatchObject({ reason: "closed" });
    await hostNext(host, "open", 1);
    await p.waitPhase("open", 1);
    from = p.msgs.length;
    p.send({ t: "answer", qid: "nope", value: "a", elapsed: 0 });
    expect(await p.wait((m) => m.t === "rejected", from)).toMatchObject({ reason: "stale" });
    p.send({ t: "answer", qid: q2.qid, value: "a", elapsed: 100 });
    await p.wait((m) => m.t === "locked", from);
    from = p.msgs.length;
    p.send({ t: "answer", qid: q2.qid, value: "b", elapsed: 100 });
    expect(await p.wait((m) => m.t === "rejected", from)).toMatchObject({ reason: "dup" });
    host.send({ t: "endQuestion" });
    await host.waitPhase("closed", 1);
    from = other.msgs.length;
    other.send({ t: "answer", qid: q2.qid, value: "a", elapsed: 100 });
    expect(await other.wait((m) => m.t === "rejected", from)).toMatchObject({ reason: "closed" });
    await hostNext(host, "reveal", 1);
    const you = p.msgs.length;
    await hostNext(host, "explain", 1);
    await hostNext(host, "board", 1);
    const r = await p.wait((m) => m.t === "you", you);
    expect(r).toMatchObject({ correct: true });
    expect((await other.wait((m) => m.t === "you")) as { points: number }).toMatchObject({ points: 0 });
  });

  it("room cap 200: the 201st phone gets `full`, an existing one can still rejoin", async () => {
    const { code } = await createRoom({ settings: { introMs: 0 } });
    const ps: Client[] = [];
    for (let i = 0; i < 200; i++) ps.push(await joinPlayer(code, `P${i}`));
    const extra = await joinPlayer(code, "Thừa");
    expect(extra.msgs[0]).toEqual({ t: "error", code: "full" });
    ps[5]!.close();
    const back = await joinPlayer(code, "P5", ps[5]!.token!);
    expect(back.msgs[0]!.t).toBe("welcome");
  }, 30_000);

  it("names: NFC, trimmed, control chars stripped, 20 chars, duplicates numbered; empty is refused", async () => {
    const { code } = await createRoom({});
    const decomposed = "Nguye\u0302\u0303n Va\u0306n A"; // NFD
    const a = await joinPlayer(code, `  ${decomposed}  `);
    const b = await joinPlayer(code, decomposed);
    const c = await joinPlayer(code, "Tên\u0000\u200b rất dài rất dài rất dài rất dài");
    const d = await joinPlayer(code, "   ");
    const nameOf = (c: Client) => ("me" in c.view! ? (c.view as { me: { name: string } }).me.name : "");
    expect(nameOf(a)).toBe("Nguy\u1ec5n V\u0103n A");
    expect(nameOf(b)).toBe("Nguy\u1ec5n V\u0103n A 2");
    expect(nameOf(c).length).toBeLessThanOrEqual(20);
    expect(nameOf(c)).not.toMatch(/[\u0000-\u001f\u200b]/);
    expect(d.msgs[0]).toMatchObject({ t: "error", code: "name" });
  });

  it("unlock lets new phones in again; locked + late token of a stranger is refused", async () => {
    const { code, hostKey } = await createRoom({});
    const host = await Client.connect("host", code, "host", hostKey);
    host.send({ t: "lockRoom", on: true });
    await host.wait((m) => m.t === "host" && m.view.locked);
    expect((await joinPlayer(code, "A")).msgs[0]).toEqual({ t: "error", code: "locked" });
    expect((await joinPlayer(code, "A", "f".repeat(32))).msgs[0]).toEqual({ t: "error", code: "locked" });
    host.send({ t: "lockRoom", on: false });
    await host.wait((m) => m.t === "host" && !m.view.locked);
    expect((await joinPlayer(code, "A")).msgs[0]!.t).toBe("welcome");
  });
});
