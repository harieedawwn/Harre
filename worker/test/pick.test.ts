/** A selection from the question library becomes one ordinary quiz (docs/spec/library.md). */
import { env, runDurableObjectAlarm, runInDurableObject, SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { openPack } from "@harre/core";
import { Client } from "./client.js";

const base = "http://harre.test";
const api = (path: string, method = "GET", body?: unknown, key?: string) =>
  SELF.fetch(`${base}${path}`, { method, ...(body === undefined ? {} : { body: body instanceof Uint8Array ? body : JSON.stringify(body) }), headers: { ...(key ? { "X-Edit-Key": key } : {}), "content-type": body instanceof Uint8Array ? "image/webp" : "application/json" } });
const q = (prompt: string, image?: string, more: object = {}) => ({ type: "choice", prompt, ...(image ? { image } : {}), choices: ["1", "2"], answer: "B", ...more });
const pic = (seed: number, len = 400) => new Uint8Array(len).map((_, i) => (i * seed + seed) % 251);
interface Made { id: string; editKey: string; n: number; missing: { i: number; why: string }[] }

async function source(questions: object[], pics: Record<string, Uint8Array> = {}) {
  const { id, editKey } = await (await api("/api/quiz", "POST", { harre: 1, title: "Nguồn", questions })).json<{ id: string; editKey: string }>();
  for (const [p, b] of Object.entries(pics)) expect((await api(`/api/quiz/${id}/img?path=${p}`, "PUT", b, editKey)).status).toBe(200);
  return { id, editKey };
}
const pick = (questions: object[], from: (string | null)[], more: object = {}) => api("/api/pick", "POST", { title: "Tự chọn", questions, from, ...more });
async function packOf(id: string) {
  const { hash } = await (await api(`/api/quiz/${id}/media`)).json<{ hash: string }>();
  return openPack(new Uint8Array(await (await api(`/m/${id}/${hash}`)).arrayBuffer()));
}
const stub = (id: string) => (env as unknown as { QUIZ: DurableObjectNamespace }).QUIZ.get((env as unknown as { QUIZ: DurableObjectNamespace }).QUIZ.idFromName(`quiz:${id}`));

describe("selection", () => {
  it("takes questions and pictures from 3 quizzes in one request, in order; one name for two pictures is kept apart", async () => {
    const qa = q("a", "images/x.webp", { timeSec: 45, points: "double", id: "qa" }), qb = q("b", "images/x.webp"), qc = q("c", undefined, { choices: [{ text: "1", image: "images/c.webp" }, { text: "2" }], explain: { text: "vì", image: "images/e.webp" } });
    const a = await source([qa, q("a2")], { "images/x.webp": pic(3) });
    const b = await source([qb], { "images/x.webp": pic(5) });
    const c = await source([qc], { "images/c.webp": pic(7), "images/e.webp": pic(9) });
    const res = await pick([qc, qa, q("a2"), qb], [c.id, a.id, a.id, b.id], { theme: { color: "wine" } });
    expect(res.status).toBe(201);
    const made = await res.json<Made>();
    expect(made).toMatchObject({ n: 4, missing: [] });
    const quiz = await (await api(`/api/quiz/${made.id}`)).json<any>();
    expect(quiz.questions.map((x: any) => [x.qid, x.prompt])).toEqual([["q1", "c"], ["q2", "a"], ["q3", "a2"], ["q4", "b"]]);
    expect(quiz.questions[1]).toMatchObject({ id: "qa", timeMs: 45000, points: "double" });
    expect(quiz.theme).toEqual({ color: "wine" });
    const pack = await packOf(made.id);
    expect(pack.bytes(quiz.questions[0].choices[0].image)).toEqual(pic(7));
    expect(pack.bytes(quiz.questions[0].explain.image)).toEqual(pic(9));
    expect(pack.bytes(quiz.questions[1].image)).toEqual(pic(3));
    expect(pack.bytes(quiz.questions[3].image)).toEqual(pic(5));
    const room = await (await api("/api/rooms", "POST", { quizId: made.id })).json<{ code: string; hostKey: string }>();
    const v = await (await Client.connect("host", room.code, "host", room.hostKey)).waitPhase("lobby");
    expect(v.t === "host" && v.view).toMatchObject({ title: "Tự chọn", total: 4 });
  });

  it("a missing quiz or picture is reported by question and the rest still plays; nothing left is an error", async () => {
    const a = await source([q("a", "images/a.webp"), q("lost", "images/never.webp")], { "images/a.webp": pic(2) });
    const list = [q("a", "images/a.webp"), q("lost", "images/never.webp"), q("gone", "images/a.webp"), q("text only"), q("nowhere", "images/a.webp")];
    const made = await (await pick(list, [a.id, a.id, "zzzzzzzz", "zzzzzzzz", null])).json<Made>();
    expect(made).toMatchObject({ n: 2, missing: [{ i: 1, why: "image" }, { i: 2, why: "source" }, { i: 4, why: "source" }] });
    expect((await (await api(`/api/quiz/${made.id}`)).json<any>()).questions.map((x: any) => x.prompt)).toEqual(["a", "text only"]);
    const none = await pick([list[2]!], ["zzzzzzzz"]);
    expect(none.status).toBe(404);
    expect(await none.json()).toMatchObject({ error: "nothing_left", missing: [{ i: 0, why: "source" }] });
  });

  it("is checked like an upload", async () => {
    const bad = await pick([q("a"), { type: "choice", prompt: "p", choices: ["1"] }], [null, null]);
    expect(bad.status).toBe(400);
    expect((await bad.json<any>()).issues[0].path).toBe("questions[1].choices");
    expect((await pick([q("a")], [])).status).toBe(400);
    expect((await pick(Array.from({ length: 101 }, () => q("a")), Array(101).fill(null))).status).toBe(400);
  });

  it("100 questions with 100 pictures", async () => {
    const all = Array.from({ length: 100 }, (_, i) => q(`c${i}`, `images/p${i}.webp`));
    const a = await source(all.slice(0, 50), Object.fromEntries(all.slice(0, 50).map((x, i) => [(x as { image: string }).image, pic(i + 1, 200_000)])));
    const b = await source(all.slice(50), Object.fromEntries(all.slice(50).map((x, i) => [(x as { image: string }).image, pic(i + 60, 200_000)])));
    const made = await (await pick(all, all.map((_, i) => (i < 50 ? a.id : b.id)))).json<Made>();
    expect(made).toMatchObject({ n: 100, missing: [] });
    const pack = await packOf(made.id);
    expect(pack.index.items).toHaveLength(100);
    expect(pack.bytes("images/p77.webp")).toEqual(pic(87, 200_000));
  });

  it("deletes itself after 7 days, not before", async () => {
    const a = await source([q("a", "images/a.webp")], { "images/a.webp": pic(2) });
    const made = await (await pick([q("a", "images/a.webp")], [a.id])).json<Made>();
    const s = stub(made.id);
    const at = await runInDurableObject(s, (_, st) => st.storage.getAlarm());
    expect(Math.abs(at! - Date.now() - 7 * 864e5)).toBeLessThan(60_000);
    await runDurableObjectAlarm(s); // too early: it waits on
    expect((await api(`/api/quiz/${made.id}`)).status).toBe(200);
    await runInDurableObject(s, async (_, st) => { const v = await st.storage.get<any>("q"); await st.storage.put("q", { ...v, until: Date.now() - 1 }); });
    await runDurableObjectAlarm(s);
    expect((await api(`/api/quiz/${made.id}`)).status).toBe(404);
    expect((await api(`/api/quiz/${made.id}/media`)).status).toBe(200);
    expect((await api(`/api/quiz/${a.id}`)).status).toBe(200);
  });

  it("stays when it is saved, afterwards or right away", async () => {
    const made = await (await pick([q("a")], [null])).json<Made>();
    expect((await api(`/api/quiz/${made.id}/keep`, "PUT", { title: "Ôn tập" }, "wrong")).status).toBe(403);
    expect((await api(`/api/quiz/${made.id}/keep`, "PUT", { title: "" }, made.editKey)).status).toBe(400);
    const kept = await api(`/api/quiz/${made.id}/keep`, "PUT", { title: "Ôn tập", theme: { color: "plum", ground: "hill" } }, made.editKey);
    expect(await kept.json()).toMatchObject({ title: "Ôn tập", theme: { color: "plum", ground: "hill" }, questions: [{ prompt: "a" }] });
    const now = await (await pick([q("b")], [null], { keep: true })).json<Made>();
    for (const id of [made.id, now.id]) {
      expect(await runInDurableObject(stub(id), (_, st) => st.storage.getAlarm())).toBeNull();
      expect((await api(`/api/quiz/${id}`)).status).toBe(200);
    }
  });

  it("a picture taken out of its quiz can still be used from the library", async () => {
    const a = await source([q("a", "images/a.webp"), q("b")], { "images/a.webp": pic(2) });
    await api(`/api/quiz/${a.id}`, "PUT", { harre: 1, title: "Nguồn", questions: [q("b")] }, a.editKey);
    expect(await (await api(`/api/quiz/${a.id}/media`)).json()).toEqual({ hash: null }); // the quiz itself shows it no more
    expect(await (await pick([q("a", "images/a.webp")], [a.id])).json()).toMatchObject({ n: 1, missing: [] });
  });

  it("cost of 30 questions with 30 pictures (architecture.md)", async () => {
    const all = Array.from({ length: 30 }, (_, i) => q(`c${i}`, `images/p${i}.webp`));
    const a = await source(all, Object.fromEntries(all.map((x, i) => [(x as { image: string }).image, pic(i + 1)])));
    const made = await (await pick(all, all.map(() => a.id))).json<Made>();
    const perRow = await runInDurableObject(stub(made.id), (_, st) => {
      const w = (sql: string, ...v: unknown[]) => { const c = st.storage.sql.exec(sql, ...v); c.toArray(); return c.rowsWritten; };
      const n = w("INSERT INTO images (path, hash, type, bytes) VALUES (?, ?, ?, ?)", "images/zz", "h", "image/webp", new Uint8Array(4).buffer);
      return n;
    });
    expect(30 * perRow + 2).toBe(62); // the pictures, the quiz, its alarm
  });
});
