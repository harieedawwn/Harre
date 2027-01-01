/**
 * What a made-up pupil does next in the bubble tea shop: one thing at a time, decided from what its phone knows. No imports at run time:
 * tools/class.mjs and the e2e test play with it too.
 */
import type { TeaDo, TeaPlayerView, TeaShop } from "@harre/core";

type Drink = { tea: number; top: number; cov: number };
/** `key` names the thing (the same thing is not begun twice), `ms` how long it takes */
export type TeaStep = { key: string; ms: number } & ({ k: "do"; do: TeaDo } | { k: "ask" } | { k: "send"; msg: object });
const FULL = 8, TRAY = 3, BAGS = 4;
const tanks = (d: Drink) => [d.tea, 4 + d.top, 8 + d.cov];
const same = (a: Drink, b: Drink) => a.tea === b.tea && a.top === b.top && a.cov === b.cov;
const some = (n: number) => Math.floor(Math.random() * n);

/** in front of one of the three stations; `t` = match time. null = nothing to do until the shop changes */
export function teaWork(s: TeaShop, station: string, t: number, think: () => number): TeaStep | null {
  const open = [...s.seats.filter((g) => g !== null), ...s.queue].filter((g) => g.made === null);
  const at = (where: string) => s.cups.filter((c) => c.at === where);
  const ask = (i: number, from = t): TeaStep => ({ key: "ask", k: "ask", ms: Math.max(0, s.jam[i]! - t, from - t) + think() });
  const hand = (d: TeaDo, ms: number): TeaStep => ({ key: JSON.stringify(d), k: "do", do: d, ms });
  if (station === "kho") {
    const worth = (i: number) => s.tanks[i]! - 1.7 * open.filter((g) => tanks(g).includes(i)).length;
    const best = s.tanks.map((_, i) => i).filter((i) => s.tanks[i]! <= FULL - 2).sort((a, b) => worth(a) - worth(b))[0];
    if (best === undefined) return null;
    if (s.plug !== null && s.tanks[s.plug]! <= FULL - 2 && worth(s.plug) <= worth(best) + 2) return ask(0);
    return hand({ a: "plug", tank: best }, 800);
  }
  if (station === "pha") {
    const tray = at("tray").length, can = tray < TRAY ? open.filter((g) => tanks(g).every((i) => s.tanks[i]! >= 1)) : [];
    if (s.brew !== null && tray < TRAY) {
      const g = open.find((x) => x.tea === s.brew);
      if (!g) return hand({ a: "trash", tea: s.brew as 0 }, 500);
      if (can.includes(g)) return hand({ a: "cup", tea: g.tea, top: g.top, cov: g.cov }, 2900);
    }
    if (tray && (!can.length || tray >= 2 || !at("belt").length)) return ask(1);
    return can[0] && s.brew === null ? hand({ a: "pour", tea: can[0].tea }, 500) : null;
  }
  if (at("mach").length && at("bag").length < BAGS) return ask(2, s.readyAt!);
  for (const c of at("bag")) {
    const g = s.seats.find((x) => x && same(x, c));
    if (g) return hand({ a: "give", cup: c.id, guest: g.id }, Math.max(0, g.sat! - t) + 850);
  }
  const belt = at("belt"), first = belt.find((c) => s.seats.some((g) => g && same(g, c))) ?? belt[0];
  return first && !at("mach").length ? hand({ a: "pack", cup: first.id }, Math.max(0, s.jam[2]! - t) + 400) : null;
}

const SIGNS = ["Trà sữa Bạn Thân", "Tiệm Tổ Ba", "Ngọt Vừa", "Tiệm Cuối Lớp", "Trà sữa Giờ Ra Chơi", "Ly To"];
/** everybody in the room, whatever they are now */
export function teaStep(v: TeaPlayerView, t: number, think: () => number, emotes: readonly string[], /** a station somebody else wants */ keep?: string): TeaStep | null {
  if (v.pausedAt !== null || v.away) return null;
  if (v.phase === "setup" && v.team) {
    const left = ["kho", "pha", "giao"].filter((st) => st !== keep && !v.team!.mates.some((m) => m.station === st));
    if (!v.team.station && left.length) return { key: `seat${left.length}`, k: "send", ms: 500 + some(2500), msg: { t: "teaSeat", station: left[some(left.length)] } };
    return v.team.naming && v.team.name === null && v.team.station === "pha" ? { key: "name", k: "send", ms: 1000 + some(3500), msg: { t: "teaName", name: `${SIGNS[some(SIGNS.length)]!} ${some(90) + 10}`.slice(0, 22) } } : null;
  }
  if (v.phase !== "open") return null;
  if (v.side !== null && v.shop) return teaWork(v.shop, v.team!.station!, t, think);
  const g = v.guest;
  if (!g) return null;
  if (g.order) return g.order.sat === null ? null : { key: "emote", k: "send", ms: 4000 + some(9000), msg: { t: "emote", id: emotes[some(emotes.length)] } };
  if (g.bar < 3) return { key: `ask${v.run.ask?.n}`, k: "ask", ms: think() };
  const shops = [0, 1].filter((i) => g.free[i]! > 0);
  // who waits for a place looks at the phone: the first ones have it
  return shops.length ? { key: "order", k: "send", ms: 700 + some(3500), msg: { t: "teaOrder", shop: shops[some(shops.length)], tea: some(4), top: some(4), cov: some(3) } } : null;
}
