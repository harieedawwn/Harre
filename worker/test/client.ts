import { ServerMsg, type AnyHostView, type AnyPlayerView } from "@harre/core";
import { SELF } from "cloudflare:test";

/** Every frame any test client received, in order (secrecy spy). */
export const wire: { who: string; raw: string }[] = [];

export class Client {
  msgs: ServerMsg[] = [];
  closed: { code: number } | null = null;
  private waiters: { pred: (m: ServerMsg) => boolean; from: number; resolve: (m: ServerMsg) => void }[] = [];
  view: AnyHostView | AnyPlayerView | null = null;
  playerId: string | null = null;
  token: string | null = null;
  receipt: Extract<ServerMsg, { t: "locked" }> | null = null;

  private constructor(
    public who: string,
    public ws: WebSocket,
  ) {
    ws.addEventListener("message", (ev) => {
      const raw = String(ev.data);
      wire.push({ who, raw });
      const parsed = ServerMsg.safeParse(JSON.parse(raw));
      if (!parsed.success) throw new Error(`invalid server msg to ${who}: ${raw.slice(0, 200)}`);
      const m = parsed.data;
      if (m.t === "host" || m.t === "view" || m.t === "welcome") this.view = m.view;
      if (m.t === "welcome") {
        this.playerId = m.playerId;
        this.token = m.token;
      }
      if (m.t === "more") setTimeout(() => this.ws.readyState === 1 && this.send({ t: "flush" }), m.ms); // as net/socket.ts does
      if (m.t === "locked") this.receipt = m;
      this.msgs.push(m);
      this.waiters = this.waiters.filter((w) => {
        if (this.msgs.length - 1 >= w.from && w.pred(m)) {
          w.resolve(m);
          return false;
        }
        return true;
      });
    });
    ws.addEventListener("close", (ev) => {
      this.closed = { code: ev.code };
    });
  }

  static async connect(who: string, code: string, role: "host" | "play", key?: string): Promise<Client> {
    const res = await SELF.fetch(`http://harre.test/ws/${code}?role=${role}${key ? `&key=${key}` : ""}`, {
      headers: { Upgrade: "websocket" },
    });
    if (!res.webSocket) throw new Error(`no websocket: ${res.status}`);
    res.webSocket.accept();
    return new Client(who, res.webSocket);
  }

  send(m: unknown) {
    this.ws.send(JSON.stringify(m));
  }

  /** Wait for a message (received after `from`, default: any time so far) matching pred. */
  wait<T extends ServerMsg = ServerMsg>(pred: (m: ServerMsg) => boolean, from = 0, ms = 10_000): Promise<T> {
    const hit = this.msgs.slice(from).find(pred);
    if (hit) return Promise.resolve(hit as T);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`${this.who}: timeout waiting; last=${JSON.stringify(this.msgs.at(-1))?.slice(0, 300)}`)), ms);
      this.waiters.push({ pred, from, resolve: (m) => (clearTimeout(t), resolve(m as T)) });
    });
  }

  /** Wait for a view (host or player) in phase [and question index]. */
  waitPhase(phase: string, qi?: number, from = 0) {
    return this.wait(
      (m) => (m.t === "host" || m.t === "view" || m.t === "welcome") && m.view.phase === phase && (qi === undefined || ("qi" in m.view && m.view.qi === qi)),
      from,
    );
  }

  close() {
    this.ws.close(1000, "test");
  }
}

export async function createRoom(body: unknown = {}): Promise<{ code: string; hostKey: string }> {
  const res = await SELF.fetch("http://harre.test/api/rooms", { method: "POST", body: JSON.stringify(body) });
  if (res.status !== 201) throw new Error(`createRoom ${res.status} ${await res.text()}`);
  return res.json();
}

export async function joinPlayer(code: string, name: string, token?: string, last?: unknown): Promise<Client> {
  const c = await Client.connect(name, code, "play");
  c.send({ t: "join", name, ...(token ? { token } : {}), ...(last ? { last } : {}) });
  await c.wait((m) => m.t === "welcome" || m.t === "error");
  return c;
}

export const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
