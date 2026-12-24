import type { SplitPlayerView, TeamHostView, TeamPlayerView } from "@harre/core";
import { describe, expect, it } from "vitest";
import { Client, createRoom, joinPlayer, wire } from "./client.js";

describe("team + split rooms over sockets", () => {
  it("team battle: balanced teams, 3 questions, no answer leak", async () => {
    const { code, hostKey } = await createRoom({ mode: "team", settings: { count: 2 } });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    expect((host.view as TeamHostView).mode).toBe("team");
    const ps = await Promise.all(["An", "Bình", "Chi", "Dũng"].map((n) => joinPlayer(code, n)));
    await host.wait((m) => m.t === "host" && (m.view as TeamHostView).teams?.every((t) => t.members.length === 2));
    const mark = wire.length;
    host.send({ t: "start" });
    host.send({ t: "next" }); // q1 is info → q2 intro
    host.send({ t: "next" }); // open
    await Promise.all(ps.map((p) => p.waitPhase("open")));
    ps.forEach((p, i) => p.send({ t: "answer", qid: "q2", value: i < 2 ? "a" : "b", elapsed: 100 }));
    await host.waitPhase("reveal");
    for (const w of wire.slice(mark)) {
      const v = JSON.parse(w.raw);
      if (v.view && ["intro", "open", "closed"].includes(v.view.phase)) expect(w.raw).not.toMatch(/"correct"|"accept"/);
    }
    const hv = host.view as TeamHostView;
    expect(hv.teams.reduce((n, t) => n + t.score, 0)).toBeGreaterThan(0);
    expect((ps[0]!.view as TeamPlayerView).mode).toBe("team");
  });

  it("per-team device: a second phone for a taken team is refused", async () => {
    const { code, hostKey } = await createRoom({ mode: "team", settings: { count: 2, device: "team" } });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    const a = await joinPlayer(code, "A");
    const b = await joinPlayer(code, "B");
    a.send({ t: "pickTeam", team: 0 });
    await a.wait((m) => m.t === "view" && (m.view as TeamPlayerView).team === 0);
    b.send({ t: "pickTeam", team: 0 });
    await b.wait((m) => m.t === "error" && m.code === "teamTaken");
    expect((b.view as TeamPlayerView).team).toBeNull();
  });

  it("split: phones learn only their own team", async () => {
    const { code, hostKey } = await createRoom({ mode: "split" });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    const ps = await Promise.all(Array.from({ length: 6 }, (_, i) => joinPlayer(code, `Em ${i + 1}`)));
    const mark = wire.length;
    host.send({ t: "split", params: { who: "all", ids: [], n: 1, by: "count", value: 3, manual: ["Cô Lan"], seed: 5 } });
    await Promise.all(ps.map((p) => p.wait((m) => m.t === "view" && (m.view as SplitPlayerView).team !== null)));
    for (const w of wire.slice(mark)) if (w.who !== "host") expect(w.raw).not.toMatch(/Cô Lan|Em [0-9]"[^}]*Em/);
    expect(ps.every((p) => typeof (p.view as SplitPlayerView).team === "number")).toBe(true);
  });
});
