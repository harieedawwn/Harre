/**
 * Media pack: ONE binary per game with every image of a quiz, so a phone makes exactly one media request.
 * Layout: u32le indexLength | index JSON (utf-8) | concatenated image bytes.
 * index = { v:1, items: [{ path, off, len, type }] }, `off` relative to the start of the data section.
 */
export interface PackItem {
  path: string;
  off: number;
  len: number;
  type: string;
}
export interface PackIndex {
  v: 1;
  items: PackItem[];
}
export interface PackInput {
  path: string;
  type: string;
  bytes: Uint8Array;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export function buildPack(inputs: PackInput[]): Uint8Array {
  let off = 0;
  const items: PackItem[] = inputs.map((i) => {
    const it = { path: i.path, off, len: i.bytes.length, type: i.type };
    off += i.bytes.length;
    return it;
  });
  const head = enc.encode(JSON.stringify({ v: 1, items } satisfies PackIndex));
  const out = new Uint8Array(4 + head.length + off);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let p = 4 + head.length;
  for (const i of inputs) {
    out.set(i.bytes, p);
    p += i.bytes.length;
  }
  return out;
}

export interface Pack {
  index: PackIndex;
  /** bytes of one image (a view, no copy) */
  bytes(path: string): Uint8Array | null;
}

/** Throws on a malformed pack. */
export function openPack(buf: Uint8Array): Pack {
  if (buf.length < 4) throw new Error("pack_short");
  const hl = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(0, true);
  if (4 + hl > buf.length) throw new Error("pack_short");
  const index = JSON.parse(dec.decode(buf.subarray(4, 4 + hl))) as PackIndex;
  if (index.v !== 1 || !Array.isArray(index.items)) throw new Error("pack_version");
  const base = 4 + hl;
  const map = new Map(index.items.map((i) => [i.path, i]));
  for (const i of index.items) if (base + i.off + i.len > buf.length) throw new Error("pack_short");
  return {
    index,
    bytes: (path) => {
      const i = map.get(path);
      return i ? buf.subarray(base + i.off, base + i.off + i.len) : null;
    },
  };
}

/** Hex SHA-256 (WebCrypto: browser and workers). */
export async function sha256Hex(bytes: Uint8Array | string): Promise<string> {
  const data = typeof bytes === "string" ? enc.encode(bytes) : bytes;
  const d = await crypto.subtle.digest("SHA-256", data as unknown as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const IMAGE_MAX_EDGE = 1600;
export const IMAGE_MAX_BYTES = 1024 * 1024;

/** Target size keeping aspect so the long edge ≤ max (never upscales). */
export function fitWithin(w: number, h: number, max = IMAGE_MAX_EDGE): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Next WebP quality / scale to try when the encoded image is still over the byte cap (null = give up). */
export function nextAttempt(bytes: number, q: number, scale: number): { q: number; scale: number } | null {
  if (bytes <= IMAGE_MAX_BYTES) return null;
  if (q > 0.5) return { q: Math.max(0.5, q - 0.15), scale };
  return scale > 0.4 ? { q: 0.7, scale: scale * 0.8 } : null;
}
