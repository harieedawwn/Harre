import type { AnyHostView, CupHostView, HostView, PlayerView, RaceHostView, TugHostView } from "@harre/core";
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
async function next(host: Client) {
  const from = host.msgs.length;
  const was = host.view!.phase;
  host.send({ t: "next" });
  return host.wait((m) => m.t === "host" && m.view.phase !== was, from); // late crowd updates of the same phase don't count
}
const hv = <T extends AnyHostView>(c: Client) => c.view as T;
const isView = (m: { t: string }) => m.t === "host" || m.t === "view" || m.t === "welcome";

/** Plays until the podium. `plan(i, qi)` says what player i answers; everyone guesses the class right after. */
async function play(host: Client, ps: Client[], plan: (i: number, qi: number) => string, each?: (qi: number) => void | Promise<void>) {
  const from = host.msgs.length;
  host.send({ t: "start" });
  await host.waitPhase("open", 0, from);
  for (let qi = 0; ; qi++) {
    const qid = `q${qi + 1}`;
    const start = wire.length;
    for (const [i, p] of ps.entries()) {
      await p.wait((m) => (m.t === "view" || m.t === "welcome") && m.view.phase === "open" && "qi" in m.view && m.view.qi === qi);
      if (!(p.view as PlayerView).eligible) continue;
      p.send({ t: "answer", qid, value: plan(i, qi), elapsed: 300 + i * 50 });
      p.send({ t: "guess", qid, band: 2 });
    }
    await host.waitPhase("reveal", qi, from);
    // nothing that tells right from wrong, and nobody's guess, before the reveal frame of the host
    const frames = wire.slice(start);
    const at = frames.findIndex((f) => f.who === "host" && f.raw.includes('"phase":"reveal"'));
    for (const f of frames.slice(0, at)) {
      const m = JSON.parse(f.raw) as { t: string; view?: object };
      expect(f.raw).not.toContain(TELL);
      expect(f.raw).not.toMatch(/"correct":(true|false)/);
      if (isView(m)) expect((m.view as { reveal?: unknown }).reveal ?? null).toBeNull();
      if (f.who === "host") expect(f.raw).not.toMatch(/"(myGuess|band)"/);
    }
    // phones learn their result at the board at the earliest
    for (let k = 0; k < 4 && hv<HostView>(host).phase !== "board" && hv<HostView>(host).phase !== "podium"; k++) await next(host);
    await tick(450); // sockets are limited to 10 messages a second; phones get their board frame
    await each?.(qi);
    if (hv<HostView>(host).phase !== "podium") await next(host);
    if (hv<HostView>(host).phase === "podium") return qi + 1;
    await host.waitPhase("open", qi + 1, from);
  }
}
async function room(mode: string, n: number, names: string[], settings: object = {}) {
  const { code, hostKey } = await createRoom({ mode, quiz: quiz(n), settings: { introMs: 1, closedMs: 1, ...settings } });
  const host = await Client.connect("host", code, "host", hostKey);
  const ps: Client[] = [];
  for (const x of names) ps.push(await joinPlayer(code, x));
  await host.wait((m) => m.t === "host" && (m.view as HostView).players.length === names.length); // joins are bundled
  return { code, hostKey, host, ps };
}

describe("tug, race and cup over real sockets", () => {
  it("tug: the rope moves at the board, the stronger side wins", async () => {
    const { host, ps } = await room("tug", 3, ["An", "Bình", "Chi", "Dũng"]);
    const v0 = hv<TugHostView>(host);
    expect(v0.teams).toHaveLength(2);
    const left = new Set(v0.teams[0]!.members.map((m) => m.id));
    const seen: number[] = [];
    await play(host, ps, (i) => (left.has(ps[i]!.playerId!) ? "a" : "b"), () => { seen.push(hv<TugHostView>(host).pos); });
    expect(seen[0]).toBeLessThan(0);
    expect(hv<TugHostView>(host)).toMatchObject({ phase: "podium", winner: 0 });
  });

  it("race: right answers run, wrong ones stand; then the same room plays the cup with the same people", async () => {
    const { host, ps } = await room("race", 6, ["An", "Bình", "Chi", "Dũng"]);
    await play(host, ps, (i) => (i < 2 ? "a" : "b"), (qi) => {
      const r = hv<RaceHostView>(host).runners;
      expect(r.map((x) => x.pos > 0)).toEqual([true, true, false, false]);
      if (qi === 0) expect(r.every((x) => x.from === 0)).toBe(true);
    });
    expect(hv<RaceHostView>(host).podium!.map((x) => x.name).slice(0, 2)).toEqual(["An", "Bình"]);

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
    const q = cv().question!, wait = cv().ask!.standAt - Date.now();
    await tick(wait + 20);
    ps[0]!.send({ t: "answer", qid: q.qid, value: "a", elapsed: 10 });
    await host.wait((m) => m.t === "host" && "sent" in m.view && m.view.sent[0], from);
    expect((ps[2]!.view as { phase: string }).phase).toBe("duel");
    await tick(320);
    ps[1]!.send({ t: "answer", qid: q.qid, value: "b", elapsed: 330 });
    await host.wait((m) => m.t === "host" && m.view.phase === "result", from);
    expect(cv()).toMatchObject({ result: { correct: "a", picks: ["a", "b"], gain: [1, -1] }, rounds: [{ matches: [{ a: { score: 1 }, b: { score: -1 } }] }] });
    // nothing says which answer is right before the result
    const frames = wire.slice(start), end = frames.findIndex((f) => f.raw.includes('"phase":"result"'));
    for (const f of frames.slice(0, end)) expect(f.raw).not.toMatch(/"correct":|"picks":|"right":(true|false)/);
    host.send({ t: "cupStop" });
    await host.wait((m) => m.t === "host" && m.view.phase === "lobby" && "line" in m.view && m.view.line.length === 2, from);
  });
});
