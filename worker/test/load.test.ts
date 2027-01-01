import type { AnyHostView, CupHostView, HostView, PlayerView, TeamHostView } from "@harre/core";
import { abortAllDurableObjects, env, evictDurableObject, runInDurableObject } from "cloudflare:test";
import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env.js";
import { roomStub } from "../src/room/RoomDO.js";
import { ROOMS_PER_DAY_BUDGET, usageStub } from "../src/usage.js";
import { Client, createRoom, joinPlayer, tick } from "./client.js";

const E = env as unknown as Env;
const quizOf = (n: number, explain = true) => ({
  harre: 1,
  title: "Đề thử tải",
  questions: Array.from({ length: n }, (_, i) => ({
    type: "choice",
    prompt: `Câu ${i + 1}`,
    choices: [{ text: "Đúng", correct: true }, { text: "Sai" }, { text: "Sai nữa" }, { text: "Sai luôn" }],
    timeSec: 20,
    ...(explain ? { explain: "Vì thế" } : {}),
  })),
});
async function next(host: Client, phase: string, qi?: number) {
  const from = host.msgs.length;
  host.send({ t: "next" });
  return host.waitPhase(phase, qi, from);
}
/** counts every row the object writes: one per key and per alarm */
async function countRows(code: string) {
  const c = { rows: 0 };
  await runInDurableObject(roomStub(E, code), (_i, state) => {
    const st = state.storage;
    const put = st.put.bind(st) as (...a: unknown[]) => Promise<void>;
    const setAlarm = st.setAlarm.bind(st);
    st.put = ((...a: unknown[]) => {
      c.rows += typeof a[0] === "string" ? 1 : Object.keys(a[0] as object).length;
      return put(...a);
    }) as typeof st.put;
    st.setAlarm = ((at: number) => {
      c.rows++;
      return setAlarm(at);
    }) as typeof st.setAlarm;
  });
  return c;
}
const answerAll = (ps: Client[], qid: string, v = "a") => ps.map((p) => p.send({ t: "answer", qid, value: v, elapsed: 400 }));

describe("load and lost connections", () => {
  it("42 × 20 classic game with explanations writes at most 250 rows", async () => {
    const { code, hostKey } = await createRoom({ quiz: quizOf(20), settings: { introMs: 1, closedMs: 1 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const count = await countRows(code);
    const ps: Client[] = [];
    // the clock of the save throttle is moved: a slow lobby of several minutes, answers spread over the whole question
    const age = () => runInDurableObject(roomStub(E, code), (i) => void ((i as unknown as { savedAt: number }).savedAt = 0));
    for (let i = 0; i < 42; i++) {
      if (i % 3 === 0) await age();
      ps.push(await joinPlayer(code, `Học sinh ${i + 1}`));
    }
    const lobbyRows = count.rows;
    host.send({ t: "start" });
    for (let qi = 0; qi < 20; qi++) {
      await host.waitPhase("open", qi);
      const qid = `q${qi + 1}`;
      await tick(150); // a fast machine would otherwise send more than 10 answers a second per phone, and the room drops those
      await ps[0]!.waitPhase("open", qi);
      for (const part of [ps.slice(0, 10), ps.slice(10, 20), ps.slice(20, 30), ps.slice(30)]) {
        await age();
        answerAll(part, qid);
        await Promise.all(part.map((p) => p.wait((m) => m.t === "locked" && m.qid === qid)));
      }
      await host.waitPhase("reveal", qi);
      await next(host, "explain", qi);
      await next(host, "board", qi);
      await next(host, qi === 19 ? "podium" : "intro");
    }
    await next(host, "awards");
    await next(host, "ended");
    console.log(`rows written: ${count.rows + 4} (lobby ${lobbyRows})`);
    expect(count.rows + 4).toBeLessThanOrEqual(250); // + state, meta, quiz and alarm at creation
  });

  it.each([false, true])("a duel writes at most 5 rows a question and 14 around it (the class answers too: %s)", async (all) => {
    const { code, hostKey } = await createRoom({ mode: "cup", quiz: quizOf(12), settings: { clock: 15, answer: 3, pace: "fast", auto: false, all } });
    const host = await Client.connect("host", code, "host", hostKey), ps: Client[] = [];
    for (let i = 0; i < 6; i++) ps.push(await joinPlayer(code, `P${i}`));
    const count = await countRows(code), v = () => host.view as CupHostView;
    host.send({ t: "cupLine", ids: [ps[0]!.playerId, ps[1]!.playerId] });
    host.send({ t: "start" });
    for (const p of ["bracket", "enter"]) { await host.wait((m) => m.t === "host" && m.view.phase === p); host.send({ t: "next" }); }
    let asked = 0, frames = 0;
    for (let last = ""; ; ) {
      const from = host.msgs.length;
      if (v().phase === "advance") break;
      if (v().phase === "open" && v().question!.qid !== last) {
        last = v().question!.qid;
        asked++;
        await tick(Math.max(0, v().ask!.standAt - Date.now()) + 20);
        if (asked === 2) frames = ps[5]!.msgs.length;
        const value = v().question!.choices.find((c) => c.text === "Đúng")!.id;
        if (all) for (const p of ps.slice(2)) p.send({ t: "answer", qid: last, value, elapsed: 5 });
        ps[0]!.send({ t: "answer", qid: last, value, elapsed: 10 });
        await tick(330);
        ps[1]!.send({ t: "answer", qid: last, value, elapsed: 340 });
        await host.wait((m) => m.t === "host" && m.view.phase === "result", from);
        if (asked === 2) { await tick(50); expect(ps[5]!.msgs.length - frames).toBe(all ? 2 : 1); } // the score (and the own answer), nothing else
      }
      await host.wait((m) => m.t === "host" && m.view.phase !== "result" && (m.view.phase !== "open" || (m.view as CupHostView).question!.qid !== last), from);
    }
    console.log(`cup, all ${all}: ${count.rows} rows for a duel of ${asked} questions`);
    expect(count.rows).toBeLessThanOrEqual(5 * asked + 14);
  }, 60_000);

  it("acked answers survive hibernation, closed sockets and a server restart", async () => {
    const { code, hostKey } = await createRoom({ quiz: quizOf(3), settings: { introMs: 0, closedMs: 0 } });
    let host = await Client.connect("host", code, "host", hostKey);
    const ps: Client[] = [];
    for (let i = 0; i < 6; i++) ps.push(await joinPlayer(code, `P${i}`));
    host.send({ t: "start" });
    await host.waitPhase("intro", 0);
    await next(host, "open", 0);
    await ps[5]!.waitPhase("open", 0);
    const ids = ps.map((p) => p.playerId!);
    const read = () => runInDurableObject(roomStub(E, code), (i) => Object.keys((i as unknown as { s: { answers: object } }).s.answers).sort());

    // 1. hibernation: sockets stay, memory goes
    answerAll(ps.slice(0, 2), "q1");
    await Promise.all(ps.slice(0, 2).map((p) => p.wait((m) => m.t === "locked")));
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    expect(await read()).toEqual(ids.slice(0, 2).sort());

    // 2. the sockets that kept the answers close, then the object goes to sleep
    ps[0]!.close();
    await host.wait((m) => m.t === "host" && (m.view as HostView).players.some((p) => p.id === ids[0] && !p.connected));
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    expect(await read()).toEqual(ids.slice(0, 2).sort());

    // 3. a crash right after two more acks: memory and sockets are gone, phones come back with their receipts
    answerAll(ps.slice(2, 4), "q1");
    await Promise.all(ps.slice(2, 4).map((p) => p.wait((m) => m.t === "locked")));
    const receipts = ps.slice(2, 4).map((p) => ({ qid: "q1", value: "a", elapsed: p.receipt!.elapsed, sig: p.receipt!.sig }));
    await abortAllDurableObjects();
    const back = await Promise.all([2, 3].map((i, k) => joinPlayer(code, "x", ps[i]!.token!, receipts[k])));
    for (const b of back) expect(b.view as PlayerView).toMatchObject({ phase: "open", answered: true, myAnswer: "a" });
    // a forged receipt is worth nothing
    const forged = await joinPlayer(code, "x", ps[4]!.token!, { ...receipts[0], elapsed: 0 });
    expect(forged.view as PlayerView).toMatchObject({ answered: false, myAnswer: null });
    expect(await read()).toEqual(ids.slice(0, 4).sort());
    host = await Client.connect("host", code, "host", hostKey);
    host.send({ t: "endQuestion" });
    await host.waitPhase("closed", 0);
    await next(host, "reveal", 0);
    const view = host.view as HostView;
    expect(ids.slice(0, 4).every((id) => view.players.find((p) => p.id === id)!.score > 900)).toBe(true);
  });

  it("200 joins: phones get few frames, all of them small; the host sees everyone", async () => {
    const { code, hostKey } = await createRoom({ quiz: quizOf(1), settings: { introMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const t0 = Date.now();
    const ps = await Promise.all(Array.from({ length: 200 }, (_, i) => joinPlayer(code, `Nguyễn Thị Học Sinh ${i}`)));
    await host.wait((m) => m.t === "host" && m.view.players.length === 200);
    const secs = (Date.now() - t0) / 1000;
    expect(host.msgs.filter((m) => m.t === "host").length).toBeLessThanOrEqual(5 * secs + 3);
    expect(Math.max(...ps.map((p) => p.msgs.length))).toBeLessThanOrEqual(10);
    const full = await joinPlayer(code, "Thứ 201");
    expect(full.msgs[0]).toEqual({ t: "error", code: "full" });
    host.send({ t: "start" });
    await next(host, "open", 0);
    await ps[199]!.waitPhase("open", 0);
    for (const p of ps) for (const m of p.msgs) if (m.t !== "welcome") expect(JSON.stringify(m).length).toBeLessThan(1024);
  });

  it("a host page that reloads during a join burst still sees everyone", async () => {
    const { code, hostKey } = await createRoom({ quiz: quizOf(1) });
    const old = await Client.connect("old", code, "host", hostKey);
    await joinPlayer(code, "A");
    await joinPlayer(code, "B"); // held back: the old page is told to ask again, and is gone
    old.close();
    const host = await Client.connect("host", code, "host", hostKey);
    for (const n of ["C", "D", "E"]) await joinPlayer(code, n);
    await host.wait((m) => m.t === "host" && m.view.players.length === 5, 0, 2000);
  });

  it("avatar: valid code for everyone, changes only in the lobby", async () => {
    const { code, hostKey } = await createRoom({ quiz: quizOf(1), settings: { introMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const p = await joinPlayer(code, "An");
    const me = () => (host.view as HostView).players[0]!;
    await host.wait((m) => m.t === "host" && m.view.players.length === 1);
    expect(me().avatar).toMatch(/^[0-9a-z]{8}$/);
    p.send({ t: "setAvatar", avatar: "10372041" });
    await host.wait((m) => m.t === "host" && m.view.players[0]?.avatar === "10372041");
    expect(me()).toMatchObject({ name: "An", score: 0 });
    host.send({ t: "start" });
    await host.waitPhase("intro");
    p.send({ t: "setAvatar", avatar: "00000000" });
    await tick(50);
    await next(host, "open");
    expect(me().avatar).toBe("10372041");
  });

  it("switch: same people, new mode, no rejoin; not in the middle of a question", async () => {
    const { code, hostKey } = await createRoom({ quiz: quizOf(1, false), settings: { introMs: 0, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const ps = [await joinPlayer(code, "An"), await joinPlayer(code, "Bình"), await joinPlayer(code, "Chi")];
    host.send({ t: "kick", playerId: ps[2]!.playerId });
    host.send({ t: "start" });
    await next(host, "open", 0);
    await ps[0]!.waitPhase("open", 0);
    host.send({ t: "switch", mode: "team" });
    await tick(50);
    expect((host.view as HostView).phase).toBe("open");
    answerAll(ps.slice(0, 2), "q1");
    await host.waitPhase("closed");
    await next(host, "reveal");
    await next(host, "board");
    await next(host, "podium");
    const before = (host.view as HostView).players;
    for (const mode of ["team", "poll", "classic"]) {
      const from = ps[0]!.msgs.length;
      const hf = host.msgs.length;
      host.send({ t: "switch", mode });
      const v = await ps[0]!.wait((m) => m.t === "view" && m.view.phase === "lobby", from);
      expect(v.t === "view" && v.view.me.id).toBe(ps[0]!.playerId);
      await host.wait((m) => m.t === "host" && ((m.view as { mode?: string }).mode ?? "classic") === mode && m.view.phase === "lobby", hf);
      const now = (host.view as AnyHostView).players;
      expect(now.map((p) => [p.id, p.name, p.avatar])).toEqual(before.map((p) => [p.id, p.name, p.avatar]));
    }
    expect((host.view as HostView).players.every((p) => p.score === 0 && p.connected)).toBe(true);
    const banned = await joinPlayer(code, "Chi", ps[2]!.token!);
    expect(banned.msgs[0]).toEqual({ t: "error", code: "kicked" });
    await abortAllDurableObjects();
    const again = await joinPlayer(code, "x", ps[1]!.token!);
    expect((again.view as PlayerView).me.name).toBe("Bình");
    const h2 = await Client.connect("host", code, "host", hostKey);
    h2.send({ t: "switch", mode: "classic", quizId: "khongco1" });
    await h2.wait((m) => m.t === "error" && m.code === "noQuiz");
  });

  it("switch with a roster and the built-in quiz: the rest watch, also after the room slept or lost its phones", async () => {
    const { code, hostKey } = await createRoom({ quiz: quizOf(1, false), mode: "picker" });
    const host = await Client.connect("host", code, "host", hostKey);
    const ps = [await joinPlayer(code, "An"), await joinPlayer(code, "Bình"), await joinPlayer(code, "Chi")];
    const id = (i: number) => ps[i]!.playerId!;
    host.send({ t: "switch", mode: "team", quizId: "sample", settings: { count: 2 }, roster: [id(2), id(0)], teams: [0, 1] });
    await host.wait((m) => m.t === "host" && (m.view as { mode?: string }).mode === "team");
    const v = host.view as TeamHostView;
    expect(v.total).toBeGreaterThan(1); // the sample, not the room's own quiz
    expect(v.teams.map((x) => x.members.map((m) => m.name))).toEqual([["Chi"], ["An"]]);
    expect(v.watchers.map((x) => x.name)).toEqual(["Bình"]);
    const late = await joinPlayer(code, "Dũng");
    expect((late.view as PlayerView).watch).toEqual({ top: [] });
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    const names = async () => await runInDurableObject(roomStub(E, code), (i) => (i as unknown as { s: { watchers: { name: string }[] } }).s.watchers.map((x) => x.name));
    expect(await names()).toEqual(["Bình", "Dũng"]);
    await abortAllDurableObjects();
    const again = await joinPlayer(code, "x", ps[1]!.token!);
    expect(again.view as PlayerView).toMatchObject({ me: { name: "Bình" }, watch: { top: [] } });
  });

  it("an answer of the last game never turns up in the next one, even when the room sleeps in between", async () => {
    const { code, hostKey } = await createRoom({ quiz: quizOf(1, false), settings: { introMs: 0, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const ps = [await joinPlayer(code, "An"), await joinPlayer(code, "Bình")];
    host.send({ t: "start" });
    await next(host, "open", 0);
    await ps[1]!.waitPhase("open", 0);
    answerAll(ps, "q1");
    await host.waitPhase("closed");
    for (const ph of ["reveal", "board", "podium"]) await next(host, ph);
    const from = host.msgs.length;
    host.send({ t: "switch", mode: "classic", settings: { introMs: 0, closedMs: 0 } });
    await host.waitPhase("lobby", undefined, from);
    host.send({ t: "start" });
    await host.waitPhase("intro", 0, from);
    await next(host, "open", 0);
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    const answers = await runInDurableObject(roomStub(E, code), (i) => (i as unknown as { s: { answers: object } }).s.answers);
    expect(answers).toEqual({});
  });

  it("phones hear when the room moves on by itself, the projector how many lines are slow", async () => {
    const { code, hostKey } = await createRoom({ quiz: quizOf(1, false), settings: { introMs: 2000, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const p = await joinPlayer(code, "An"), last = () => p.msgs.filter((m) => m.t === "view" || m.t === "welcome").at(-1) as { dueIn?: number };
    expect(last().dueIn, "the lobby waits for the host").toBeUndefined();
    p.send({ t: "sync", c: 1, rtt: 900 });
    host.send({ t: "start" });
    await p.waitPhase("intro", 0);
    expect(last().dueIn).toBeGreaterThan(1500);
    expect(last().dueIn).toBeLessThanOrEqual(2000);
    expect((await host.waitPhase("intro", 0)) as { slow?: number }).toMatchObject({ slow: 1 });
    await next(host, "open", 0);
    await p.waitPhase("open", 0);
    expect(last().dueIn).toBeGreaterThan(20_000); // the time and the grace
    const back = await joinPlayer(code, "x", p.token!);
    expect((back.msgs.find((m) => m.t === "welcome") as { dueIn?: number }).dueIn).toBeGreaterThan(19_000);
    host.send({ t: "endQuestion" });
    await back.waitPhase("closed", 0);
    expect((back.msgs.filter((m) => m.t === "view").at(-1) as { dueIn?: number }).dueIn, "from here on the host decides").toBeUndefined();
  });

  it("over the daily budget new rooms are refused and running ones go on", async () => {
    const { code } = await createRoom({ quiz: quizOf(1) });
    await runInDurableObject(usageStub(E), (i) => void ((i as unknown as { u: unknown }).u = { day: new Date().toISOString().slice(0, 10), rooms: ROOMS_PER_DAY_BUDGET }));
    const res = await SELF.fetch("http://harre.test/api/rooms", { method: "POST", body: "{}" });
    expect([res.status, await res.json()]).toEqual([503, { error: "overloaded" }]);
    expect((await joinPlayer(code, "An")).playerId).toBeTruthy();
    expect((await SELF.fetch(`http://harre.test/api/rooms/${code}`)).status).toBe(200);
    expect((await SELF.fetch("http://harre.test/api/rooms/100000")).status).toBe(404);
    await runInDurableObject(usageStub(E), (i) => void ((i as unknown as { u: unknown }).u = null));
  });
});
