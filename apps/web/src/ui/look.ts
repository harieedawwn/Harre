/**
 * An avatar as a flat picture, on phones and in lists: the parts of avatar.glb rendered one by one with the projector's
 * light (tools/3d/sprites.mjs), put together here pixel by pixel. Each part brings its depth, so a braid falls over the
 * shoulder and behind the strap exactly as in 3D, and its skin and hair are tinted like the 3D material does.
 */
import { Pace } from "../three/pace";
import { PARTS, VIEW } from "./look-data";

export type Mood = "smile" | "laugh";
interface Part { name: string; x: number; y: number; w: number; h: number; skin: number; hair: number; near: number; span: number; rank: number }
const META = new Map<string, string>(PARTS.split(";").map((l) => { const [k, v] = l.split(":") as [string, string]; return [k, v] as const; }));
/** the same numbers as three/wardrobe.ts */
const SKINS = [0xffe0c7, 0xf7cba8, 0xe2aa80, 0xb27650, 0x926046];
const HAIRS = [0x342b3a, 0x5c3c30, 0x8c5232, 0xdea85c, 0x9e9cac, 0x922e42, 0x384a80, 0xf6a8bc];
export const SKIN_CSS = SKINS.map((x) => `#${x.toString(16)}`), HAIR_CSS = HAIRS.map((x) => `#${x.toString(16)}`);

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i / 255));
const SRGB = Uint8ClampedArray.from({ length: 2049 }, (_, i) => { const v = i / 2048; return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); });
const tint = (hex: number) => [16, 8, 0].map((s) => LIN[(hex >> s) & 255]! / VIEW.REF) as [number, number, number];

/** what a code wears; rank settles surfaces that touch (glasses on a face) */
export function partsOf(code: string, mood: Mood = "smile"): Part[] {
  const c = [...code.padEnd(8, "0")].map((x) => parseInt(x, 36) || 0) as number[];
  const two = (n: number) => String(n).padStart(2, "0");
  const b = c[0]! % 2;
  const list: [string, number][] = [[`body_${b}`, 0], [`outfit_${two(c[4]!)}`, 0.6], [`mood_${mood}_${b}`, 1.6]];
  list.push([`hair_${two(c[2]!)}${c[5] ? `-${two(c[5])}` : ""}`, 1]);
  if (c[6]) list.push([`face_${two(c[6])}`, 2.2]);
  if (c[5]) list.push([`hat_${two(c[5])}`, 1.8]);
  if (c[7]) list.push([`back_${two(c[7])}`, 0.8]);
  return list.flatMap(([name, rank]) => { let as = name, v = META.get(name); if (v && !v.includes(",")) v = META.get((as = v)); const m = v?.split(",").map(Number); return m ? [{ name: as, rank, x: m[0]!, y: m[1]!, w: m[2]!, h: m[3]!, skin: m[4]!, hair: m[5]!, near: m[6]! / 1000, span: (m[7]! - m[6]!) / 1000 }] : []; });
}

/** decoded parts, kept while they are in use a lot: a class shares most of them */
const pics = new Map<string, Promise<HTMLImageElement>>();
function pic(name: string): Promise<HTMLImageElement> {
  let p = pics.get(name);
  if (!p) {
    const im = new Image();
    im.src = `/3d/sprite/${name}.webp`;
    p = im.decode().then(() => im);
    p.catch(() => pics.delete(name)); // offline: the next try asks again
    pics.set(name, p);
    if (pics.size > 90) pics.delete(pics.keys().next().value!);
  }
  return p;
}
const TOUCH = 0.003; // metres a higher rank wins by: about what the coded depth is good for
let work: CanvasRenderingContext2D | null = null;

/** one figure after the other, in small pieces: a board full of people must not stop the page while its rows are moving */
const pace = new Pace(12);
let line: Promise<unknown> = Promise.resolve();

/** k = 1 for the big figure, 2 for lists (half the size) */
async function build(code: string, mood: Mood, k: 1 | 2): Promise<HTMLCanvasElement> {
  const parts = partsOf(code, mood);
  const ims = await Promise.all(parts.map((p) => pic(p.name)));
  const mine = line.then(() => paint(code, parts, ims, k));
  line = mine.catch(() => {});
  return mine;
}
async function paint(code: string, parts: Part[], ims: HTMLImageElement[], k: 1 | 2): Promise<HTMLCanvasElement> {
  const W = VIEW.W / k, H = VIEW.H / k;
  const rgb = new Float32Array(W * H * 3), al = new Float32Array(W * H), z = new Float32Array(W * H).fill(1e9);
  const c = code.padEnd(8, "0"), skin = tint(SKINS[(parseInt(c[1]!, 36) || 0) % 5]!), hair = tint(HAIRS[(parseInt(c[3]!, 36) || 0) % 8]!);
  work ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  for (const [i, p] of parts.entries()) {
    await pace.breathe();
    const im = ims[i]!, w = p.w / k, h = p.h / k, hw = p.w / 2, hh = p.h / 2;
    const cv = work!.canvas;
    cv.width = Math.ceil(w); cv.height = Math.ceil(h);
    work!.drawImage(im, 0, 0, p.w, p.h, 0, 0, w, h);
    const src = work!.getImageData(0, 0, cv.width, cv.height).data, sw = cv.width, sh = cv.height;
    // panels blown up to the size of the colour: depth, then skin, then hair
    const panel = (n: number) => {
      cv.width = sw; cv.height = sh;
      work!.drawImage(im, (n % 2) * hw, p.h + Math.floor(n / 2) * hh, hw, hh, 0, 0, sw, sh);
      return work!.getImageData(0, 0, sw, sh).data;
    };
    const dep = panel(0), ms = p.skin === 2 ? panel(1) : null, mh = p.hair === 2 ? panel(p.skin === 2 ? 2 : 1) : null;
    const ox = Math.round(p.x / k), oy = Math.round(p.y / k);
    for (let y = 0; y < sh && y + oy < H; y++) for (let x = 0; x < sw && x + ox < W; x++) {
      const s = (y * sw + x) * 4, a = src[s + 3]! / 255;
      if (a < 0.01) continue;
      const o = (y + oy) * W + x + ox, d = p.near + (dep[s]! / 255) * p.span - p.rank * TOUCH;
      const f = ms ? ms[s]! / 255 : p.skin, g = mh ? mh[s]! / 255 : p.hair;
      const front = d < z[o]!, A = al[o]!, wNew = front ? a : a * (1 - A), wOld = front ? A * (1 - a) : A;
      for (let j = 0; j < 3; j++) rgb[o * 3 + j] = rgb[o * 3 + j]! * (front ? 1 - a : 1) + LIN[src[s + j]!]! * (1 + f * (skin[j]! - 1)) * (1 + g * (hair[j]! - 1)) * wNew;
      al[o] = wNew + wOld;
      if (front && a > 0.5) z[o] = d;
    }
  }
  await pace.breathe();
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const g = out.getContext("2d")!, img = g.createImageData(W, H);
  for (let i = 0; i < al.length; i++) {
    const a = al[i]!;
    if (!a) continue;
    for (let j = 0; j < 3; j++) img.data[i * 4 + j] = SRGB[Math.min(2048, Math.round((rgb[i * 3 + j]! / a) * 2048))]!;
    img.data[i * 4 + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  return out;
}

const done = new Map<string, Promise<HTMLCanvasElement>>();
const drawn = new WeakMap<Promise<HTMLCanvasElement>, HTMLCanvasElement>();
/** the same picture when it is already there: somebody who moves to the next screen must not vanish for a moment */
export const ready = (code: string, mood: Mood, k: 1 | 2) => drawn.get(done.get(`${code}${mood}${k}`)!);
/** The finished picture, 480 × 720 or half of it. Shared: draw from it, don't draw on it. */
export function figure(code: string, mood: Mood = "smile", k: 1 | 2 = 1): Promise<HTMLCanvasElement> {
  const key = `${code}${mood}${k}`;
  let p = done.get(key);
  if (!p) {
    p = build(code, mood, k);
    const made = p;
    p.then((f) => drawn.set(made, f), () => done.delete(key));
    done.set(key, p);
    // a full class in small pictures, or a few large ones
    let n = 0;
    for (const x of [...done.keys()].reverse()) if (x.endsWith(String(k)) && ++n > (k === 2 ? 64 : 8)) done.delete(x);
  }
  return p;
}
