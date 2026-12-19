import { describe, expect, it } from "vitest";
import { DEFAULT_PICKER_SETTINGS, PickerHostView, PickerPlayerView, ServerMsg, type HostCmd, type PickerSettings } from "../../protocol.js";
import type { Out, RoomEvent } from "../types.js";
import { buildPath, pickWeight, planSeek, rng, spotCount, spotLayout, weightedSample, W_LAST, W_RECENT } from "./logic.js";
import { picker, SEEK_LEAD_MS, type PickerState } from "./reducer.js";

const NAMES = Array.from({ length: 42 }, (_, i) => `Nguyễn Thị Phương Thảo Ánh Dương ${i + 1}`);

class Room {
  s: PickerState;
  t = 1_000_000;
  out: Out[] = [];
  constructor(settings: Partial<PickerSettings> = {}) {
    this.s = picker.init({ code: "123456", quiz: undefined as never, settings, now: this.t });
  }
  ev(e: RoomEvent, dt = 10) {
    this.t += dt;
    const st = picker.reduce(this.s, e, this.t);
    this.s = st.state;
    this.out = st.out;
    for (const o of st.out) if ("msg" in o) ServerMsg.parse(o.msg);
    return st;
  }
  host(cmd: HostCmd, dt = 10) {
    return this.ev({ e: "host", cmd }, dt);
  }
  join(name: string, i: number) {
    this.ev({ e: "join", name, newId: `p${i}`, newToken: `tok${i}` });
  }
  hide(i: number, spot: number | null) {
    return this.ev({ e: "hide", playerId: `p${i}`, spot });
  }
}

const NO_HISTORY = { recent: [], last: [] };

describe("fairness", () => {
  it("weights are never 0", () => {
    const h = { recent: ["A", "B"], last: ["A"] };
    expect(pickWeight("A", h)).toBe(W_LAST);
    expect(pickWeight("B", h)).toBe(W_RECENT);
    expect(pickWeight("C", h)).toBe(1);
    for (const n of ["A", "B", "C"]) expect(pickWeight(n, h)).toBeGreaterThan(0);
  });

  it("10k seeded single picks match the weights within ±2%", () => {
    const h = { recent: ["B", "C"], last: ["D"] };
    const names = ["A", "B", "C", "D", "E"];
    const w = names.map((n) => pickWeight(n, h));
    const sum = w.reduce((a, b) => a + b, 0);
    const hits: Record<string, number> = {};
    const N = 10_000;
    for (let i = 0; i < N; i++) {
      const hidden = names.map((n, j) => ({ id: n, name: n, spot: j }));
      const { caught } = planSeek(hidden, 8, DEFAULT_PICKER_SETTINGS, h, 7919 * i + 13);
      hits[caught[0]!.name] = (hits[caught[0]!.name] ?? 0) + 1;
    }
    names.forEach((n, j) => expect(Math.abs((hits[n] ?? 0) / N - w[j]! / sum)).toBeLessThan(0.02));
    expect(hits["D"]).toBeGreaterThan(0); // last round's pick is still possible
  });

  it("weighted sample draws distinct items", () => {
    const r = rng(1);
    const got = weightedSample([1, 2, 3, 4].map((i) => ({ item: i, w: 1 })), 3, r);
    expect(new Set(got).size).toBe(3);
  });
});

describe("path", () => {
  it("always ends at the target, visits decoys first, fits the duration", () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const n = 6 + (seed % 7);
      const r = rng(seed);
      const target = Math.floor(r() * n);
      const pace = seed % 3 ? "fast" : "cinematic";
      const total = pace === "fast" ? 12000 : 20000;
      const p = buildPath(n, [target], pace, total, r);
      const last = p[p.length - 1]!;
      expect(last.spot).toBe(target);
      expect(last.kind).toBe("catch");
      const decoys = p.slice(0, -1);
      expect(decoys.length).toBeGreaterThanOrEqual(pace === "fast" ? 2 : 4);
      expect(decoys.length).toBeLessThanOrEqual(pace === "fast" ? 4 : 6);
      for (const d of decoys) {
        expect(d.spot).not.toBe(target);
        expect(d.kind).not.toBe("catch");
      }
      for (let i = 1; i < p.length; i++) {
        expect(p[i]!.spot).not.toBe(p[i - 1]!.spot);
        expect(p[i]!.at).toBeGreaterThanOrEqual(p[i - 1]!.at + p[i - 1]!.hold);
      }
      expect(last.at + last.hold).toBe(total);
    }
  });

  it("several catches end on each target in order", () => {
    const p = buildPath(10, [3, 7], "fast", 15600, rng(5));
    const catches = p.filter((x) => x.kind === "catch").map((x) => x.spot);
    expect(catches).toEqual([3, 7]);
    expect(p[p.length - 1]!.spot).toBe(7);
  });

  it("same seed → same run (replay)", () => {
    const hidden = NAMES.slice(0, 10).map((n, i) => ({ id: `p${i}`, name: n, spot: i % 8 }));
    expect(planSeek(hidden, 8, DEFAULT_PICKER_SETTINGS, NO_HISTORY, 42)).toEqual(planSeek(hidden, 8, DEFAULT_PICKER_SETTINGS, NO_HISTORY, 42));
  });

  it("spot count and layout stay inside the stage", () => {
    expect(spotCount(0, 1)).toBe(6);
    expect(spotCount(0, 42)).toBe(12);
    expect(spotCount(9, 42)).toBe(9);
    for (let n = 6; n <= 12; n++) {
      const l = spotLayout(n);
      expect(l).toHaveLength(n);
      for (const p of l) {
        expect(p.x).toBeGreaterThan(100);
        expect(p.x).toBeLessThan(1500);
        expect(p.y).toBeGreaterThan(250);
        expect(p.y).toBeLessThan(820);
      }
    }
  });
});

describe("reducer", () => {
  it("lobby → hiding → seeking → caught → new round, with 42 players", () => {
    const r = new Room();
    NAMES.forEach((n, i) => r.join(n, i));
    expect(r.s.spots).toBe(12);
    r.host({ t: "start" });
    expect(r.s.phase).toBe("hiding");
    NAMES.forEach((_, i) => r.hide(i, i === 0 ? null : i % 12));
    const hv = picker.hostView(r.s);
    expect(hv.hidden).toBe(41);
    expect(hv.sitOut).toBe(1);
    r.host({ t: "seek", history: { recent: [], last: [NAMES[5]!] } });
    expect(r.s.phase).toBe("seeking");
    expect(r.s.caught).toHaveLength(1);
    expect(r.s.caught![0]!.id).not.toBe("p0"); // sat out
    const step = picker.reduce(r.s, { e: "tick" }, r.s.endsAt - 1);
    expect(step.state.phase).toBe("seeking");
    expect(step.alarmAt).toBe(r.s.endsAt);
    expect(r.s.endsAt - r.s.seekAt).toBe(12000);
    expect(r.s.seekAt - r.t).toBe(SEEK_LEAD_MS);
    r.t = r.s.endsAt;
    r.ev({ e: "tick" }, 0);
    expect(r.s.phase).toBe("caught");
    const caughtId = r.s.caught![0]!.id;
    const results = NAMES.map((_, i) => (picker.playerView(r.s, `p${i}`) as PickerPlayerView).result);
    expect(results.filter((x) => x === "caught")).toHaveLength(1);
    expect(results[Number(caughtId.slice(1))]).toBe("caught");
    expect(results[0]).toBe("out");
    r.host({ t: "next" });
    expect(r.s.phase).toBe("hiding");
    expect(r.s.round).toBe(2);
    expect(r.s.players.every((p) => p.spot === null)).toBe(true);
  });

  it("seek needs at least one hidden player; catches never exceed hidden", () => {
    const r = new Room({ catches: 3 });
    r.join("A", 0);
    r.join("B", 1);
    r.host({ t: "start" });
    r.host({ t: "seek", history: NO_HISTORY });
    expect(r.s.phase).toBe("hiding");
    r.hide(0, 2);
    r.hide(1, 99); // invalid spot ignored
    expect(r.s.players[1]!.spot).toBe(null);
    r.host({ t: "seek", history: NO_HISTORY });
    expect(r.s.caught).toHaveLength(1);
  });

  it("a late joiner waits for the next round", () => {
    const r = new Room();
    r.join("A", 0);
    r.host({ t: "start" });
    r.hide(0, 1);
    r.host({ t: "seek", history: NO_HISTORY });
    r.join("Muộn", 1);
    const v = picker.playerView(r.s, "p1")!;
    expect(v.inRound).toBe(false);
    r.hide(1, 2);
    expect(r.s.players[1]!.spot).toBe(null);
  });

  it("no spot assignment leaks to other phones or to the host", () => {
    const r = new Room();
    NAMES.slice(0, 10).forEach((n, i) => r.join(n, i));
    r.host({ t: "start" });
    for (let i = 0; i < 10; i++) {
      r.hide(i, (i * 5) % 6);
      // a hide only reaches that phone and the host
      expect(r.out.every((o) => o.to === "self" || o.to === "host")).toBe(true);
      const hostMsg = r.out.find((o) => o.to === "host");
      const hv = PickerHostView.strict().parse((hostMsg as { msg: { view: unknown } }).msg.view);
      expect(JSON.stringify(hv)).not.toMatch(/"spot"/);
    }
    for (let i = 0; i < 10; i++) {
      const v = PickerPlayerView.strict().parse(picker.playerView(r.s, `p${i}`));
      expect(v.mine).toBe((i * 5) % 6);
      const js = JSON.stringify(v);
      expect(js).not.toMatch(/"spot"/);
      for (let j = 0; j < 10; j++) if (j !== i) expect(js).not.toContain(`"p${j}"`);
    }
    r.host({ t: "seek", history: NO_HISTORY });
    const seeking = PickerHostView.strict().parse(picker.hostView(r.s));
    expect(seeking.caught).toBeNull(); // names only at the catch
    expect(seeking.path!.every((st) => Object.keys(st).sort().join() === "at,hold,kind,spot")).toBe(true);
    for (let i = 0; i < 10; i++) expect(picker.playerView(r.s, `p${i}`)!.result).toBeNull();
    r.t = r.s.endsAt;
    r.ev({ e: "tick" }, 0);
    const hv = picker.hostView(r.s);
    expect(hv.caught).toHaveLength(1);
    // only the caught player's spot is revealed
    expect(JSON.stringify(hv).match(/"spot":/g)?.length).toBe(1 + hv.path!.length);
  });
});
