import type { AnyHostView, CupHostView, HostView, RaceHostView, RacePlayerView } from "@harre/core";
import { describe, expect, it } from "vitest";
import { Client, createRoom, joinPlayer, tick, wire } from "./client.js";

const TELL = "vì đáp án là chữ này"; // only in explanations
const quiz = (n: number) => ({
  harre: 1,
  title: "Ba chế độ",
  questions: Array.from({ length: n }, (_, i) => ({
    type: "choice",
    prompt: `Câu ${i + 1}`,
    choices: [{ text: "Đúng", correct: true }, { text: "Sai" }, { text: "Sai nữa" }],
    timeSec: 20,
    explain: TELL,
  })),
});
const hv = <T extends AnyHostView>(c: Client) => c.view as T;
const isView = (m: { t: string }) => m.t === "host" || m.t === "view" || m.t === "welcome";

async function room(mode: string, n: number, names: string[], settings: object = {}) {
  const { code, hostKey } = await createRoom({ mode, quiz: quiz(n), settings: { introMs: 1, closedMs: 1, ...settings } });
  const host = await Client.connect("host", code, "host", hostKey);
  const ps: Client[] = [];
  for (const x of names) ps.push(await joinPlayer(code, x));
  await host.wait((m) => m.t === "host" && (m.view as HostView).players.length === names.length); // joins are bundled
  return { code, hostKey, host, ps };
}

describe("race and cup over real sockets", () => {
  it("race: an answer reaches everybody as a stride, a cheer the projector; then the same room plays the cup with the same people", async () => {
    const { host, ps } = await room("race", 6, ["An", "Bình", "Chi", "Dũng"], { length: "short" });
    const start = wire.length, rv = () => hv<RaceHostView>(host), my = (c: Client) => c.view as RacePlayerView;
    host.send({ t: "raceLine", ids: [ps[0]!.playerId!, ps[1]!.playerId!] });
    await ps[1]!.wait((m) => m.t === "view" && "drawn" in m.view && m.view.drawn);
    host.send({ t: "start" });
    await host.waitPhase("open");
    for (const p of ps) await p.wait((m) => m.t === "view" && m.view.phase === "open");
    await tick(400);
    const ask = my(ps[0]!).run!.ask!;
    expect(my(ps[2]!).run).toBeUndefined();
    ps[0]!.send({ t: "answer", qid: "0", value: ask.choices.find((c) => c.text === "Đúng")!.id, elapsed: 380 });
    await ps[0]!.wait((m) => m.t === "judged" && m.ok);
    for (const c of [host, ps[1]!, ps[3]!]) await c.wait((m) => m.t === "stride" && m.id === ps[0]!.playerId && m.k.p > 0.5);
    ps[3]!.send({ t: "emote", id: "clap" });
    await host.wait((m) => m.t === "emote" && m.id === ps[3]!.playerId);
    for (const f of wire.slice(start)) expect(f.raw).not.toContain(TELL);
    host.send({ t: "endQuestion" });
    await host.waitPhase("podium");
    expect(rv().podium!.map((x) => x.name)).toEqual(["An", "Bình"]);

    const from = host.msgs.length;
    host.send({ t: "switch", mode: "cup", settings: { answer: 3 } });
    await host.waitPhase("lobby", undefined, from);
    expect(hv<CupHostView>(host)).toMatchObject({ mode: "cup", cfg: { answer: 3, clock: 60 }, line: [] });
    expect(hv<CupHostView>(host).players.map((p) => p.name)).toEqual(["An", "Bình", "Chi", "Dũng"]);
    for (const p of ps) await p.wait((m) => m.t === "view" && "mode" in m.view && m.view.mode === "cup");
  });

  it("cup: two fighters and a supporter over sockets; an answer survives a new socket, a cheer reaches the projector only", async () => {
    const { host, ps } = await room("cup", 6, ["An", "Bình", "Chi"], { answer: 3, clock: 15, pace: "fast" });
    const id = (i: number) => ps[i]!.playerId!, cv = () => hv<CupHostView>(host), start = wire.length;
    host.send({ t: "cupLine", ids: [id(0), id(1)] });
    await ps[0]!.wait((m) => m.t === "view" && "drawn" in m.view && m.view.drawn);
    const from = host.msgs.length;
    host.send({ t: "start" });
    await host.wait((m) => m.t === "host" && m.view.phase === "bracket", from);
    ps[2]!.send({ t: "back", side: 0 });
    await ps[2]!.wait((m) => m.t === "view" && "backing" in m.view && m.view.backing === 0);
    host.send({ t: "next" });
    await host.wait((m) => m.t === "host" && m.view.phase === "enter", from);
    ps[2]!.send({ t: "emote", id: "clap" });
    await host.wait((m) => m.t === "emote" && m.id === id(2), from);
    host.send({ t: "next" });
    await host.wait((m) => m.t === "host" && m.view.phase === "open", from);
    const q = cv().question!, key = (text: string) => q.choices.find((c) => c.text === text)!.id, wait = cv().ask!.standAt - Date.now();
    await tick(wait + 20);
    // who watches answers too, and nobody hears of it
    ps[2]!.send({ t: "answer", qid: q.qid, value: key("Đúng"), elapsed: 5 });
    await ps[2]!.wait((m) => m.t === "locked");
    ps[0]!.send({ t: "answer", qid: q.qid, value: key("Đúng"), elapsed: 10 });
    await host.wait((m) => m.t === "host" && "sent" in m.view && m.view.sent[0], from);
    expect((ps[2]!.view as { phase: string }).phase).toBe("duel");
    await tick(320);
    ps[1]!.send({ t: "answer", qid: q.qid, value: key("Sai"), elapsed: 330 });
    await host.wait((m) => m.t === "host" && m.view.phase === "result", from);
    expect(cv()).toMatchObject({ result: { correct: key("Đúng"), picks: [key("Đúng"), key("Sai")], gain: [3, -1], crowd: { n: 1, right: 1 } }, rounds: [{ matches: [{ a: { score: 3 }, b: { score: -1 } }] }] });
    // nothing says which answer is right before the result
    const frames = wire.slice(start), end = frames.findIndex((f) => f.raw.includes('"phase":"result"'));
    for (const f of frames.slice(0, end)) expect(f.raw).not.toMatch(/"correct":|"picks":|"right":(true|false)|"crowd":/);
    host.send({ t: "cupStop" });
    await host.wait((m) => m.t === "host" && m.view.phase === "lobby" && "line" in m.view && m.view.line.length === 2, from);
  });
});
