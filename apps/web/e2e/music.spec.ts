/** Music on the projector: the closing hit on the deadline, the level of the mix, and the host's own songs. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test, expect, type Browser, type Page } from "@playwright/test";
import { HOST, context, open } from "./states";
import vi from "../src/text/vi.json" with { type: "json" };

const ts = createRequire(import.meta.url)("typescript") as typeof import("typescript");
type View = Record<string, any>;

/** writes down every start and stop on the audio clock, with the wall clock beside it */
const RECORD = () => {
  const w = window as unknown as { __rec: object[]; __ctx?: AudioContext; __media: HTMLMediaElement[]; __targets: number[] };
  w.__rec = [];
  w.__media = [];
  const A = window.AudioContext;
  window.AudioContext = class extends A { constructor(o?: AudioContextOptions) { super(o); w.__ctx = this; } };
  const P = AudioBufferSourceNode.prototype, start = P.start, stop = P.stop;
  P.start = function (this: AudioBufferSourceNode & { r?: object }, when = 0, offset = 0) {
    if (this.buffer && this.buffer.duration > 11) w.__rec.push((this.r = { when, offset, dur: this.buffer.duration, until: when + this.buffer.duration - offset }));
    return start.call(this, when, offset);
  };
  P.stop = function (this: AudioBufferSourceNode & { r?: { until: number } }, when = 0) {
    if (this.r) this.r.until = Math.min(this.r.until, Math.max(when, this.context.currentTime));
    return stop.call(this, when);
  };
  w.__targets = [];
  const T = AudioParam.prototype.setTargetAtTime;
  AudioParam.prototype.setTargetAtTime = function (x, at, k) { w.__targets.push(x); return T.call(this, x, at, k); };
  const M = A.prototype.createMediaElementSource;
  A.prototype.createMediaElementSource = function (el) { w.__media.push(el); return M.call(this, el); };
};
interface Rec { when: number; offset: number; dur: number; until: number }
interface Heard { recs: Rec[]; /** wall clock (ms) of context time 0, as heard */ zero: number; now: number; state: string }
const heard = (p: Page) => p.evaluate(async () => {
  const w = window as unknown as { __rec: Rec[]; __ctx: AudioContext };
  // the context clock moves in steps: the latest step seen is the truest
  let zero = Infinity;
  for (let i = 0; i < 25; i++) { zero = Math.min(zero, Date.now() - w.__ctx.currentTime * 1000); await new Promise((r) => setTimeout(r, 4)); }
  return { recs: w.__rec, zero: zero + (w.__ctx.outputLatency || 0) * 1000, now: w.__ctx.currentTime, state: w.__ctx.state };
}) as Promise<Heard>;
/** second of the closing hit by length of the decoded file (they all differ enough) */
const HITS: [dur: number, hit: number][] = [[12.25, 8.5], [19.2, 15.43], [29.07, 25.33], [13.45, 9.7], [12.85, 9.1], [23.25, 19.5], [13.19, 9.43], [19.15, 15.4], [23.64, 19.9], [14.03, 10.27], [24.42, 20.67], [27.98, 24.23], [32.71, 29.47]];
const hitOf = (dur: number) => HITS.reduce((a, b) => (Math.abs(b[0] - dur) < Math.abs(a[0] - dur) ? b : a))[1];
/** wall clock of the hits that were (or will be) heard */
const hits = (h: Heard) => h.recs.map((r) => ({ r, hit: r.when + hitOf(r.dur) - r.offset })).filter((x) => x.r.until > x.hit + 0.2).map((x) => h.zero + x.hit * 1000);

const lobby = (x: object = {}): View => ({ ...(HOST.lobbyWatch!() as View), watchers: [], qi: -1, ...x });
const quiz = (phase: string, secs: number, x: object = {}): View => { const v = HOST.revealGuess!() as View; return { ...v, phase, reveal: null, question: { ...v.question, timeMs: secs * 1000 }, ...x }; };
async function room(browser: Browser, view: () => View, motion = "off") {
  const ctx = await context(browser, { width: 1280, height: 720, motion }, true);
  await ctx.addInitScript(RECORD);
  return { ctx, ...(await open(ctx, "host", view)) };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("the closing hit lands on the deadline: 10 to 30 s, reload, pause, early close, too short", async ({ browser }) => {
  test.setTimeout(110_000);
  // pages open one by one: all at once they take 250 ms for a round trip, and learn the room's clock wrongly by tens of ms
  let ready: Promise<unknown> = Promise.resolve();
  const one = async (secs: number, act?: "reload" | "early" | "pause" | "short") => {
    let v: View = lobby();
    const opened = ready.then(async () => { const r = await room(browser, () => v); await wait(500); return r; });
    ready = opened;
    const { ctx, page, push } = await opened;
    const next = (x: View) => push((v = x));
    const name = `${secs} s ${act ?? ""}`;
    await ready;
    next(quiz("intro", secs));
    await wait(2500);
    let closesAt = Date.now() + 200 + secs * 1000;
    next(quiz("open", secs, { openAt: closesAt - secs * 1000, closesAt }));
    if (act === "early") {
      await wait(4000);
      expect((await heard(page)).recs.length, name).toBeGreaterThan(0);
      next(quiz("closed", secs, { closesAt }));
      await wait(500);
      const h = await heard(page);
      expect(hits(h), name).toEqual([]);
      for (const r of h.recs) expect(r.until, `${name}: gone`).toBeLessThan(h.now);
      return ctx.close();
    }
    if (act === "short") {
      await wait(2000);
      expect((await heard(page)).recs, name).toEqual([]);
      return ctx.close();
    }
    if (act === "pause") { // the projector was away: the server moved the clock
      await wait(4000);
      closesAt += 3000;
      next(quiz("open", secs, { openAt: closesAt - secs * 1000, closesAt }));
    }
    if (act === "reload") {
      await wait((secs * 1000) / 2);
      await page.reload();
      await page.locator("[data-ctl], footer").first().waitFor();
      await page.mouse.click(640, 20); // browsers want a gesture after a reload
    }
    await wait(closesAt - Date.now() - 1500);
    const h = await heard(page), all = hits(h);
    expect(all.length, name).toBe(1);
    expect(Math.abs(all[0]! - closesAt), `${name}: ${all[0]! - closesAt} ms`).toBeLessThan(40);
    const log = await page.evaluate(() => (window as unknown as { __sfx: { id: string }[] }).__sfx.map((x) => x.id));
    expect(log, `${name}: the music counts down`).not.toContain("q.last");
    await wait(1700);
    next(quiz("closed", secs, { closesAt }));
    await wait(400);
    expect(await page.evaluate(() => (window as unknown as { __sfx: { id: string }[] }).__sfx.map((x) => x.id)), `${name}: the gong says it`).not.toContain("q.timeup");
    next(quiz("reveal", secs, { closesAt, reveal: (HOST.revealGuess!() as View).reveal }));
    await wait(1300);
    const after = await heard(page);
    for (const r of after.recs) expect(r.until, `${name}: gone at the reveal`).toBeLessThan(after.now);
    await ctx.close();
    return Math.round(all[0]! - closesAt);
  };
  const off = await Promise.all([one(10), one(15), one(25), one(30), one(20, "reload"), one(20, "pause"), one(20, "early"), one(45, "short")]);
  console.log("closing hit, ms from zero:", off.slice(0, 6).join(" "));
});

test("the mix: tracks alike, 9 dB under the reveal, never near the top together with the cues", async ({ page }) => {
  test.setTimeout(120_000);
  await page.route("**/__m/**", (r) => {
    const f = new URL(`../src/sound/music/${new URL(r.request().url()).pathname.split("/").pop()}.ts`, import.meta.url);
    return r.fulfill({ contentType: "text/javascript", body: ts.transpileModule(readFileSync(f, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText });
  });
  await page.goto("/sfx.html");
  const out = await page.evaluate(async () => {
    const at = (n: string) => import(/* @vite-ignore */ `/__m/${n}`);
    const { TRACKS } = await at("plan"), { perform, volume } = await at("score"), { measure } = await at("loudness");
    const RATE = 48000;
    const get = async (u: string) => new OfflineAudioContext(2, 1, RATE).decodeAudioData(await (await fetch(u)).arrayBuffer());
    const bufs = new Map<string, AudioBuffer>();
    await Promise.all(TRACKS.map(async (x: { id: string }) => bufs.set(x.id, await get(`/music/${x.id}.mp3`))));
    const reveal = await get("/sfx/q.reveal.mp3");
    const level = (v: number) => v ** 2 * 1.6; // engine.ts
    /** the graph of the engine: effects through their limiter, music beside it */
    const render = async (secs: number, build: (c: OfflineAudioContext, fx: AudioNode) => void, vol: number) => {
      const c = new OfflineAudioContext(2, Math.ceil(secs * RATE), RATE), fx = c.createGain(), lim = c.createDynamicsCompressor();
      lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
      fx.gain.value = level(vol);
      fx.connect(lim).connect(c.destination);
      build(c, fx);
      return measure(await c.startRendering());
    };
    const cue = (c: OfflineAudioContext, fx: AudioNode, b: AudioBuffer, t: number) => { const s = c.createBufferSource(); s.buffer = b; s.connect(fx); s.start(t); };
    const music = (c: OfflineAudioContext, track: { id: string }, hit: number, vol: number, mv: number) => { const g = c.createGain(); g.gain.value = level(vol) * volume(mv); const dip = c.createGain(), at = hit + 0.6; // the reveal: 4 dB down (host/music/bus.ts), then the ring fades (host/music/question.ts)
      dip.gain.setValueAtTime(1, at); dip.gain.linearRampToValueAtTime(0.63, at + 0.06); dip.gain.linearRampToValueAtTime(0, at + 1);
      g.connect(dip).connect(c.destination); perform(c, g, track, bufs.get(track.id), hit, 0); };
    const tracks = await Promise.all(TRACKS.map(async (x: { id: string; hit: number }) => ({ id: x.id, ...(await render(x.hit + 3, (c) => music(c, x, x.hit, 0.6, 0.6), 0.6)) })));
    const cues = { reveal: await render(3, (c, fx) => cue(c, fx, reveal, 0.1), 0.6), full: await render(3, (c, fx) => cue(c, fx, reveal, 0.1), 1) };
    const mixes = await Promise.all(TRACKS.flatMap((x: { id: string; hit: number }) => [[0.6, 0.6], [1, 1]].map(async ([vol, mv]) => ({ id: `${x.id} at ${vol}`, ...(await render(x.hit + 4, (c, fx) => { music(c, x, x.hit, vol!, mv!); cue(c, fx, reveal, x.hit + 0.6); }, vol!)) }))));
    return { tracks, cues, mixes };
  });
  const loud = out.tracks.map((x: { lufs: number }) => x.lufs), top = Math.max(...out.mixes.map((x) => x.peak));
  const mean = loud.reduce((a: number, b: number) => a + b, 0) / loud.length, under = out.cues.reveal.moment - mean;
  console.log(`tracks ${loud.map((x: number) => x.toFixed(1)).join(" ")} LUFS, reveal ${out.cues.reveal.moment.toFixed(1)}: ${under.toFixed(1)} dB under; peak ${top.toFixed(1)} dBTP (${out.mixes.sort((a, b) => b.peak - a.peak).slice(0, 5).map((x) => `${x.id} ${x.peak.toFixed(1)}`).join(", ")}) (reveal alone at full volume ${out.cues.full.peak.toFixed(1)})`);
  expect(Math.max(...loud) - Math.min(...loud)).toBeLessThanOrEqual(1.5);
  expect(Math.abs(under - 9)).toBeLessThan(1);
  for (const x of out.mixes) expect(x.peak, x.id).toBeLessThan(-0.2); // every volume at its top, and still nothing clips
});

/** a WAV of `secs` seconds */
function wav(secs: number, amp = 0.05): Buffer {
  const rate = 22050, n = Math.round(rate * secs), b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i * 0.12) * amp * 32767), 44 + i * 2);
  return b;
}
const song = (p: Page) => p.evaluate(() => { const el = (window as unknown as { __media: HTMLMediaElement[] }).__media[0]; return el ? { paused: el.paused, at: el.currentTime } : null; });
const plays = (p: Page, yes: boolean) => expect.poll(async () => { const x = await song(p); return !!x && !x.paused; }, { timeout: 8000 }).toBe(yes);

test("own songs: picked, played in the lobby, away for the question, back at the board, kept, removed", async ({ browser }) => {
  let v: View = lobby();
  const { ctx, page, push } = await room(browser, () => v);
  const next = (x: View) => push((v = x));
  const uploads: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET") uploads.push(r.url()); });
  const button = page.getByRole("button", { name: vi["music.title"], exact: true }), panel = page.getByRole("dialog", { name: vi["music.title"] });
  await button.click();
  await expect(panel.getByRole("button", { name: vi["music.add"] })).toBeVisible();
  await page.getByTestId("music-file").setInputFiles([
    { name: "không phải nhạc.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("hello") },
    { name: "Bài một.wav", mimeType: "audio/wav", buffer: wav(20) },
    { name: "Bài hai.wav", mimeType: "audio/wav", buffer: wav(20) },
  ]);
  await expect(panel.getByRole("alert")).toContainText("không phải nhạc");
  await expect(page.getByTestId("music-name")).toHaveText("Bài một");
  await plays(page, true);
  await panel.getByRole("checkbox", { name: vi["music.board"] }).check();
  await panel.getByRole("button", { name: vi["music.next"] }).click();
  await expect(page.getByTestId("music-name")).toHaveText("Bài hai");
  // the class sits and somebody speaks: far quieter, and back
  const last = () => page.evaluate(() => (window as unknown as { __targets: number[] }).__targets.at(-1)!);
  next({ ...(HOST.lobbyWatch!() as View), hall: { seated: true, hands: [], speakers: [lobby().players[0].id] } });
  await expect.poll(last).toBeCloseTo(0.2, 2);
  next(lobby());
  await expect.poll(last).toBe(1);
  // left alone it closes and fades, and comes back when the pointer is near
  await page.mouse.move(900, 200);
  await expect(panel).toBeHidden({ timeout: 5000 });
  await expect(button).toHaveCSS("opacity", "0.3");
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + 80, box.y - 40);
  await expect(button).toHaveCSS("opacity", "1");

  next(quiz("intro", 20));
  await plays(page, false);
  const stood = (await song(page))!.at;
  expect(stood).toBeGreaterThan(2);
  await wait(1500);
  const closesAt = Date.now() + 20_200;
  next(quiz("open", 20, { closesAt }));
  await expect.poll(async () => (await heard(page)).recs.length).toBeGreaterThan(0);
  expect((await song(page))!.paused).toBe(true);
  next({ ...(HOST.board!() as View) });
  await plays(page, true);
  expect((await song(page))!.at).toBeGreaterThanOrEqual(stood - 0.1);

  v = lobby();
  await page.reload();
  await button.click();
  await expect(page.getByTestId("music-name")).toHaveText("Bài hai");
  await expect(panel.getByRole("checkbox", { name: vi["music.board"] })).toBeChecked();
  await plays(page, true);
  // the remote's Space is not caught by the panel once it is closed
  await panel.getByRole("button", { name: vi["music.remove"] }).click();
  await expect(page.getByTestId("music-name")).toHaveText("Bài một");
  await panel.getByRole("button", { name: vi["music.remove"] }).click();
  await expect(page.getByTestId("music-name")).toHaveCount(0);
  await plays(page, false);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await page.reload();
  await button.click();
  await expect(panel.getByRole("button", { name: vi["music.add"] })).toBeVisible();
  await expect(page.getByTestId("music-name")).toHaveCount(0);
  expect(uploads).toEqual([]);
  next(HOST.cupRead!() as View);
  await expect(button).toBeHidden();
  await ctx.close();
});

test("home loads no music, and with the switch off a room loads none either", async ({ browser }) => {
  const ctx = await context(browser, { width: 1280, height: 720 }, false);
  const page = await ctx.newPage(), got: string[] = [];
  page.on("request", (r) => { if (/\/music\/|Music-/.test(r.url())) got.push(r.url()); });
  await page.goto("/host");
  await page.waitForLoadState("networkidle");
  expect(got).toEqual([]);
  await ctx.close();
  const b = await context(browser, { width: 1280, height: 720 }, true);
  await b.addInitScript(() => localStorage.setItem("harre.music", JSON.stringify({ q: false })));
  const { page: p } = await open(b, "host", () => lobby()), files: string[] = [];
  p.on("request", (r) => { if (/\/music\/.*mp3/.test(r.url())) files.push(r.url()); });
  await wait(1500);
  expect(files).toEqual([]);
  await b.close();
});
