const words = (n: string) => n.trim().split(/\s+/);
const hasLetter = (w: string) => /\p{L}/u.test(w);
/** Vietnamese given names stand last: show the shortest tail that is still unique ("Phương Thảo" when there are two Thảo). */
export function shortNames(list: readonly { id: string; name: string }[]): Map<string, string> {
  const tail = (n: string, k: number) => {
    const w = words(n);
    let c = Math.min(k, w.length);
    // "số 12" rather than "12"
    while (c < w.length && !hasLetter(w[w.length - c]!)) c++;
    return w.slice(-c).join(" ");
  };
  const out = new Map<string, string>();
  for (const p of list) {
    let s = p.name;
    for (let k = 1; k <= words(p.name).length; k++) {
      s = tail(p.name, k);
      if (!list.some((q) => q.id !== p.id && tail(q.name, k) === s)) break;
    }
    out.set(p.id, s.length > 20 ? `${s.slice(0, 19)}…` : s);
  }
  return out;
}
