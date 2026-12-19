/**
 * Hide-and-seek picker: pure helpers (seeded rng, fairness weights, spot layout, seeker path).
 * Order inside one seek: targets are drawn first, then the path is built around them, from the same rng.
 */
import type { PickHistory, PickerSettings, SeekStep } from "../../protocol.js";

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

// ---------- layout ----------
export const SPOT_MIN = 6;
export const SPOT_MAX = 12;

/** Spots for a round: the setting, or auto from the player count. */
export function spotCount(setting: number, players: number): number {
  if (setting >= SPOT_MIN) return Math.min(SPOT_MAX, setting);
  return Math.max(SPOT_MIN, Math.min(SPOT_MAX, 4 + Math.ceil(players / 5)));
}

export interface SpotPos {
  x: number;
  y: number;
}
/** Seeker enters from the bottom centre of the 1600×900 stage. */
export const SEEKER_START: SpotPos = { x: 800, y: 980 };

/**
 * Spot centres on the 1600×900 stage (header above y 200). Staggered rows like a set seen from the front;
 * deterministic per n, so host and core agree.
 */
export function spotLayout(n: number): SpotPos[] {
  const rows = n <= 7 ? 2 : 3;
  const per = Array.from({ length: rows }, (_, r) => Math.floor(n / rows) + (r < n % rows ? 1 : 0));
  const top = 300;
  const bottom = 770;
  const out: SpotPos[] = [];
  per.forEach((cnt, r) => {
    const y = top + ((bottom - top) * r) / (rows - 1);
    const span = 1280;
    for (let i = 0; i < cnt; i++) {
      const jitter = ((hash32(`${n}:${r}:${i}`) % 41) - 20) * 1.2;
      const x = 160 + (span * (i + 0.5)) / cnt + (r % 2 ? 36 : -36);
      out.push({ x: Math.round(x), y: Math.round(y + jitter) });
    }
  });
  return out;
}

const dist = (a: SpotPos, b: SpotPos) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- path ----------
export const PACE_MS = { fast: 12000, cinematic: 20000 } as const;
const HOLD = { glance: 520, search: 1000, fake: 1500, catch: 900 } as const;

export function seekDuration(st: PickerSettings, targets: number): number {
  const base = st.durationMs || PACE_MS[st.pace];
  return Math.round(base * (1 + 0.3 * Math.max(0, targets - 1)));
}

/**
 * Seeker path over `n` spots that ends on each target spot in order (distinct spots).
 * Decoys: fast 2–4, cinematic 4–6 in total; they prefer nearby spots, drift toward the target,
 * occasionally backtrack to a spot already checked, and never touch a target spot.
 */
export function buildPath(n: number, targets: readonly number[], pace: PickerSettings["pace"], totalMs: number, rnd: () => number): SeekStep[] {
  const pos = spotLayout(n);
  const tset = new Set(targets);
  const free = pos.map((_, i) => i).filter((i) => !tset.has(i));
  let decoys = pace === "fast" ? 2 + Math.floor(rnd() * 3) : 4 + Math.floor(rnd() * 3);
  if (!free.length) decoys = 0;
  // split: every later target gets 1 decoy when possible, the first segment the rest
  const seg: number[] = targets.map((_, i) => (i === 0 ? 0 : decoys > targets.length - 1 ? 1 : 0));
  seg[0] = Math.max(0, decoys - seg.reduce((a, b) => a + b, 0));

  const raw: { spot: number; kind: SeekStep["kind"] }[] = [];
  const visited = new Set<number>();
  let cur: SpotPos = SEEKER_START;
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
        const score = dist(cur, p) * (1 - 0.6 * pull) + dist(p, T) * 0.9 * pull;
        let wt = Math.exp(-score / 260);
        if (visited.has(c)) wt *= 0.12; // occasional backtrack
        return { item: c, w: Math.max(wt, 1e-6) };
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
  if (firstCatch > 0) raw[firstCatch - 1]!.kind = pace === "cinematic" || rnd() < 0.5 ? "fake" : "search";
  const decoyIdx = raw.map((x, i) => (x.kind === "glance" ? i : -1)).filter((i) => i >= 0);
  if (decoyIdx.length >= 2) raw[decoyIdx[Math.floor(rnd() * decoyIdx.length)]!]!.kind = "search";

  // timing: walks ∝ (180 ms + distance), holds per kind with ±15% variation; scaled to totalMs
  let at: SpotPos = SEEKER_START;
  const walks = raw.map((x) => {
    const d = dist(at, pos[x.spot]!);
    at = pos[x.spot]!;
    return 180 + d;
  });
  const holds = raw.map((x) => HOLD[x.kind] * (0.85 + 0.3 * rnd()));
  const H = holds.reduce((a, b) => a + b, 0);
  const W = walks.reduce((a, b) => a + b, 0);
  let hk = 1;
  let wk = (totalMs - H) / W;
  if (wk < 0.4 * (totalMs / (H + W))) {
    // too many stops for the time: squeeze holds and walks alike
    hk = wk = totalMs / (H + W);
  }
  const steps: SeekStep[] = [];
  let t = 0;
  raw.forEach((x, i) => {
    t += walks[i]! * wk;
    const hold = Math.round(holds[i]! * hk);
    steps.push({ spot: x.spot, at: Math.round(t), hold, kind: x.kind });
    t += hold;
  });
  // land exactly on totalMs
  const last = steps[steps.length - 1];
  if (last) last.hold = Math.max(0, totalMs - last.at);
  return steps;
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
  const picked = weightedSample(
    hidden.map((h) => ({ item: h, w: pickWeight(h.name, history) })),
    Math.min(st.catches, hidden.length),
    rnd,
  );
  const spots: number[] = [];
  for (const p of picked) if (!spots.includes(p.spot)) spots.push(p.spot);
  const totalMs = seekDuration(st, spots.length);
  return { caught: picked, path: buildPath(n, spots, st.pace, totalMs, rnd), totalMs };
}
