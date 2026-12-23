const HEX = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

/** 128-bit random hex (tokens, host keys, edit keys). */
export function randomKey(): string {
  return HEX(crypto.getRandomValues(new Uint8Array(16)));
}

const ID_ALPHABET = "0123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
/** short id without ambiguous chars (l, I, O). */
export function randomId(len = 8): string {
  const b = crypto.getRandomValues(new Uint8Array(len));
  return [...b].map((x) => ID_ALPHABET[x % ID_ALPHABET.length]).join("");
}

/** 6-digit room code, no leading zero. */
export function randomCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 900000;
  return String(100000 + n);
}

export async function sha256(s: string): Promise<string> {
  return HEX(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
}

/** HMAC-SHA-256, first 128 bits as hex. */
export async function hmac(key: string, text: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key || "-"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return HEX(new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(text)))).slice(0, 32);
}

export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
}

/** Cloudflare limit / overload errors → true (shown to users as "hệ thống quá tải", key from vi.json). */
export function isOverload(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /exceeded|overload|limit|too many|daily request/i.test(m) || !!(e as { overloaded?: boolean })?.overloaded;
}
