/**
 * Thousands of matches with teams of made-up players: is it fair, and does it matter who orders where?
 * Measured once with 15,000 to 30,000 each (2027-01-01; share won by the shop on the left): nobody orders 49.8 %, three friends order all sorts of drinks there 49.9 %,
 * twelve 49.6 %, three who keep ordering one and the same drink 47.9 % (as many cups, but tips decide the equal matches and one tank runs dry). So an
 * order never helps, and only that last trick costs a little.
 */
import { describe, expect, it } from "vitest";
import { sameDrink, TEA_LEN_MS, type Drink } from "./rules.js";
import { advanceShop, freePlaces, guests, HELPER, newShop, nextStep, orderRow, placeOrder, setHelp, type Rules, type Shop, type Skill } from "./shop.js";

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
