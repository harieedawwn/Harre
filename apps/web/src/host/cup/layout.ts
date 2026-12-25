/**
 * Where everything in the tree stands (canvas px of the Stage). Two halves run to the final in the middle; a place keeps its row and its
 * column for the whole tournament, only the columns breathe: the round that is played gets the room, the ones before it give it.
 * No DOM here: `measure` gives the width of a word at 100 px, so the check script and the page agree.
 */
import type { CupMatch, CupPlace, CupSide } from "@harre/core";

export type Measure = (word: string) => number;
export interface Spot {
  /** `r.i.a`, `r.i.b`, `3a`, `3b` or `top` */
  key: string;
  who: CupSide | null;
  /** the portrait's frame */
  x: number; y: number; f: number;
  /** the name: its box, its size and its lines */
  name: { x: number; y: number; w: number; h: number; px: number; align: "left" | "right" | "center"; lines: string[] };
}
export interface Way { key: string; from: string; to: string; pts: [number, number][] }
export interface Plan { spots: Map<string, Spot>; ways: Way[]; third: { x: number; y: number } | null }
export interface TreeIn { rounds: readonly { matches: readonly CupMatch[] }[]; third: CupMatch | null; champion: CupSide | null; at: CupPlace; names: ReadonlyMap<string, string>; W: number; H: number; min: number }

export const keyOf = (p: CupPlace, side: "a" | "b", rounds: number) => (p.r === rounds ? `3${side}` : `${p.r}.${p.i}.${side}`);
/** where the winner of a duel goes; the third place leads nowhere */
export const nextOf = (p: CupPlace, rounds: number) => (p.r === rounds ? null : p.r === rounds - 1 ? "top" : `${p.r + 1}.${p.i >> 1}.${p.i % 2 ? "b" : "a"}`);

const LH = 1.14, GAP = 6;
/** how much closer the two of a duel stand to each other */
const near2 = (sp: number) => (sp < 60 ? 0 : Math.min(8, sp * 0.03));
/** greedy lines at `px`; a word wider than the box is cut into pieces */
function wrap(text: string, px: number, w: number, m: Measure): string[] {
  const of = (s: string) => (m(s) * px) / 100, out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && of(`${line} ${word}`) <= w) { line += ` ${word}`; continue; }
    if (line) out.push(line);
    line = word;
    while (of(line) > w && line.length > 1) {
      let n = line.length - 1;
      while (n > 1 && of(line.slice(0, n)) > w) n--;
      out.push(line.slice(0, n));
      line = line.slice(n);
    }
  }
  return [...out, line];
}
/** a name looks broken when a word is cut: only one of more than 12 letters may be */
const whole = (text: string, lines: string[]) => { const w = text.split(/\s+/); return w.some((x) => x.length > 12) || lines.every((l) => l.split(" ").every((x) => w.includes(x))); };
/** the largest size at which all of these fit into w × h */
function sizeFor(texts: string[], w: number, h: number, base: number, min: number, m: Measure): number {
  for (let px = base; px > min; px--) if (texts.every((t) => { const l = wrap(t, px, w, m); return l.length * px * LH <= h && whole(t, l); })) return px;
  return min;
}
/** the narrowest box in which a name stands in so many lines at `px` */
function widthFor(texts: string[], px: number, lines: number, m: Measure): number {
  let lo = px * 2, hi = Math.max(lo, ...texts.map((t) => (m(t) * px) / 100)) + 2;
  while (hi - lo > 2) { const w = (lo + hi) / 2; if (texts.every((t) => { const l = wrap(t, px, w, m); return l.length <= lines && whole(t, l); })) hi = w; else lo = w; }
  return Math.ceil(hi);
}

/** a tree of 32 has no room for "Hoàng Phương Uyên": "H. P. Uyên"; the line on top says the whole name */
function compact(names: ReadonlyMap<string, string>): Map<string, string> {
  const short = (n: string) => {
    if (n.length <= 12 && n.split(/\s+/).every((x) => x.length <= 10)) return n;
    const w = n.split(/\s+/), k = w.length > 1 && !/\p{L}/u.test(w.at(-1)!) ? 2 : 1, end = w.slice(-k).join(" ");
    return [...w.slice(0, -k).map((x) => `${[...x][0]!.toUpperCase()}.`), end.length > 10 && k === 1 ? `${end.slice(0, 9)}…` : end].join(" ");
  };
  return new Map([...names].map(([id, n]) => [id, short(n)]));
}

export function plan(t: TreeIn, m: Measure): Plan {
  if (t.rounds.length > 4) t = { ...t, names: compact(t.names) };
  // the names come first: the middle gives way a little when they do not fit
  for (const k of [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.53]) { const p = lay(t, m, k); if (p) return p; }
  return lay(t, m, 0.47, true)!;
}
function lay(t: TreeIn, m: Measure, squeeze: number, force = false): Plan | null {
  const { rounds, W, H, min } = t, R = rounds.length, cols = R - 1, edge = W < 1000 ? 16 : 36;
  const spots = new Map<string, Spot>(), ways: Way[] = [];
  const word = (x: CupSide | null) => (x ? (t.names.get(x.id) ?? x.name) : "");
  const stage = Math.min(t.at.r, R - 1), third = !!t.third;

  // ---------- the middle: it grows as the tournament comes to it ----------
  const near = R - 1 - stage, small = R <= 3 ? 1 : R === 4 ? 0.95 : 0.88; // 0 = the final is on
  const foot = third ? 34 + 2 * min * LH + 8 + Math.max(54, H * 0.075) : 0, room = H - foot, grow = near <= 0 ? 1 : near === 1 ? 0.86 : 0.74;
  const portrait = W < H, cap = (portrait ? 0.2 : 0.3) * W * (cols ? 1 : 1.2);
  const top = squeeze * Math.min(cap, room * 0.42 * grow * small), pair = squeeze * Math.min(cap * 0.74, room * 0.29 * grow * small);
  const mid = Math.max(top, pair * 2 + 56) + 16;

  // ---------- the columns of one half, from the edge to the middle ----------
  const avail = (W - mid) / 2 - edge, rows = 2 ** cols;
  /** in a crowded round that is over, the place before it already says the name */
  const said = (x: CupSide | null, r: number, i: number, side: "a" | "b") => { const f = r && r < stage && H / (rows / 2 ** r) < 150 ? rounds[r - 1]!.matches[i * 2 + (side === "b" ? 1 : 0)]! : null; return !!f && f.by !== "bye" && f.winner !== null && (f.winner ? f.b : f.a)!.id === x?.id; };
  const col = Array.from({ length: cols }, (_, r) => {
    const people = [...new Set(rounds[r]!.matches.flatMap((x, i) => (x.by === "bye" ? [] : (["a", "b"] as const).filter((k) => x[k] && !said(x[k], r, i, k)).map((k) => word(x[k])))))];
    const used = rounds[r]!.matches.some((x) => x.by !== "bye"), sp = H / (rows / 2 ** r), now = r === stage;
    return { people, used, sp, h: sp - GAP - 2 * near2(sp), now, beside: sp < 86 || (now && sp < 160), w: 0, /** width of its names at the smallest size */ need: 0 };
  });
  const wire = Math.max(18, Math.min(44, avail * 0.05)), n = col.filter((c) => c.used).length;
  /** face and name of a column: the smallest that is still read, and what it would like */
  const face = (c: (typeof col)[number], px: number, lines: number, big: number) => {
    const h = c.h;
    if (!c.people.length) return Math.min(h, 72 * big, avail / (n + 1));
    return c.beside ? Math.min(h, 104 * big) : Math.max(30, Math.min(h - lines * px * LH - 6, 190 * big));
  };
  const least = col.map((c) => {
    if (!c.used) return 0;
    const lines = c.beside ? Math.max(1, Math.min(2, Math.floor((c.h) / (min * LH)))) : 2, f = Math.min(face(c, min, lines, 1), squeeze < 0.7 ? 34 : 56), w = c.people.length ? (c.need = widthFor(c.people, min, lines, m)) : 0;
    return !c.people.length ? Math.min(f, 40) : c.beside ? f + 11 + w : Math.max(f, w);
  });
  const want = col.map((c, r) => {
    if (!c.used) return 0;
    const px = c.now ? 36 : 25, big = c.now ? 1 : 0.6, f = face(c, px, 1, big), w = c.people.length ? widthFor(c.people, px, 1, m) : 0;
    return Math.max(least[r]!, !c.people.length ? f : c.beside ? f + 10 + w : Math.max(f, w));
  });
  let left = avail - n * wire - least.reduce((a, b) => a + b, 0);
  col.forEach((c, r) => (c.w = least[r]!));
  const give = (r: number, max: number) => { const x = Math.max(0, Math.min(left, max)); col[r]!.w += x; left -= x; };
  if (stage < cols) give(stage, want[stage]! - least[stage]!);
  for (let r = cols - 1; r >= 0; r--) if (r !== stage && col[r]!.used) give(r, (want[r]! - least[r]!) * (r < stage ? 0.6 : 1));
  if (left < 0 && !force) return null;
  if (left < 0) { const k = (avail - n * wire) / (avail - n * wire - left); col.forEach((c) => (c.w *= k)); left = 0; }
  const more = n ? left / n : 0; // what nobody needs goes to the lines

  const put = (key: string, who: CupSide | null, x: number, y: number, f: number, name: Omit<Spot["name"], "lines" | "px">, base: number, of = m, mute = false) => {
    const text = mute ? "" : word(who), px = sizeFor(text ? [text] : [], name.w, name.h, base, min, of);
    spots.set(key, { key, who, x, y, f, name: { ...name, px, lines: text ? wrap(text, px, name.w, of) : [] } });
  };
  let x0 = edge;
  const out: number[] = [];
  col.forEach((c, r) => {
    if (!c.used) { out[r] = x0; return; }
    const h = c.h, name1 = c.beside ? 0 : Math.min(h * 0.64, (c.people.length ? 2 : 0) * Math.max(min, Math.min(34, c.sp * 0.13)) * LH);
    const base = c.now ? 40 : 27;
    const f = c.beside ? Math.min(h, top * 0.85, c.now ? 104 : 72, c.w * 0.45, Math.max(24, c.w - 11 - c.need)) : Math.min(c.w, top * 0.85, face(c, 0, 0, c.now ? 1 : 0.7), h - name1 - 4);
    // one size of letters in a column
    const nw = c.beside ? c.w - f - 10 : c.w, nh = c.beside ? h : name1, px = sizeFor(c.people, nw, nh, base, min, m);
    rounds[r]!.matches.forEach((match, i) => {
      if (match.by === "bye") return;
      for (const side of ["a", "b"] as const) {
        const half = rounds[r]!.matches.length / 2, right = i >= half, row = (right ? i - half : i) * 2 + (side === "b" ? 1 : 0);
        // the two of a duel stand a little closer to each other than to the next pair
        const cy = (row + 0.5) * c.sp + (side === "a" ? 1 : -1) * near2(c.sp);
        const mute = said(match[side], r, i, side), text = c.beside ? 0 : wrap(word(match[side]) || "", px, nw, m).length * px * LH, tall = c.beside ? f : f + (match[side] && !mute ? 4 + text : 0);
        const lx = right ? W - x0 - c.w : x0, fx = c.beside ? (right ? lx + c.w - f : lx) : lx + (c.w - f) / 2, fy = cy - tall / 2;
        put(`${r}.${i}.${side}`, match[side], fx, fy, f, c.beside ? { x: right ? lx : lx + f + 10, y: cy - h / 2, w: nw, h, align: right ? "right" : "left" } : { x: lx, y: fy + f + 4, w: nw, h: nh, align: "center" }, px, m, mute);
      }
    });
    out[r] = x0 + c.w;
    x0 += c.w + wire + more;
  });

  // ---------- final, champion, third place ----------
  const cx = W / 2, last = rounds[R - 1]!.matches[0]!, big = Math.max(min, Math.min(46, pair * 0.2)), topH = Math.max(2 * min, Math.min(64, top * 0.2)) * LH;
  const sum = top + topH + pair + 2 * big * LH, air = Math.max(16, (room - sum) / 3), ty = Math.min(air * 0.4, 24), py = Math.min(room - pair - 2 * big * LH - 6, ty + top + topH + Math.max(26, air * 1.3));
  put("top", t.champion, cx - top / 2, ty, top, { x: cx - mid / 2, y: ty + top + 4, w: mid, h: topH, align: "center" }, 60, (w) => m(w) * 1.24); // the display cut is wider
  const px2 = pair / 2 + 28;
  (["a", "b"] as const).forEach((side, k) => put(`${R - 1}.0.${side}`, last[side], cx + (k ? px2 : -px2) - pair / 2, py, pair, { x: cx + (k ? px2 : -px2) - px2 + 3, y: py + pair + 5, w: px2 * 2 - 6, h: 2 * big * LH, align: "center" }, big));
  let tri: Plan["third"] = null;
  if (t.third) {
    const y = room + 4, f = foot - 34 - 2 * min * LH - 8, dx = Math.max(f / 2 + 26, mid / 4);
    tri = { x: cx, y };
    (["a", "b"] as const).forEach((side, k) => put(`3${side}`, t.third![side], cx + (k ? dx : -dx) - f / 2, y + 34, f, { x: cx + (k ? dx : -dx) - dx + 3, y: y + 34 + f + 3, w: dx * 2 - 6, h: 2 * min * LH + 1, align: "center" }, 27));
  }

  // ---------- the lines ----------
  rounds.forEach(({ matches }, r) => matches.forEach((match, i) => {
    if (match.by === "bye") return;
    for (const side of ["a", "b"] as const) {
      const from = spots.get(`${r}.${i}.${side}`)!, to = nextOf({ r, i }, R)!, b = spots.get(to)!, yc = from.y + from.f / 2;
      let pts: Way["pts"];
      if (r === R - 1) {
        const s = side === "a" ? 1 : -1;
        pts = [[from.x + (s > 0 ? from.f : 0), yc], [cx, yc], [cx, b.name.y + (t.champion ? b.name.lines.length * b.name.px * LH : 40) + 6]];
      } else {
        const right = i >= matches.length / 2, c = col[r]!, w = c.beside && match[side] ? c.w : 0;
        const beg = c.beside ? (right ? W - out[r]! : out[r]!) : right ? from.x : from.x + from.f, end = right ? b.x + b.f : b.x;
        // a column whose names stand beside the portraits: the line begins behind the name
        const a = c.beside && !w ? (right ? from.x : from.x + from.f) : beg, elbow = right ? W - out[r]! - (wire + more) * 0.5 : out[r]! + (wire + more) * 0.5;
        pts = [[a, yc], [elbow, yc], [elbow, b.y + b.f / 2], [end, b.y + b.f / 2]];
      }
      ways.push({ key: `${r}.${i}.${side}`, from: `${r}.${i}.${side}`, to, pts });
    }
  }));
  return { spots, ways, third: tri };
}
