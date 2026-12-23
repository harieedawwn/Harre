/** Deterministic word-cloud layout (host only): big words first on an Archimedean spiral, boxes never overlap. */
export interface Placed { word: string; count: number; x: number; y: number; size: number; w: number; h: number }

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return h >>> 0; };

export function layoutCloud(words: { word: string; count: number }[], W: number, H: number, maxWords = 60): Placed[] {
  const list = words.slice(0, maxWords);
  const max = list[0]?.count ?? 1;
  const out: Placed[] = [];
  // real glyph widths: the display face is wide, a per-character guess makes words overlap
  const ctx = document.createElement("canvas").getContext("2d")!;
  const area = Math.min(1, Math.sqrt((W * H) / (1472 * 600)));
  for (const { word, count } of list) {
    // a word that finds no room is tried smaller, so nobody's answer goes missing
    for (let size = Math.round((30 + 90 * Math.sqrt(count / max)) * area), done = false; !done && size >= 18; size = Math.round(size * 0.8)) {
    ctx.font = `800 ${size}px "Archivo Wide", sans-serif`;
    const w = ctx.measureText(word).width + (count > 1 ? size * 0.3 : 0) + 16, h = size * 1.2;
    const ang0 = (hash(word) % 360) * (Math.PI / 180);
    for (let k = 0; k < 4000; k++) {
      const a = ang0 + k * 0.35, r = 3.2 * k ** 0.62 * 1.9;
      const x = W / 2 + Math.cos(a) * r * 1.8 - w / 2, y = H / 2 + Math.sin(a) * r - h / 2;
      if (x < 0 || y < 0 || x + w > W || y + h > H) continue;
      if (out.some((p) => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y)) continue;
      out.push({ word, count, x, y, size, w, h });
      done = true;
      break;
    }
    }
  }
  return out;
}
