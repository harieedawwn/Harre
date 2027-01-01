import { useEffect, useState } from "react";
import type { Question } from "@harre/core";
import type { TextKey } from "../../text/t";
import { thumb } from "./store";

export const TYPE: Record<Question["type"], TextKey> = { choice: "editor.typeChoice", multi: "editor.typeMulti", text: "editor.typeText", order: "editor.typeOrder", pinpoint: "editor.typePinpoint", song: "editor.typeSong", info: "editor.typeInfo" };

const urls = new Map<string, string>();
/** Small picture of a path, from this computer. */
export function useThumb(path: string | null): string | null {
  const [src, setSrc] = useState(() => (path ? (urls.get(path) ?? null) : null));
  useEffect(() => {
    const have = path ? (urls.get(path) ?? null) : null;
    setSrc(have);
    if (!path || have) return;
    let live = true;
    void thumb(path).then((b) => {
      if (!b) return;
      if (!urls.has(path)) urls.set(path, URL.createObjectURL(b));
      if (live) setSrc(urls.get(path)!);
    });
    return () => { live = false; };
  }, [path]);
  return src;
}
export const dropThumbs = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); };
