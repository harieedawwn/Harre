/** "Tải bản sao" of the library: library.json + images/ in one zip (docs/spec/library.md). */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import type { LibCopy } from "./library.js";

export function packCopy(copy: LibCopy, images: Map<string, Uint8Array>): Uint8Array {
  const files: Zippable = { "library.json": strToU8(JSON.stringify(copy)) };
  for (const [p, b] of images) files[p] = [b, { level: 0 }]; // pictures are compressed already
  return zipSync(files);
}

/** Throws "bad_copy" when it isn't one. What the entries are worth is checked by mergeCopy. */
export function openCopy(bytes: Uint8Array): { copy: unknown; images: Map<string, Uint8Array> } {
  try {
    const all = unzipSync(bytes, { filter: (f) => f.name === "library.json" || (/^(images|audio)\/[\w.-]{1,100}$/.test(f.name) && f.originalSize <= 1024 * 1024) });
    const copy = JSON.parse(strFromU8(all["library.json"]!)) as unknown;
    delete all["library.json"];
    return { copy, images: new Map(Object.entries(all)) };
  } catch {
    throw new Error("bad_copy");
  }
}
