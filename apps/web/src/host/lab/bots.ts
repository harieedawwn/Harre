/**
 * Pupils who are not there: real players over real sockets, so the room cannot tell them from phones. They answer, vote, write, hide, walk,
 * dance, raise a hand and cheer in every mode. What is right they know from the quizzes, and which question stands from the projector's view:
 * they listen in with the key of the room this browser opened itself. Only for the test page.
 */
import { orderCorrect, parseQuiz, randomAvatar, type AnyHostView, type Question, type Quiz, type TeaPlayerView, type TeaShop } from "@harre/core";
import sample from "@harre/core/quiz/samples/sample-vi.json";
import { DANCES, EMOTES } from "@harre/core/modes/hall/pace.js";
import { TEST_QUIZ } from "./quiz";
import { teaStep } from "./tea";

export type Level = "mixed" | "strong" | "weak" | "spoil";
export interface Where { code: string; hostKey: string; quizId?: string }
type Q = { type: string; choices: { id: string; text: string }[]; prompt: string };
/** the parts of all the views that a bot looks at */
interface View {
  mode?: string; phase: string; question?: (Partial<Q> & { qid: string; n?: number }) | null; openAt?: number; closesAt?: number; answered?: boolean; eligible?: boolean; canGuess?: boolean; paused?: unknown; pausedAt?: number | null;
  run?: { ask?: Q & { n: number } }; side?: number | null; canBack?: boolean; backing?: number | null; inRound?: boolean; mine?: unknown; spots?: number; options?: number; multi?: boolean; round?: unknown; left?: number; nextAt?: number; team?: number | null; free?: number[]; taken?: number[]; hall?: { hand: boolean }; cfg?: { count?: number; device?: string }; me?: { id: string };
}
const NAMES = "Minh Anh,Gia Bảo,Khánh Chi,Tiến Dũng,Hương Giang,Thu Hà,Quang Huy,Ngọc Khánh,Đăng Khoa,Thảo Linh,Hải Long,Phương Mai,Nhật Nam,Bảo Ngọc,Yến Nhi,Hoàng Phúc,Minh Quân,Diễm Quỳnh,Thái Sơn,Thanh Tâm,Đức Thắng,Anh Thư,Bảo Trâm,Quốc Trung,Cẩm Tú,Anh Tuấn,Hà Vy,Tường Vi,Hải Yến,Trọng Nghĩa,Kim Oanh,Đình Phong,Mỹ Duyên,Công Vinh,Lan Hương,Hữu Đạt,Tuyết Nhung,Xuân Trường,Bích Ngọc,Việt Hoàng".split(",");
export const MAX_BOTS = NAMES.length;
const POSTS = ["Em thích phần thí nghiệm", "Bài hôm nay dễ hiểu", "Phần cuối hơi nhanh ạ", "Cho em xin thêm ví dụ", "Vui", "Hay", "Hay", "Thú vị", "Hơi khó", "Khó", "Em muốn chơi lại", "Thú vị"];
const rnd = Math.random, some = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!, span = (a: number, b: number) => a + rnd() * (b - a);

const known = [TEST_QUIZ, sample].flatMap((x) => { const r = parseQuiz(x); return r.ok ? [r.quiz] : []; });
const asked = new Map<string, Promise<void>>();
/** a quiz of the teacher's own */
function learn(id?: string) {
  if (id && !asked.has(id)) asked.set(id, fetch(`/api/quiz/${id}`).then(async (r) => { if (r.ok) known.unshift(await r.json() as Quiz); else asked.delete(id); }, () => void asked.delete(id)));
}
const find = (x: { type?: string; prompt?: string; choices?: { text: string }[] }): Question | undefined => {
  const all = known.flatMap((z) => z.questions).filter((q) => q.type === x.type && q.prompt === x.prompt);
  return all.find((q) => "choices" in q && q.choices.length === x.choices?.length && q.choices.every((c) => x.choices!.some((y) => y.text === c.text))) ?? all[0];
};
/** what somebody sends who knows it, or not. `shown` = the choices with the letters this player sees */
function valueOf(q: Question | undefined, type: string, shown: { id: string; text: string }[], ok: boolean): string | string[] {
  const ids = shown.map((c) => c.id), of = (text: string, i: number) => (shown.filter((c) => c.text === text).length === 1 ? shown.find((c) => c.text === text)!.id : ids[i] ?? "a");
  if (type === "text") return ok && q?.type === "text" ? q.accept[0]! : "Em không biết";
  if (type === "pinpoint") { const r = q?.type === "pinpoint" ? q.regions[0] : undefined; return ok && r ? `${r.x + r.w * span(0.3, 0.7)},${r.y + r.h * span(0.3, 0.7)}` : `${rnd().toFixed(3)},${rnd().toFixed(3)}`; }
  if (type === "order") {
    const right = q?.type === "order" ? q.items.map((x, i) => (shown.some((c) => c.text === x) ? of(x, i) : orderCorrect(q)[i]!)) : ids;
    return ok ? right : [right[1]!, right[0]!, ...right.slice(2)];
  }
  const good = q && "choices" in q ? q.choices.flatMap((c, i) => (c.correct ? [of(c.text, i)] : [])) : [], bad = ids.filter((x) => !good.includes(x));
  if (type === "multi") return ok && good.length ? good : [some(bad.length ? bad : ids)];
  return ok && good.length ? good[0]! : some(bad.length ? bad : ids);
}

/** what somebody of this level answers to a question on the phone */
export const answerTo = (a: Q, level: Level) => valueOf(find(a), a.type, a.choices, rnd() < (level === "weak" ? 0.35 : level === "mixed" ? 0.85 : 0.97));

class Bot {
  ws: WebSocket | null = null;
  view: View | null = null;
  private token = "";
  private timer = 0;
  private doing = "";
  private voted = new Set<string>();
  private readonly talent = rnd();
  private readonly tempo = span(0.7, 1.35);
  private readonly avatar = randomAvatar(rnd);
  private gone = false;
  /** tea: number of the last thing done by hand, 0 = the room knows all of it */
  private hands = 0;
  constructor(readonly i: number, private c: Class) { this.open(); }
  private open() {
    if (this.gone) return;
    const ws = (this.ws = new WebSocket(`${location.origin.replace("http", "ws")}/ws/${this.c.at.code}?role=play`));
    ws.onopen = () => this.send({ t: "join", name: NAMES[this.i]!, avatar: this.avatar, ...(this.token ? { token: this.token } : {}) });
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as { t: string; token?: string; view?: View; next?: Q & { n: number }; code?: string; shop?: TeaShop; did?: number; no?: string; free?: [number, number]; bar?: number };
      if (m.t === "welcome") this.token = m.token!;
      if (m.t === "error" || m.t === "kicked") return this.leave();
      const tea = this.view?.mode === "tea" ? (this.view as unknown as TeaPlayerView) : null;
      if (tea && m.view) this.hands = 0;
      if (m.t === "judged" && this.view?.run) { this.view.run.ask = m.next!; if (tea?.guest && m.bar !== undefined) tea.guest.bar = m.bar; }
      else if (m.t === "shop" && tea) { tea.shop = m.shop!; tea.did = m.did!; if (m.no === "closed") this.hands = 0; }
      else if (m.t === "free" && tea?.guest) tea.guest.free = m.free!;
      else if (m.t === "rejected" && tea) { this.stop(); window.setTimeout(() => this.view?.mode === "tea" && this.act(), 700); return; }
      else if (m.view) this.view = m.view;
      else return;
      this.act();
    };
    ws.onclose = () => { if (ws === this.ws && !this.gone) { this.ws = null; this.stop(); window.setTimeout(() => !this.ws && this.open(), 2000 + rnd() * 2000); } };
  }
  private send(m: object) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  private stop() { clearTimeout(this.timer); this.doing = ""; }
  leave() { if (this.gone) return; this.send({ t: "quit" }); this.gone = true; this.stop(); this.ws?.close(); }
  /** the line is lost for a while */
  drop(ms: number) { const ws = this.ws; this.ws = null; this.stop(); ws?.close(); window.setTimeout(() => !this.ws && this.open(), ms); }
  /** one thing at a time; the same thing is not begun twice */
  private soon(what: string, ms: number, f: () => void) {
    if (this.doing === what) return;
    clearTimeout(this.timer);
    this.doing = what;
    this.timer = window.setTimeout(() => { this.doing = ""; f(); }, Math.max(0, ms));
  }
  private knows() {
    const l = this.c.level;
    if (l === "spoil" && this.i === 0) return false;
    return rnd() < (l === "strong" ? 0.85 + this.talent * 0.13 : l === "weak" ? 0.2 + this.talent * 0.25 : 0.4 + this.talent * 0.55);
  }
  act() {
    const v = this.view!, now = this.c.now(), mode = v.mode ?? "classic";
    // tug and race: question after question at one's own pace
    if (v.run?.ask && (mode === "tug" || mode === "race")) {
      const a = v.run.ask;
      if (v.phase !== "open" || (v.pausedAt ?? null) !== null) return this.stop();
      const ms = Math.max(0, (v.openAt ?? 0) - now) + span(2200, 5200) * this.tempo;
      return this.soon(`ask${a.n}`, ms, () => { this.send({ t: "answer", qid: String(a.n), value: valueOf(find(a), a.type, a.choices, this.knows()), elapsed: Math.round(ms) }); });
    }
    if (mode === "tea" && v.phase !== "lobby") {
      const x = v as unknown as TeaPlayerView;
      if (this.hands > x.did) return; // the room has not answered yet
      const keep = this.c.keep, s = teaStep(x, now - x.openAt, () => span(1500, 3800) * this.tempo, EMOTES, keep && x.team?.mates.some((m) => m.id === keep.id) ? keep.station : undefined);
      if (!s) return this.stop();
      return this.soon(s.key, s.ms, () => {
        if (s.k === "do") this.send({ t: "tea", n: (this.hands = x.did + 1), do: s.do });
        else if (s.k === "send") this.send(s.msg);
        else { const a = x.run.ask!; this.send({ t: "answer", qid: String(a.n), value: valueOf(find(a), a.type, a.choices, this.knows()), elapsed: Math.round(Math.max(400, s.ms)) }); }
        if (s.key === "emote") this.act();
      });
    }
    if (v.phase === "open" && v.question && !v.answered && (mode === "cup" ? v.side !== null : v.eligible !== false)) {
      const h = this.c.asked;
      if (h?.qid !== v.question.qid) return; // the projector's view comes a moment later and wakes everybody
      const len = Math.max(1000, (v.closesAt ?? 0) - (v.openAt ?? 0)), after = mode === "cup" ? Math.min(len - 400, span(500, 3200) * this.tempo) : Math.min(len - 700, 900 + len * (0.08 + 0.6 * rnd() ** 1.6) * this.tempo);
      if (mode !== "cup" && rnd() < 0.02 && this.doing !== `q${h.qid}`) return void this.soon(`q${h.qid}`, 1e8, () => {}); // somebody always dreams
      return this.soon(`q${h.qid}`, (v.openAt ?? 0) - now + after, () => {
        this.send({ t: "answer", qid: h.qid, value: valueOf(find(h), h.type, h.choices, this.knows()), elapsed: Math.round(after) });
        if (v.canGuess) this.send({ t: "guess", qid: h.qid, band: Math.floor(rnd() * 5) });
      });
    }
    if (mode === "cup" && v.canBack && v.backing === null) return this.soon("back", span(300, 3500), () => this.send({ t: "back", side: rnd() < 0.5 ? 0 : 1 }));
    if (mode === "picker" && v.phase === "hiding" && v.inRound && v.mine === null) return this.soon(`hide${v.round}`, span(800, 7000), () => this.send({ t: "hide", spot: rnd() < 0.04 ? null : Math.floor(rnd() * (v.spots ?? 1)) }));
    if (mode === "poll" && v.phase === "open" && !v.mine && v.options) {
      const n = v.options, one = () => Math.floor(rnd() ** 1.5 * n);
      return this.soon(`vote${v.round}`, span(800, 9000), () => this.send({ t: "vote", options: v.multi ? [...new Set([one(), one()])] : [one()] }));
    }
    if (mode === "wall" && v.phase === "open" && (v.left ?? 0) > 0) {
      const k = `post${v.round}.${v.left}`;
      if (this.voted.has(k)) return;
      return this.soon(k, Math.max(0, (v.nextAt ?? 0) - now) + span(1500, 14000), () => { this.voted.add(k); this.send({ t: "post", text: some(POSTS) }); });
    }
    if (v.phase === "lobby" && v.team === null && (v.free?.length || v.cfg?.device === "team")) {
      const to = v.free?.length ? v.free : Array.from({ length: v.cfg?.count ?? 2 }, (_, i) => i).filter((i) => !v.taken?.includes(i));
      if (to.length) return this.soon("team", span(500, 5000), () => this.send({ t: "pickTeam", team: some(to) }));
    }
    // the hall under every lobby: walk, dance, wave; seated: a hand now and then
    if (v.phase === "lobby") return this.soon("hall", span(3500, 15000), () => {
      const h = this.view?.hall;
      if (h && ("hand" in h)) { if (h.hand || rnd() < 0.12) this.send({ t: "hand", up: !h.hand }); }
      else this.send(rnd() < 0.55 ? { t: "go", x: Math.floor(rnd() * 256), z: Math.floor(rnd() * 256) } : { t: "emote", id: rnd() < 0.7 ? some(DANCES) : some(EMOTES) });
      this.act();
    });
    if (v.phase !== "open") this.stop();
  }
}

/** Everybody in one room. */
export class Class {
  level: Level = "mixed";
  /** the question on the projector */
  asked: (Q & { qid: string }) | null = null;
  /** the projector's view, for who leads the room (auto.ts) */
  view: AnyHostView | null = null;
  /** tea: this station belongs to somebody who is not a bot */
  keep: { id: string; station: string } | null = null;
  cmd(c: object) { if (this.host?.readyState === 1) this.host.send(JSON.stringify(c)); }
  private bots: Bot[] = [];
  private skew = 0;
  private best = Infinity;
  private host: WebSocket | null = null;
  private clock = 0;
  private adding = 0;
  private over = false;
  constructor(public at: Where, private onOver: () => void) { learn(at.quizId); this.listen(); }
  /** the server's clock */
  now = () => Date.now() + this.skew;
  private listen() {
    if (this.over) return;
    const ws = (this.host = new WebSocket(`${location.origin.replace("http", "ws")}/ws/${this.at.code}?role=host&key=${this.at.hostKey}`));
    const sync = () => ws.readyState === 1 && ws.send(JSON.stringify({ t: "sync", c: Date.now() }));
    ws.onopen = () => { for (let i = 0; i < 3; i++) window.setTimeout(sync, i * 400); };
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as { t: string; c: number; s: number; view?: AnyHostView & { shut?: unknown; question?: (Q & { qid: string }) | null } };
      if (m.t === "sync") { const rtt = Date.now() - m.c; if (rtt < this.best) { this.best = rtt; this.skew = m.s + rtt / 2 - Date.now(); } }
      if (!m.view) return;
      if (m.view.shut) return this.close();
      this.view = m.view;
      const q = m.view.question ?? null, fresh = q?.qid !== this.asked?.qid;
      this.asked = q;
      if (q && fresh) for (const b of this.bots) if (b.view) b.act();
    };
    ws.onclose = () => { if (!this.over) this.clock = window.setTimeout(() => void fetch(`/api/rooms/${this.at.code}`).then((r) => (r.status === 404 ? this.close() : this.listen()), () => this.listen()), 2000); };
  }
  /** so many of them; they come one after another as a class does */
  size(n: number) {
    clearInterval(this.adding);
    while (this.bots.length > n) this.bots.pop()!.leave();
    const more = () => { if (this.over || this.bots.length >= n) return clearInterval(this.adding); this.bots.push(new Bot(this.bots.length, this)); };
    more();
    this.adding = window.setInterval(more, 90);
  }
  moved(at: Where) { this.at = at; learn(at.quizId); }
  drop(n: number) { for (const b of [...this.bots].sort(() => rnd() - 0.5).slice(0, n)) b.drop(span(6000, 10000)); }
  close() {
    if (this.over) return;
    this.over = true;
    clearInterval(this.adding);
    clearTimeout(this.clock);
    this.bots.forEach((b) => b.leave());
    this.host?.close();
    this.onOver();
  }
}
