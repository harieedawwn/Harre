/**
 * Where everything stands in the three rooms, shared by the builder (tools/3d/tea/room.mjs) and the runtime. Metres of the shop:
 * an upright phone sees 6.4 high and at least 3.24 wide at z = 0, the eye is DIST away. No imports.
 */
export const DIST = 13, TALL_VIEW = 6.4, WIDE_VIEW = 3.24, WALL_Z = -1.6;
type P3 = readonly [number, number, number];
const X4 = [-1.14, -0.38, 0.38, 1.14] as const;

// ---------- Kho: three boards of tanks, the pump in the free place
export const TANK = { r: 0.265, h: 0.84, foot: 0.06 };
const ROWS = [0.58, -0.76, -2.1];
export const TANKS: P3[] = [...X4.map((x) => [x, ROWS[0]!, 0] as const), ...X4.map((x) => [x, ROWS[1]!, 0] as const), ...[-1.14, -0.38, 0.38].map((x) => [x, ROWS[2]!, 0] as const)];
export const PUMP: P3 = [1.16, -2.1, 0.12];
/** the hose comes out of the pump here; where its end lies when it is in no tank */
export const HOSE: P3 = [PUMP[0], PUMP[1] + 0.16, PUMP[2] + 0.24], NOZZLE: P3 = [0.15, -2.75, 1.25];

// ---------- Pha chế
export const TAPS = X4, TAP = { y: 0.7, z: 0.1, tank: 1.18, r: 0.27, h: 0.62 };
export const DESK = -0.72; // the counter
export const MAKE: P3 = [0, DESK, 0.62], POUR_Z = 0.12, CUP_S = 0.9;
export const TRAY_Y = DESK + 0.05, TRAY: P3[] = [-1.3, -0.88, -0.46].map((x) => [x, TRAY_Y, -0.92] as const), TRAY_S = 0.5;
export const HATCH: P3 = [1.2, DESK, -1.5];
export const BOWLS: P3[] = [-1.08, -0.36, 0.36, 1.08].map((x) => [x, -1.72, 1.45] as const), BOWL_R = 0.3;
export const BOTTLES: P3[] = [-1.08, -0.42, 0.24].map((x) => [x, -2.95, 1.45] as const), BOTTLE = { r: 0.19, h: 0.56 };
/** pieces in a full bowl, per topping */
export const HEAP = [22, 11, 17, 13] as const;
export const LEVER: P3 = [1.02, -2.62, 1.3];

// ---------- Giao
export const SEATS_X = [-1.06, 0, 1.06] as const, GUEST = { y: -0.12, z: -1.05, s: 1.5 }, COUNTER = 0.3;
export const MACHINE = { x: -0.86, y: -2.02, z: 0.1, w: 1.42, h: 1.36, d: 1.02, floor: 0.13, s: 0.41 };
export const LEDGE = -0.66, BAGS: P3[] = [0.1, 0.52, 0.94, 1.36].map((x) => [x, LEDGE, 0.35] as const), BAG_S = 0.38;
export const BUTTON: P3 = [0.72, -1.5, 0.62];
export const BELT: P3[] = [-1.2, -0.72, -0.24, 0.24, 0.72, 1.2].map((x) => [x, -2.92, 0.95] as const), BELT_S = 0.48;
/** the paper bag in cup measures: half width, where it is folded, how much is folded over */
export const BAG = { w: 0.53, d: 0.53, fold: 2.08, flap: 0.34, pinch: 1.76 };
