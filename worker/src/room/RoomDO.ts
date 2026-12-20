/**
 * RoomDO (name = "room:<code>"): I/O shell around a core mode reducer.
 * - WebSocket Hibernation API; socket identity in attachments; keepalive "p"→"q" answered without waking.
 * - One storage alarm for every deadline (reducer alarmAt + 2 h expiry). No setTimeout/setInterval.
 * - State persisted on every transition (one JSON value), rebuilt in the constructor.
 */
import {
  HOST_CMDS,
  KEEPALIVE_PING,
  KEEPALIVE_PONG,
  RATE_LIMIT_PER_SEC,
  ROOM_TTL_MS,
  modes,
  parseClientMsg,
  type HostCmd,
  type Quiz,
  type RoomEvent,
  type ServerMsg,
  type PickerSettings,
  type TeamConfig,
  type Settings,
} from "@harre/core";
import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.js";
import { randomId, randomKey, sha256 } from "../util.js";

interface Attachment {
  role: "host" | "play";
  playerId: string | null;
}
interface Meta {
  hostHash: string;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type State = any;

export interface RoomInit {
  code: string;
  quiz: Quiz;
  hostKey: string;
  mode?: string;
  settings?: Partial<Settings> | Partial<PickerSettings> | Partial<TeamConfig>;
}

export class RoomDO extends DurableObject<Env> {
  private s: State | null = null;
  private meta: Meta | null = null;
  private alarmAt: number | null = null;
  /** per-socket rate window; in memory only (fine to lose on hibernation) */
  private rate = new WeakMap<WebSocket, { w: number; n: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(KEEPALIVE_PING, KEEPALIVE_PONG));
    void ctx.blockConcurrencyWhile(async () => {
      const got = await ctx.storage.get<State | Meta>(["state", "meta"]);
      this.s = (got.get("state") as State) ?? null;
      this.meta = (got.get("meta") as Meta) ?? null;
      this.alarmAt = await ctx.storage.getAlarm();
    });
  }

  private active(now = Date.now()): boolean {
    return !!this.s && this.s.phase !== "ended" && now - this.s.lastActivity < ROOM_TTL_MS;
  }

  /** RPC from the Worker. false = code taken by a live room. */
  async init(p: RoomInit): Promise<boolean> {
    if (this.active()) return false;
    for (const ws of this.ctx.getWebSockets()) ws.close(4002, "reset");
    await this.ctx.storage.deleteAll();
    const mode = modes[p.mode ?? "classic"];
    if (!mode) throw new Error("unknown mode");
    const now = Date.now();
    this.s = mode.init({ code: p.code, quiz: p.quiz, settings: p.settings, now });
    this.meta = { hostHash: await sha256(p.hostKey) };
    await this.ctx.storage.put({ state: this.s, meta: this.meta });
    this.alarmAt = null;
    await this.syncAlarm(mode.alarmAt(this.s));
    return true;
  }

  override async fetch(req: Request): Promise<Response> {
    if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("expected websocket", { status: 426 });
    // ended rooms still accept sockets (players see the final result) until they expire
    if (!this.s || Date.now() - this.s.lastActivity >= ROOM_TTL_MS) return new Response("no room", { status: 404 });
    const url = new URL(req.url);
    const role = url.searchParams.get("role") === "host" ? "host" : "play";
    if (role === "host") {
      const key = url.searchParams.get("key") ?? "";
      if (!this.meta || (await sha256(key)) !== this.meta.hostHash) return new Response("bad key", { status: 403 });
    }
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, playerId: null } satisfies Attachment);
    if (role === "host") this.send(server, { t: "host", view: this.mode().hostView(this.s) });
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    if (typeof data !== "string" || !this.s) return;
    const att = ws.deserializeAttachment() as Attachment;
    // phones: 10 msgs/s; the host clicks deliberately but may burst (keyboard shortcuts)
    if (this.limited(ws, att.role === "host" ? 4 * RATE_LIMIT_PER_SEC : RATE_LIMIT_PER_SEC)) return;
    const msg = parseClientMsg(data);
    if (!msg) return;
    if (msg.t === "sync") {
      this.send(ws, { t: "sync", c: msg.c, s: Date.now() });
      if (msg.rtt !== undefined && att.playerId) await this.run({ e: "rtt", playerId: att.playerId, rtt: msg.rtt }, ws);
      return;
    }
    if (att.role === "host") {
      if (HOST_CMDS.has(msg.t)) await this.run({ e: "host", cmd: msg as HostCmd }, ws);
      return;
    }
    if (msg.t === "join" && !att.playerId) {
      await this.run({ e: "join", name: msg.name, token: msg.token, newId: randomId(10), newToken: randomKey() }, ws);
    } else if (msg.t === "hide" && att.playerId) {
      await this.run({ e: "hide", playerId: att.playerId, spot: msg.spot }, ws);
    } else if (msg.t === "vote" && att.playerId) {
      await this.run({ e: "vote", playerId: att.playerId, options: msg.options }, ws);
    } else if (msg.t === "post" && att.playerId) {
      await this.run({ e: "post", playerId: att.playerId, text: msg.text }, ws);
    } else if (msg.t === "pickTeam" && att.playerId) {
      await this.run({ e: "team", playerId: att.playerId, team: msg.team }, ws);
    } else if (msg.t === "answer" && att.playerId) {
      await this.run({ e: "answer", playerId: att.playerId, qid: msg.qid, value: msg.value, elapsed: msg.elapsed }, ws);
    }
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, "bye");
    } catch {
      /* already closed */
    }
    await this.onGone(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.onGone(ws);
  }

  override async alarm(): Promise<void> {
    this.alarmAt = null;
    if (!this.s) return;
    const now = Date.now();
    if (now - this.s.lastActivity >= ROOM_TTL_MS) {
      for (const ws of this.ctx.getWebSockets()) ws.close(4003, "expired");
      await this.ctx.storage.deleteAll();
      this.s = null;
      this.meta = null;
      return;
    }
    await this.run({ e: "tick" }, null);
  }

  // ---------- internals ----------
  private mode() {
    const m = modes[this.s.mode];
    if (!m) throw new Error("unknown mode");
    return m;
  }

  private async onGone(ws: WebSocket) {
    const att = ws.deserializeAttachment() as Attachment | null;
    if (!att?.playerId || !this.s) return;
    const id = att.playerId;
    ws.serializeAttachment({ ...att, playerId: null });
    // another live socket for the same player (new tab / fast reconnect) keeps them connected
    const still = this.ctx
      .getWebSockets("play")
      .some((o) => o !== ws && o.readyState === WebSocket.OPEN && (o.deserializeAttachment() as Attachment).playerId === id);
    if (!still) await this.run({ e: "leave", playerId: id }, null);
  }

  private limited(ws: WebSocket, max: number): boolean {
    const now = Date.now();
    const r = this.rate.get(ws);
    if (!r || now - r.w >= 1000) {
      this.rate.set(ws, { w: now, n: 1 });
      return false;
    }
    r.n++;
    return r.n > max;
  }

  private send(ws: WebSocket, msg: ServerMsg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* socket gone; close handler cleans up */
    }
  }

  private async syncAlarm(next: number | null) {
    if (!this.s) return;
    const expiry = this.s.lastActivity + ROOM_TTL_MS;
    const at = Math.min(next ?? Infinity, expiry);
    if (at !== this.alarmAt) {
      this.alarmAt = at;
      await this.ctx.storage.setAlarm(at);
    }
  }

  private async run(ev: RoomEvent, self: WebSocket | null) {
    const mode = this.mode();
    const step = mode.reduce(this.s, ev, Date.now());
    this.s = step.state;
    if (step.persist !== false) await this.ctx.storage.put("state", this.s);
    await this.syncAlarm(step.alarmAt);

    const sockets = this.ctx.getWebSockets();
    const atts = new Map(sockets.map((ws) => [ws, ws.deserializeAttachment() as Attachment]));
    const toClose: WebSocket[] = [];
    let welcomed: string | null = null;
    for (const o of step.out) {
      if (o.to === "views") continue;
      let targets: WebSocket[] = [];
      if (o.to === "self") targets = self ? [self] : [];
      else if (o.to === "host") targets = sockets.filter((w) => atts.get(w)?.role === "host");
      else if (o.to === "players") targets = sockets.filter((w) => atts.get(w)?.playerId);
      else {
        const id = o.to.player;
        targets = sockets.filter((w) => atts.get(w)?.playerId === id);
      }
      if (o.msg.t === "welcome" && self) {
        // bind this socket to the player; drop older sockets of the same player
        welcomed = o.msg.playerId;
        for (const w of sockets) {
          if (w !== self && atts.get(w)?.playerId === welcomed) {
            const a = { role: "play" as const, playerId: null };
            w.serializeAttachment(a);
            atts.set(w, a);
            toClose.push(w);
          }
        }
        const a = { role: "play" as const, playerId: welcomed };
        self.serializeAttachment(a);
        atts.set(self, a);
      }
      for (const w of targets) {
        this.send(w, o.msg);
        if (o.close) {
          const a = atts.get(w)!;
          w.serializeAttachment({ ...a, playerId: null });
          atts.set(w, { ...a, playerId: null });
          toClose.push(w);
        }
      }
    }
    if (step.out.some((o) => o.to === "views") && this.s) {
      const hv: ServerMsg = { t: "host", view: mode.hostView(this.s) };
      const hostJson = JSON.stringify(hv);
      for (const w of sockets) {
        const a = atts.get(w);
        if (!a) continue;
        if (a.role === "host") {
          try {
            w.send(hostJson);
          } catch {
            /* gone */
          }
        } else if (a.playerId && a.playerId !== welcomed) {
          const view = mode.playerView(this.s, a.playerId);
          if (view) this.send(w, { t: "view", view });
        }
      }
    }
    for (const w of toClose) {
      try {
        w.close(4001, "closed");
      } catch {
        /* already closed */
      }
    }
  }
}

export function roomStub(env: Env, code: string) {
  return env.ROOM.get(env.ROOM.idFromName(`room:${code}`), { locationHint: "apac" });
}
