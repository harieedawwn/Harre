/** Tiny router for /host: ?edit[=id], ?copy=id, ?view=id, or home. Keeps a file handed from home to the editor. */
import { useSyncExternalStore } from "react";
import { vt } from "./vt";

const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());
window.addEventListener("popstate", ping);
let handed: File | null = null;

export function go(url: string, file?: File) {
  handed = file ?? null;
  vt(() => { history.pushState(null, "", url); ping(); });
}
export const takeFile = () => { const f = handed; handed = null; return f; };
export const useSearch = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => location.search);
/** for plain left clicks on links */
export const link = (url: string) => ({ href: url, onClick: (e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go(url); } });
/** the page is something else now: a reload must not come back here. The switches of the tests (3D or flat) stay */
export const tidy = () => {
  const keep = ["?gl", "?flat"].find((x) => new URLSearchParams(location.search).has(x.slice(1))) ?? "";
  if (location.search !== keep) { history.replaceState(null, "", location.pathname + keep); ping(); }
};
