/**
 * Hide-and-seek picker: pure helpers (seeded rng, fairness weights, spot layout, seeker path).
 * Order inside one seek: targets are drawn first, then the path is built around them, from the same rng.
 */
import type { PickHistory, PickerSettings, SeekStep } from "../../protocol.js";
import { clearance, PICKER_MAPS, type P2, type PickerMap } from "./maps.js";
import { headingTo, planLeg, route, sampleLeg, turnTime, wrapPi, type Leg, type Pose } from "./nav.js";

// ---------- rng ----------
/** 32-bit string hash (FNV-1a) for seeds. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small, fast, good enough for fair picks; same seed → same run (replay). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- fairness ----------
export const W_LAST = 0.1;
export const W_RECENT = 0.25;

/** Weight of a player from the host's pick history. Never 0. */
export function pickWeight(name: string, h: PickHistory): number {
  if (h.last.includes(name)) return W_LAST;
  if (h.recent.includes(name)) return W_RECENT;
  return 1;
}

/** Weighted draw of k distinct items (successive draws, without replacement). */
export function weightedSample<T>(items: readonly { item: T; w: number }[], k: number, rnd: () => number): T[] {
  const pool = items.filter((x) => x.w > 0).slice();
  const out: T[] = [];
  while (out.length < k && pool.length) {
    const sum = pool.reduce((a, x) => a + x.w, 0);
    let r = rnd() * sum;
    let i = 0;
    for (; i < pool.length - 1; i++) {
      r -= pool[i]!.w;
      if (r < 0) break;
    }
    out.push(pool[i]!.item);
    pool.splice(i, 1);
  }
  return out;
}

// ---------- spots ----------
export const SPOT_MIN = 6;
export const SPOT_MAX = 12;

/** Spots for a round: the setting, or auto from the player count. */
export function spotCount(setting: number, players: number): number {
  if (setting >= SPOT_MIN) return Math.min(SPOT_MAX, setting);
  return Math.max(SPOT_MIN, Math.min(SPOT_MAX, 4 + Math.ceil(players / 5)));
}

const dist = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------- path ----------
export const PACE_MS = { fast: 12000, cinematic: 20000 } as const;
const HOLD = { glance: 560, listen: 520, search: 1000, fake: 1700, catch: 1150 } as const;
/** fastest cruise the seeker may need, m/s (a sprint for a 1.15 m character) */
export const CRUISE_MAX = 5.4;
const CRUISE_MIN = 1.5;

export function seekDuration(st: PickerSettings, targets: number): number {
  const base = st.durationMs || PACE_MS[st.pace];
  return Math.round(base * (1 + 0.3 * Math.min(4, Math.max(0, targets - 1)) + 0.14 * Math.max(0, targets - 5)));
}

type RawStep = Pick<SeekStep, "spot" | "kind">;
interface Walk {
  /** curve to this stop */
  pts: P2[];
  /** heading before leaving the previous stop */
  h0: number;
  /** seconds it needs on arrival to face the hiding side */
  face: number;
}

/** Heading at a stop: toward the prop's hiding side; a "listen" stop keeps its walking direction. */
const lookAt = (m: PickerMap, spot: number, at: P2): number => {
  const sp = m.spots[spot]!;
  return headingTo(at, { x: (sp.hide.x + sp.x) / 2, z: (sp.hide.z + sp.z) / 2 });
};

/** Spots and slots are fixed points, so every curve between two of them is worth keeping. */
const curves = new WeakMap<PickerMap, Map<string, P2[]>>();
function curve(m: PickerMap, a: P2, b: P2): P2[] {
  let c = curves.get(m);
  if (!c) curves.set(m, (c = new Map()));
  const key = `${a.x},${a.z},${b.x},${b.z}`;
  let pts = c.get(key);
  if (!pts) {
    if (c.size > 400) c.clear();
    c.set(key, (pts = route(m, a, b)));
  }
  return pts;
}

/** Curves between stops. "listen" = halfway to that spot the seeker stops and turns back, so it never arrives there. */
/** one walk after the other, each from where the last one ended */
function walker(m: PickerMap): (st: RawStep) => Walk {
  let at: P2 = m.base;
  let h = m.base.face;
  return (st) => {
    const to = m.spots[st.spot]!.stand;
    let pts = curve(m, at, to);
    if (st.kind === "listen") pts = pts.slice(0, Math.max(3, Math.ceil(pts.length * 0.55)));
    const h0 = h;
    at = pts[pts.length - 1]!;
    const end = headingTo(pts[Math.max(0, pts.length - 4)]!, at);
    h = st.kind === "listen" ? end : lookAt(m, st.spot, at);
    return { pts, h0, face: turnTime(wrapPi(h - end)) };
  };
}
const walks = (m: PickerMap, steps: readonly RawStep[]): Walk[] => steps.map(walker(m));

/** How fast each leg is walked compared with the others: strolls first, hurries when it has an idea. */
const HURRY: Record<SeekStep["kind"], number> = { glance: 0.92, search: 0.85, fake: 0.8, listen: 1.1, catch: 1.25 };

/**
 * Seeker path over the first `n` spots of a map that ends on each target spot in order (distinct spots).
 * Decoys: fast 2–4, cinematic 4–6 in total; they prefer nearby spots, drift toward the target,
 * occasionally backtrack to a spot already checked, and never touch a target spot. Before the last catch it may
 * set off the wrong way, stop to listen and double back. Walks follow real routes at a believable speed.
 */
export function buildPath(m: PickerMap, n: number, targets: readonly number[], pace: PickerSettings["pace"], totalMs: number, rnd: () => number): SeekStep[] {
  const pos = m.spots.slice(0, n).map((s) => s.stand);
  const tset = new Set(targets);
  const free = pos.map((_, i) => i).filter((i) => !tset.has(i));
  let decoys = pace === "fast" ? 2 + Math.floor(rnd() * 3) : 4 + Math.floor(rnd() * 3);
  if (!free.length) decoys = 0;
  // split: every later target gets 1 decoy when possible, the first segment the rest
  const seg: number[] = targets.map((_, i) => (i === 0 ? 0 : decoys > targets.length - 1 ? 1 : 0));
  seg[0] = Math.max(0, decoys - seg.reduce((a, b) => a + b, 0));

  let raw: RawStep[] = [];
  const visited = new Set<number>();
  let cur: P2 = m.base;
  let curSpot = -1;
  targets.forEach((tg, ti) => {
    const T = pos[tg]!;
    const k = seg[ti]!;
    for (let j = 0; j < k; j++) {
      const left = k - j; // decoys still to place in this segment, incl. this one
      const pull = 1 - (left - 1) / Math.max(1, k); // 0 → wander, 1 → close in on the target
      const cand = free.filter((c) => c !== curSpot);
      if (!cand.length) break;
      const w = cand.map((c) => {
        const p = pos[c]!;
        const score = dist(cur, p) * (1 - 0.5 * pull) + dist(p, T) * 0.9 * pull;
        let wt = Math.exp(-score / 1.2);
        if (visited.has(c)) wt *= 0.12; // occasional backtrack
        return { item: c, w: Math.max(wt, 1e-9) };
      });
      const c = weightedSample(w, 1, rnd)[0]!;
      raw.push({ spot: c, kind: "glance" });
      visited.add(c);
      cur = pos[c]!;
      curSpot = c;
    }
    raw.push({ spot: tg, kind: "catch" });
    cur = T;
    curSpot = tg;
  });

  // beats: the decoy right before the first catch is the funny near-miss
  const firstCatch = raw.findIndex((x) => x.kind === "catch");
  if (firstCatch > 0) raw[firstCatch - 1]!.kind = pace === "cinematic" || rnd() < 0.6 ? "fake" : "search";
  const decoyIdx = raw.map((x, i) => (x.kind === "glance" ? i : -1)).filter((i) => i >= 0);
  if (decoyIdx.length >= 2) raw[decoyIdx[Math.floor(rnd() * decoyIdx.length)]!]!.kind = "search";
  // doubling back: it sets off past or away from the last target, stops, listens, turns round
  const lastT = targets[targets.length - 1]!;
  const before = raw.length >= 2 ? raw[raw.length - 2]!.spot : -1;
  const away = free.filter((c) => c !== before && dist(pos[c]!, pos[lastT]!) < 6.5);
  if (away.length && rnd() < (pace === "cinematic" ? 0.85 : 0.45)) {
    const y = weightedSample(away.map((c) => ({ item: c, w: Math.exp(-dist(pos[c]!, pos[lastT]!) / 2) })), 1, rnd)[0]!;
    raw.splice(raw.length - 1, 0, { spot: y, kind: "listen" });
  }

  const vary = raw.map(() => 0.85 + 0.3 * rnd());
  for (;;) {
    const ws = walks(m, raw);
    const time = (c: number) => ws.map((w, i) => planLeg(w.pts, w.h0, Math.min(CRUISE_MAX, c * HURRY[raw[i]!.kind])).dur * 1000);
    const holds = raw.map((x, i) => Math.max(HOLD[x.kind] * vary[i]!, ws[i]!.face * 1000 + 150));
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    const quick = sum(time(CRUISE_MAX));
    // too much ground for the time: shorten the pauses a little, then drop a stop
    if (quick + 0.72 * sum(holds) > totalMs && raw.length > targets.length) {
      const drop = raw.findIndex((x) => x.kind === "listen");
      const min = pace === "fast" ? 2 : 4;
      const nd = raw.filter((x) => x.kind !== "catch" && x.kind !== "listen").length;
      if (drop >= 0) raw = raw.filter((_, i) => i !== drop);
      else if (nd > min || quick + 0.5 * sum(holds) > totalMs) {
        // the stop whose removal saves most ground, sparing the near-miss
        const fake = raw.findIndex((x) => x.kind === "fake");
        let best = -1;
        let save = -Infinity;
        raw.forEach((x, i) => {
          if (x.kind === "catch" || (i === fake && nd > 1)) return;
          const p = i ? pos[raw[i - 1]!.spot]! : m.base;
          const q = pos[raw[i + 1]!.spot]!;
          const g = dist(p, pos[x.spot]!) + dist(pos[x.spot]!, q) - dist(p, q);
          if (g > save) (save = g), (best = i);
        });
        raw = raw.filter((_, i) => i !== best);
        raw = raw.filter((x, i) => i === 0 || x.spot !== raw[i - 1]!.spot);
      } else break;
      continue;
    }
    break;
  }
  const ws = walks(m, raw);
  const time = (c: number) => ws.map((w, i) => planLeg(w.pts, w.h0, Math.min(CRUISE_MAX, c * HURRY[raw[i]!.kind])).dur * 1000);
  const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);
  let holds = raw.map((x, i) => Math.max(HOLD[x.kind] * vary[i]!, ws[i]!.face * 1000 + 150));
  const quick = sum(time(CRUISE_MAX));
  const H = sum(holds);
  if (quick + H > totalMs) holds = holds.map((h, i) => Math.max(ws[i]!.face * 1000 + 40, h * Math.max(0.35, (totalMs - quick) / H)));
  const budget = totalMs - sum(holds);
  let lo = CRUISE_MIN;
  let hi = CRUISE_MAX * 1.3;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (sum(time(mid)) > budget) lo = mid;
    else hi = mid;
  }
  const legs = time(hi);
  // time left over (short walks): longer looks
  const spare = Math.max(0, budget - sum(legs)) / sum(holds);
  const steps: SeekStep[] = [];
  let t = 0;
  raw.forEach((x, i) => {
    t += legs[i]!;
    const hold = holds[i]! * (1 + spare);
    steps.push({ spot: x.spot, at: Math.round(t), hold: Math.floor(hold), kind: x.kind });
    t += hold;
  });
  // land exactly on totalMs
  const last = steps[steps.length - 1];
  if (last) last.hold = Math.max(0, totalMs - last.at);
  return steps;
}

// ---------- the seeker as a function of time ----------
export interface SeekerPose extends Pose {
  /** metres walked since the start of the run: drives the walk cycle */
  dist: number;
  /** index of the step it walks to, or stands at */
  step: number;
  /** seconds since it arrived there; negative while walking */
  held: number;
}
export interface SeekLeg { leg: Leg; start: number; dist0: number }
export interface SeekPlan {
  steps: readonly SeekStep[];
  /** the way to step i; found when it is first asked for, together with those before it */
  leg(i: number): SeekLeg;
  sample(ms: number): SeekerPose;
}

/** The slowest leg that still arrives in `sec`. */
export function fitLeg(pts: P2[], h0: number, sec: number): Leg {
  let lo = 0.2;
  let hi = 9;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (planLeg(pts, h0, mid).dur > sec) lo = mid;
    else hi = mid;
  }
  return planLeg(pts, h0, hi);
}

/** Rebuilds the seeker's whole run from the path the server sent. */
export function seekPlan(m: PickerMap, steps: readonly SeekStep[]): SeekPlan {
  const next = walker(m), legs: SeekLeg[] = [];
  /** ms at which it sets off for step i */
  const off = (i: number) => (i ? steps[i - 1]!.at + steps[i - 1]!.hold : 0);
  let d = 0;
  const legOf = (k: number) => {
    for (let i = legs.length; i <= k; i++) {
      const w = next(steps[i]!), leg = fitLeg(w.pts, w.h0, (steps[i]!.at - off(i)) / 1000);
      legs.push({ leg, start: off(i) / 1000, dist0: d });
      d += leg.s[leg.s.length - 1]!;
    }
    return legs[k]!;
  };
  const sample = (ms: number): SeekerPose => {
    const t = ms / 1000;
    if (t < 0 || !steps.length) return { x: m.base.x, z: m.base.z, h: m.base.face, v: 0, s: 0, w: 0, dist: 0, step: 0, held: -1 };
    let i = 0;
    while (i < steps.length - 1 && t >= off(i + 1) / 1000) i++;
    const { leg, start, dist0 } = legOf(i);
    const st = steps[i]!;
    const held = t - st.at / 1000;
    const p = sampleLeg(leg, Math.min(t - start, leg.dur));
    if (held < 0) return { ...p, dist: dist0 + p.s, step: i, held };
    if (st.kind === "listen") return { ...p, v: 0, dist: dist0 + p.s, step: i, held };
    // turn to the hiding side while settling
    const a = wrapPi(lookAt(m, st.spot, p) - p.h);
    const T = Math.min(turnTime(a), st.hold / 1000);
    const k = T > 0 ? Math.min(1, held / T) : 1;
    return { ...p, h: p.h + a * k * k * (3 - 2 * k), v: 0, w: T > 0 ? (a * 6 * k * (1 - k)) / T : 0, dist: dist0 + p.s, step: i, held };
  };
  return { steps, leg: legOf, sample };
}

// ---------- manual seeker ----------
/**
 * Where the crowd stands: well spaced points on open floor, farthest-first from a fixed start, so any count is spread out.
 * The lobby crowd and the manual shadows use them.
 */
const slotCache = new WeakMap<PickerMap, P2[]>();
export const SLOT_COUNT = 80;
export function crowdSlots(m: PickerMap): P2[] {
  let out = slotCache.get(m);
  if (out) return out;
  const cand: P2[] = [];
  const b = m.bounds;
  for (let z = b.z0 + 0.35; z <= b.z1 - 0.3; z += 0.24)
    for (let x = b.x0 + 0.35; x <= b.x1 - 0.3; x += 0.24) {
      if (clearance(m, x, z) < 0.38 || dist({ x, z }, m.base) < 0.85) continue;
      // hidden behind a prop from the audience's side: skip, or the name and the shadow can't be seen
      if (m.spots.some((s) => Math.abs(x - s.x) < 1 && z < s.z && z > s.z - 0.35 - s.h)) continue;
      if (m.occluders?.some((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1)) continue;
      cand.push({ x, z });
    }
  // rows count for more: the audience looks along z, so equal spacing on screen needs more depth
  const D = (p: P2, q: P2) => Math.hypot(p.x - q.x, (p.z - q.z) * 0.8);
  out = [];
  const near = cand.map((p) => D(p, { x: 0, z: 0 }));
  let k = near.indexOf(Math.min(...near));
  const gap = cand.map(() => Infinity);
  while (out.length < SLOT_COUNT && k >= 0) {
    const p = cand[k]!;
    out.push(p);
    let best = -1;
    let bd = 0;
    cand.forEach((q, i) => {
      gap[i] = Math.min(gap[i]!, D(p, q));
      if (gap[i]! > bd) (bd = gap[i]!), (best = i);
    });
    k = best;
  }
  slotCache.set(m, out);
  return out;
}

/** The seeker stops at arm's length in front of a shadow. */
export function slotStand(m: PickerMap, slot: number): P2 {
  const p = crowdSlots(m)[slot]!;
  let best: P2 = p;
  let bs = -Infinity;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const q = { x: p.x + Math.sin(a) * 0.72, z: p.z + Math.cos(a) * 0.72 };
    const s = Math.min(clearance(m, q.x, q.z), 0.45) - 0.25 * Math.abs(Math.cos(a)); // beside it, so both are seen
    if (s > bs) (bs = s), (best = q);
  }
  return best;
}

export const MANUAL_GRAB_MS = 1100;
/** Walk from the base or the previous shadow to a picked one. */
export function manualLeg(m: PickerMap, from: number | null, slot: number): Leg {
  const a: P2 = from === null ? m.base : slotStand(m, from);
  const h0 = from === null ? m.base.face : headingTo(a, crowdSlots(m)[from]!);
  return planLeg(curve(m, a, slotStand(m, slot)), h0, 3.6);
}

export function drawCaught<T extends { name: string }>(hidden: readonly T[], catches: number, history: PickHistory, rnd: () => number): T[] {
  return weightedSample(hidden.map((h) => ({ item: h, w: pickWeight(h.name, history) })), Math.min(catches, hidden.length), rnd);
}

/** Targets first (weighted, distinct players), then the path. */
export function planSeek(
  hidden: readonly { id: string; name: string; spot: number }[],
  n: number,
  st: PickerSettings,
  history: PickHistory,
  seed: number,
): { caught: { id: string; name: string; spot: number }[]; path: SeekStep[]; totalMs: number } {
  const rnd = rng(seed);
  const picked = drawCaught(hidden, st.catches, history, rnd);
  const spots: number[] = [];
  for (const p of picked) if (!spots.includes(p.spot)) spots.push(p.spot);
  const totalMs = seekDuration(st, spots.length);
  return { caught: picked, path: buildPath(PICKER_MAPS[st.map], n, spots, st.pace, totalMs, rnd), totalMs };
}
