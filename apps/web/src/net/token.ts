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

/** Reading `window.localStorage` itself throws when storage is blocked (private mode, in-app browsers), so never touch it outside a try. */
function stores(): Storage[] {
  const out: Storage[] = [];
  for (const k of ["localStorage", "sessionStorage"] as const) {
    try {
      out.push(window[k]);
    } catch {
      /* blocked */
    }
  }
  return out;
}

export function loadSaved(code: string, hashToken: string): Saved | null {
  for (const st of stores()) {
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
  for (const st of stores()) {
    try {
      st.setItem(key(code), v);
    } catch {
      /* ignore */
    }
  }
  history.replaceState(null, "", `#${code}.${s.token}`);
}

/** left for good: the next visit to this room starts at the name */
export function forgetToken(code: string): void {
  for (const st of stores()) {
    try {
      st.removeItem(key(code));
    } catch {
      /* ignore */
    }
  }
  history.replaceState(null, "", "/");
}

/** the last name used on this device, offered in the next room */
const NAME = "harre.name";
export function lastName(): string {
  try { return localStorage.getItem(NAME) ?? ""; } catch { return ""; }
}
export function keepName(name: string): void {
  try { localStorage.setItem(NAME, name); } catch { /* blocked */ }
}
