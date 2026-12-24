import { openPack, type Pack } from "@harre/core/media";

/**
 * One request per game: the whole media pack. Blobs are sliced per path and object URLs are
 * handed out on demand and revoked when their last user lets go, so only the current question's images are decoded.
 */
export class MediaPack {
  private pack: Pack | null = null;
  private urls = new Map<string, { url: string; n: number }>();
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
  /** object URL for one image; every call needs its own `drop` */
  take(path: string): string | null {
    const have = this.urls.get(path);
    if (have) return have.n++, have.url;
    const bytes = this.pack?.bytes(path);
    if (!bytes) return null;
    const type = this.pack!.index.items.find((i) => i.path === path)?.type ?? "image/webp";
    const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
    this.urls.set(path, { url: u, n: 1 });
    return u;
  }
  /** the old question and the new one are on screen together for a moment and may share a picture */
  drop(path: string) {
    const have = this.urls.get(path);
    if (!have || --have.n > 0) return;
    URL.revokeObjectURL(have.url);
    this.urls.delete(path);
  }
  /** Blob of one image without creating an object URL (editor). */
  blob(path: string): Blob | null {
    const b = this.pack?.bytes(path);
    return b ? new Blob([b as BlobPart], { type: this.pack!.index.items.find((i) => i.path === path)?.type ?? "image/webp" }) : null;
  }
}
