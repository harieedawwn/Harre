/** The projector goes away, rooms close over HTTP, players leave, one address can't use up the day. */
import { abortAllDurableObjects, env, runDurableObjectAlarm, runInDurableObject, SELF } from "cloudflare:test";
import { HOST_LEFT_MS, HOST_LOST_MS, type PollHostView } from "@harre/core";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env.js";
import { roomStub } from "../src/room/RoomDO.js";
import { PER_HOUR, usageStub } from "../src/usage.js";
import { Client, createRoom, joinPlayer } from "./client.js";

const E = env as unknown as Env;
const base = "http://harre.test";
const view = (m: unknown) => (m as { view: Record<string, unknown> }).view;
const hostOf = (r: { code: string; hostKey: string }) => Client.connect("host", r.code, "host", r.hostKey);
const isAway = (m: { t: string }) => m.t === "view" && view(m).away === true;
const isBack = (m: { t: string }) => m.t === "view" && !view(m).away;
const isShut = (m: { t: string }) => m.t === "view" && view(m).shut === true;
const state = <T>(code: string, f: (s: any) => T) => runInDurableObject(roomStub(E, code), (i) => f((i as unknown as { s: unknown }).s)); // eslint-disable-line @typescript-eslint/no-explicit-any
const post = (path: string, body: unknown, ip?: string) => SELF.fetch(`${base}${path}`, { method: "POST", body: JSON.stringify(body), headers: ip ? { "cf-connecting-ip": ip } : {} });

/** the alarm is the only clock: move the deadline to now and let it ring */
async function ring(code: string) {
  await state(code, (s) => { s.away.endAt = Date.now() - 1; });
  await runDurableObjectAlarm(roomStub(E, code));
}

describe("the projector goes away", () => {
  it("page closed: phones hear it, 60 s later the room is over for everybody and its code leads nowhere", async () => {
    const room = await createRoom();
    const host = await hostOf(room);
    const p = await joinPlayer(room.code, "An");
    await host.waitPhase("lobby");
    host.close();
    await p.wait(isAway);
    const { at, endAt } = await state(room.code, (s) => s.away);
    expect(endAt - at).toBe(HOST_LEFT_MS);
    const alarm = await runInDurableObject(roomStub(E, room.code), (_i, st) => st.storage.getAlarm());
    expect(alarm).toBeLessThanOrEqual(endAt);
    await ring(room.code);
    await p.wait(isShut);
    expect((await SELF.fetch(`${base}/api/rooms/${room.code}`)).status).toBe(404);
    await expect(hostOf(room)).rejects.toThrow("404");
  });

  it("reload: back within the minute, nothing ends; a second tab leaving changes nothing", async () => {
    const room = await createRoom();
    const a = await hostOf(room);
    const p = await joinPlayer(room.code, "An");
    const b = await hostOf(room);
    await b.waitPhase("lobby");
    b.close();
    await new Promise((r) => setTimeout(r, 100));
    expect(p.msgs.some(isAway)).toBe(false);
    a.close();
    await p.wait(isAway);
    const from = p.msgs.length;
    const c = await hostOf(room);
    expect((await c.waitPhase("lobby")).t).toBe("host");
    await p.wait(isBack, from);
    await runDurableObjectAlarm(roomStub(E, room.code));
    expect(await state(room.code, (s) => [s.phase, s.away])).toEqual(["lobby", undefined]);
  });

  it("line lost: ten minutes, also when a restart of the server took the socket without a word", async () => {
    const room = await createRoom({ mode: "poll" });
    const host = await hostOf(room);
    const p = await joinPlayer(room.code, "An");
    host.ws.close(4000, "dead line");
    await p.wait(isAway);
    expect(await state(room.code, (s) => s.away.endAt - s.away.at)).toBe(HOST_LOST_MS);
    await hostOf(room);
    await abortAllDurableObjects();
    const left = await state(room.code, (s) => s.away.endAt - Date.now());
    expect(left).toBeGreaterThan(HOST_LOST_MS - 5000);
    // asleep and awake again: the same deadline, not a new one
    const end = await state(room.code, (s) => s.away.endAt);
    await abortAllDurableObjects();
    expect(await state(room.code, (s) => s.away.endAt)).toBe(end);
    // table row 8: a tool ignores `wake`, but phones that never came back are told apart by the check after a restart
    await state(room.code, () => {});
    await runInDurableObject(roomStub(E, room.code), (i) => void ((i as unknown as { presenceAt: number }).presenceAt = 1));
    await runDurableObjectAlarm(roomStub(E, room.code));
    const h2 = await hostOf(room);
    expect((view(await h2.waitPhase("lobby")) as unknown as PollHostView).players.map((x) => x.connected)).toEqual([false]);
  });

  it("table row 8: a phone that leaves a sleeping tool room wakes it and is offline", async () => {
    const room = await createRoom({ mode: "wall" });
    const host = await hostOf(room);
    const p = await joinPlayer(room.code, "An");
    p.close();
    await host.wait((m) => m.t === "host" && m.view.players[0]?.connected === false);
  });

  it("closing over HTTP needs the host's key and works without a socket", async () => {
    const room = await createRoom();
    const p = await joinPlayer(room.code, "An");
    expect((await post(`/api/rooms/${room.code}/end`, { hostKey: "nope" })).status).toBe(404);
    expect((await post(`/api/rooms/${room.code}/end`, {})).status).toBe(404);
    expect((await SELF.fetch(`${base}/api/rooms/${room.code}`)).status).toBe(200);
    expect((await post(`/api/rooms/${room.code}/end`, { hostKey: room.hostKey })).status).toBe(200);
    await p.wait(isShut);
  });
});

it("a player leaves: out of the list, the socket closes, the old token is a stranger", async () => {
  const room = await createRoom();
  const host = await hostOf(room);
  const p = await joinPlayer(room.code, "An");
  await host.wait((m) => m.t === "host" && m.view.players.length === 1);
  const from = host.msgs.length;
  p.send({ t: "quit" });
  await host.wait((m) => m.t === "host" && m.view.players.length === 0, from);
  expect(p.msgs.some((m) => m.t === "kicked")).toBe(false);
  const again = await joinPlayer(room.code, "An", p.token!);
  expect(again.playerId).not.toBe(p.playerId);
});

it("game options reach the running room", async () => {
  const room = await createRoom();
  const host = await hostOf(room);
  const settings = { partial: true, ignoreDiacritics: true, lateJoin: false, introMs: 5000, closedMs: 0 };
  host.send({ t: "settings", settings });
  await host.wait((m) => m.t === "host" && "settings" in m.view && Object.entries(settings).every(([k, v]) => (m.view as unknown as { settings: Record<string, unknown> }).settings[k] === v));
});

describe("one address", () => {
  const quiz = { harre: 1, title: "Đề", questions: [{ type: "choice", prompt: "1+1?", choices: ["1", "2"], answer: "B" }] };
  it("40 rooms an hour, then 429; others go on, and a sleep forgives nothing", async () => {
    const before = (await usageStub(E).read()).rooms;
    for (let i = 0; i < PER_HOUR.room; i++) expect((await usageStub(E).hit("school")).slow).toBe(false);
    expect(await usageStub(E).hit("school")).toMatchObject({ slow: true, full: false });
    await abortAllDurableObjects();
    expect((await usageStub(E).hit("school")).slow).toBe(true);
    expect((await usageStub(E).hit("other")).slow).toBe(false);
    expect((await usageStub(E).read()).rooms).toBe(before + PER_HOUR.room + 1);
  });

  it("quizzes and selections: 120 an hour, counted per kind, one row in ten", async () => {
    let rows = 0;
    await runInDurableObject(usageStub(E), (_i, st) => {
      const put = st.storage.put.bind(st.storage) as (...a: unknown[]) => Promise<void>;
      st.storage.put = ((...a: unknown[]) => (rows++, put(...a))) as typeof st.storage.put;
    });
    for (let i = 0; i < PER_HOUR.quiz; i++) expect(await usageStub(E).make("maker", "quiz")).toBe(true);
    expect(rows).toBe(PER_HOUR.quiz / 10);
    expect(await usageStub(E).make("maker", "quiz")).toBe(false);
    expect(await usageStub(E).make("maker", "pick")).toBe(true);
  });

  it("the routes answer 429, and an IPv6 neighbour in the same /64 is the same address", async () => {
    await runInDurableObject(usageStub(E), (i) => {
      const u = i as unknown as { allow(w: string | null, k: string): boolean };
      const real = u.allow.bind(u);
      const seen = new Map<string, number>();
      u.allow = (w, k) => { const n = (seen.get(`${w}${k}`) ?? 0) + 1; seen.set(`${w}${k}`, n); return n <= 1 && real(w, k); };
    });
    const a = "2001:db8:1:2::5", b = "2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd", c = "2001:db8:1:3::5";
    expect((await post("/api/rooms", {}, a)).status).toBe(201);
    const no = await post("/api/rooms", {}, b);
    expect([no.status, await no.json()]).toEqual([429, { error: "slow" }]);
    expect((await post("/api/rooms", {}, c)).status).toBe(201);
    expect((await post("/api/quiz", quiz, "10.0.0.1")).status).toBe(201);
    expect((await post("/api/quiz", quiz, "10.0.0.1")).status).toBe(429);
  });
});
