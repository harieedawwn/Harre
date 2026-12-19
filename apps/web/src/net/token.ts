/** Player token kept in localStorage + sessionStorage + URL hash (#code.token): Zalo may wipe storage. */
const key = (code: string) => `harre.p.${code}`;
export interface Saved {
  token: string;
  name: string;
}

export function parseHash(h: string): { code: string; token: string } | null {
  const m = h.replace(/^#/, "").match(/^(\d{6})(?:\.([A-Za-z0-9_-]+))?/);
  return m ? { code: m[1]!, token: m[2] ?? "" } : null;
}

export function loadSaved(code: string, hashToken: string): Saved | null {
  for (const st of [localStorage, sessionStorage]) {
    try {
      const v = JSON.parse(st.getItem(key(code)) ?? "null") as Saved | null;
      if (v?.token) return v;
    } catch {
      /* storage blocked or corrupt */
    }
  }
  return hashToken ? { token: hashToken, name: "" } : null;
}

export function save(code: string, s: Saved): void {
  const v = JSON.stringify(s);
  for (const st of [localStorage, sessionStorage]) {
    try {
      st.setItem(key(code), v);
    } catch {
      /* ignore */
    }
  }
  history.replaceState(null, "", `#${code}.${s.token}`);
}
