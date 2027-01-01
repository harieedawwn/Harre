/** "Đoán nhạc": format, the course of the question in classic, and what every other mode does with it. */
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { modes } from "../modes/index.js";
import type { RoomEvent, Step } from "../modes/types.js";
import type { HostView } from "../protocol.js";
import { importJsonText, importZip } from "./import.js";
import { quizToInput } from "./export.js";
import { parseQuiz, type Quiz, type SongQuestion } from "./schema.js";
import { answerMs, formatStart, parseStart, songPlace, withoutSongs, withSongs } from "./song.js";

const song = (x: object = {}) => ({ type: "song", audio: "audio/ab12.mp3", timeSec: 10, choices: [{ text: "Bài A", correct: true }, { text: "Bài B" }, { text: "Bài C" }], ...x });
const plain = { type: "choice", prompt: "?", timeSec: 20, choices: [{ text: "a", correct: true }, { text: "b" }] };
const parse = (...questions: object[]) => parseQuiz({ harre: 1, title: "T", questions });
const quizOf = (...questions: object[]): Quiz => {
  const r = parse(...questions);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.quiz;
};
const codes = (q: object) => {
  const r = parse(q);
  return r.ok ? [] : r.issues.map((i) => `${i.path}:${i.code}`);
};

describe("format", () => {
  it("has its own prompt, keeps its cut and goes through the file unchanged", () => {
    const quiz = quizOf(song({ start: "83,4", explain: "x" }));
    expect(quiz.questions[0]).toMatchObject({ type: "song", prompt: "Đây là bài hát gì?", audio: "audio/ab12.mp3", start: 83.4, timeMs: 10_000 });
    expect(quizOf(...(quizToInput(quiz) as { questions: object[] }).questions).questions).toEqual(quiz.questions);
  });
  it("says what is wrong", () => {
    expect(codes(song({ audio: undefined })).join()).toContain("song_audio");
    expect(codes(song({ start: -1 })).join()).toContain("song_start");
    expect(codes(song({ start: "abc" })).join()).toContain("song_start");
    expect(codes(song({ choices: [{ text: "A" }, { text: "B" }] }))).not.toEqual([]);
    expect(codes(song({ choices: [{ text: "A", correct: true }, { text: "B", correct: true }] }))).not.toEqual([]);
  });
  it("reads and writes the start", () => {
    for (const [s, t] of [[0, "0:00,0"], [83.4, "1:23,4"], [83.45, "1:23,45"], [605, "10:05,0"]] as const) {
      expect(formatStart(s)).toBe(t);
      expect(parseStart(t)).toBeCloseTo(s, 6);
    }
    expect([parseStart("83"), parseStart("1:23.4"), parseStart(" 7,5 ")]).toEqual([83, 83.4, 7.5]);
    expect(["", "a", "1:60", "1:2:3", "-1"].map(parseStart)).toEqual([null, null, null, null, null]);
  });
  it("imports a zip with its sound and start; without the file the question says so", () => {
    const bytes = new Uint8Array([1, 2, 3]), json = JSON.stringify({ harre: 1, title: "T", questions: [song({ audio: "audio/x.m4a", start: 41.5 })] });
    const r = importZip(zipSync({ "quiz.json": strToU8(json), "audio/X.M4A": bytes }));
    if (!r.ok) throw new Error(JSON.stringify(r.issues));
    expect(r.quiz.questions[0]).toMatchObject({ audio: "audio/X.M4A", start: 41.5, timeMs: 10_000 });
    expect([...r.audio]).toEqual([["audio/X.M4A", bytes]]);
    expect([r.images.size, r.missing]).toEqual([0, []]);
    expect(importJsonText(json)).toMatchObject({ ok: true, missing: [{ n: 1, paths: ["audio/x.m4a"] }] });
  });
  it("comes out of the quiz and back to its places", () => {
    const quiz = quizOf(song(), plain, song(), song(), plain), left = withoutSongs(quiz);
    expect([left.quiz.questions.length, left.songs.map(([i]) => i)]).toEqual([2, [0, 2, 3]]);
    expect(withSongs(left.quiz, left.songs)).toEqual(quiz);
  });
});

const T = 10_000;
describe("where the song stands", () => {
  it("T, 2 s back, T, half a second", () => {
    expect(answerMs({ type: "song", timeMs: T })).toBe(2 * T + 2500);
    expect(songPlace(-1, T)).toEqual({ heard: null, bar: 0 });
    expect(songPlace(0, T)).toEqual({ heard: 0, bar: 0 });
    expect(songPlace(2500, T)).toEqual({ heard: 2500, bar: 0.25 });
    expect(songPlace(T, T)).toEqual({ heard: null, bar: 1 });
    expect(songPlace(T + 1000, T)).toEqual({ heard: null, bar: 0.5 });
    expect(songPlace(T + 2000, T)).toEqual({ heard: 0, bar: 0 });
    expect(songPlace(2 * T + 1999, T).heard).toBe(T - 1);
    expect(songPlace(2 * T + 2000, T)).toEqual({ heard: null, bar: 1 });
  });
});

class Room {
  s: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  now = 1_000_000;
  last!: Step<unknown>;
  constructor(quiz: Quiz, public mode = "classic", settings: object = {}) {
    this.s = modes[mode]!.init({ code: "123456", quiz, settings: { introMs: 3000, closedMs: 1500, ...settings }, now: this.now });
    for (const i of [0, 1]) this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` });
  }
  ev(e: RoomEvent, dt = 0) {
    this.now += dt;
    this.last = modes[this.mode]!.reduce(this.s, e, this.now);
    this.s = this.last.state;
    return this.last;
  }
  cmd(cmd: object, dt = 0) { return this.ev({ e: "host", cmd } as RoomEvent, dt); }
  get host() { return modes[this.mode]!.hostView(this.s) as unknown as HostView & { songs?: number }; }
  get due() { return modes[this.mode]!.alarmAt(this.s)!; }
  alarm() { this.now = this.due; return this.ev({ e: "tick" }); }
  to(phase: string) { for (let i = 0; i < 9 && this.s.phase !== phase; i++) this.alarm(); expect(this.s.phase).toBe(phase); return this; }
  open() { this.cmd({ t: "start" }); return this.to("open"); }
  /** at `ms` of the song */
  at(ms: number) { this.now = this.s.openAt + ms; return this; }
  answer(id: string, ms: number, value = "a") { this.at(ms); return this.ev({ e: "answer", playerId: id, qid: this.s.quiz.questions[this.s.qi].qid, value, elapsed: ms }); }
  points(id: string) { return this.s.players.find((p: { id: string }) => p.id === id).score; }
}

for (const closedMs of [1500, 0])
  describe(`course in classic, closedMs ${closedMs}`, () => {
    const room = () => new Room(quizOf(song(), plain), "classic", { closedMs }).open();
    it("heard to the end: the answer comes with the gong, 2T + 2.5 s after the first note", () => {
      const r = room();
      expect(r.host).toMatchObject({ openAt: r.s.openAt, closesAt: r.s.openAt + 2 * T + 2500, question: { type: "song", audio: "audio/ab12.mp3" } });
      expect(r.due).toBe(r.s.openAt + 2 * T + 2500);
      r.alarm();
      expect(r.s.phase).toBe("reveal");
    });
    it("everybody early or ended by hand: 0.4 s out and 0.5 s of silence", () => {
      for (const end of [(r: Room) => (r.answer("p0", 3000), r.answer("p1", 4000)), (r: Room) => r.at(4000).cmd({ t: "endQuestion" })]) {
        const r = room();
        end(r);
        expect([r.s.phase, r.due - r.now]).toEqual(["closed", 900]);
        r.alarm();
        expect(r.s.phase).toBe("reveal");
      }
    });
    it("ended in the last moment: not later than by itself", () => {
      const r = room(), end = r.s.closesAt;
      r.at(2 * T + 2300).cmd({ t: "endQuestion" });
      expect([r.s.phase, r.due]).toEqual(["closed", end]);
    });
    it("a pause in the silence between: everything as far away as before", () => {
      const r = room().at(T + 700), left = r.due - r.now;
      r.cmd({ t: "pause", on: true });
      expect(r.due).toBeNull();
      r.cmd({ t: "pause", on: false }, 60_000);
      expect([r.due - r.now, r.now - r.host.openAt]).toEqual([left, T + 700]);
    });
  });

describe("points and phones", () => {
  it("speed runs over the whole time", () => {
    const r = new Room(quizOf(song(), plain)).open();
    r.answer("p0", 0);
    r.answer("p1", (2 * T + 2500) / 2);
    expect([r.points("p0"), r.points("p1")]).toEqual([1000, 750]);
  });
  it("a phone gets pads and the seconds, never the sound or a name", () => {
    const r = new Room(quizOf(song(), song({ audio: "audio/cd34.mp3" })));
    expect(r.host.nextSong).toBe("audio/ab12.mp3");
    const said = () => JSON.stringify([modes.classic!.playerView(r.s, "p0"), r.last.out.filter((o) => !("to" in o) || o.to !== "host")]);
    for (const phase of ["intro", "open", "closed"]) {
      if (phase === "intro") r.cmd({ t: "start" });
      else if (phase === "closed") r.at(3000).cmd({ t: "endQuestion" });
      else r.to(phase);
      expect(r.s.phase).toBe(phase);
      expect(said()).not.toMatch(/audio|\.mp3|Bài/);
      expect(JSON.stringify(r.host)).not.toMatch(/"correct":/);
    }
    expect(r.host.nextSong).toBe("audio/cd34.mp3");
    const v = modes.classic!.playerView(r.s, "p0") as unknown as { question: object };
    expect(v.question).toMatchObject({ type: "choice", timeMs: 2 * T + 2500, choices: [{ id: "a" }, { id: "b" }, { id: "c" }] });
  });
});

describe("the other modes", () => {
  const quizModes = Object.keys(modes).filter((m) => m !== "classic" && "qi" in (modes[m]!.init({ code: "1", quiz: quizOf(plain), now: 1 }) as object));
  it("there are some", () => expect(quizModes).toEqual(expect.arrayContaining(["team", "tug", "race", "tea", "cup"])));
  for (const mode of quizModes)
    it(`${mode} leaves songs out, counts them, and does not start with nothing else`, () => {
      const r = new Room(quizOf(song(), plain, song()), mode);
      expect(r.host.songs).toBe(2);
      expect(r.s.quiz.questions.every((q: SongQuestion | { type: string }) => q.type !== "song")).toBe(true);
      const only = new Room(quizOf(song()), mode), phase = only.s.phase;
      only.cmd({ t: "start" });
      expect([only.host.songs, only.s.phase]).toEqual([1, phase]);
    });
});
