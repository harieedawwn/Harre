import { openPack, type Pack } from "@harre/core/media.js";

/**
 * One request per game: the whole media pack. Blobs are sliced per path and object URLs are
 * handed out on demand and revoked with release() so only the current question's images are decoded.
 */
export class MediaPack {
  private pack: Pack | null = null;
  private urls = new Map<string, string>();
  private loading: Promise<void> | null = null;
  constructor(private url: string | null) {}

  load(): Promise<void> {
    if (!this.url) return Promise.resolve();
    return (this.loading ??= fetch(this.url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        this.pack = openPack(new Uint8Array(b));
      })
      .catch(() => {
        this.loading = null; // retry on next call
      }));
  }
  /** all image paths in the pack */
  index(): string[] {
    return this.pack?.index.items.map((i) => i.path) ?? [];
  }
  has(path: string) {
    return !!this.pack?.bytes(path);
  }
  /** object URL for one image (cached until release) */
  url_(path: string): string | null {
    const have = this.urls.get(path);
    if (have) return have;
    const bytes = this.pack?.bytes(path);
    if (!bytes) return null;
    const type = this.pack!.index.items.find((i) => i.path === path)?.type ?? "image/webp";
    const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
    this.urls.set(path, u);
    return u;
  }
  release(except: string[] = []) {
    for (const [p, u] of this.urls) if (!except.includes(p)) (URL.revokeObjectURL(u), this.urls.delete(p));
  }
  /** Blob of one image without creating an object URL (editor). */
  blob(path: string): Blob | null {
    const b = this.pack?.bytes(path);
    return b ? new Blob([b as BlobPart], { type: this.pack!.index.items.find((i) => i.path === path)?.type ?? "image/webp" }) : null;
  }
}
