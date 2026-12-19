import type { PickerHostView, PickerPlayerView } from "@harre/core";
import { runDurableObjectAlarm } from "cloudflare:test";
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env.js";
import { roomStub } from "../src/room/RoomDO.js";
import { Client, createRoom, joinPlayer, wire } from "./client.js";

describe("picker room over sockets", () => {
  it("hide → seek → caught; spots never reach other phones", async () => {
    const { code, hostKey } = await createRoom({ mode: "picker" });
    const host = await Client.connect("host", code, "host", hostKey);
    await host.waitPhase("lobby");
    expect((host.view as PickerHostView).mode).toBe("picker");
    const players = await Promise.all(Array.from({ length: 8 }, (_, i) => joinPlayer(code, `Học sinh ${i + 1}`)));
    host.send({ t: "start" });
    await Promise.all(players.map((p) => p.waitPhase("hiding")));
    const mark = wire.length;
    players.forEach((p, i) => p.send({ t: "hide", spot: i === 7 ? null : i % 5 }));
    await Promise.all(players.map((p, i) => p.wait((m) => m.t === "view" && (m.view as PickerPlayerView).mine === (i === 7 ? "out" : i % 5))));
    await host.wait((m) => m.t === "host" && (m.view as PickerHostView).hidden === 7);
    // each phone heard only about itself; the host only counts
    for (const w of wire.slice(mark)) {
      const v = JSON.parse(w.raw).view as Record<string, unknown> | undefined;
      if (!v) continue;
      if (w.who === "host") expect(w.raw).not.toMatch(/"spot"|"mine"/);
      else expect((v.me as { name: string }).name).toBe(w.who);
    }
    const from = host.msgs.length;
    host.send({ t: "seek", history: { recent: [], last: [] } });
    const seeking = (await host.waitPhase("seeking", undefined, from)) as { view: PickerHostView };
    expect(seeking.view.caught).toBeNull();
    expect(seeking.view.path!.at(-1)!.kind).toBe("catch");
    // the room's single alarm ends the seek
    const stub = roomStub(env as Env, code);
    let done = false;
    for (let i = 0; i < 40 && !done; i++) {
      await new Promise((r) => setTimeout(r, 400));
      await runDurableObjectAlarm(stub);
      done = host.msgs.some((m) => m.t === "host" && m.view.phase === "caught");
    }
    const caught = (await host.waitPhase("caught")) as { view: PickerHostView };
    expect(caught.view.caught).toHaveLength(1);
    const name = caught.view.caught![0]!.name;
    const found = players.find((p) => p.who === name)!;
    expect(((await found.waitPhase("caught")) as { view: PickerPlayerView }).view.result).toBe("caught");
    const other = players.find((p) => p.who !== name && p.who !== "Học sinh 8")!;
    expect(((await other.waitPhase("caught")) as { view: PickerPlayerView }).view.result).toBe("safe");
    for (const c of [host, ...players]) c.close();
  }, 30_000);
});
