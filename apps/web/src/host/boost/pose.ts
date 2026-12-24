/**
 * How the ×N card moves on the projector: seconds → place. Sampled once into keyframes, so the browser's compositor plays it
 * and a busy page cannot make it stutter. Units: 1 = 1/4.609 of the screen height; the card is 2.5 × 3.5.
 */
export const BOOST_SECS = 3;
const cl = (x: number) => Math.min(1, Math.max(0, x));
const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
const smooth = (x: number) => x * x * x * (x * (6 * x - 15) + 10);
/** a damped spring from 0 to 1, starting at rest: soft start, fast middle, long landing. z < 1 passes the target by a hair */
const spring = (t: number, w: number, z: number) => {
  if (t <= 0) return 0;
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
};
/** leaves like something thrown: dips a little first, then goes */
const throwOut = (x: number) => x * x * (3.1 * x - 2.1);

/** It swings in from the right edge, turns once from back to front, floats while the words pop, dips and is thrown up and out. */
export function pose(t: number) {
  const come = spring(t, 5.2, 0.86), turn = spring(t - 0.12, 4, 0.76), go = throwOut(seg(t, 2.3, 2.95));
  const air = smooth(seg(t, 1.1, 1.9)), a = (t - 1.1) * 1.6;
  return {
    x: mix(6.9, 0, come) - go * 0.8, y: mix(-1.9, 0.5, come) + Math.sin(a) * 0.045 * air + go * 6.4, z: mix(2.2, -1.5, come) - Math.max(0, go) * 0.8,
    ry: mix(Math.PI * 1.08, 0, turn) + Math.sin(a) * 0.1 * air - go * 0.8, rx: mix(0.3, 0, turn) - Math.sin(a * 0.8) * 0.035 * air + go * 0.35, rz: mix(-0.34, 0, turn) + go * 0.14,
    /** how dark the screen behind is */
    veil: smooth(seg(t, 0, 0.5)) * (1 - smooth(seg(t, 2.5, BOOST_SECS))),
  };
}

const STEPS = 60, U = 100 / 4.609; // cqh per unit
const f = (n: number) => +n.toFixed(4);
const place = (t: number) => {
  const p = pose(t);
  return `translate3d(${f(p.x * U)}cqh,${f(-p.y * U)}cqh,${f(p.z * U)}cqh) rotateX(${f(-p.rx)}rad) rotateY(${f(p.ry)}rad) rotateZ(${f(-p.rz)}rad)`;
};
const samples = <T,>(fn: (t: number) => T): T[] => Array.from({ length: STEPS + 1 }, (_, i) => fn((i / STEPS) * BOOST_SECS));
export const cardFrames = () => samples((t) => ({ transform: place(t) }));
export const veilFrames = () => samples((t) => ({ opacity: f(pose(t).veil) }));
/** a band of light crosses the face as it turns, once on the way in and once while it floats */
export const glintFrames = () => samples((t) => ({ transform: `translateX(${f(mix(-150, 150, cl(0.5 + pose(t).ry * 1.1 + (t - 1.6) * 0.32)))}%) skewX(-14deg)` }));
export const still = () => ({ transform: place(1.9) });
