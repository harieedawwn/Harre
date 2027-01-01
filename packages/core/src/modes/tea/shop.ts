/**
 * One bubble tea shop during one match (docs/spec/tea.md), pure and without players or sockets: what the hands did, what an answer opens, who stands
 * at the counter, and the slow helpers. `t` is match time in ms. Functions change the shop and say why something was refused.
 */
import { randomAvatar } from "../../avatar.js";
import type { TeaCup, TeaDo, TeaGuest, TeaNo } from "../../protocol.js";
import { seededRng } from "../../teams.js";
import { hash32 } from "../picker/logic.js";
import { BAGS, CUP_MIN_MS, JAM_MS, PACK_MS, priceOf, PUMP, QUEUE, sameDrink, SEATS, TANKS, TANK_FULL, TANK_START, tanksOf, TEA_LAST_MS, TEA_STATIONS, TEA_TOO_FAST_MS, tipOf, TRAY, WALK_MS, type Drink, type TeaStation } from "./rules.js";

/** what both shops of a match share */
export interface Rules {
  seed: string;
  /** the orders of the computer's people, the same for both shops */
  row: Drink[];
  len: number;
  /** 30 s with the computer's people only */
  decider: boolean;
}
/** a helper: when it does the next thing, and what it is busy with */
export interface Hand {
  /** null = nothing to do until something changes in the shop */
  at: number | null;
  job: { k: "ask" } | { k: "brew"; drink: Drink } | null;
}
export interface Shop {
  tanks: number[];
  plug: number | null;
  brew: number | null;
  seats: (TeaGuest | null)[];
  queue: TeaGuest[];
  cups: TeaCup[];
  readyAt: number | null;
  jam: number[];
  hands: (Hand | null)[];
  sold: number;
  tips: number;
  money: number;
  /** when the last drink was sold */
  soldAt: number;
  left: { seat: number; at: number; guest: TeaGuest; tip: number } | null;
  no: { seat: number; at: number } | null;
  bin: ({ at: number } & Drink) | null;
  /** next order of the row, next id, cups begun and packed, and a counter for chance */
  next: number;
  id: number;
  made: number;
  packs: number;
  dice: number;
  /** helpers of the two shops have luck of their own; the customers are the same */
  side: number;
}

/** how quick and how good somebody is: the helpers here, the teams in the simulation */
export interface Skill { think: readonly [number, number]; right: number; /** × the time the hands need */ hand: number }
export const HELPER: Skill = { think: [2800, 4400], right: 0.82, hand: 1.3 };
/** the hands of somebody practised: hose, one cup, one bag */
const HOSE_MS = 800, CUP_MS = 3400, GIVE_MS = 850, REACH_MS = 400;
/** a helper waits this long before it takes over from somebody whose phone is gone */
export const HELP_AFTER_MS = 3000;

/** No order comes twice among any six in a row: all that can be open at once. */
export function orderRow(seed: string, n = 90): Drink[] {
  const rnd = seededRng(hash32(`${seed}:row`)), row: Drink[] = [], int = (k: number) => Math.floor(rnd() * k);
  while (row.length < n) {
    const d = { tea: int(4), top: int(4), cov: int(3) };
    if (!row.slice(-(SEATS + QUEUE - 1)).some((x) => sameDrink(x, d))) row.push(d);
  }
  return row;
}
function nextGuest(s: Shop, m: Rules): TeaGuest {
  const k = s.next++, d = m.row[k % m.row.length]!;
  return { id: s.id++, tea: d.tea, top: d.top, cov: d.cov, who: null, name: null, avatar: randomAvatar(seededRng(hash32(`${m.seed}:look:${k}`))), sat: null, made: null };
}
export function newShop(m: Rules, side: number): Shop {
  const s: Shop = { tanks: Array(TANKS).fill(TANK_START), plug: null, brew: null, seats: [], queue: [], cups: [], readyAt: null, jam: [0, 0, 0], hands: [null, null, null], sold: 0, tips: 0, money: 0, soldAt: 0, left: null, no: null, bin: null, next: 0, id: 1, made: 0, packs: 0, dice: 0, side };
  for (let i = 0; i < SEATS; i++) s.seats.push({ ...nextGuest(s, m), sat: 0 });
  for (let i = 0; i < QUEUE; i++) s.queue.push(nextGuest(s, m));
  return s;
}

const at = (s: Shop, where: TeaCup["at"]) => s.cups.filter((c) => c.at === where);
/** everybody with an order, whoever stands at the counter first */
export const guests = (s: Shop): TeaGuest[] => [...s.seats.filter((g) => g !== null), ...s.queue];
const open = (s: Shop, d: Drink) => guests(s).find((g) => g.made === null && sameDrink(g, d));
/** the last seconds: nobody new comes */
export const isLate = (m: Rules, t: number) => !m.decider && t >= m.len - TEA_LAST_MS;

// ---------- pupils who order ----------
/** An order nobody has started: no cup for it, and its tea is not being poured right now (the room does not know yet which cup that will be). */
export const untouched = (s: Shop, g: TeaGuest) => g.who === null && g.made === null && g.tea !== s.brew;
export const freePlaces = (s: Shop, m: Rules, t: number): number => (m.decider || isLate(m, t) ? 0 : s.queue.filter((g) => untouched(s, g)).length);
/**
 * A pupil's order takes the place of one of the computer's that nobody has started: one for the same drink if there is one, else the one that came in last
 * (Kho may have filled tanks for those before it). Measured in tea.sim.test.ts: then it changes nothing who orders where. false = no place
 */
export function placeOrder(s: Shop, m: Rules, t: number, who: { id: string; name: string; avatar: string }, d: Drink): boolean {
  const free = freePlaces(s, m, t) ? s.queue.filter((g) => untouched(s, g)) : [];
  const i = s.queue.indexOf((free.find((g) => sameDrink(g, d)) ?? free.at(-1))!);
  if (i < 0) return false;
  s.queue[i] = { id: s.id++, tea: d.tea, top: d.top, cov: d.cov, who: who.id, name: who.name, avatar: who.avatar, sat: null, made: null };
  nudge(s, t);
  return true;
}

// ---------- by hand ----------
/** whose work it is */
export const stationOf = (d: TeaDo): TeaStation => (d.a === "plug" ? "kho" : d.a === "pack" || d.a === "give" ? "giao" : "pha");

export function doIt(s: Shop, m: Rules, d: TeaDo, t: number): TeaNo | null {
  const no = act(s, m, d, t);
  nudge(s, t);
  return no;
}
function act(s: Shop, m: Rules, d: TeaDo, t: number): TeaNo | null {
  switch (d.a) {
    case "plug":
      s.plug = d.tank;
      return null;
    case "pour":
      if (s.tanks[d.tea]! < 1) return "empty";
      s.brew = d.tea;
      return null;
    case "trash": {
      const used = [d.tea, ...(d.top === undefined ? [] : [4 + d.top]), ...(d.cov === undefined ? [] : [8 + d.cov])];
      s.brew = null;
      if (used.some((i) => s.tanks[i]! < 1)) return "empty";
      for (const i of used) s.tanks[i]!--;
      return null;
    }
    case "cup": {
      if (at(s, "tray").length >= TRAY) return "busy";
      // an average: after a hiccup of the line two honest cups may arrive together
      if (s.made * CUP_MIN_MS > t) return "fast";
      const used = tanksOf(d);
      if (used.some((i) => s.tanks[i]! < 1)) return "empty";
      for (const i of used) s.tanks[i]!--;
      s.brew = null;
      s.made++;
      const g = open(s, d), drink = { tea: d.tea, top: d.top, cov: d.cov };
      if (!g) return (s.bin = { at: t, ...drink }), null;
      g.made = s.id++;
      s.cups.push({ id: g.made, ...drink, at: "tray", slot: 0 });
      return null;
    }
    case "pack": {
      const c = s.cups.find((x) => x.id === d.cup && x.at === "belt");
      if (!c) return "gone";
      if (at(s, "mach").length || t < s.jam[2]!) return "busy";
      c.at = "mach";
      s.readyAt = t + PACK_MS;
      s.packs++;
      return null;
    }
    case "give": {
      const c = s.cups.find((x) => x.id === d.cup && x.at === "bag"), k = s.seats.findIndex((g) => g?.id === d.guest), g = s.seats[k];
      if (!c || !g) return "gone";
      if (!sameDrink(c, g)) return (s.no = { seat: k, at: t }), "wrong";
      sell(s, m, c, k, t);
      return null;
    }
  }
}
function sell(s: Shop, m: Rules, c: TeaCup, k: number, t: number) {
  const g = s.seats[k]!;
  // the same drink twice: whoever gets this one leaves the other cup to the other one
  const other = guests(s).find((x) => x !== g && x.made === c.id);
  if (other) other.made = g.made;
  g.made = c.id;
  s.cups = s.cups.filter((x) => x !== c);
  const tip = tipOf(Math.max(0, t - (g.sat ?? t)));
  s.sold++;
  s.soldAt = t;
  s.tips += tip;
  s.money += priceOf(g) + tip;
  s.left = { seat: k, at: t, guest: g, tip };
  const next = s.queue.shift();
  s.seats[k] = next ? { ...next, sat: t + WALK_MS } : null;
  if (!isLate(m, t)) s.queue.push(nextGuest(s, m));
}

// ---------- what a right answer opens ----------
/** null = the handle can be pulled */
export function shut(s: Shop, st: TeaStation, t: number): "stale" | "early" | null {
  if (t < s.jam[TEA_STATIONS.indexOf(st)]!) return "early";
  if (st === "kho") return s.plug !== null && s.tanks[s.plug]! < TANK_FULL ? null : "stale";
  if (st === "pha") return at(s, "tray").length ? null : "stale";
  if (!at(s, "mach").length || at(s, "bag").length >= BAGS) return "stale";
  // as with the cups an average, or a cup and its answer that arrive together after a hiccup would not count
  return t >= s.readyAt! || s.packs * (PACK_MS + TEA_TOO_FAST_MS) <= t ? null : "early";
}
export function gate(s: Shop, st: TeaStation, ok: boolean, t: number) {
  if (!ok) s.jam[TEA_STATIONS.indexOf(st)] = t + JAM_MS[st];
  const last = (c: TeaCup) => void (s.cups = [...s.cups.filter((x) => x !== c), c]);
  if (st === "kho" && ok) s.tanks[s.plug!] = Math.min(TANK_FULL, s.tanks[s.plug!]! + PUMP);
  if (st === "pha" && ok) for (const c of at(s, "tray")) (c.at = "belt"), last(c);
  if (st === "giao")
    for (const c of at(s, "mach")) {
      const taken = new Set(at(s, "bag").map((b) => b.slot));
      if (ok) c.slot = [...Array(BAGS).keys()].find((i) => !taken.has(i))!;
      c.at = ok ? "bag" : "belt";
      s.readyAt = null;
      last(c);
    }
  nudge(s, t);
}

// ---------- the helpers ----------
/** something has changed: whoever had nothing to do looks again */
export function nudge(s: Shop, t: number) {
  for (const h of s.hands) if (h && h.at === null) h.at = t + REACH_MS;
}
/** helpers for a whole match (the simulation); in a room watch.ts says who has one */
export function setHelp(s: Shop, help: readonly boolean[], t: number, wait: number): boolean {
  let did = false;
  help.forEach((on, i) => {
    if (on === !!s.hands[i]) return;
    s.hands[i] = on ? { at: t + wait, job: null } : null;
    if (i === 1) s.brew = null;
    did = true;
  });
  return did;
}
export const nextStep = (s: Shop): number => Math.min(...s.hands.map((h) => h?.at ?? Infinity));
/** Everything the helpers have done by now, each thing at its own time. Returns whether there was anything. */
export function advanceShop(s: Shop, m: Rules, t: number, skill: Skill = HELPER): boolean {
  let did = false;
  for (let guard = 0; guard < 2000; guard++) {
    const next = nextStep(s);
    if (next > Math.min(t, m.len)) break;
    step(s, m, s.hands.findIndex((h) => h?.at === next), next, skill);
    did = true;
  }
  return did;
}
/** how many of the open orders need this tank */
const need = (s: Shop, i: number) => guests(s).filter((g) => g.made === null && tanksOf(g).includes(i)).length;

function step(s: Shop, m: Rules, i: number, t: number, skill: Skill) {
  const h = s.hands[i]!, st = TEA_STATIONS[i]!;
  const rnd = seededRng(hash32(`${m.seed}:${s.side}:${i}:${s.dice++}`));
  const think = () => skill.think[0] + rnd() * (skill.think[1] - skill.think[0]);
  const then = (ms: number | null, job: Hand["job"] = null) => { h.at = ms === null ? null : Math.round(t + ms); h.job = job; };
  if (h.job?.k === "ask") {
    if (shut(s, st, t) === null) gate(s, st, rnd() < skill.right, t);
    return then(Math.max(300, s.jam[i]! - t + 200));
  }
  if (t < s.jam[i]!) return then(s.jam[i]! - t + 200);
  if (st === "kho") {
    const worth = (k: number) => s.tanks[k]! - 1.7 * need(s, k);
    const best = s.tanks.map((_, k) => k).filter((k) => s.tanks[k]! <= TANK_FULL - PUMP).sort((a, b) => worth(a) - worth(b))[0];
    if (best === undefined) return then(null);
    // the hose stays while this tank is not much better off than the neediest
    if (s.plug !== null && s.tanks[s.plug]! <= TANK_FULL - PUMP && worth(s.plug) <= worth(best) + 2) return then(think(), { k: "ask" });
    act(s, m, { a: "plug", tank: best }, t);
    return then(HOSE_MS * skill.hand + think(), { k: "ask" });
  }
  if (st === "pha") {
    const job = h.job, tray = at(s, "tray").length;
    if (job?.k === "brew") {
      const d = job.drink;
      if (!open(s, d)) return act(s, m, { a: "trash", tea: d.tea }, t), then(REACH_MS);
      if (tanksOf(d).some((k) => s.tanks[k]! < 1)) return then(800, job);
      doIt(s, m, { a: "cup", ...d }, t);
      return then(300);
    }
    const waits = at(s, "belt").length + at(s, "mach").length;
    const can = tray < TRAY ? guests(s).filter((g) => g.made === null && tanksOf(g).every((k) => s.tanks[k]! >= 1)) : [];
    // a cup somebody has begun is finished first
    const goal = can.find((g) => g.tea === s.brew) ?? can[0];
    if (tray && (!goal || tray >= 2 || !waits)) return then(300 + think(), { k: "ask" });
    if (!goal) return then(null);
    s.brew = goal.tea;
    return then(CUP_MS * skill.hand * (0.85 + 0.3 * rnd()), { k: "brew", drink: { tea: goal.tea, top: goal.top, cov: goal.cov } });
  }
  if (at(s, "mach").length && at(s, "bag").length < BAGS) return then(Math.max(0, s.readyAt! - t) + 200 + think(), { k: "ask" });
  for (const c of at(s, "bag")) {
    const g = s.seats.filter((x) => x && sameDrink(x, c)).sort((x, y) => x!.sat! - y!.sat!)[0];
    if (!g) continue;
    if (t < g.sat!) return then(g.sat! - t + 200);
    doIt(s, m, { a: "give", cup: c.id, guest: g.id }, t);
    return then(GIVE_MS * skill.hand);
  }
  const belt = at(s, "belt"), first = belt.find((c) => s.seats.some((g) => g && sameDrink(g, c))) ?? belt[0];
  if (!first || at(s, "mach").length) return then(null);
  act(s, m, { a: "pack", cup: first.id }, t);
  then(REACH_MS * skill.hand);
}
