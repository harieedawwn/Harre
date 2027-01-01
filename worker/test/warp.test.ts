/** The worker as it is deployed (wrangler.jsonc, no E2E) never moves its clock for anybody. */
import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { Client, createRoom, joinPlayer, tick } from "./client.js";

it("warp is refused without E2E=1", async () => {
  expect((env as { E2E?: string }).E2E).toBeUndefined();
  const room = await createRoom({ quiz: { harre: 1, title: "T", questions: [{ type: "choice", prompt: "?", choices: ["a", "b"], answer: "a" }] }, settings: { introMs: 10_000 } });
  const host = await Client.connect("host", room.code, "host", room.hostKey);
  await joinPlayer(room.code, "An");
  host.send({ t: "start" });
  const before = await host.waitPhase("intro"), from = host.msgs.length;
  host.send({ t: "warp", ms: 60_000 });
  await tick(400);
  expect(host.msgs.slice(from).filter((m) => m.t === "host")).toEqual([]);
  // the socket is heard: the real command still works
  host.send({ t: "pause", on: true });
  const after = await host.wait((m) => m.t === "host" && (m.view as { pausedAt?: number | null }).pausedAt != null, from);
  expect((after as any).view.phaseAt).toBe((before as any).view.phaseAt); // eslint-disable-line @typescript-eslint/no-explicit-any
});
