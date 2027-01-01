/** A room without a server, for trying the stations and for the test: one shop after the contract of P13, two helpers, easy sums. */
import type { TeaCup, TeaDo, TeaGuest, TeaNo, TeaShop, TugAsk } from "@harre/core";
import { BAGS, JAM_MS, PACK_MS, PUMP, QUEUE, sameDrink, SEATS, TANK_FULL, TANK_START, TANKS, TEA_LAST_MS, TEA_LEN_MS, TRAY, WALK_MS, type Drink, type TeaStation } from "@harre/core/modes/tea/rules.js";
import type { RoomEvent, StationRoom } from "./desk";

const LOOKS = ["11h08000", "02104030", "13g0h000", "10e1i000", "0165u006", "00a05010", "1220c000", "0350c090"];
const I = { kho: 0, pha: 1, giao: 2 } as const;
export interface FakeOptions { station: TeaStation; clear?: boolean; avatar?: string; h?: number; c?: number; seed?: number; len?: number; helpers?: boolean; lag?: number }
export interface Fake extends StationRoom { tick(): void; right(): string; set(f: (s: TeaShop) => void): void; start(): void; pause(on: boolean): void }

export function fakeRoom(o: FakeOptions): Fake {
  let seed = o.seed ?? 7; const R = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, ri = (n: number) => Math.floor(R() * n);
  let t0 = 0, stood: number | null = 0, id = 1, did = 0, looks = 0, helped = 0;
  const now = () => (stood ?? performance.now() - t0), subs = new Set<(e: RoomEvent) => void>(), lag = o.lag ?? 60;
  const s: TeaShop = { tanks: Array<number>(TANKS).fill(TANK_START), plug: null, brew: null, seats: [], queue: [], cups: [], readyAt: null, jam: [0, 0, 0], help: [true, true, true], sold: 0, money: null, left: null, no: null, bin: null };
  s.help[I[o.station]] = false;
  const everybody = () => [...s.seats, ...s.queue].filter((g): g is TeaGuest => !!g);
  const guest = (sat: number | null): TeaGuest => { let d: Drink; do d = { tea: ri(4), top: ri(4), cov: ri(3) }; while (everybody().some((g) => sameDrink(g, d))); return { id: id++, ...d, who: null, name: null, avatar: LOOKS[looks++ % LOOKS.length]!, sat, made: null }; };
  for (let i = 0; i < SEATS; i++) s.seats.push(guest(0));
  for (let i = 0; i < QUEUE; i++) s.queue.push(guest(null));
  const tell = (e: RoomEvent) => subs.forEach((f) => f(e)), wants = (d: Drink) => everybody().find((g) => g.made === null && sameDrink(g, d)), at = (p: TeaCup["at"]) => s.cups.filter((c) => c.at === p);
  let q = 0, ok = "a", ask: TugAsk; const fresh = () => { const a = 2 + ri(8), b = 2 + ri(8), k = ri(4), v = a * b; ok = "abcd"[k]!; ask = { n: q++, type: "choice", prompt: `${a} × ${b} = ?`, media: null, choices: [0, 1, 2, 3].map((i) => ({ id: "abcd"[i]!, text: String(i === k ? v : v + (i - k) * (a > 5 ? 2 : 3)), image: null })) }; };
  fresh();
  const give = (c: TeaCup, k: number): boolean => { const g = s.seats[k]; if (!g || !sameDrink(g, c)) { s.no = { seat: k, at: now() }; return false; } s.cups = s.cups.filter((x) => x !== c); s.sold = (s.sold ?? 0) + 1; s.left = { seat: k, at: now(), guest: g, tip: 0 }; const n = s.queue.shift() ?? null; s.seats[k] = n ? { ...n, sat: now() + WALK_MS } : null; if (now() < TEA_LEN_MS - TEA_LAST_MS) s.queue.push(guest(null)); return true; };
  const use = (d: Partial<Drink>) => { for (const i of [d.tea ?? -1, d.top === undefined ? -1 : 4 + d.top, d.cov === undefined ? -1 : 8 + d.cov]) if (i >= 0) s.tanks[i] = Math.max(0, s.tanks[i]! - 1); };
  const opens = (r: TeaStation) => {
    if (r === "kho" && s.plug !== null) s.tanks[s.plug] = Math.min(TANK_FULL, s.tanks[s.plug]! + PUMP);
    if (r === "pha") at("tray").forEach((c) => (c.at = "belt"));
    if (r === "giao") at("mach").forEach((c) => { c.slot = Array.from({ length: BAGS }, (_, i) => i).find((i) => !at("bag").some((b) => b.slot === i)) ?? 0; c.at = "bag"; s.readyAt = null; });
  };
  const apply = (d: TeaDo): TeaNo | undefined => {
    if (d.a === "plug") s.plug = d.tank;
    else if (d.a === "pour") s.brew = d.tea;
    else if (d.a === "trash") use(d);
    else if (d.a === "cup") { use(d); const g = wants(d); if (!g) s.bin = { at: now(), tea: d.tea, top: d.top, cov: d.cov }; else if (at("tray").length >= TRAY) return "busy"; else { const c: TeaCup = { id: id++, tea: d.tea, top: d.top, cov: d.cov, at: "tray", slot: 0 }; g.made = c.id; s.cups.push(c); } }
    else if (d.a === "pack") { const c = s.cups.find((x) => x.id === d.cup); if (!c || c.at !== "belt") return "gone"; if (at("mach").length) return "busy"; c.at = "mach"; s.readyAt = now() + PACK_MS; }
    else if (d.a === "give") { const c = s.cups.find((x) => x.id === d.cup), k = s.seats.findIndex((g) => g?.id === d.guest); if (!c || k < 0) return "gone"; if (!give(c, k)) return "wrong"; }
    return undefined;
  };
  const help = () => {
    const t = now(); if (o.helpers === false || t < helped) return false; helped = t + 1700;
    if (s.help[0]) { const need = (i: number) => everybody().filter((g) => g.made === null && (i < 4 ? g.tea === i : i < 8 ? g.top === i - 4 : g.cov === i - 8)).length, i = s.tanks.map((v, k) => [v - 1.7 * need(k), k] as const).sort((a, b) => a[0] - b[0])[0]![1]; s.tanks[i] = Math.min(TANK_FULL, s.tanks[i]! + PUMP); }
    if (s.help[1] && at("belt").length < 5) { if (at("tray").length > 1 || (at("tray").length && !at("belt").length)) opens("pha"); else { const g = everybody().find((x) => x.made === null && s.tanks[x.tea] && s.tanks[4 + x.top] && s.tanks[8 + x.cov]); if (g) apply({ a: "cup", tea: g.tea, top: g.top, cov: g.cov }); } }
    if (s.help[2]) { const b = at("bag")[0], k = b ? s.seats.findIndex((g) => g && sameDrink(g, b)) : -1; if (b && k >= 0) give(b, k); else if (at("mach").length) opens("giao"); else { const c = at("belt")[0]; if (c) c.at = "mach"; } }
    return true;
  };
  return {
    station: o.station, clear: !!o.clear, avatar: o.avatar ?? "02104030", h: o.h ?? 8, c: o.c ?? 0.105, pack: null, len: o.len ?? TEA_LEN_MS,
    shop: () => s, did: () => did, now, running: () => stood === null && now() < (o.len ?? TEA_LEN_MS), ask: () => ask, right: () => ok,
    send(n, d) { setTimeout(() => { if (n <= did) return; did = n; const no = apply(d); tell({ t: "shop", ...(no ? { no } : {}) }); }, lag); },
    answer(n, v) { setTimeout(() => { const good = v === ok, key = good ? undefined : { ids: [ok] }; fresh(); tell({ t: "judged", n, ok: good, ...(key ? { key } : {}) }); if (good) opens(o.station); else { s.jam[I[o.station]] = now() + JAM_MS[o.station]; if (o.station === "giao") { at("mach").forEach((c) => (c.at = "belt")); s.readyAt = null; } } tell({ t: "shop" }); }, lag); },
    on(f) { subs.add(f); return () => void subs.delete(f); },
    tick() { if (stood === null && help()) tell({ t: "shop" }); },
    set(f) { f(s); tell({ t: "shop" }); },
    start() { t0 = performance.now() - (stood ?? 0); stood = null; },
    pause(on) { if (on && stood === null) stood = now(); else if (!on && stood !== null) { t0 = performance.now() - stood; stood = null; } },
  };
}
