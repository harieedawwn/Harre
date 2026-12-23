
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
}

/** WebSocket with backoff reconnect, keepalive "p"/"q", clock sync and visibility rejoin. */
export class Conn {
  private ws: WebSocket | null = null;
  private tries = 0;
  private everOpen = false;
  private dead = false;
  private missed = 0;
  private pingTimer = 0;
  private retryTimer = 0;
  private sent: Sent | null = null;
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
    if (x.t === "answer") this.sent = { qid: x.qid, value: x.value, elapsed: x.elapsed };
    if (x.t === "join" && this.sent?.sig) m = { ...m, last: this.sent };
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }

  /** Answer bookkeeping: receipts, resend after a lost connection, and the host's `more` → `flush`. */
  private track(m: Record<string, unknown> & { t: string }): void {
    if (m.t === "more") setTimeout(() => this.send({ t: "flush" }), Number(m.ms) || 200);
    else if (m.t === "locked" && this.sent?.qid === m.qid && typeof m.sig === "string") this.sent = { ...this.sent!, elapsed: Number(m.elapsed), sig: m.sig };
    else if (m.t === "rejected" && m.reason !== "dup" && this.sent?.qid === m.qid) this.sent = null;
    else if ((m.t === "welcome" || m.t === "view") && this.sent) {
      const v = m.view as { phase?: string; answered?: boolean; question?: { qid: string } | null };
      // a new question or a new game in the same room
      if (v.phase === "intro" || v.phase === "lobby") this.sent = null;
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

  private ping(): void {
    if (this.missed >= 2) {
      this.ws?.close();
      return;
    }
    this.missed++;
    this.ws?.send("p");
  }

  private open(): void {
    if (this.dead || (this.ws && this.ws.readyState <= 1)) return;
    this.o.onStatus?.("connecting");
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${this.o.url()}`);
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      this.everOpen = true;
      this.missed = 0;
      clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => this.ping(), PING_MS);
      this.o.onStatus?.("open");
      this.o.onOpen();
      this.sync(3);
    };
    ws.onmessage = (ev) => {
      const d = String(ev.data);
      if (d === "q") {
        this.missed = 0;
        return;
      }
      this.missed = 0;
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
