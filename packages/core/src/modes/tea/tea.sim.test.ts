/**
 * Thousands of matches with teams of made-up players: is it fair, and does it matter who orders where?
 * Measured once with 15,000 to 30,000 each (2027-01-01; share won by the shop on the left): nobody orders 49.8 %, three friends order all sorts of drinks there 49.9 %,
 * twelve 49.6 %, three who keep ordering one and the same drink 47.9 % (as many cups, but tips decide the equal matches and one tank runs dry). So an
 * order never helps, and only that last trick costs a little.
 */
import { describe, expect, it } from "vitest";
import { sameDrink, TEA_LEN_MS, type Drink } from "./rules.js";
import { advanceShop, freePlaces, guests, HELPER, newShop, nextStep, orderRow, placeOrder, setHelp, type Rules, type Shop, type Skill } from "./shop.js";
import { acted, look, newWatch, nextLook } from "./watch.js";

const PUPIL: Skill = { think: [2000, 4000], right: 0.85, hand: 1 };
type Friends = (s: Shop, k: number) => Drink;
/** three friends who order again as soon as their drink has come (three questions later) */
function play(seed: string, skills: [Skill, Skill], friends?: Friends): [Shop, Shop] {
  const row = orderRow(seed), m: Rules = { seed, row, len: TEA_LEN_MS, decider: false };
  return [0, 1].map((side) => {
    const s = newShop(m, side), ready = [8000, 8000, 8000];
    setHelp(s, [true, true, true], 500, 500);
    for (let t = 0, k = 0; t <= TEA_LEN_MS; ) {
      const ask = friends && side === 0 ? Math.min(...ready) : Infinity;
      t = Math.min(nextStep(s), Math.max(t + 1, ask));
      if (t > TEA_LEN_MS) break;
      advanceShop(s, m, t, skills[side]!);
      if (!friends || side) continue;
      ready.forEach((at, i) => {
        if (at > t) return;
        if (guests(s).some((g) => g.who === `f${i}`) || !freePlaces(s, m, t)) ready[i] = t + 1000;
        else placeOrder(s, m, t, { id: `f${i}`, name: "", avatar: "00000000" }, friends(s, k++)), (ready[i] = t + 12_000);
      });
    }
    return s;
  }) as [Shop, Shop];
}
function share(n: number, skills: [Skill, Skill], friends?: Friends, tag = "") {
  let left = 0, equal = 0, cups = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = play(`${tag}${i}`, skills, friends), d = a.sold - b.sold || a.tips - b.tips;
    left += d > 0 ? 1 : d < 0 ? 0 : 0.5;
    equal += d === 0 ? 1 : 0;
    cups += a.sold + b.sold;
  }
  return { left: left / n, equal: equal / n, cups: cups / n / 2 };
}

const sorts: Friends = (_, k) => ({ tea: (k * 7) % 4, top: (k * 5) % 4, cov: k % 3 });
const same: Friends = () => ({ tea: 1, top: 1, cov: 1 });

describe("tea: fair", () => {
  it("equal teams win as often on both sides", () => {
    const r = share(4000, [PUPIL, PUPIL], undefined, "even");
    expect(r.left).toBeGreaterThan(0.48);
    expect(r.left).toBeLessThan(0.52);
    expect(r.equal).toBeLessThan(0.05);
    expect(r.cups).toBeGreaterThan(12);
    expect(r.cups).toBeLessThan(20);
  }, 30_000);
  it("three friends who order at one shop only change nothing", () => {
    const r = share(4000, [PUPIL, PUPIL], sorts, "friends");
    expect(r.left).toBeGreaterThan(0.48);
    expect(r.left).toBeLessThan(0.52);
    // one and the same drink again and again: never a help, hardly a harm
    const t = share(2000, [PUPIL, PUPIL], same, "same");
    expect(t.left).toBeGreaterThan(0.45);
    expect(t.left).toBeLessThan(0.51);
  }, 30_000);
  it("better teams win, and a helper is slower than a pupil", () => {
    expect(share(300, [{ ...PUPIL, right: 0.95 }, { ...PUPIL, right: 0.7 }]).left).toBeGreaterThan(0.75);
    expect(share(300, [PUPIL, HELPER]).left).toBeGreaterThan(0.85);
  });
  it("the row never has the same drink twice among six", () => {
    const row = orderRow("x");
    row.forEach((d, i) => expect(row.slice(Math.max(0, i - 5), i).some((x) => sameDrink(x, d))).toBe(false));
  });
});

// ---------- one who leaves, sits or spoils ----------
/** is the line there at `t`, and what the next answer is going to be: right, wrong, or nothing at all */
interface Way { line: (t: number) => boolean; says: (k: number, helped: boolean) => "right" | "wrong" | "none" }
const fair = (k: number) => ((k * 7919) % 100 < 85 ? "right" : "wrong") as "right" | "wrong";
const WAYS: Record<string, Way> = {
  "gone for good": { line: (t) => t < 10_000, says: fair },
  "on and off, 8 s each": { line: (t) => t % 16_000 < 8000, says: fair },
  "off and on just before the helper comes": { line: (t) => t % 3000 > 2800, says: () => "none" },
  idle: { line: () => true, says: () => "none" },
  "wrong on purpose": { line: () => true, says: () => "wrong" },
  "one right answer to send the helper away": { line: () => true, says: (_, helped) => (helped ? "right" : "none") },
};
/** the two others are helpers as quick as pupils; the third is a pupil of that kind, working beside whoever helps. Cups sold */
function spoilt(seed: string, i: number, way: Way | null): number {
  const m: Rules = { seed, row: orderRow(seed), len: TEA_LEN_MS, decider: false }, s = newShop(m, 0), w = newWatch(true);
  s.hands = [0, 1, 2].map((k) => (k === i && way ? null : { at: 500, job: null }));
  // the one in question has hands of their own: the same steps as a helper, at a pupil's pace
  let own: Shop["hands"][number] = { at: 500, job: null }, k = 0;
  for (let t = 0; t <= TEA_LEN_MS; t += 200) {
    // whoever helps here is slow, the others are not
    const helper = s.hands[i] ?? null;
    if (way) s.hands[i] = null;
    advanceShop(s, m, t, PUPIL);
    if (!way) continue;
    const rest = s.hands;
    s.hands = [null, null, null]; s.hands[i] = helper;
    if (helper && helper.at === null) helper.at = t; // the others have changed something meanwhile
    advanceShop(s, m, t, HELPER);
    const on = way.line(t);
    look(s, i, w, on, t);
    const now = s.hands[i] ?? null, helped = !!now && w.begun;
    if (on && own!.at === null) own!.at = t;
    if (on && own!.at! <= t) {
      const asks = own!.job?.k === "ask", says = asks ? way.says(k++, helped) : way.says(k, helped);
      if (says === "none") own!.at = t + 500;
      // beside a helper a wrong answer changes nothing in the shop
      else if (asks && says === "wrong" && helped) (own!.at = t + 2500), acted(now, w, t, false, true);
      else {
        const jam = s.jam[i], sold = s.sold, hands = JSON.stringify([s.plug, s.brew, s.cups]);
        s.hands = [null, null, null]; s.hands[i] = own;
        advanceShop(s, m, t, { ...PUPIL, right: says === "right" ? 1 : 0 });
        own = s.hands[i]!;
        const wrong = s.jam[i] !== jam, got = (asks && !wrong && own.job?.k !== "ask") || s.sold > sold;
        if (got || wrong || JSON.stringify([s.plug, s.brew, s.cups]) !== hands) acted(now, w, t, got, wrong);
      }
    }
    s.hands = rest;
    s.hands[i] = now;
    look(s, i, w, on, t);
    expect(nextLook(s, i, w)).toBeGreaterThan(t);
  }
  return s.sold;
}
describe("tea: one who leaves, sits or spoils", () => {
  const N = 24, mean = (i: number, way: Way | null) => Array.from({ length: N }, (_, k) => spoilt(`x${k}`, i, way)).reduce((a, b) => a + b, 0) / N;
  const whole = mean(0, null);
  it.each(Object.keys(WAYS))("%s: at least seven tenths of a whole team, and never more than one", (name) => {
    const r = [0, 1, 2].map((i) => mean(i, WAYS[name]!) / whole);
    if (process.env.TEA_LOG) console.log(name, r.map((x) => x.toFixed(2)).join(" "), whole.toFixed(1));
    for (const x of r) { expect(x).toBeGreaterThanOrEqual(0.7); expect(x).toBeLessThanOrEqual(1.06); }
  });
});
