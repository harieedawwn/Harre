import { describe, expect, it } from "vitest";
import { PollHostView, PollPlayerView, ServerMsg, WallHostView, WallPlayerView, type HostCmd } from "../../protocol.js";
import { poll, HOST_PUSH_MS, type PollState } from "./reducer.js";
import { wall, type WallState } from "../wall/reducer.js";
import { normalizeWord, wordCounts } from "../wall/logic.js";
import type { Out, RoomEvent, Step } from "../types.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function room<S>(mode: { init: any; reduce: (s: S, e: RoomEvent, n: number) => Step<S> }, n: number) {
  const r = {
    s: mode.init({ code: "123456", quiz: undefined as never, now: 1000 }) as S,
    t: 1_000_000,
    out: [] as Out[],
    ev(e: RoomEvent, dt = 10) {
      r.t += dt;
      const st = mode.reduce(r.s, e, r.t);
      r.s = st.state;
      r.out = st.out;
      for (const o of st.out) if ("msg" in o) ServerMsg.parse(o.msg);
      return st;
    },
    host: (cmd: HostCmd, dt = 10) => r.ev({ e: "host", cmd }, dt),
  };
  for (let i = 0; i < n; i++) r.ev({ e: "join", name: `Nguyễn Thị Ánh ${i}`, newId: `p${i}`, newToken: `t${i}` });
  return r;
}

describe("poll", () => {
  const open = (multi = false) => ({ t: "pollOpen", prompt: "Ngày nào?", options: ["Một", "Hai", "Ba"], multi }) as HostCmd;

  it("tallies single votes, one ballot each, final", () => {
    const r = room<PollState>(poll, 3);
    r.host(open());
    r.ev({ e: "vote", playerId: "p0", options: [1] });
    r.ev({ e: "vote", playerId: "p0", options: [2] }); // ignored
    r.ev({ e: "vote", playerId: "p1", options: [1] });
    r.ev({ e: "vote", playerId: "p2", options: [0, 1] }); // single: refused
    r.ev({ e: "vote", playerId: "p2", options: [9] }); // out of range
    const v = PollHostView.parse(poll.hostView(r.s));
    expect(v.counts).toEqual([0, 2, 0]);
    expect(v.voted).toBe(2);
  });

  it("multi-select counts every pick once", () => {
    const r = room<PollState>(poll, 2);
    r.host(open(true));
    r.ev({ e: "vote", playerId: "p0", options: [0, 2, 2] });
    r.ev({ e: "vote", playerId: "p1", options: [2] });
    expect(poll.hostView(r.s).counts).toEqual([1, 0, 2]);
  });

  it("closed rejects votes; a new poll resets without rejoin", () => {
    const r = room<PollState>(poll, 1);
    r.host(open());
    r.host({ t: "pollClose" });
    r.ev({ e: "vote", playerId: "p0", options: [0] });
    expect(poll.hostView(r.s).voted).toBe(0);
    r.host(open());
    expect(poll.hostView(r.s).round).toBe(2);
    r.ev({ e: "vote", playerId: "p0", options: [0] });
    expect(poll.hostView(r.s).counts).toEqual([1, 0, 0]);
  });

  it("is anonymous: no playerId or vote ownership in host view; phone sees only own vote", () => {
    const r = room<PollState>(poll, 2);
    r.host(open());
    r.ev({ e: "vote", playerId: "p0", options: [2] });
    const hv = JSON.stringify(poll.hostView(r.s));
    expect(hv).not.toContain('"vote"');
    expect(hv).not.toContain("tok");
    expect(PollPlayerView.parse(poll.playerView(r.s, "p0")).mine).toEqual([2]);
    expect(PollPlayerView.parse(poll.playerView(r.s, "p1")).mine).toBeNull();
  });

  it("throttles host pushes to 4/s with the alarm", () => {
    const r = room<PollState>(poll, 5);
    r.host(open(), 1000);
    let pushes = 0;
    const count = () => (pushes += r.out.filter((o) => "to" in o && o.to === "host").length);
    r.ev({ e: "vote", playerId: "p0", options: [0] }, 300);
    count();
    expect(pushes).toBe(1);
    const st = r.ev({ e: "vote", playerId: "p1", options: [0] }, 50);
    count();
    expect(pushes).toBe(1); // throttled
    expect(st.alarmAt).toBe(r.t - 50 + HOST_PUSH_MS);
    r.ev({ e: "tick" }, HOST_PUSH_MS);
    count();
    expect(pushes).toBe(2);
    expect(r.s.dirty).toBe(false);
  });

  it("rejects bad option counts", () => {
    const r = room<PollState>(poll, 1);
    r.host({ t: "pollOpen", prompt: "x", options: ["only"], multi: false } as HostCmd);
    expect(r.s.phase).toBe("lobby");
  });
});

describe("wall", () => {
  const open = (o: Partial<{ approve: boolean; perPlayer: number }> = {}) =>
    ({ t: "wallOpen", prompt: "Bạn nghĩ gì?", display: "cards", perPlayer: 3, approve: false, ...o }) as HostCmd;

  it("caps per player and rate-limits 1 per 5 s", () => {
    const r = room<WallState>(wall, 1);
    r.host(open({ perPlayer: 2 }));
    r.ev({ e: "post", playerId: "p0", text: "một" }, 100);
    r.ev({ e: "post", playerId: "p0", text: "hai" }, 1000);
    expect(wall.hostView(r.s).posts).toHaveLength(1);
    expect(r.out.some((o) => "msg" in o && o.msg.t === "rejected" && o.msg.reason === "rate")).toBe(true);
    r.ev({ e: "post", playerId: "p0", text: "hai" }, 5000);
    r.ev({ e: "post", playerId: "p0", text: "ba" }, 6000);
    r.ev({ e: "post", playerId: "p0", text: "ba" }, 6000);
    expect(wall.hostView(r.s).posts).toHaveLength(2);
    expect(r.out.some((o) => "msg" in o && o.msg.t === "rejected" && o.msg.reason === "cap")).toBe(true);
    expect(WallPlayerView.parse(wall.playerView(r.s, "p0")).left).toBe(0);
  });

  it("caps text at 140 code points and strips control chars", () => {
    const r = room<WallState>(wall, 1);
    r.host(open());
    r.ev({ e: "post", playerId: "p0", text: "\u202e" + "Â".repeat(300) });
    const p = wall.hostView(r.s).posts[0]!;
    expect([...p.text]).toHaveLength(140);
    expect(p.text).not.toContain("\u202e");
  });

  it("hide propagates to the host view; approval gates pending posts", () => {
    const r = room<WallState>(wall, 2);
    r.host(open({ approve: true }));
    r.ev({ e: "post", playerId: "p0", text: "<b>x</b>" });
    r.ev({ e: "post", playerId: "p1", text: "hai" });
    let v = WallHostView.parse(wall.hostView(r.s));
    expect(v.posts.every((p) => !p.approved)).toBe(true);
    expect(v.posts[0]!.text).toBe("<b>x</b>"); // text kept raw; UI renders it as text
    r.host({ t: "wallApprove", postId: v.posts[0]!.id });
    r.host({ t: "wallHide", postId: v.posts[1]!.id, hidden: true });
    v = wall.hostView(r.s);
    expect(v.posts.map((p) => [p.approved, p.hidden])).toEqual([[true, false], [false, true]]);
    expect(out(r)).toBeTruthy();
  });

  it("is anonymous: no author in any view", () => {
    const r = room<WallState>(wall, 1);
    r.host(open());
    r.ev({ e: "post", playerId: "p0", text: "xin chào" });
    expect(JSON.stringify(wall.hostView(r.s).posts)).not.toMatch(/p0|"by"|tok/);
  });

  it("new prompt clears posts and counters", () => {
    const r = room<WallState>(wall, 1);
    r.host(open());
    r.ev({ e: "post", playerId: "p0", text: "a" });
    r.host(open());
    expect(wall.hostView(r.s).posts).toHaveLength(0);
    expect(wall.playerView(r.s, "p0")!.left).toBe(3);
  });
});
const out = (r: { out: Out[] }) => r.out;

describe("word cloud counting", () => {
  it("Hà Nội = hà nội, NFC/NFD and punctuation insensitive", () => {
    expect(normalizeWord("  Hà Nội! ")).toBe("hà nội");
    expect(normalizeWord("Ha\u0300 Nô\u0323i")).toBe(normalizeWord("Hà Nội"));
    const c = wordCounts(["Hà Nội", "hà nội.", "HÀ NỘI", "Huế", "..."]);
    expect(c).toEqual([{ word: "hà nội", count: 3 }, { word: "huế", count: 1 }]);
  });
  it("long posts count single words of 3+ letters", () => {
    const c = wordCounts(["tôi rất thích học toán vui", "toán là số một"]);
    expect(c.find((x) => x.word === "toán")?.count).toBe(2);
    expect(c.find((x) => x.word === "là")).toBeUndefined();
  });
});
