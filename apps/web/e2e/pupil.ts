import { BASE } from "./m1.helpers";
import { teaStep } from "../src/host/lab/tea";

/** a pupil without a page; plays whatever it is asked to */
export class Pupil {
  ws!: WebSocket; view: any; id = ""; private hands = 0; private doing = ""; private timer: any;
  constructor(private code: string, readonly name: string) {}
  open() {
    return new Promise<this>((ok) => {
      this.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${this.code}?role=play`);
      this.ws.onopen = () => this.say({ t: "join", name: this.name });
      this.ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data));
        if (m.view) { this.view = m.view; this.hands = 0; }
        if (m.t === "welcome") { this.id = m.playerId; ok(this); }
        if (m.t === "judged") { this.view.run.ask = m.next; if (this.view.guest) this.view.guest.bar = m.bar; }
        if (m.t === "shop") Object.assign(this.view, { shop: m.shop, did: m.did });
        if (m.t === "free") this.view.guest.free = m.free;
        if (m.t === "rejected") { this.doing = ""; setTimeout(() => this.act(), 700); return; }
        this.act();
      };
    });
  }
  private say(m: object) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  private act() {
    const v = this.view;
    if (!v || v.phase === "lobby" || this.hands > v.did) return;
    const s = teaStep(v, Date.now() - v.openAt, () => 700 + Math.random() * 600, ["wave", "jump"]);
    if (!s) { clearTimeout(this.timer); this.doing = ""; return; }
    if (this.doing === s.key) return;
    clearTimeout(this.timer);
    this.doing = s.key;
    this.timer = setTimeout(() => {
      this.doing = "";
      if (s.k === "do") this.say({ t: "tea", n: (this.hands = v.did + 1), do: s.do });
      else if (s.k === "send") this.say(s.msg);
      else this.say({ t: "answer", qid: String(v.run.ask.n), value: v.run.ask.choices.find((c: any) => c.text === "Đúng").id, elapsed: 800 });
    }, s.ms);
  }
  close() { clearTimeout(this.timer); this.ws.close(); }
}
