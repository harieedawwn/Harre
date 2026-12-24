import { describe, expect, it } from "vitest";
import { DEFAULT_PICKER_SETTINGS, PickerHostView, PickerPlayerView, ServerMsg, type HostCmd, type PickerSettings } from "../../protocol.js";
import type { Out, RoomEvent } from "../types.js";
import { buildPath, crowdSlots, CRUISE_MAX, drawCaught, manualLeg, pickWeight, planSeek, rng, seekPlan, spotCount, weightedSample, W_LAST, W_RECENT } from "./logic.js";
import { clearance, MAP_IDS, PICKER_MAPS } from "./maps.js";
import { route, sampleLeg, wrapPi } from "./nav.js";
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
      const caught = drawCaught(hidden, 1, h, rng(7919 * i + 13));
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
    for (let seed = 1; seed <= 150; seed++) {
      const n = 6 + (seed % 7);
      const r = rng(seed);
      const target = Math.floor(r() * n);
      const pace = seed % 3 ? "fast" : "cinematic";
      const total = pace === "fast" ? 12000 : 20000;
      const p = buildPath(PICKER_MAPS[MAP_IDS[seed % 2]!], n, [target], pace, total, r);
      const last = p[p.length - 1]!;
      expect(last.spot).toBe(target);
      expect(last.kind).toBe("catch");
      const decoys = p.slice(0, -1).filter((x) => x.kind !== "listen"); // a listen stop turns back before it arrives
      expect(decoys.length).toBeGreaterThanOrEqual(pace === "fast" ? 2 : 4);
      expect(decoys.length).toBeLessThanOrEqual(pace === "fast" ? 4 : 6);
      for (const d of p.slice(0, -1)) {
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
    const p = buildPath(PICKER_MAPS.yard, 10, [3, 7], "fast", 15600, rng(5));
    const catches = p.filter((x) => x.kind === "catch").map((x) => x.spot);
    expect(catches).toEqual([3, 7]);
    expect(p[p.length - 1]!.spot).toBe(7);
  });

  it("same seed → same run (replay)", () => {
    const hidden = NAMES.slice(0, 10).map((n, i) => ({ id: `p${i}`, name: n, spot: i % 8 }));
    expect(planSeek(hidden, 8, DEFAULT_PICKER_SETTINGS, NO_HISTORY, 42)).toEqual(planSeek(hidden, 8, DEFAULT_PICKER_SETTINGS, NO_HISTORY, 42));
  });

  it("spot count follows the player count", () => {
    expect(spotCount(0, 1)).toBe(6);
    expect(spotCount(0, 42)).toBe(12);
    expect(spotCount(9, 42)).toBe(9);
  });
});

describe("maps and movement", () => {
  it("every place a character stands is free floor, and any spot can be reached from any other", () => { // about 2 s alone, more beside other work
    for (const id of MAP_IDS) {
      const m = PICKER_MAPS[id];
      expect(m.spots).toHaveLength(12);
      const at = [m.base, ...m.spots.map((s) => s.stand)];
      for (const p of [...at, ...m.spots.map((s) => s.out)]) expect(clearance(m, p.x, p.z), `${id} ${p.x},${p.z}`).toBeGreaterThan(0.28);
      for (const a of at)
        for (const b of at) {
          if (a === b) continue;
          for (const p of route(m, a, b)) expect(clearance(m, p.x, p.z)).toBeGreaterThan(0.24);
        }
    }
  }, 30_000);

  it("the seeker never slides through things, jumps in speed or snaps round", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const m = PICKER_MAPS[MAP_IDS[seed % 2]!];
      const pace = seed % 3 ? "fast" : "cinematic";
      const r = rng(seed * 77);
      const total = pace === "fast" ? 12000 : 20000;
      const targets = seed % 5 ? [Math.floor(r() * 12)] : [2, 9, 5];
      const ms = Math.round(total * (1 + 0.3 * (targets.length - 1)));
      const plan = seekPlan(m, buildPath(m, 12, targets, pace, ms, r));
      let q = plan.sample(0);
      for (let t = 1000 / 60; t <= ms; t += 1000 / 60) {
        const p = plan.sample(t);
        expect(clearance(m, p.x, p.z)).toBeGreaterThan(0.24);
        expect(Math.abs(p.v - q.v)).toBeLessThan(1.5);
        expect(p.v).toBeLessThanOrEqual(CRUISE_MAX * 1.12);
        expect(Math.abs(wrapPi(p.h - q.h)) * 60 * (180 / Math.PI)).toBeLessThanOrEqual(540);
        expect(Math.hypot(p.x - q.x, p.z - q.z) * 60).toBeLessThan(CRUISE_MAX * 1.2);
        q = p;
      }
      const T = m.spots[targets[targets.length - 1]!]!.stand;
      expect(Math.hypot(q.x - T.x, q.z - T.z)).toBeLessThan(0.02);
    }
  });

  it("45 shadows stand apart on free floor", () => {
    for (const id of MAP_IDS) {
      const s = crowdSlots(PICKER_MAPS[id]);
      expect(s.length).toBeGreaterThanOrEqual(80);
      for (let i = 0; i < 45; i++) for (let j = 0; j < i; j++) expect(Math.hypot(s[i]!.x - s[j]!.x, s[i]!.z - s[j]!.z)).toBeGreaterThan(0.75);
      for (let i = 0; i < 80; i++) {
        const l = manualLeg(PICKER_MAPS[id], i ? i - 1 : null, i);
        for (let t = 0; t < l.dur; t += 0.05) {
          const p = sampleLeg(l, t);
          expect(clearance(PICKER_MAPS[id], p.x, p.z)).toBeGreaterThan(0.2);
        }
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

  it("manual seeker: no spot assignment leaks to other phones or to the host", () => {
    const r = new Room({ seeker: "manual" });
    NAMES.slice(0, 10).forEach((n, i) => r.join(n, i));
    r.host({ t: "start" });
    for (let i = 0; i < 10; i++) {
      r.hide(i, (i * 5) % 6);
      // a hide only reaches that phone and the host
      expect(r.out.every((o) => o.to === "self" || o.to === "host")).toBe(true);
      const hostMsg = r.out.find((o) => o.to === "host");
      const hv = PickerHostView.strict().parse((hostMsg as { msg: { view: unknown } }).msg.view);
      expect(JSON.stringify(hv)).not.toMatch(/"spot"/);
      expect(hv.hides).toBeNull();
    }
    for (let i = 0; i < 10; i++) {
      const v = PickerPlayerView.strict().parse(picker.playerView(r.s, `p${i}`));
      expect(v.mine).toBe((i * 5) % 6);
      const js = JSON.stringify(v);
      expect(js).not.toMatch(/"spot"/);
      for (let j = 0; j < 10; j++) if (j !== i) expect(js).not.toContain(`"p${j}"`);
    }
    r.host({ t: "seek", history: NO_HISTORY });
    expect(picker.hostView(r.s).hides).toBeNull();
  });

  it("computer seeker: the host gets every choice while people hide, phones only their own, names only at the catch", () => {
    const r = new Room();
    NAMES.slice(0, 10).forEach((n, i) => r.join(n, i));
    r.host({ t: "pickerNames", names: ["Không Máy"] });
    r.host({ t: "start" });
    for (let i = 0; i < 9; i++) r.hide(i, (i * 5) % 6);
    r.hide(3, null);
    r.hide(4, 1);
    const typed = r.s.players.find((p) => p.typed)!;
    const { [typed.id]: own, ...rest } = PickerHostView.strict().parse(picker.hostView(r.s)).hides!;
    expect(own).toBe(typed.spot);
    expect(rest).toEqual({ p0: 0, p1: 5, p2: 4, p4: 1, p5: 1, p6: 0, p7: 5, p8: 4 }); // p3 sits out, p9 has not chosen
    expect(PickerPlayerView.strict().safeParse(picker.playerView(r.s, "p0")).success).toBe(true); // no field beyond its own
    r.host({ t: "seek", history: NO_HISTORY });
    expect(picker.hostView(r.s).hides).toBeNull();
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

  it("manual seeker: identical shadows until one is pulled out, then only that name", () => {
    const r = new Room({ seeker: "manual" });
    NAMES.slice(0, 45).forEach((n, i) => r.join(n, i));
    r.host({ t: "start" });
    for (let i = 0; i < 42; i++) r.hide(i, i % 12);
    r.host({ t: "seek", history: NO_HISTORY });
    const noNames = (v: PickerHostView) => {
      const { players: _p, bag: _b, ...rest } = PickerHostView.strict().parse(v);
      expect(JSON.stringify(rest)).not.toMatch(/"p\d+"|Nguyễn/);
    };
    let v = picker.hostView(r.s);
    expect(v.phase).toBe("seeking");
    expect(v.manual).toEqual({ count: 42, gone: [], cur: null, from: null });
    noNames(v);
    expect(picker.alarmAt(r.s)).toBeNull(); // waits for the host as long as it takes
    r.ev({ e: "tick" }, 60_000);
    expect(r.s.phase).toBe("seeking");
    // the order of the shadows is shuffled, not join order or spot order
    expect(r.s.slots).not.toEqual(r.s.players.map((p) => p.id));
    r.host({ t: "seekPick", slot: 99 as never });
    expect(r.s.cur).toBeNull();
    r.host({ t: "seekPick", slot: 7 });
    v = picker.hostView(r.s);
    expect(v.manual!.cur).toBe(7);
    noNames(v);
    for (let i = 0; i < 42; i++) expect(picker.playerView(r.s, `p${i}`)!.result).toBeNull(); // phones don't spoil it either
    r.host({ t: "seekPick", slot: 8 }); // already running
    expect(r.s.cur).toBe(7);
    r.t = r.s.endsAt;
    r.ev({ e: "tick" }, 0);
    v = picker.hostView(r.s);
    expect(v.caught).toHaveLength(1);
    expect(v.caught![0]!.id).toBe(r.s.slots![7]);
    // one more from the same round; the same shadow can't be picked twice
    r.host({ t: "seekPick", slot: 7 });
    expect(r.s.phase).toBe("caught");
    r.host({ t: "seekPick", slot: 8 });
    noNames(picker.hostView(r.s));
    r.t = r.s.endsAt;
    r.ev({ e: "tick" }, 0);
    expect(picker.hostView(r.s).caught!.map((c) => c.id)).toEqual([r.s.slots![7], r.s.slots![8]]);
  });

  it("typed names hide by themselves, keep their player when the list grows, and can be removed", () => {
    const r = new Room();
    r.join("An", 0);
    r.host({ t: "pickerNames", names: ["Bình", " ", "An", "Chi"] });
    expect(r.s.players.map((p) => p.name)).toEqual(["An", "Bình", "An 2", "Chi"]);
    r.host({ t: "start" });
    const hv = picker.hostView(r.s);
    expect(hv.hidden).toBe(3);
    expect(hv.players.filter((p) => p.typed)).toHaveLength(3);
    const binh = r.s.players.find((p) => p.name === "Bình")!;
    r.host({ t: "pickerNames", names: ["Bình", "Dũng"] });
    expect(r.s.players.find((p) => p.name === "Bình")).toEqual(binh);
    expect(picker.hostView(r.s).hidden).toBe(2);
    r.host({ t: "kick", playerId: binh.id });
    expect(r.s.players.map((p) => p.name)).toEqual(["An", "Dũng"]);
    r.host({ t: "seek", history: NO_HISTORY });
    expect(r.s.caught![0]!.name).toBe("Dũng");
  });
});
