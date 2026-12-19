import { fitWithin, nextAttempt } from "@harre/core/media.js";

/** Decode any browser-supported image (SVG rasterised), resize ≤ 1600 px long edge, encode WebP ≤ 1 MB. */
export async function compressImage(src: Blob): Promise<Blob> {
  const bmp = await decode(src);
  let q = 0.85;
  let scale = 1;
  for (let i = 0; i < 8; i++) {
    const base = fitWithin(bmp.width, bmp.height);
    const w = Math.max(1, Math.round(base.w * scale));
    const h = Math.max(1, Math.round(base.h * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", q));
    if (!blob || blob.type !== "image/webp") throw new Error("webp_unsupported");
    const next = nextAttempt(blob.size, q, scale);
    if (!next) return blob;
    q = next.q;
    scale = next.scale;
  }
  throw new Error("image_too_big");
}

async function decode(src: Blob): Promise<{ width: number; height: number } & CanvasImageSource> {
  if (src.type === "image/svg+xml") {
    const url = URL.createObjectURL(src);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = img.naturalWidth || 1000;
      const h = img.naturalHeight || 1000;
      return Object.assign(img, { width: w, height: h });
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
  return await createImageBitmap(src);
}

export function mimeOf(path: string): string {
  const e = path.split(".").pop()?.toLowerCase();
  return e === "png" ? "image/png" : e === "jpg" || e === "jpeg" ? "image/jpeg" : e === "gif" ? "image/gif" : e === "svg" ? "image/svg+xml" : "image/webp";
}

/** Short stable name for a compressed image. */
export async function imagePath(b: Blob): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", await b.arrayBuffer());
  return `images/${[...new Uint8Array(h)].slice(0, 6).map((x) => x.toString(16).padStart(2, "0")).join("")}.webp`;
}
