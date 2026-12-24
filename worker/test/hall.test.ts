/** P22: walking and emotes go past the reducer to the projector only, cost no row, and a reloaded projector gets everybody's place back. */
import { DANCES, Pace, modes, type AnyHostView, type CupHostView, type HallHost } from "@harre/core";
import { env, evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env.js";
import { roomStub } from "../src/room/RoomDO.js";
import { Client, createRoom, joinPlayer, tick } from "./client.js";

const E = env as unknown as Env;
const moves = (c: Client) => c.msgs.filter((m) => m.t === "go" || m.t === "emote");
const hallOf = (c: Client) => (c.view as AnyHostView & { hall?: HallHost }).hall;
async function open(mode: string, n: number, quiz?: object) {
  const { code, hostKey } = await createRoom({ mode, quiz });
  const host = await Client.connect("host", code, "host", hostKey);
  const ps: Client[] = [];
  for (let i = 0; i < n; i++) ps.push(await joinPlayer(code, `HS ${i + 1}`));
  await tick(300);
  const c = { rows: 0 };
  await runInDurableObject(roomStub(E, code), (_i, state) => {
    const st = state.storage;
    const put = st.put.bind(st) as (...a: unknown[]) => Promise<void>;
    st.put = ((...a: unknown[]) => (c.rows++, put(...a))) as typeof st.put;
    const alarm = st.setAlarm.bind(st);
    st.setAlarm = ((at: number) => (c.rows++, alarm(at))) as typeof st.setAlarm;
  });
  return { code, hostKey, host, ps, c };
}

describe("hall", () => {
  it.each(["hall", "classic", "poll"])("%s: forwards to the host only, writes nothing, drops what comes too fast", async (mode) => {
    const { host, ps, c } = await open(mode, 3);
    const seen = ps.map((p) => p.msgs.length);
    for (let i = 0; i < 9; i++) ps[0]!.send({ t: "go", x: i, z: 200 });
    for (let i = 0; i < 9; i++) ps[1]!.send({ t: "emote", id: "twist" });
    ps[2]!.send({ t: "go", x: 256, z: 0 });
    ps[2]!.send({ t: "go", x: -1, z: 0 });
    ps[2]!.send({ t: "go", x: 1.5, z: 0 });
    ps[2]!.send({ t: "emote", id: "backflip" });
    await tick(200);
    const got = moves(host);
    // one early message is allowed for (the network bunches them up), the average is not
    expect(got.filter((m) => m.t === "go").map((m) => m.t === "go" && [m.id, m.x, m.z])).toEqual([[ps[0]!.playerId, 0, 200], [ps[0]!.playerId, 1, 200]]);
    expect(got.filter((m) => m.t === "emote").length).toBe(2);
    expect(ps.map((p) => p.msgs.length)).toEqual(seen);
    expect(c.rows).toBe(0);
  });

  it("a reloaded projector puts everybody back, also after a sleep and a phone's reconnect", async () => {
    const { code, hostKey, host, ps } = await open("classic", 3);
    ps[0]!.send({ t: "go", x: 10, z: 20 });
    ps[1]!.send({ t: "emote", id: DANCES[1] });
    ps[2]!.send({ t: "go", x: 30, z: 40 });
    ps[2]!.send({ t: "emote", id: "wave" }); // over in a second: not kept
    await tick(150);
    host.close();
    const again = await joinPlayer(code, "x", ps[0]!.token!);
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    const h2 = await Client.connect("host", code, "host", hostKey);
    const m = await h2.wait((x) => x.t === "places");
    expect(m).toEqual({ t: "places", at: { [again.playerId!]: { x: 10, z: 20 }, [ps[1]!.playerId!]: { emote: DANCES[1] }, [ps[2]!.playerId!]: { x: 30, z: 40 } } });
  });

  it("seated: nobody walks, clapping goes through, a hand survives a sleep, the game starts on their feet", async () => {
    const { code, host, ps } = await open("classic", 3);
    host.send({ t: "hallSit", on: true });
    await ps[0]!.wait((m) => m.t === "view" && !!(m.view as { hall?: unknown }).hall);
    ps[0]!.send({ t: "go", x: 1, z: 1 });
    ps[0]!.send({ t: "emote", id: "clap" });
    ps[1]!.send({ t: "emote", id: "twist" });
    ps[1]!.send({ t: "hand", up: true });
    await host.wait((m) => m.t === "host" && !!(m.view as { hall?: HallHost }).hall?.hands.length);
    expect(moves(host)).toEqual([{ t: "emote", id: ps[0]!.playerId, emote: "clap" }]);
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    const from = host.msgs.length;
    host.send({ t: "hallCall", playerId: ps[2]!.playerId });
    await host.wait((m) => m.t === "host" && !!(m.view as { hall?: HallHost }).hall?.speakers.length, from);
    expect(hallOf(host)).toEqual({ seated: true, hands: [ps[1]!.playerId], speakers: [ps[2]!.playerId] });
    host.send({ t: "switch", mode: "poll" });
    await host.wait((m) => m.t === "host" && (m.view as { mode?: string }).mode === "poll");
    expect(hallOf(host)!.speakers).toEqual([ps[2]!.playerId]);
    ps[0]!.send({ t: "go", x: 1, z: 1 });
    await tick(100);
    expect(moves(host).length).toBe(1);
    expect(Object.keys(modes)).toContain("hall");
  });

  it("what a phone's socket kept before the last save is not taken for news after a sleep: a hand that was called stays down", async () => {
    const { code, host, ps } = await open("classic", 2);
    host.send({ t: "hallSit", on: true });
    await ps[0]!.wait((m) => m.t === "view" && !!(m.view as { hall?: unknown }).hall);
    ps[0]!.send({ t: "hand", up: true });
    await host.wait((m) => m.t === "host" && !!(m.view as { hall?: HallHost }).hall?.hands.length);
    host.send({ t: "hallCall", playerId: ps[0]!.playerId });
    await host.wait((m) => m.t === "host" && !!(m.view as { hall?: HallHost }).hall?.speakers.length);
    host.send({ t: "hallBack" });
    await tick(300);
    expect(hallOf(host)).toEqual({ seated: true, hands: [], speakers: [] });
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    const from = host.msgs.length;
    host.send({ t: "lockRoom", on: true });
    await host.wait((m) => m.t === "host" && (m.view as AnyHostView).locked, from);
    expect(hallOf(host)!.hands).toEqual([]);
  });

  it("a vote of a stopped tournament is no vote in the next one after a sleep", async () => {
    const { code, host, ps } = await open("cup", 3, { harre: 1, title: "Đấu", questions: Array.from({ length: 5 }, () => ({ type: "choice", prompt: "?", choices: [{ text: "a", correct: true }, { text: "b" }] })) });
    const fans = (c: Client) => (c.view as CupHostView).duel?.fans.flat().length;
    const start = async () => { const from = host.msgs.length; host.send({ t: "start" }); await host.wait((m) => m.t === "host" && m.view.phase === "bracket", from); };
    host.send({ t: "cupSettings", settings: { auto: false } });
    host.send({ t: "cupLine", ids: ps.slice(0, 2).map((p) => p.playerId) });
    await start();
    ps[2]!.send({ t: "back", side: 1 });
    await host.wait((m) => m.t === "host" && (m.view as CupHostView).duel?.fans.flat().length === 1);
    host.send({ t: "cupStop" });
    await start();
    expect(fans(host)).toBe(0);
    await evictDurableObject(roomStub(E, code), { webSockets: "hibernate" });
    const from = host.msgs.length;
    host.send({ t: "lockRoom", on: true });
    await host.wait((m) => m.t === "host" && (m.view as AnyHostView).locked, from);
    expect(fans(host)).toBe(0);
  });

  it("ten wild minutes of 42 phones stay under 1,300 billed requests", () => {
    let n = 0;
    const p = new Pace<{ t: string }>();
    const at: Record<string, number> = {};
    for (let now = 1_000_000; now < 1_600_000; now += 50) {
      p.put({ t: now % 150 ? "go" : "emote" });
      for (const m of p.due(now).send) {
        expect(now - (at[m.t] ?? 0)).toBeGreaterThanOrEqual(m.t === "go" ? 700 : 1200);
        at[m.t] = now;
        n++;
      }
    }
    // 42 phones: their messages and a keepalive every 20 s, twenty to a request, and one request to connect
    const billed = Math.ceil((42 * (n + 30)) / 20) + 43;
    console.log(`hall: ${n} messages a phone, ${billed} billed requests`);
    expect(billed).toBeLessThanOrEqual(1300);
  });
});
