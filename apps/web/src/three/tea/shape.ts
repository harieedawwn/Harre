/**
 * The measures of the cup, shared by the builder (tools/3d/tea), the runtime and the checks. No imports: node reads it as it is.
 * The liquid always reaches the inside of the wall (`inner`), so there is no gap at any height; toppings are relief on that same
 * surface (see wall.mjs), which is why nothing can stick out of the cup.
 */
export const H = 1.2; // cup without lid
export const R0 = 0.335, R1 = 0.45, WALL = 0.014, FLOOR = 0.03;
/** rounded foot */
const FOOT = 0.06;
const foot = (y: number) => (y >= FOOT ? 0 : FOOT * 0.55 * (1 - Math.sqrt(Math.max(0, 1 - (1 - y / FOOT) ** 2))));
export const outer = (y: number) => R0 + (R1 - R0) * (y / H) - foot(Math.max(0, y));
export const inner = (y: number) => outer(y) - WALL;
/** height of the tea when the cup is full, and of the cream at the wall */
export const TEA = 0.84, CREAM = 1.1;
/** the cream bulges over the rim, inside the ring of the lid */
export const DOME = 0.2, OPEN = R1 - 0.05;
export const dome = (r: number) => CREAM + DOME * Math.max(0, 1 - (r / (inner(CREAM) + 0.002)) ** 2) ** 0.6;
export const STRAW = { r: 0.045, foot: [0.235, 1.1, -0.215] as const, top: [0.315, 1.78, -0.25] as const };

/** the wall, unrolled: `SPAN` metres round, `TALL` metres up */
export const SPAN = 2 * Math.PI * 0.385, TEX = { w: 1024, h: 320 }, TALL = (SPAN * TEX.h) / TEX.w;
/** the strip in which cream meets tea, measured from the line of the tea */
export const EDGE = { w: 512, h: 136, from: -0.36, to: 0.283, range: 0.06 };
/** the toppings repeat upwards every `REP` metres: tanks show as many rows as they hold */
export const REP = 0.5, DENSE = 0.06;

export const TEAS = 4, TOPS = 4, COVS = 3;
/** colours: deep (at the foot), body, milk (at the top) */
export const TEA_COLORS = [
  ["#a4622f", "#cf9460", "#efc99c"],
  ["#5f8a24", "#93b94e", "#cfe09c"],
  ["#7d5bb0", "#ab8bd6", "#dccbf3"],
  ["#3d1e12", "#6d3f28", "#a87a5a"],
] as const;
export const CREAM_COLORS = ["#ffe391", "#fff4e6", "#fffdfa"] as const;
/** what fills a tank or a bowl, in the order of the stock: 4 teas, 4 toppings, 3 covers */
export const ING_COLORS = ["#c98d58", "#8fb548", "#a685d2", "#5f3522", "#2a1712", "#ffc53a", "#3cc4e4", "#e4323f", "#ffd75e", "#f4e7d6", "#ffffff"] as const;
