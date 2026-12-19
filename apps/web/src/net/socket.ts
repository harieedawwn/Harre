
const BACKOFF = [500, 1000, 2000, 4000, 8000];
const PING_MS = 20000;

export interface ConnOpts {
  url: () => string;
  onMsg: (m: Record<string, unknown> & { t: string }) => void;
  onOpen: () => void;
  onStatus?: (s: "connecting" | "open" | "down") => void;
  /** first attempt failed before ever opening (room missing / bad key) */
  onFirstFail?: () => void;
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
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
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
      this.o.onMsg(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      clearInterval(this.pingTimer);
      if (this.dead) return;
      if (!this.everOpen && this.tries === 0 && this.o.onFirstFail) {
        this.o.onFirstFail();
        return;
      }
      this.o.onStatus?.("down");
      const d = BACKOFF[Math.min(this.tries++, BACKOFF.length - 1)]!;
      this.retryTimer = window.setTimeout(() => this.open(), d);
    };
  }
}
