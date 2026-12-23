/** The drawn faces: 16 expressions and their blinks, painted once into an atlas (until P11's faces.webp). */
import * as THREE from "three";

export const EXPRESSIONS = ["neutral", "smile", "laugh", "proud", "smug", "wink", "surprised", "worried", "sad", "cry_happy", "determined", "sleepy", "shy", "angry_cute", "kiss", "dizzy"] as const;
export type Expression = (typeof EXPRESSIONS)[number];

type Eye = "open" | "wide" | "arc" | "shut" | "half" | "tight" | "spiral";
type Mouth = "smile" | "grin" | "flat" | "o" | "frown" | "smirk" | "kiss" | "wavy" | "small";
interface Face {
  l: Eye;
  r: Eye;
  /** brow height (up +) and tilt (inner end up +) */
  b: [number, number];
  m: Mouth;
  blush?: number;
  tears?: boolean;
  sweat?: boolean;
}
const F: Record<Expression, Face> = {
  neutral: { l: "open", r: "open", b: [0, 0], m: "small" },
  smile: { l: "open", r: "open", b: [4, 0], m: "smile", blush: 1 },
  laugh: { l: "arc", r: "arc", b: [8, 0], m: "grin", blush: 1 },
  proud: { l: "arc", r: "arc", b: [6, -4], m: "smile", blush: 1 },
  smug: { l: "half", r: "half", b: [2, -5], m: "smirk" },
  wink: { l: "open", r: "arc", b: [6, 0], m: "grin", blush: 1 },
  surprised: { l: "wide", r: "wide", b: [15, 3], m: "o" },
  worried: { l: "wide", r: "wide", b: [8, 9], m: "wavy", sweat: true },
  sad: { l: "open", r: "open", b: [3, 10], m: "frown" },
  cry_happy: { l: "arc", r: "arc", b: [6, 8], m: "grin", tears: true, blush: 1 },
  determined: { l: "open", r: "open", b: [-5, -9], m: "flat" },
  sleepy: { l: "half", r: "half", b: [2, 4], m: "small" },
  shy: { l: "open", r: "open", b: [5, 7], m: "small", blush: 2 },
  angry_cute: { l: "open", r: "open", b: [-7, -13], m: "frown", blush: 1 },
  kiss: { l: "shut", r: "shut", b: [6, 2], m: "kiss", blush: 1 },
  dizzy: { l: "spiral", r: "spiral", b: [6, 6], m: "wavy" },
};
const CELL = 256;
const INK = "#2c2140";

function eye(g: CanvasRenderingContext2D, x: number, y: number, k: Eye, side: number) {
  g.fillStyle = g.strokeStyle = INK;
  g.lineCap = "round";
  g.lineWidth = 8;
  g.beginPath();
  if (k === "arc") {
    g.arc(x, y + 9, 17, Math.PI * 1.12, Math.PI * 1.88);
    return g.stroke();
  }
  if (k === "shut" || k === "tight") {
    g.arc(x, y - 8, 18, Math.PI * 0.18, Math.PI * 0.82);
    return g.stroke();
  }
  if (k === "spiral") {
    g.lineWidth = 5;
    for (let a = 0; a < 15; a += 0.2) g.lineTo(x + Math.cos(a * side) * a * 1.35, y + Math.sin(a) * a * 1.5);
    return g.stroke();
  }
  const w = k === "wide" ? 17 : 15.5;
  const h = k === "wide" ? 29 : 26;
  g.save();
  if (k === "half") {
    g.rect(x - 30, y - 4, 60, 60);
    g.clip();
    g.beginPath();
  }
  g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  g.fill();
  // warm lower glow and one highlight
  g.fillStyle = "#7a4d63";
  g.beginPath();
  g.ellipse(x, y + h * 0.5, w * 0.62, h * 0.34, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#fff";
  g.beginPath();
  g.ellipse(x + 5, y - h * 0.38, 5.6, 7.6, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  if (k === "half") {
    g.fillStyle = INK;
    g.beginPath();
    g.roundRect(x - 21, y - 9, 42, 8, 4);
    g.fill();
  }
}

function mouth(g: CanvasRenderingContext2D, k: Mouth) {
  const x = 128;
  const y = 190;
  g.fillStyle = g.strokeStyle = INK;
  g.lineWidth = 7;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  if (k === "grin") {
    g.moveTo(x - 25, y - 8);
    g.quadraticCurveTo(x, y - 3, x + 25, y - 8);
    g.bezierCurveTo(x + 22, y + 26, x - 22, y + 26, x - 25, y - 8);
    g.fillStyle = "#8c2b46";
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = "#ff8f93";
    g.beginPath();
    g.ellipse(x, y + 18, 15, 9, 0, 0, 7);
    g.fill();
    g.restore();
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x - 25, y - 8);
    g.quadraticCurveTo(x, y - 3, x + 25, y - 8);
    g.bezierCurveTo(x + 22, y + 26, x - 22, y + 26, x - 25, y - 8);
    return g.stroke();
  }
  if (k === "o") {
    g.ellipse(x, y + 2, 10, 14, 0, 0, 7);
    g.fillStyle = "#8c2b46";
    g.fill();
    g.lineWidth = 5;
    return g.stroke();
  }
  if (k === "smile") g.arc(x, y - 16, 21, Math.PI * 0.2, Math.PI * 0.8);
  else if (k === "small") g.arc(x, y - 8, 11, Math.PI * 0.2, Math.PI * 0.8);
  else if (k === "flat") g.moveTo(x - 13, y), g.lineTo(x + 13, y - 1);
  else if (k === "frown") g.arc(x, y + 14, 16, Math.PI * 1.2, Math.PI * 1.8);
  else if (k === "smirk") g.moveTo(x - 14, y + 1), g.quadraticCurveTo(x + 8, y + 8, x + 20, y - 8);
  else if (k === "kiss") g.arc(x, y - 6, 6, Math.PI * 1.5, Math.PI * 0.5), g.arc(x, y + 6, 6, Math.PI * 1.5, Math.PI * 0.5);
  else for (let i = -18; i <= 18; i += 3) g.lineTo(x + i, y + Math.sin(i * 0.5) * 4);
  g.stroke();
}

function draw(g: CanvasRenderingContext2D, f: Face, blink: boolean) {
  const [bh, bt] = f.b;
  const ey = 146;
  for (const s of [-1, 1]) {
    const x = 128 + s * 52;
    if (f.blush) {
      g.fillStyle = f.blush > 1 ? "rgba(255,95,105,.62)" : "rgba(255,110,110,.38)";
      g.beginPath();
      g.ellipse(x + s * 21, ey + 34, 19, 11, 0, 0, 7);
      g.fill();
    }
    const kind = s < 0 ? f.l : f.r;
    eye(g, x, ey, blink && kind !== "arc" && kind !== "spiral" ? "shut" : kind, s);
    g.strokeStyle = "#4a3030";
    g.lineWidth = 9;
    g.lineCap = "round";
    g.beginPath();
    const by = ey - 45 - bh;
    g.moveTo(x - s * 17, by - bt * 0.8);
    g.quadraticCurveTo(x, by - 6, x + s * 17, by + bt * 0.8);
    g.stroke();
    if (f.tears) {
      g.fillStyle = "#7cc7ff";
      g.beginPath();
      g.ellipse(x + s * 20, ey + 22, 7, 12, s * -0.3, 0, 7);
      g.fill();
    }
  }
  if (f.sweat) {
    g.fillStyle = "#8fd0ff";
    g.beginPath();
    g.moveTo(212, 78);
    g.quadraticCurveTo(228, 104, 212, 108);
    g.quadraticCurveTo(197, 104, 212, 78);
    g.fill();
  }
  mouth(g, f.m);
}

let tex: THREE.CanvasTexture | null = null;
export function faceAtlas(): THREE.CanvasTexture {
  if (tex) return tex;
  const c = document.createElement("canvas");
  c.width = CELL * 8;
  c.height = CELL * 4;
  const g = c.getContext("2d")!;
  EXPRESSIONS.forEach((e, i) => {
    for (const blink of [false, true]) {
      g.save();
      g.beginPath();
      g.rect((i % 8) * CELL, (Math.floor(i / 8) + (blink ? 2 : 0)) * CELL, CELL, CELL);
      g.clip();
      g.translate((i % 8) * CELL, (Math.floor(i / 8) + (blink ? 2 : 0)) * CELL);
      draw(g, F[e], blink);
      g.restore();
    }
  });
  tex = new THREE.CanvasTexture(c);
  tex.premultiplyAlpha = true; // decoded in the avatar shader, so soft edges don't darken
  tex.anisotropy = 4;
  return tex;
}
/** Atlas cell (x, y from the bottom) of an expression. */
export const cellOf = (e: Expression, blink: boolean): [number, number] => {
  const i = EXPRESSIONS.indexOf(e);
  return [i % 8, 3 - (Math.floor(i / 8) + (blink ? 2 : 0))];
};
