import { useEffect, useState } from "react";
import { MediaPack } from "../net/media";

const packs = new Map<string, MediaPack>();
/** One MediaPack per pack URL per page: every image of a game comes from a single request. */
export function packFor(url: string | null): MediaPack | null {
  if (!url) return null;
  let p = packs.get(url);
  if (!p) packs.set(url, (p = new MediaPack(url)));
  return p;
}

/** URL of one image of the pack while mounted (revoked after). The editor preview passes ready-made blob: URLs. */
export function useImage(pack: string | null, path: string | null): string | null {
  const local = path?.startsWith("blob:") ? path : null;
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const p = packFor(pack);
    if (!p || !path || local) return setSrc(null);
    let live = true, mine: string | null = null;
    void p.load().then(() => live && setSrc((mine = p.take(path))));
    return () => {
      live = false;
      if (mine) p.drop(path);
    };
  }, [pack, path, local]);
  return local ?? src;
}

/** Image of the current question; the object URL is revoked when it goes away. */
export function QImage({ pack, path, className, max = "40vh" }: { pack: string | null; path: string | null; className?: string; max?: string }) {
  const src = useImage(pack, path);
  if (!src) return null;
  return <img className={className} src={src} alt="" decoding="async" style={{ maxWidth: "100%", maxHeight: max, objectFit: "contain", display: "block", margin: "8px auto" }} />;
}
