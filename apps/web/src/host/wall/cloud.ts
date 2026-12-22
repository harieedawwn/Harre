/** Deterministic word-cloud layout (host only): big words first on an Archimedean spiral, boxes never overlap. */
export interface Placed { word: string; count: number; x: number; y: number; size: number; w: number; h: number }

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return h >>> 0; };

export function layoutCloud(words: { word: string; count: number }[], W: number, H: number, maxWords = 60): Placed[] {
  const list = words.slice(0, maxWords);
  const max = list[0]?.count ?? 1;
  const out: Placed[] = [];
  // real glyph widths: Unbounded is very wide, a per-character guess makes words overlap
  const ctx = document.createElement("canvas").getContext("2d")!;
  for (const { word, count } of list) {
    const size = Math.round(30 + 90 * Math.sqrt(count / max));
    ctx.font = `800 ${size}px Unbounded, sans-serif`;
    const w = ctx.measureText(word).width + (count > 1 ? size * 0.3 : 0) + 16, h = size * 1.2;
    const ang0 = (hash(word) % 360) * (Math.PI / 180);
    for (let k = 0; k < 4000; k++) {
      const a = ang0 + k * 0.35, r = 3.2 * k ** 0.62 * 1.9;
      const x = W / 2 + Math.cos(a) * r * 1.8 - w / 2, y = H / 2 + Math.sin(a) * r - h / 2;
      if (x < 0 || y < 0 || x + w > W || y + h > H) continue;
      if (out.some((p) => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y)) continue;
      out.push({ word, count, x, y, size, w, h });
      break;
    }
  }
  return out;
}
