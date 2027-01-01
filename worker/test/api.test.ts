import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { openPack, resolveTheme } from "@harre/core";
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
    expect(v.t === "host" && "title" in v.view && v.view.title).toBe("Mới");
    const p = await joinPlayer(room.code, "An");
    expect(p.msgs[0]!.t).toBe("welcome");
  });

  it("the theme survives saving and sharing; without one the room takes the colour of the quiz id", async () => {
    for (const theme of [{ color: "wine", ground: "track" }, undefined]) {
      const made = await SELF.fetch(`${base}/api/quiz`, { method: "POST", body: JSON.stringify({ ...quiz, theme }) });
      const { id } = await made.json<{ id: string }>();
      const shared = await (await SELF.fetch(`${base}/api/quiz/${id}`)).json<{ theme?: object }>();
      expect(shared.theme).toEqual(theme);
      const room = await (await SELF.fetch(`${base}/api/rooms`, { method: "POST", body: JSON.stringify({ quizId: id }) })).json<{ code: string; hostKey: string }>();
      const v = await (await Client.connect("host", room.code, "host", room.hostKey)).waitPhase("lobby");
      const want = theme ?? resolveTheme(undefined, id);
      expect(v.t === "host" && v.view).toMatchObject({ theme: want });
      expect((await joinPlayer(room.code, "An")).msgs[0]).toMatchObject({ t: "welcome", view: { theme: want } });
    }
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

describe("media", () => {
  const withImg = { harre: 1, title: "A", questions: [{ type: "info", prompt: "p", image: "images/a.webp" }, { type: "info", prompt: "q", image: "images/b.png" }] };
  it("uploads images, builds one pack that slices back byte-identical, rejects bad writes", async () => {
    let res = await SELF.fetch(`${base}/api/quiz`, { method: "POST", body: JSON.stringify(withImg) });
    const { id, editKey } = await res.json<{ id: string; editKey: string }>();
    const put = (p: string, key: string, body: Uint8Array, type = "image/webp") =>
      SELF.fetch(`${base}/api/quiz/${id}/img?path=${p}`, { method: "PUT", headers: { "X-Edit-Key": key, "content-type": type }, body });
    const a = new Uint8Array(3000).map((_, i) => i % 200);
    const b = new Uint8Array(500).map((_, i) => (i * 3) % 256);
    expect((await (await SELF.fetch(`${base}/api/quiz/${id}/media`)).json<{ hash: string | null }>()).hash).toBeNull();
    expect((await put("images/a.webp", "bad", a)).status).toBe(403);
    expect((await put("images/a.webp", editKey, a, "text/html")).status).toBe(415);
    expect((await put("../x", editKey, a)).status).toBe(400);
    expect((await put("images/a.webp", editKey, new Uint8Array(1024 * 1024 + 1))).status).toBe(413);
    expect((await put("images/a.webp", editKey, a)).status).toBe(200);
    expect((await put("images/b.png", editKey, b, "image/png")).status).toBe(200);
    const { hash } = await (await SELF.fetch(`${base}/api/quiz/${id}/media`)).json<{ hash: string }>();
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
    res = await SELF.fetch(`${base}/m/${id}/${hash}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
    const pack = openPack(new Uint8Array(await res.arrayBuffer()));
    expect(pack.bytes("images/a.webp")).toEqual(a);
    expect(pack.bytes("images/b.png")).toEqual(b);
    expect((await SELF.fetch(`${base}/m/${id}/0000000000000000`)).status).toBe(404);
    // single image for a phone (pinpoint): same bytes, right type, wrong hash / unknown / traversal → 404
    res = await SELF.fetch(`${base}/m/${id}/${hash}/b.png`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(b);
    expect((await SELF.fetch(`${base}/m/${id}/0000000000000000/b.png`)).status).toBe(404);
    expect((await SELF.fetch(`${base}/m/${id}/${hash}/nope.png`)).status).toBe(404);
    expect((await SELF.fetch(`${base}/m/${id}/${hash}/..%2Fx`)).status).toBe(404);
    // removing b from the quiz drops its row and changes the hash
    const only = { ...withImg, questions: [withImg.questions[0]] };
    await SELF.fetch(`${base}/api/quiz/${id}`, { method: "PUT", headers: { "X-Edit-Key": editKey }, body: JSON.stringify(only) });
    const h2 = (await (await SELF.fetch(`${base}/api/quiz/${id}/media`)).json<{ hash: string }>()).hash;
    expect(h2).not.toBe(hash);
    expect((await SELF.fetch(`${base}/m/${id}/${hash}`)).status).toBe(200); // old pack stays cached/immutable for running games
  });
  it("songs: own type and size, one request each, not in the pack", async () => {
    const q = (audio: string) => ({ type: "song", audio, timeSec: 10, choices: [{ text: "A", correct: true }, { text: "B" }] });
    const res = await SELF.fetch(`${base}/api/quiz`, { method: "POST", body: JSON.stringify({ harre: 1, title: "S", questions: [q("audio/a.mp3")] }) });
    const { id, editKey } = await res.json<{ id: string; editKey: string }>();
    const put = async (p: string, body: Uint8Array, type = "audio/mpeg") =>
      (await SELF.fetch(`${base}/api/quiz/${id}/img?path=${p}`, { method: "PUT", headers: { "X-Edit-Key": editKey, "content-type": type }, body })).status;
    const a = new Uint8Array(4000).map((_, i) => i % 251);
    expect(await put("audio/a.mp3", a, "image/webp")).toBe(415);
    expect(await put("images/a.webp", a)).toBe(415);
    expect(await put("audio/a.mp3", new Uint8Array(600 * 1024 + 1))).toBe(413);
    expect(await put("audio/a.mp3", a)).toBe(200);
    const { hash } = await (await SELF.fetch(`${base}/api/quiz/${id}/media`)).json<{ hash: string }>();
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
    const got = await SELF.fetch(`${base}/m/${id}/${hash}/audio/a.mp3`);
    expect([got.status, got.headers.get("content-type")]).toEqual([200, "audio/mpeg"]);
    expect(got.headers.get("cache-control")).toContain("immutable");
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(a);
    expect((await SELF.fetch(`${base}/m/${id}/${hash}/audio/b.mp3`)).status).toBe(404);
  });
});
