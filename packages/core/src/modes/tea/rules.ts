/**
 * Every number of the bubble tea shop (docs/spec/tea.md). No imports: phone code may load this file (`@harre/core/modes/tea/rules.ts`).
 * All times are ms; "match time" counts from `openAt` and stands still in a pause.
 */
/** the gong: the match is over at this match time */
export const TEA_LEN_MS = 122_200;
/** equal on cups and on tips: one more, this long */
export const TEA_DECIDER_MS = 30_000;
/** before the end: no new customers, the counts on the projector are covered */
export const TEA_LAST_MS = 24_000;
/** something done before the gong may arrive this much later */
export const TEA_GRACE_MS = 300;
/** teams take their stations and name their shop */
export const TEA_SETUP_MS = 30_000;
/** dark stage, both teams walk in */
export const TEA_ENTER_MS = 8000;
/** the host skips it: the phones still need to hear of it */
export const TEA_SKIP_MS = 800;
/** after the gong: signs turn, people leave, 2 s of quiet */
export const TEA_CLOSING_MS = 4500;

export const TEA_TEAM = 3;
export const TEA_TEAMS_MAX = 8;
export const TEA_STATIONS = ["kho", "pha", "giao"] as const;
export type TeaStation = (typeof TEA_STATIONS)[number];

/** tanks 0–3 teas, 4–7 toppings, 8–10 covers */
export const TEAS = ["truyenthong", "matcha", "khoaimon", "socola"] as const;
export const TOPPINGS = ["tranchau", "pudding", "thach", "dau"] as const;
export const COVERS = ["phomai", "cookie", "kemtuoi"] as const;
export const TANKS = 11;
export const TANK_FULL = 8;
export const TANK_START = 4;
/** portions per right answer */
export const PUMP = 2;
export interface Drink { tea: number; top: number; cov: number }
/** the three tanks a drink takes one portion from */
export const tanksOf = (d: Drink): [number, number, number] => [d.tea, 4 + d.top, 8 + d.cov];
export const sameDrink = (a: Drink, b: Drink): boolean => a.tea === b.tea && a.top === b.top && a.cov === b.cov;

/** đồng, per tank */
export const PRICES = [25_000, 30_000, 30_000, 30_000, 5000, 10_000, 5000, 10_000, 10_000, 10_000, 5000] as const;
export const priceOf = (d: Drink): number => tanksOf(d).reduce((n, i) => n + PRICES[i]!, 0);
/** tip by the time somebody stood at the counter */
export const tipOf = (waited: number): number => (waited <= 20_000 ? 10_000 : waited <= 40_000 ? 5000 : 0);

export const TRAY = 3;
export const SEATS = 3;
/** orders known besides the ones at the counter */
export const QUEUE = 3;
/** room for bags. One more than QUEUE: three bags for people who are not here yet must not shut the machine */
export const BAGS = QUEUE + 1;
/** the packing machine runs this long before its button lights up */
export const PACK_MS = 1300;
/** a wrong answer keeps the way shut this long */
export const JAM_MS: Record<TeaStation, number> = { kho: 2500, pha: 2500, giao: 1000 };
/** nobody makes a cup faster than this, on average */
export const CUP_MIN_MS = 1500;
/** somebody new needs this long to walk up to the counter */
export const WALK_MS = 900;
/** an answer sooner than this after its question is a double tap */
export const TEA_TOO_FAST_MS = 350;
/** a free place is kept this long for pupils who have had no drink in this tournament */
export const TEA_KEEP_MS = 4000;
/** right answers that fill the bar of who only watches */
export const TEA_BAR = 3;

export const SHOP_NAME_MAX = 22;
/** names the room gives away; their words are `tea.safe.0` … in vi.json, on the wire they are "#0" … */
export const SAFE_NAMES = 24;
/** "#7" → 7; null = typed by pupils */
export const safeName = (name: string): number | null => (/^#\d+$/.test(name) ? Number(name.slice(1)) : null);
