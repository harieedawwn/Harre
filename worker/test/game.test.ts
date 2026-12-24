import { parseQuiz, type HostView, type Question } from "@harre/core";
import sample from "@harre/core/quiz/samples/sample-vi.json";
import { abortAllDurableObjects, env, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env.js";
import { roomStub } from "../src/room/RoomDO.js";
import { Client, createRoom, joinPlayer, wire } from "./client.js";

const parsed = parseQuiz(sample);
if (!parsed.ok) throw new Error("sample");
const quiz = parsed.quiz;

function answerFor(q: Question, i: number): string | string[] {
  if (q.type === "choice") return i % 3 === 0 ? q.choices.find((c) => !c.correct)!.id : q.choices.find((c) => c.correct)!.id;
  if (q.type === "multi") return i % 4 === 0 ? [q.choices[1]!.id] : q.choices.filter((c) => c.correct).map((c) => c.id);
  if (q.type === "text") return i % 2 ? `  ${q.accept[0]!.toUpperCase()} ` : "sai rồi";
  return "";
}

/** host next, then wait until the host shows `phase` */
async function hostNext(host: Client, phase: string, qi?: number) {
  const from = host.msgs.length;
  host.send({ t: "next" });
  return (await host.waitPhase(phase, qi, from)) as { view: HostView };
}

const SECRET = /"(correct|accept)"\s*:/;

async function playQuestion(host: Client, players: Client[], qi: number, opts: { skipAnswer?: Set<number> } = {}) {
  const q = quiz.questions[qi]!;
  await host.waitPhase("intro", qi);
  const mark = wire.length;
  if (q.type === "info") return;
  const froms = players.map((p) => p.msgs.length);
  await hostNext(host, "open", qi);
  await Promise.all(players.map((p, i) => p.waitPhase("open", qi, froms[i])));
  const lockedFrom = players.map((p) => p.msgs.length);
  players.forEach((p, i) => {
    if (opts.skipAnswer?.has(i)) return;
    p.send({ t: "answer", qid: q.qid, value: answerFor(q, i), elapsed: 300 + i * 50 });
  });
  await Promise.all(
    players.map((p, i) => (opts.skipAnswer?.has(i) ? null : p.wait((m) => m.t === "locked" && m.qid === q.qid, lockedFrom[i]))),
  );
  if (opts.skipAnswer?.size) host.send({ t: "endQuestion" });
  await host.waitPhase("closed", qi);
  // secrecy: nothing on the wire since this question's intro carries correctness
  const leaked = wire.slice(mark).filter((w) => SECRET.test(w.raw));
  expect(leaked.map((l) => `${l.who}: ${l.raw.slice(0, 120)}`)).toEqual([]);
  const rev = await hostNext(host, "reveal", qi);
  if (q.type === "choice" || q.type === "multi") expect(rev.view.reveal!.correct).toEqual(q.choices.filter((c) => c.correct).map((c) => c.id));
  if (q.explain) await hostNext(host, "explain", qi);
  const youFrom = players.map((p) => p.msgs.length);
  await hostNext(host, "board", qi);
  await Promise.all(players.map((p, i) => p.wait((m) => m.t === "you" && m.qid === q.qid, youFrom[i])));
}

/** move from board (or info intro) to the next question's intro */
async function toNext(host: Client, qi: number) {
  const last = qi === quiz.questions.length - 1;
  await hostNext(host, last ? "podium" : "intro", last ? undefined : qi + 1);
}

describe("RoomDO game", () => {
  it("host + 42 players play the sample to the end", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 0, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    const players: Client[] = [];
    for (let i = 0; i < 42; i++) players.push(await joinPlayer(code, `Nguyễn Văn Học Sinh Số ${i + 1}`));
    expect(players.every((p) => p.playerId)).toBe(true);
    // names deduped within 20 chars
    expect(new Set(players.map((p) => (p.view as { me: { name: string } }).me.name)).size).toBe(42);
    await host.wait((m) => m.t === "host" && m.view.players.length === 42);
    host.send({ t: "start" });
    for (let qi = 0; qi < quiz.questions.length; qi++) {
      await playQuestion(host, players, qi);
      await toNext(host, qi);
    }
    const podium = host.view as HostView;
    expect(podium.phase).toBe("podium");
    expect(podium.podium).toHaveLength(3);
    host.send({ t: "told" }); // the film is over
    const finalYou = await players[1]!.wait((m) => m.t === "you" && m.qid === null);
    expect(finalYou).toMatchObject({ t: "you", rank: expect.any(Number) });
    const aw = await hostNext(host, "awards");
    expect(aw.view.awards!.length).toBeGreaterThan(0);
    await hostNext(host, "ended");
    // scores: player 1 (i=1) answers everything right
    const top = podium.podium![0]!;
    expect(top.score).toBeGreaterThan(5000);
    // late connect after end is refused
    const late = await joinPlayer(code, "Muộn");
    expect(late.msgs[0]).toEqual({ t: "error", code: "ended" });
  });

  it("disconnect mid-question, rejoin with token keeps score and locked state; late joiner; lock; kick", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 0, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const a = await joinPlayer(code, "An");
    const b = await joinPlayer(code, "Bình");
    const c = await joinPlayer(code, "Chi");
    host.send({ t: "start" });
    await host.waitPhase("intro", 0);
    await hostNext(host, "intro", 1);
    await hostNext(host, "open", 1);
    await a.waitPhase("open", 1);
    a.send({ t: "answer", qid: "q2", value: "a", elapsed: 500 });
    await a.wait((m) => m.t === "locked");
    a.close();
    await host.wait((m) => m.t === "host" && m.view.players.find((p) => p.name === "An")?.connected === false);
    const a2 = await joinPlayer(code, "tên khác", a.token!);
    const w = a2.msgs[0]!;
    expect(w.t === "welcome" && w.playerId === a.playerId && "answered" in w.view && w.view.answered && w.view.me.name === "An").toBe(true);
    // a late joiner mid-question can't answer this one
    const late = await joinPlayer(code, "Đến muộn");
    expect(late.view && "eligible" in late.view && late.view.eligible).toBe(false);
    late.send({ t: "answer", qid: "q2", value: "a", elapsed: 1 });
    await late.wait((m) => m.t === "rejected" && m.reason === "lateJoin");
    b.send({ t: "answer", qid: "q2", value: "b", elapsed: 500 });
    c.send({ t: "answer", qid: "q2", value: "a", elapsed: 500 });
    await host.waitPhase("closed", 1);
    await hostNext(host, "reveal", 1);
    await hostNext(host, "explain", 1);
    const board = await hostNext(host, "board", 1);
    const scoreA = board.view.board!.top.find((r) => r.id === a.playerId)!.score;
    expect(scoreA).toBeGreaterThan(900);
    // lock: new names refused, token rejoin allowed
    host.send({ t: "lockRoom", on: true });
    await host.wait((m) => m.t === "host" && m.view.locked);
    const refused = await joinPlayer(code, "Mới");
    expect(refused.msgs[0]).toEqual({ t: "error", code: "locked" });
    const b2 = await joinPlayer(code, "x", b.token!);
    expect(b2.msgs[0]!.t).toBe("welcome");
    // kick: socket closed, token banned
    host.send({ t: "kick", playerId: c.playerId });
    await c.wait((m) => m.t === "kicked");
    const c2 = await joinPlayer(code, "Chi", c.token!);
    expect(c2.msgs[0]).toEqual({ t: "error", code: "kicked" });
    // wrong host key is refused
    await expect(Client.connect("evil", code, "host", "0".repeat(32))).rejects.toThrow(/403/);
  });

  it("game continues after the Durable Object is force-evicted between questions", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 0, closedMs: 0 } });
    let host = await Client.connect("host", code, "host", hostKey);
    let players = [await joinPlayer(code, "An"), await joinPlayer(code, "Bình")];
    host.send({ t: "start" });
    await playQuestion(host, players, 0);
    await toNext(host, 0);
    await playQuestion(host, players, 1);
    const before = (host.view as HostView).board!.top.map((r) => [r.id, r.score]);
    await abortAllDurableObjects();
    // clients reconnect (host with key, players with token)
    host = await Client.connect("host", code, "host", hostKey);
    const hv = (await host.waitPhase("board", 1)) as { view: HostView };
    expect(hv.view.players.map((p) => [p.id, p.score]).sort()).toEqual([...before].sort());
    players = await Promise.all(players.map((p) => joinPlayer(code, p.who, p.token!)));
    expect(players.every((p) => p.msgs[0]!.t === "welcome")).toBe(true);
    await toNext(host, 1);
    await playQuestion(host, players, 2);
  });

  it("alarm auto-opens the question and expires an idle room after 2 h", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 1000 } });
    const host = await Client.connect("host", code, "host", hostKey);
    await joinPlayer(code, "An");
    host.send({ t: "start" });
    await host.waitPhase("intro", 0);
    await hostNext(host, "intro", 1);
    const stub = roomStub(env as unknown as Env, code);
    await runInDurableObject(stub, async (_i, state) => {
      expect(await state.storage.getAlarm()).not.toBeNull();
    });
    const from = host.msgs.length;
    await new Promise((r) => setTimeout(r, 1050));
    await runDurableObjectAlarm(stub);
    await host.waitPhase("open", 1, from);
    // idle for 2 h → alarm deletes everything
    await runInDurableObject(stub, async (inst, state) => {
      const s = (await state.storage.get<{ lastActivity: number }>("state"))!;
      s.lastActivity -= 3 * 60 * 60 * 1000;
      await state.storage.put("state", s);
      (inst as unknown as { s: unknown }).s = s;
    });
    await runDurableObjectAlarm(stub);
    await runInDurableObject(stub, async (_i, state) => {
      expect(await state.storage.get("state")).toBeUndefined();
    });
    await expect(Client.connect("late", code, "play")).rejects.toThrow(/404/);
  });

  it("ignores garbage and rate-limits floods", async () => {
    const { code, hostKey } = await createRoom({ settings: { introMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const p = await joinPlayer(code, "An");
    p.send({ t: "start" }); // player can't run host commands
    p.ws.send("not json");
    p.ws.send(JSON.stringify({ t: "answer", qid: "q1", value: "x".repeat(500), elapsed: 0 }));
    for (let i = 0; i < 30; i++) p.send({ t: "sync", c: i });
    await p.wait((m) => m.t === "sync");
    await new Promise((r) => setTimeout(r, 200));
    expect(p.msgs.filter((m) => m.t === "sync").length).toBeLessThanOrEqual(10);
    expect((host.view as HostView).phase).toBe("lobby");
  });
});
