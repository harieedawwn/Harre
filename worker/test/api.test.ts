import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { Client, joinPlayer } from "./client.js";

const base = "http://harre.test";
const quiz = { harre: 1, title: "Đề thử", questions: [{ type: "choice", prompt: "1+1?", choices: ["1", "2"], answer: "B" }] };

describe("HTTP API", () => {
  it("quiz create / get / update with editKey, then a room from it", async () => {
    let res = await SELF.fetch(`${base}/api/quiz`, { method: "POST", body: JSON.stringify(quiz) });
    expect(res.status).toBe(201);
    const { id, editKey } = await res.json<{ id: string; editKey: string }>();
    expect(id).toMatch(/^[0-9A-Za-z]{8}$/);
    res = await SELF.fetch(`${base}/api/quiz/${id}`);
    expect((await res.json<{ title: string }>()).title).toBe("Đề thử");
    const put = (key: string) =>
      SELF.fetch(`${base}/api/quiz/${id}`, { method: "PUT", headers: { "X-Edit-Key": key }, body: JSON.stringify({ ...quiz, title: "Mới" }) });
    expect((await put("wrong")).status).toBe(403);
    expect((await put(editKey)).status).toBe(200);
    res = await SELF.fetch(`${base}/api/rooms`, { method: "POST", body: JSON.stringify({ quizId: id }) });
    const room = await res.json<{ code: string; hostKey: string; warn: boolean }>();
    expect(room.code).toMatch(/^\d{6}$/);
    const host = await Client.connect("host", room.code, "host", room.hostKey);
    const v = await host.waitPhase("lobby");
    expect(v.t === "host" && v.view.title).toBe("Mới");
    const p = await joinPlayer(room.code, "An");
    expect(p.msgs[0]!.t).toBe("welcome");
  });

  it("invalid quiz returns path + code issues", async () => {
    const res = await SELF.fetch(`${base}/api/quiz`, {
      method: "POST",
      body: JSON.stringify({ harre: 1, title: "x", questions: [{ type: "choice", prompt: "p", choices: ["a"] }] }),
    });
    expect(res.status).toBe(400);
    const body = await res.json<{ error: string; issues: { path: string; code: string }[] }>();
    expect(body.issues).toContainEqual(expect.objectContaining({ path: "questions[0].choices", code: "choices_count" }));
  });

  it("usage counter, 404s, unknown room", async () => {
    const u = await (await SELF.fetch(`${base}/api/usage`)).json<{ rooms: number; warn: boolean }>();
    expect(u.warn).toBe(false);
    expect((await SELF.fetch(`${base}/api/quiz/nope`)).status).toBe(404);
    expect((await SELF.fetch(`${base}/m/abc/def`)).status).toBe(404);
    expect((await SELF.fetch(`${base}/ws/999999`)).status).toBe(426);
    await expect(Client.connect("x", "000001", "play")).rejects.toThrow(/404/);
  });
});
