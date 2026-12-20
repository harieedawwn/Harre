import type { HostView, PickerPlayerView, PlayerView, PollHostView, PollPlayerView, SplitPlayerView, TeamHostView, TeamPlayerView, WallHostView, WallPlayerView } from "@harre/core";
import { abortAllDurableObjects, env, runDurableObjectAlarm } from "cloudflare:test";
import type { Env } from "../src/env.js";
import { roomStub } from "../src/room/RoomDO.js";
import { describe, expect, it } from "vitest";
import { Client, createRoom, joinPlayer, wire } from "./client.js";

const ITEMS = ["Ngô Quyền", "Đinh Bộ Lĩnh", "Lê Hoàn", "Lý Thái Tổ"];
const quiz = {
  harre: 1,
  title: "M2",
  questions: [
    { type: "order", prompt: "Sắp xếp theo thời gian", items: ITEMS, timeSec: 20 },
    { type: "pinpoint", prompt: "Chỉ vào Hà Nội", image: "images/map.webp", regions: [{ x: 0.4, y: 0.1, w: 0.1, h: 0.1 }, { x: 0.7, y: 0.7, w: 0.1, h: 0.1 }] },
    { type: "choice", prompt: "x", choices: [{ text: "a", correct: true }, { text: "b" }] },
  ],
};
const SECRET = /"(correct|accept|regions|taps)"\s*:/;

async function next(host: Client, phase: string, qi?: number) {
  const from = host.msgs.length;
  host.send({ t: "next" });
  return (await host.waitPhase(phase, qi, from)) as { view: HostView };
}

describe("order + pinpoint over sockets, 42 phones", () => {
  it("shuffle survives a DO eviction, nothing leaks before reveal, taps and sequences are scored", async () => {
    const { code, hostKey } = await createRoom({ quiz, settings: { introMs: 0, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    const ps = await Promise.all(Array.from({ length: 42 }, (_, i) => joinPlayer(code, `HS ${i + 1}`)));
    host.send({ t: "start" });
    await host.waitPhase("intro", 0);
    const mark = wire.length;
    const opened = await next(host, "open", 0);
    const shuffled = opened.view.question!.choices.map((c) => c.text);
    expect([...shuffled].sort()).toEqual([...ITEMS].sort());
    expect(shuffled).not.toEqual(ITEMS);
    // evict the DO: the shuffle must come back identical (it is persisted in the room state)
    await abortAllDurableObjects();
    const host2 = await Client.connect("host", code, "host", hostKey);
    const again = (await host2.waitPhase("open", 0)) as { view: HostView };
    expect(again.view.question!.choices.map((c) => c.text)).toEqual(shuffled);
    const letterOf = (item: string) => again.view.question!.choices[shuffled.indexOf(item)]!.id;
    const right = ITEMS.map(letterOf);
    const phones = ps.map((p) => p);
    // phones: reconnect first so their sockets are fresh after the eviction
    const ps2 = await Promise.all(phones.map((p, i) => joinPlayer(code, `HS ${i + 1}`, p.token!)));
    await Promise.all(ps2.map((p) => p.waitPhase("open", 0)));
    ps2.forEach((p, i) => p.send({ t: "answer", qid: "q1", value: i % 2 === 0 ? right : [...right].reverse(), elapsed: 400 + i * 20 }));
    await host2.waitPhase("closed", 0);
    // wire: no sequence, no item text for phones, no correctness words before reveal
    for (const w of wire.slice(mark)) {
      if (SECRET.test(w.raw)) throw new Error(`leak to ${w.who}: ${w.raw.slice(0, 160)}`);
      if (w.who.startsWith("HS ")) for (const it of ITEMS) expect(w.raw).not.toContain(it);
    }
    const rev = await next(host2, "reveal", 0);
    expect(rev.view.reveal!.correct).toEqual(right);
    expect(rev.view.reveal!.correctCount).toBe(21);
    await next(host2, "board", 0);
    await next(host2, "intro", 1);
    const m2 = wire.length;
    await next(host2, "open", 1);
    await Promise.all(ps2.map((p) => p.waitPhase("open", 1)));
    const pv = ps2[0]!.view as PlayerView;
    expect(pv.question).toMatchObject({ type: "pinpoint", media: "images/map.webp", prompt: "" });
    ps2.forEach((p, i) => p.send({ t: "answer", qid: "q2", value: i % 3 === 0 ? "0.9,0.9" : i % 3 === 1 ? "0.45,0.15" : "0.75,0.75", elapsed: 500 }));
    await host2.waitPhase("closed", 1);
    for (const w of wire.slice(m2)) if (SECRET.test(w.raw)) throw new Error(`leak to ${w.who}: ${w.raw.slice(0, 160)}`);
    const rv = await next(host2, "reveal", 1);
    expect(rv.view.reveal!.regions).toHaveLength(2);
    expect(rv.view.reveal!.taps).toHaveLength(42);
    expect(rv.view.reveal!.correctCount).toBe(28);
    // garbage taps never score
    ps2[0]!.send({ t: "answer", qid: "q2", value: "9,9", elapsed: 1 });
    for (const c of [host, host2, ...ps, ...ps2]) c.close();
  }, 60_000);
});

describe("team mode, 42 phones", () => {
  it("7 per team, no leak, evicted DO and a reconnecting phone keep their team and score", async () => {
    const { code, hostKey } = await createRoom({ mode: "team", settings: { count: 6, introMs: 0, closedMs: 0 } });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    const ps = await Promise.all(Array.from({ length: 42 }, (_, i) => joinPlayer(code, `Em ${i + 1}`)));
    await host.wait((m) => m.t === "host" && (m.view as TeamHostView).teams?.length === 6 && (m.view as TeamHostView).teams.every((t) => t.members.length === 7));
    const teamBefore = (ps[5]!.view as TeamPlayerView).team;
    expect(typeof teamBefore).toBe("number");
    host.send({ t: "start" });
    await host.waitPhase("intro", 0);
    await next(host, "intro", 1); // q1 is info
    const mark = wire.length;
    await next(host, "open", 1);
    ps.forEach((p, i) => p.send({ t: "answer", qid: "q2", value: i % 2 ? "a" : "b", elapsed: 300 }));
    await host.waitPhase("closed", 1);
    for (const w of wire.slice(mark)) if (/"(correct|accept)"\s*:/.test(w.raw)) throw new Error(`team leak to ${w.who}`);
    await next(host, "reveal", 1);
    await abortAllDurableObjects();
    ps[5]!.close();
    const back = await joinPlayer(code, "x", ps[5]!.token!);
    const bv = back.view as TeamPlayerView;
    expect(bv.team).toBe(teamBefore);
    expect(bv.me.name).toBe("Em 6");
    const hv = (await (await Client.connect("host", code, "host", hostKey)).waitPhase("reveal", 1)) as { view: TeamHostView };
    expect(hv.view.teams.every((t) => t.members.length === 7)).toBe(true);
    expect(hv.view.teams.reduce((n, t) => n + t.score, 0)).toBeGreaterThan(0);
    for (const c of [host, ...ps, back]) c.close();
  }, 60_000);
});

describe("poll, wall, picker, split: reconnect and anonymity on the wire", () => {
  it("poll: host never gets voter ids; a phone that drops and returns keeps its vote", async () => {
    const { code, hostKey } = await createRoom({ mode: "poll" });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    const ps = await Promise.all(["An", "Bình", "Chi"].map((n) => joinPlayer(code, n)));
    const mark = wire.length;
    host.send({ t: "pollOpen", prompt: "Chọn", options: ["A", "B", "C"], multi: false });
    await Promise.all(ps.map((p) => p.waitPhase("open")));
    ps.forEach((p, i) => p.send({ t: "vote", options: [i % 2] }));
    // host pushes are throttled to 4/s through the room's single alarm
    await new Promise((r) => setTimeout(r, 300));
    await runDurableObjectAlarm(roomStub(env as unknown as Env, code));
    await host.wait((m) => m.t === "host" && (m.view as PollHostView).voted === 3);
    // anonymity: the host view only has totals; no vote is tied to a phone anywhere on the wire
    const hostFrame = host.msgs.filter((m) => m.t === "host").at(-1) as { view: PollHostView };
    expect(Object.keys(hostFrame.view).sort()).toEqual(["code", "connected", "counts", "locked", "mode", "multi", "options", "phase", "players", "prompt", "role", "round", "voted"]);
    for (const w of wire.slice(mark)) if (w.who === "host") expect(w.raw).not.toMatch(/"(mine|votes|voters|by)"\s*:/);
    await abortAllDurableObjects();
    ps[0]!.close();
    const back = await joinPlayer(code, "An", ps[0]!.token!);
    expect((back.view as PollPlayerView).mine).toEqual([0]);
    expect((back.view as PollPlayerView).phase).toBe("open");
    back.send({ t: "vote", options: [2] }); // final: a second vote never counts
    const host2 = await Client.connect("host", code, "host", hostKey);
    await host2.waitPhase("open");
    host2.send({ t: "pollClose" });
    const closed = (await host2.waitPhase("closed")) as { view: PollHostView };
    expect(closed.view.counts).toEqual([2, 1, 0]);
  }, 30_000);

  it("wall: no author on the wire; the post budget survives a reconnect", async () => {
    const { code, hostKey } = await createRoom({ mode: "wall" });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    const a = await joinPlayer(code, "An");
    const mark = wire.length;
    host.send({ t: "wallOpen", prompt: "Nghĩ gì?", display: "cards", perPlayer: 2, approve: false });
    await a.waitPhase("open");
    a.send({ t: "post", text: "Xin chào" });
    await host.wait((m) => m.t === "host" && (m.view as WallHostView).posts?.length === 1);
    const post = ((host.msgs.filter((m) => m.t === "host").at(-1) as { view: WallHostView }).view.posts ?? [])[0]!;
    expect(Object.keys(post).sort()).toEqual(["approved", "hidden", "id", "text"]);
    for (const w of wire.slice(mark)) if (w.who === "host") expect(w.raw).not.toMatch(/"(author|playerId|by)"\s*:/);
    await abortAllDurableObjects();
    a.close();
    const back = await joinPlayer(code, "An", a.token!);
    expect((back.view as WallPlayerView).left).toBe(1);
  }, 30_000);

  it("picker: own hiding spot survives a reconnect and an evicted DO", async () => {
    const { code, hostKey } = await createRoom({ mode: "picker" });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    const ps = await Promise.all(Array.from({ length: 4 }, (_, i) => joinPlayer(code, `P${i + 1}`)));
    host.send({ t: "start" });
    await Promise.all(ps.map((p) => p.waitPhase("hiding")));
    ps[1]!.send({ t: "hide", spot: 3 });
    await ps[1]!.wait((m) => m.t === "view" && (m.view as PickerPlayerView).mine === 3);
    await abortAllDurableObjects();
    ps[1]!.close();
    const back = await joinPlayer(code, "P2", ps[1]!.token!);
    expect((back.view as PickerPlayerView).mine).toBe(3);
    expect((back.view as PickerPlayerView).phase).toBe("hiding");
  }, 30_000);

  it("split: a returning phone still knows only its own team", async () => {
    const { code, hostKey } = await createRoom({ mode: "split" });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    const ps = await Promise.all(Array.from({ length: 6 }, (_, i) => joinPlayer(code, `Em ${i + 1}`)));
    host.send({ t: "split", params: { who: "all", ids: [], n: 1, by: "count", value: 3, manual: [], seed: 9 } });
    await Promise.all(ps.map((p) => p.wait((m) => m.t === "view" && (m.view as SplitPlayerView).team !== null)));
    const team = (ps[2]!.view as SplitPlayerView).team;
    await abortAllDurableObjects();
    ps[2]!.close();
    const back = await joinPlayer(code, "Em 3", ps[2]!.token!);
    expect((back.view as SplitPlayerView).team).toBe(team);
    expect(JSON.stringify(back.view)).not.toContain("Em 4");
  }, 30_000);
});
