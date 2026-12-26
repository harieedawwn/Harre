
/** first retry within 2 s, then up to 2, 4, 8 s; the exact moment is random so that a whole school doesn't return at once */
const BACKOFF = [2000, 2000, 4000, 8000];
const retryDelay = (tries: number) => 200 + Math.random() * BACKOFF[Math.min(tries, BACKOFF.length - 1)]!;
/** close code of a socket that another tab of the same player replaced */
const REPLACED = 4001;
const PING_MS = 20000;

export interface ConnOpts {
  url: () => string;
  onMsg: (m: Record<string, unknown> & { t: string }) => void;
  onOpen: () => void;
  onStatus?: (s: "connecting" | "open" | "down" | "overloaded") => void;
  /** first attempt failed before ever opening (room missing / bad key) */
  onFirstFail?: (why: "noRoom" | "overloaded") => void;
}

/** the answer to the current question: resent when no ack came, proven with its receipt when one did */
interface Sent {
  qid: string;
  value: unknown;
  elapsed: number;
  sig?: string;
  /** which opening of the question: ids start over when the same room plays another game */
  openAt?: number;
}
/** no sign of life this long after a ping: the connection is dead, whatever the browser says (a laptop that slept, a phone that changed networks) */
const DEAD_MS = 6000;
/** … and after an answer, whose ack normally takes one round trip: the sooner the line is replaced, the likelier it still counts */
const ACK_MS = 3500;
/** … and for the projector, where a class is waiting */
const PROBE_MS = 2500;
const CONNECT_MS = 10000;

/** WebSocket with backoff reconnect, keepalive "p"/"q", clock sync and visibility rejoin. */
export class Conn {
  private ws: WebSocket | null = null;
  private tries = 0;
  private everOpen = false;
  private dead = false;
  private pingTimer = 0;
  private retryTimer = 0;
  private sent: Sent | null = null;
  private openAt = 0;
  private round = 0;
  /** a vote or a hiding spot no view has confirmed yet */
  private choice: { m: { t?: string; spot?: number | null }; round: number } | null = null;
  private deadTimer = 0;
  private flushTimer = 0;
  /** a probe is out until then: asking again must not move its limit */
  private probing = 0;
  /** when the last frame came */
  private heard = 0;
  private samples: { rtt: number; off: number }[] = [];

  constructor(private o: ConnOpts) {
    document.addEventListener("visibilitychange", this.onVis);
    addEventListener("online", this.onVis);
    this.open();
  }

  /** best measured round trip (ms), 200 until measured */
  get rtt(): number {
    return this.samples.length ? Math.min(...this.samples.map((s) => s.rtt)) : 200;
  }
  /** server clock estimate */
  now(): number {
    const b = this.samples.reduce<{ rtt: number; off: number } | null>((a, s) => (!a || s.rtt < a.rtt ? s : a), null);
    return Date.now() + (b ? b.off : 0);
  }

  send(m: object): void {
    const x = m as { t?: string } & Sent;
    if (x.t === "answer") this.sent = { qid: x.qid, value: x.value, elapsed: x.elapsed, openAt: this.openAt };
    if (x.t === "vote" || x.t === "hide") this.choice = { m, round: this.round };
    if (x.t === "join" && this.sent?.sig) m = { ...m, last: { qid: this.sent.qid, value: this.sent.value, elapsed: this.sent.elapsed, sig: this.sent.sig } };
    if (this.ws?.readyState !== 1) return;
    this.ws.send(JSON.stringify(m));
    if (x.t === "answer" || x.t === "vote" || x.t === "hide") this.watch(ACK_MS);
  }

  /** Answer bookkeeping: receipts, resend after a lost connection, and the host's `more` → `flush`. */
  private track(m: Record<string, unknown> & { t: string }): void {
    if (m.t === "more") {
      clearTimeout(this.flushTimer);
      this.flushTimer = window.setTimeout(() => this.send({ t: "flush" }), Number(m.ms) || 200);
    } else if (m.t === "rope") clearTimeout(this.flushTimer); // what was held back has come with a later answer
    else if (m.t === "locked" && this.sent?.qid === m.qid && typeof m.sig === "string") this.sent = { ...this.sent!, elapsed: Number(m.elapsed), sig: m.sig };
    else if (m.t === "rejected" && m.reason !== "dup" && this.sent?.qid === m.qid) this.sent = null;
    if (m.t === "welcome" || m.t === "view") {
      const v = m.view as { phase?: string; round?: number; mine?: unknown; openAt?: number; answered?: boolean; question?: { qid: string } | null };
      this.openAt = v.openAt ?? 0;
      this.round = v.round ?? 0;
      const c = this.choice;
      if (c && (c.round !== this.round || (v.phase !== "open" && v.phase !== "hiding") || (c.m.t === "vote" ? v.mine != null : v.mine === (c.m.spot ?? "out")))) this.choice = null;
      else if (c && m.t === "welcome") this.send(c.m);
      if (!this.sent) return;
      // a new question, or a new game in the same room (also one that began while this phone was away)
      if (v.phase === "intro" || v.phase === "lobby" || (v.phase === "open" && this.sent.openAt !== this.openAt)) this.sent = null;
      else if (m.t === "welcome" && v.phase === "open" && !v.answered && v.question?.qid === this.sent.qid)
        this.send({ t: "answer", qid: this.sent.qid, value: this.sent.value, elapsed: this.sent.elapsed });
    }
  }

  /** 3 quick samples (join) or 1 (before each question) */
  sync(n = 1): void {
    for (let i = 0; i < n; i++) setTimeout(() => this.send({ t: "sync", c: Date.now(), rtt: this.samples.length ? this.rtt : undefined }), i * 150);
  }

  close(): void {
    this.dead = true;
    document.removeEventListener("visibilitychange", this.onVis);
    removeEventListener("online", this.onVis);
    clearInterval(this.pingTimer);
    clearTimeout(this.retryTimer);
    clearTimeout(this.deadTimer);
    this.ws?.close();
  }

  private onVis = () => {
    if (this.dead || document.visibilityState === "hidden") return;
    if (this.ws?.readyState === 1) this.ping();
    else {
      clearTimeout(this.retryTimer);
      this.open();
    }
  };

  /** Is the line alive? Answered without waking the room; no answer in `PROBE_MS` = a new line. */
  probe(): void {
    if (this.ws?.readyState !== 1 || Date.now() < this.probing) return;
    this.probing = Date.now() + PROBE_MS;
    this.ws.send("p");
    this.watch(PROBE_MS);
  }

  private ping(): void {
    this.ws?.send("p");
    this.watch(DEAD_MS);
  }

  /** Gives up on the current socket unless it shows a sign of life in time. */
  private watch(ms: number): void {
    const ws = this.ws;
    clearTimeout(this.deadTimer);
    const due = Date.now() + ms;
    this.deadTimer = window.setTimeout(() => {
      if (this.ws !== ws || this.dead) return;
      // the page itself stood still (a heavy scene, a slow computer): the answer may be waiting in the queue
      if (Date.now() - due > 250) return this.watch(1000);
      // close() on a dead line can take a minute to report back, so don't wait for it
      this.ws = null;
      ws?.close(4000); // not a goodbye: the room waits longer for a lost line
      this.o.onStatus?.("down");
      this.open();
    }, ms);
  }

  private open(): void {
    if (this.dead || (this.ws && this.ws.readyState <= 1)) return;
    this.o.onStatus?.("connecting");
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${this.o.url()}`);
    this.ws = ws;
    this.probing = 0;
    this.watch(CONNECT_MS);
    ws.onopen = () => {
      clearTimeout(this.deadTimer);
      this.tries = 0;
      this.everOpen = true;
      clearInterval(this.pingTimer);
      // a line that has just brought a frame is alive: no message needed (the rope sends one every second)
      this.pingTimer = window.setInterval(() => { if (Date.now() - this.heard > 5000) this.ping(); }, PING_MS);
      this.o.onStatus?.("open");
      this.o.onOpen();
      this.sync(3);
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      clearTimeout(this.deadTimer);
      this.heard = Date.now();
      this.probing = 0;
      const d = String(ev.data);
      if (d === "q") return;
      let m: (Record<string, unknown> & { t: string }) | null = null;
      try {
        m = JSON.parse(d);
      } catch {
        return;
      }
      if (!m || typeof m.t !== "string") return;
      if (m.t === "sync" && typeof m.c === "number" && typeof m.s === "number") {
        const rtt = Math.max(0, Date.now() - m.c);
        this.samples.push({ rtt, off: m.s - (m.c + rtt / 2) });
        if (this.samples.length > 5) this.samples.shift();
        return;
      }
      this.track(m);
      this.o.onMsg(m);
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      clearInterval(this.pingTimer);
      clearTimeout(this.deadTimer);
      if (this.dead) return;
      const first = !this.everOpen && this.tries === 0 && !!this.o.onFirstFail;
      if (!first) this.o.onStatus?.("down");
      // two tabs of one player would push each other out forever: the hidden one waits until it is looked at
      if (ev.code === REPLACED) return;
      const again = () => {
        clearTimeout(this.retryTimer);
        this.retryTimer = window.setTimeout(() => this.open(), retryDelay(this.tries++));
      };
      if (!first && this.tries !== 2) return again();
      // a refused WebSocket gives no reason, so ask once
      void this.why().then((w) => {
        if (this.dead || this.ws !== ws || ws.readyState !== 3) return;
        if (first && w !== "retry") return this.o.onFirstFail!(w);
        if (w === "overloaded") this.o.onStatus?.("overloaded");
        again();
      });
    };
  }

  private async why(): Promise<"noRoom" | "overloaded" | "retry"> {
    const code = /\d{6}/.exec(this.o.url())?.[0];
    try {
      const res = await fetch(`/api/rooms/${code}`);
      // 404 = gone, or a wrong host key; anything else that fails is a limit or an outage
      if (res.status === 404) return "noRoom";
      if (!res.ok) return "overloaded";
      return this.o.url().includes("role=host") ? "noRoom" : "retry";
    } catch {
      return "retry";
    }
  }
}
