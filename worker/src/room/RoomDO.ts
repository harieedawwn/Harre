/**
 * RoomDO (name = "room:<code>"): I/O shell around a core mode reducer.
 * - WebSocket Hibernation API; socket identity in attachments; keepalive "p"→"q" answered without waking.
 * - One storage alarm for the real deadlines (phases, 2 h expiry). No setTimeout/setInterval: cosmetic updates that
 *   were throttled are fetched by the host itself (`more` → `flush`).
 * - Few rows written (docs/spec/protocol.md "Saving"): every transition is one row; "soft" steps (lobby joins, answers,
 *   guesses) stay in memory and in the player's socket attachment until the next save. An acked answer also carries a
 *   signed receipt the phone hands back after a server restart.
 */
import {
  DANCES,
  type Emote,
  EMOTE_GAP_MS,
  GO_GAP_MS,
  HOST_CMDS,
  KEEPALIVE_PING,
  KEEPALIVE_PONG,
  RATE_LIMIT_PER_SEC,
  ROOM_TTL_MS,
  canSwitch,
  modes,
  parseClientMsg,
  randomAvatar,
  switchRoom,
  withSongs,
  type LeftSongs,
  type ClientMsg,
  type HallPlace,
  type HostCmd,
  type Out,
  type Quiz,
  type Receipt,
  type RoomEvent,
  type ServerMsg,
  type Soft,
  type Step,
} from "@harre/core";
import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.js";
import { loadQuiz } from "../quiz/QuizDO.js";
import { sampleQuiz } from "../quiz/sample.js";
import { hmac, randomId, randomKey, sha256 } from "../util.js";

interface Attachment {
  role: "host" | "play";
  playerId: string | null;
  /** unsaved data of this player; survives hibernation, not billed */
  soft?: Soft | null;
  /** the save `soft` came after: what is older is in storage already, or was undone since */
  rev?: number;
  /** hall: where this player was sent last and what they do there; never in storage */
  at?: HallPlace;
}
interface Meta {
  hostHash: string;
  /** signs answer receipts; new for every game in the room */
  secret?: string;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type State = any;

export interface RoomInit {
  code: string;
  quiz: Quiz;
  hostKey: string;
  mode?: string;
  settings?: Record<string, unknown>;
}

/** at most 5 host views a second while people join, leave or change their look */
export const HOST_VIEW_MS = 220;
/** soft data is saved at most this often … */
const LOBBY_SAVE_MS = 15_000;
const ANSWER_SAVE_MS = 2500;
/** … and at most this often per question */
const ANSWER_SAVES = 1;
/** after a restart, phones get this long before the missing ones count as offline */
const PRESENCE_MS = 8000;
/** a phone whose best round trip is longer than this has a slow line (the projector's menu counts them) */
const SLOW_MS = 400;
/** close codes of a page that said goodbye; a client that gives up on a dead line closes with 4000 (net/socket.ts) */
const CLEAN: ReadonlySet<number> = new Set([1000, 1001, 1005]);
const CROWD: ReadonlySet<string> = new Set(["join", "leave", "avatar", "presence", "hand"]);

/** modes whose phones may send emotes all the time */
const RELAYS: ReadonlySet<string> = new Set(["cup", "race", "tea"]);

export class RoomDO extends DurableObject<Env> {
  private s: State | null = null;
  /** stored once per game: large and constant */
  private quiz: Quiz | null = null;
  private meta: Meta | null = null;
  private alarmAt: number | null = null;
  /** when the room moves on by itself; phones are told, so that they notice a dead line */
  private due: number | null = null;
  private presenceAt: number | null = null;
  /** soft data not in storage yet */
  private unsaved = false;
  private savedAt = 0;
  /** saves of this room so far, kept in the stored state */
  private rev = 0;
  private saves = { key: "", n: 0 };
  private hostSentAt = 0;
  private hostDirty = false;
  private moreAt = 0;
  /** last view each phone got: an identical one is not sent again */
  private last = new WeakMap<WebSocket, string>();
  /** per-socket rate window; in memory only (fine to lose on hibernation) */
  private rate = new WeakMap<WebSocket, { w: number; n: number }>();
  /** hall: when the next tap, emote or hand of a socket is on time */
  private pace = new WeakMap<WebSocket, Record<string, number>>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(KEEPALIVE_PING, KEEPALIVE_PONG));
    void ctx.blockConcurrencyWhile(async () => {
      const got = await ctx.storage.get<unknown>(["state", "meta", "quiz"]);
      this.s = (got.get("state") as State) ?? null;
      this.meta = (got.get("meta") as Meta) ?? null;
      this.alarmAt = await ctx.storage.getAlarm();
      if (!this.s) return;
      this.rev = this.s.rev ?? 0;
      this.quiz = (got.get("quiz") as Quiz) ?? this.s.quiz ?? null; // rooms saved by an older version hold it in the state
      if ("quiz" in this.s || this.hasQuiz()) this.s.quiz = this.quiz;
      this.wake();
    });
  }

  /** quiz modes keep the quiz in their state (in memory only), tools don't */
  private hasQuiz() {
    return "qi" in this.s;
  }

  /** Rebuilt from storage: after hibernation the sockets still hold what was not saved; after a restart they are gone. */
  private wake() {
    const atts = this.ctx.getWebSockets("play").map((w) => w.deserializeAttachment() as Attachment);
    const online = atts.flatMap((a) => (a.playerId ? [a.playerId] : []));
    const soft = atts.flatMap((a) => (a.playerId && a.soft && (a.rev ?? 0) >= this.rev ? [a.soft] : []));
    const restarted = !online.length && [...this.s.players, ...(this.s.watchers ?? [])].some((p: { connected: boolean }) => p.connected);
    const step = this.mode().reduce(this.s, { e: "wake", online, soft, restarted }, Date.now());
    this.s = step.state;
    this.unsaved = soft.length > 0;
    if (restarted) this.presenceAt = Date.now() + PRESENCE_MS;
    this.due = step.hardAlarmAt !== undefined ? step.hardAlarmAt : step.alarmAt;
    this.syncAlarm(this.due);
    // a restart takes the projector's socket without a word
    if (!this.s.away && !this.s.shut && !this.ctx.getWebSockets("host").length) this.run({ e: "hostGone", clean: false }, null);
  }

  private active(now = Date.now()): boolean {
    return !!this.s && this.s.phase !== "ended" && !this.s.shut && now - this.s.lastActivity < ROOM_TTL_MS;
  }

  /** RPC from the Worker. false = code taken by a live room. */
  async init(p: RoomInit): Promise<boolean> {
    if (this.active()) return false;
    for (const ws of this.ctx.getWebSockets()) ws.close(4002, "reset");
    if (this.s) await this.ctx.storage.deleteAll();
    const mode = modes[p.mode ?? "classic"];
    if (!mode) throw new Error("unknown mode");
    this.meta = { hostHash: await sha256(p.hostKey), secret: randomKey() };
    this.alarmAt = null;
    this.presenceAt = null;
    this.begin(p.quiz, mode.init({ code: p.code, quiz: p.quiz, settings: p.settings, now: Date.now() }));
    return true;
  }

  /** RPC: does this code lead to a room? (a refused WebSocket tells the browser nothing) */
  exists(): boolean {
    return !!this.s && !this.s.shut && Date.now() - this.s.lastActivity < ROOM_TTL_MS;
  }

  /** RPC: the host closes the room without a socket (page closed, line down). false = wrong key or no room. */
  async end(hostKey: string): Promise<boolean> {
    if (!this.s || !this.meta || (await sha256(hostKey)) !== this.meta.hostHash) return false;
    this.run({ e: "host", cmd: { t: "end" } }, null);
    return true;
  }

  private begin(quiz: Quiz, state: State) {
    this.s = state;
    this.quiz = (state.quiz as Quiz | undefined) ?? quiz; // the mode may have shuffled it
    this.save({ quiz: this.quiz, meta: this.meta });
    this.due = this.mode().alarmAt(this.s);
    this.syncAlarm(this.due);
  }

  private async switchGame(cmd: Extract<HostCmd, { t: "switch" }>, ws: WebSocket) {
    const mode = Object.hasOwn(modes, cmd.mode) ? modes[cmd.mode] : undefined;
    if (!mode || !canSwitch(this.s)) return;
    const quiz = cmd.quizId === "sample" ? sampleQuiz() : cmd.quizId ? await loadQuiz(this.env, cmd.quizId) : this.quiz && withSongs(this.quiz, this.s.songs as LeftSongs | undefined);
    if (!quiz) return this.send(ws, { t: "error", code: "noQuiz" });
    if (!this.s || !canSwitch(this.s)) return; // the room moved on while the quiz loaded
    this.meta = { ...this.meta!, secret: randomKey() };
    this.begin(quiz, switchRoom(this.s, mode, quiz, cmd.settings, Date.now(), cmd));
    // answers kept on the sockets belong to the last game; question ids start over
    for (const w of this.ctx.getWebSockets("play")) {
      const a = w.deserializeAttachment() as Attachment;
      if (a.soft) w.serializeAttachment({ role: a.role, playerId: a.playerId, ...(a.at ? { at: a.at } : {}) } satisfies Attachment);
    }
    this.deliver([{ to: "views" }], null, false);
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
      if (this.s.shut) return new Response("closed", { status: 404 });
    }
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, playerId: null } satisfies Attachment);
    if (role === "host") {
      if (this.s.away) this.run({ e: "hostBack" }, null);
      this.send(server, this.hostMsg());
      this.sendPlaces(server);
      this.moreAt = 0; // a hint sent before this socket existed will not be answered by it
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    if (typeof data !== "string" || !this.s) return;
    const att = ws.deserializeAttachment() as Attachment;
    // phones: 10 msgs/s; the host clicks deliberately but may burst (keyboard shortcuts)
    if (this.limited(ws, att.role === "host" ? 4 * RATE_LIMIT_PER_SEC : RATE_LIMIT_PER_SEC)) return;
    const msg = parseClientMsg(data);
    if (!msg) return;
    if (msg.t === "flush") {
      if (att.role === "host") this.flush();
      return;
    }
    if (msg.t === "sync") {
      this.send(ws, { t: "sync", c: msg.c, s: Date.now() });
      if (msg.rtt !== undefined && att.playerId) this.run({ e: "rtt", playerId: att.playerId, rtt: msg.rtt }, ws);
      return;
    }
    if (att.role === "host") {
      if (msg.t === "warp" && this.env.E2E !== "1") return; // the clock can be moved in tests only
      if (msg.t === "switch") await this.switchGame(msg, ws);
      else if (HOST_CMDS.has(msg.t)) this.run({ e: "host", cmd: msg as HostCmd }, ws);
      return;
    }
    if (msg.t === "join" && !att.playerId) {
      const last = msg.last && msg.token && (await this.sign(msg.token, msg.last)) === msg.last.sig ? msg.last : undefined;
      const avatar = msg.avatar && /^[0-9a-z]{8}$/.test(msg.avatar) ? msg.avatar : randomAvatar(Math.random);
      this.run({ e: "join", name: msg.name, token: msg.token, newId: randomId(10), newToken: randomKey(), avatar, last }, ws);
    } else if ((msg.t === "go" || msg.t === "emote") && att.playerId) {
      this.relay(ws, att, msg);
    } else if (msg.t === "hand" && att.playerId) {
      if (this.onTime(ws, "hand", GO_GAP_MS)) this.run({ e: "hand", playerId: att.playerId, up: msg.up }, ws);
    } else if (msg.t === "quit" && att.playerId) {
      ws.serializeAttachment({ role: "play", playerId: null } satisfies Attachment); // nothing more is sent to this phone
      this.run({ e: "quit", playerId: att.playerId }, null);
      ws.close(1000, "left");
    } else if (msg.t === "setAvatar" && att.playerId) {
      this.run({ e: "avatar", playerId: att.playerId, avatar: msg.avatar }, ws);
    } else if (msg.t === "guess" && att.playerId) {
      this.run({ e: "guess", playerId: att.playerId, qid: msg.qid, band: msg.band }, ws);
    } else if (msg.t === "back" && att.playerId) {
      this.run({ e: "back", playerId: att.playerId, side: msg.side }, ws);
    } else if (msg.t === "tea" && att.playerId) {
      this.run({ e: "tea", playerId: att.playerId, n: msg.n, do: msg.do }, ws);
    } else if (msg.t === "teaOrder" && att.playerId) {
      this.run({ e: "teaOrder", playerId: att.playerId, shop: msg.shop, drink: { tea: msg.tea, top: msg.top, cov: msg.cov } }, ws);
    } else if (msg.t === "teaSeat" && att.playerId) {
      this.run({ e: "teaSeat", playerId: att.playerId, station: msg.station }, ws);
    } else if (msg.t === "teaName" && att.playerId) {
      this.run({ e: "teaName", playerId: att.playerId, name: msg.name }, ws);
    } else if (msg.t === "hide" && att.playerId) {
      this.run({ e: "hide", playerId: att.playerId, spot: msg.spot }, ws);
    } else if (msg.t === "vote" && att.playerId) {
      this.run({ e: "vote", playerId: att.playerId, options: msg.options }, ws);
    } else if (msg.t === "post" && att.playerId) {
      this.run({ e: "post", playerId: att.playerId, text: msg.text }, ws);
    } else if (msg.t === "pickTeam" && att.playerId) {
      this.run({ e: "team", playerId: att.playerId, team: msg.team }, ws);
    } else if (msg.t === "answer" && att.playerId) {
      this.run({ e: "answer", playerId: att.playerId, qid: msg.qid, value: msg.value, elapsed: msg.elapsed }, ws);
    }
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, "bye");
    } catch {
      /* already closed */
    }
    await this.onGone(ws, CLEAN.has(code));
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
      this.quiz = null;
      this.s = null;
      this.meta = null;
      return;
    }
    if (this.presenceAt !== null && now >= this.presenceAt) {
      this.presenceAt = null;
      const online = this.ctx.getWebSockets("play").flatMap((w) => (w.deserializeAttachment() as Attachment).playerId ?? []);
      this.run({ e: "presence", online }, null);
    }
    this.run({ e: "tick" }, null);
  }

  // ---------- internals ----------
  private mode() {
    const m = modes[this.s.mode];
    if (!m) throw new Error("unknown mode");
    return m;
  }

  private async onGone(ws: WebSocket, clean = false) {
    const att = ws.deserializeAttachment() as Attachment | null;
    if (att?.role === "host" && this.s) {
      const other = this.ctx.getWebSockets("host").some((o) => o !== ws && o.readyState === WebSocket.OPEN);
      if (!other && !this.s.shut) this.run({ e: "hostGone", clean }, null);
      return;
    }
    if (!att?.playerId || !this.s) return;
    const id = att.playerId;
    ws.serializeAttachment({ role: att.role, playerId: null } satisfies Attachment);
    // another live socket for the same player (new tab / fast reconnect) keeps them connected
    const still = this.ctx
      .getWebSockets("play")
      .some((o) => o !== ws && o.readyState === WebSocket.OPEN && (o.deserializeAttachment() as Attachment).playerId === id);
    if (still) return;
    this.run({ e: "leave", playerId: id }, null);
    // what only this socket kept would be gone after the next hibernation
    if (this.unsaved) this.save();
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

  /** One message per `gap` on average; one that the network delivered early is still fine. */
  private onTime(ws: WebSocket, kind: string, gap: number): boolean {
    const now = Date.now();
    const p = this.pace.get(ws) ?? {};
    this.pace.set(ws, p);
    const due = p[kind] ?? 0;
    if (now < due - gap) return false;
    p[kind] = Math.max(now, due) + gap;
    return true;
  }

  /** Walking and emotes in the lobby, cheering at a duel or a race, waiting at the counter: to the projector and into the socket, past the reducer. No row, no frame to a phone. */
  private relay(ws: WebSocket, att: Attachment, msg: Extract<ClientMsg, { t: "go" | "emote" }>) {
    const id = att.playerId!;
    if (this.s.phase !== "lobby" && !(RELAYS.has(this.s.mode) && this.s.phase !== "ended" && msg.t === "emote")) return;
    // turning round is for the counter of the tea shop
    if (msg.t === "emote" && msg.id === "turn" && (this.s.mode !== "tea" || this.s.phase === "lobby")) return;
    // who sits can only clap
    if (this.s.hall?.seated && !(msg.t === "emote" && msg.id === "clap")) return;
    if (!this.onTime(ws, msg.t, msg.t === "go" ? GO_GAP_MS : EMOTE_GAP_MS)) return;
    if (msg.t === "go") ws.serializeAttachment({ ...att, at: { x: msg.x, z: msg.z } } satisfies Attachment);
    else if (this.s.phase === "lobby" && !this.s.hall?.seated) ws.serializeAttachment({ ...att, at: { ...att.at, emote: DANCES.includes(msg.id as Emote) ? (msg.id as Emote) : undefined } } satisfies Attachment);
    const json = JSON.stringify(msg.t === "go" ? { t: "go", id, x: msg.x, z: msg.z } : { t: "emote", id, emote: msg.id });
    for (const w of this.ctx.getWebSockets("host")) this.raw(w, json);
  }

  private sendPlaces(host: WebSocket) {
    if (this.s.phase !== "lobby") return;
    const at: Record<string, HallPlace> = {};
    for (const w of this.ctx.getWebSockets("play")) {
      const a = w.deserializeAttachment() as Attachment;
      if (a.playerId && a.at) at[a.playerId] = a.at;
    }
    if (Object.keys(at).length) this.send(host, { t: "places", at });
  }

  private send(ws: WebSocket, msg: ServerMsg) {
    this.raw(ws, JSON.stringify(msg));
  }
  private raw(ws: WebSocket, json: string) {
    try {
      ws.send(json);
    } catch {
      /* socket gone; close handler cleans up */
    }
  }

  /** An alarm that is already set earlier is left alone: it fires, finds nothing due and is set again. Each set is a row. */
  private syncAlarm(next: number | null) {
    if (!this.s) return;
    const at = Math.min(next ?? Infinity, this.presenceAt ?? Infinity, this.s.lastActivity + ROOM_TTL_MS);
    if (this.alarmAt !== null && this.alarmAt <= at) return;
    this.alarmAt = at;
    this.write(() => this.ctx.storage.setAlarm(at));
  }

  /** The output gate holds outgoing frames until the write is durable. When a daily limit refuses writes, the game goes on from memory. */
  private write(f: () => Promise<void>) {
    const lost = (e: unknown) => console.error("write refused", e);
    try {
      f().catch(lost);
    } catch (e) {
      lost(e);
    }
  }

  private save(more: Record<string, unknown> = {}) {
    const state = { ...this.s, rev: ++this.rev };
    delete state.quiz;
    this.unsaved = false;
    this.savedAt = Date.now();
    this.write(() => this.ctx.storage.put({ state, ...more }));
  }

  /** Soft steps are saved now and then, so that a restart with lost phones costs little. */
  private softSave() {
    this.unsaved = true;
    const now = Date.now();
    if (this.s.phase === "lobby") {
      if (now - this.savedAt >= LOBBY_SAVE_MS) this.save();
      return;
    }
    const every = this.mode().saveMs;
    if (every !== undefined) {
      if (now - this.savedAt >= every) this.save();
      return;
    }
    const key = `${this.s.phase}:${this.s.qi}`;
    if (this.saves.key !== key) this.saves = { key, n: 0 };
    if (this.saves.n < ANSWER_SAVES && now - this.savedAt >= ANSWER_SAVE_MS) {
      this.saves.n++;
      this.save();
    }
  }

  private sign(token: string, a: Omit<Receipt, "sig">): Promise<string> {
    return hmac(this.meta?.secret ?? "", JSON.stringify([token, a.qid, a.value, a.elapsed]));
  }

  private async ack(ws: WebSocket, playerId: string, msg: Extract<ServerMsg, { t: "locked" }>) {
    const a = this.s.answers?.[playerId];
    const p = this.s.players.find((x: { id: string }) => x.id === playerId);
    if (!a || !p) return this.send(ws, msg);
    const sig = await this.sign(p.token, { qid: msg.qid, value: a.value, elapsed: a.elapsed });
    this.send(ws, { ...msg, elapsed: a.elapsed, sig });
  }

  /** The host asked for what was held back. */
  private flush() {
    this.moreAt = 0;
    this.run({ e: "tick" }, null);
    if (this.hostDirty) this.pushHost(false);
  }

  private hostMsg(): ServerMsg {
    const slow = this.s.players.filter((p: { connected: boolean; rtt?: number }) => p.connected && (p.rtt ?? 0) > SLOW_MS).length;
    return { t: "host", view: this.mode().hostView(this.s), ...(slow ? { slow } : {}) };
  }

  /** Host sockets get the view now, or a hint to ask again when the last one was sent less than HOST_VIEW_MS ago. */
  private pushHost(now: boolean) {
    const hosts = this.ctx.getWebSockets("host");
    const t = Date.now();
    if (!now && t - this.hostSentAt < HOST_VIEW_MS) {
      this.hostDirty = true;
      return this.askLater(hosts);
    }
    this.hostSentAt = t;
    this.hostDirty = false;
    if (!hosts.length) return;
    const json = JSON.stringify(this.hostMsg());
    for (const w of hosts) this.raw(w, json);
  }
  private askLater(hosts: WebSocket[], at = this.hostSentAt + HOST_VIEW_MS) {
    if (!hosts.length || Date.now() < this.moreAt) return;
    this.moreAt = Date.now() + 2 * HOST_VIEW_MS;
    const ms = Math.max(20, at - Date.now() + 5);
    for (const w of hosts) this.send(w, { t: "more", ms });
  }

  private run(ev: RoomEvent, self: WebSocket | null) {
    const step: Step<State> = this.mode().reduce(this.s, ev, Date.now());
    this.s = step.state;
    const deadline = step.hardAlarmAt !== undefined ? step.hardAlarmAt : step.alarmAt;
    if (step.persist === "soft") this.softSave();
    else if (step.persist !== false) this.save();
    this.due = deadline;
    this.syncAlarm(deadline);
    this.deliver(step.out, self, CROWD.has(ev.e));
    if (step.persist === "soft" && self) this.keepSoft(self);
    // the projector drops a pending `flush` when the rope arrives (net/socket.ts), so the next hint has to be sent
    if (step.out.some((o) => o.to === "host" && o.msg.t === "rope")) {
      this.moreAt = 0;
      if (this.hostDirty) this.askLater(this.ctx.getWebSockets("host"));
    }
    if (step.alarmAt !== deadline) this.askLater(this.ctx.getWebSockets("host"), step.alarmAt ?? undefined);
  }

  private keepSoft(ws: WebSocket) {
    const a = ws.deserializeAttachment() as Attachment;
    if (a.playerId) ws.serializeAttachment({ ...a, soft: this.mode().soft?.(this.s, a.playerId) ?? null, rev: this.rev } satisfies Attachment);
  }

  /** `crowd`: the event came from people coming and going, so the host view may be throttled. */
  private deliver(out: readonly Out[], self: WebSocket | null, crowd: boolean) {
    const mode = this.mode();
    const due: { dueIn?: number } = this.due === null ? {} : { dueIn: Math.max(0, this.due - Date.now()) };
    const views = out.some((o) => o.to === "views");
    // one player's answer touches one socket; don't read 200 attachments for it
    const wide = views || out.some((o) => o.to !== "self" && o.to !== "host" && o.to !== "hostView") || out.some((o) => "msg" in o && o.msg.t === "welcome");
    const sockets = wide ? this.ctx.getWebSockets("play") : [];
    const atts = new Map(sockets.map((ws) => [ws, ws.deserializeAttachment() as Attachment]));
    const toClose: WebSocket[] = [];
    const drop = (w: WebSocket) => {
      const a: Attachment = { role: "play", playerId: null };
      w.serializeAttachment(a);
      atts.set(w, a);
      toClose.push(w);
    };
    for (const o of out) {
      if (o.to === "views" || o.to === "hostView") continue;
      if (o.to === "host") {
        for (const w of this.ctx.getWebSockets("host")) this.send(w, o.msg);
        continue;
      }
      if (o.msg.t === "welcome" && self) {
        // bind this socket to the player; drop older sockets of the same player
        const id = o.msg.playerId;
        let at: HallPlace | undefined;
        for (const w of sockets)
          if (w !== self && atts.get(w)?.playerId === id) {
            at = atts.get(w)!.at;
            drop(w);
          }
        const a: Attachment = { role: "play", playerId: id, ...(at ? { at } : {}) };
        self.serializeAttachment(a);
        atts.set(self, a);
        this.last.set(self, JSON.stringify(o.msg.view));
      }
      if (o.msg.t === "locked" && self) {
        const id = (self.deserializeAttachment() as Attachment).playerId;
        if (id) this.ctx.waitUntil(this.ack(self, id, o.msg));
        continue;
      }
      let targets: WebSocket[];
      if (o.to === "self") targets = self ? [self] : [];
      else if (o.to === "players") targets = sockets.filter((w) => atts.get(w)?.playerId);
      else {
        const id = o.to.player;
        targets = sockets.filter((w) => atts.get(w)?.playerId === id);
      }
      for (const w of targets) {
        if (o.msg.t === "view") this.last.set(w, JSON.stringify(o.msg.view));
        this.send(w, o.msg.t === "view" || o.msg.t === "welcome" ? { ...o.msg, ...due } : o.msg);
        if (o.close) drop(w);
      }
    }
    const tail = due.dueIn === undefined ? "" : `,"dueIn":${due.dueIn}`;
    if (views)
      for (const w of sockets) {
        const id = atts.get(w)?.playerId;
        const view = id ? mode.playerView(this.s, id) : null;
        if (!view) continue;
        const json = JSON.stringify(view);
        if (this.last.get(w) === json) continue;
        this.last.set(w, json);
        this.raw(w, `{"t":"view","view":${json}${tail}}`);
      }
    if (views || out.some((o) => o.to === "hostView")) this.pushHost(!crowd);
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
