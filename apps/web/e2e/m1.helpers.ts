import { expect, type Browser, type Page } from "@playwright/test";
import sample from "../../../packages/core/src/quiz/samples/sample-vi.json" with { type: "json" };
import vi from "../src/text/vi.json" with { type: "json" };

export const BASE = process.env.BASE_URL ?? "http://127.0.0.1:8787";
export const SAMPLE = sample as unknown as { questions: { type: string; prompt: string; choices?: { text: string; correct?: boolean }[]; accept?: string[] }[] };
export { vi };

export async function createRoom(body: unknown = {}): Promise<{ code: string; hostKey: string }> {
  const r = await fetch(`${BASE}/api/rooms`, { method: "POST", body: JSON.stringify(body) });
  if (r.status !== 201) throw new Error(`createRoom ${r.status}`);
  return r.json() as Promise<{ code: string; hostKey: string }>;
}

/**
 * The clock of the room runs ahead: the next deadline comes nearer by `ms`, never past it. Nothing happens in a step
 * without a clock, in a pause, or when `only` says no to what the room shows at this moment.
 */
export async function warp(room: { code: string; hostKey: string }, ms: number, only: (view: any) => boolean = () => true): Promise<void> {
  await (moves ??= canWarp());
  await ahead(room, ms, only);
}
let moves: Promise<void> | null = null;
function ahead(room: { code: string; hostKey: string }, ms: number, only: (view: any) => boolean): Promise<boolean> {
  return new Promise((ok, no) => {
    const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`);
    let sent = false;
    const done = (moved: boolean) => { ws.close(1000); ok(moved); };
    ws.onerror = () => no(new Error("warp: no line to the room"));
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.t !== "host") return;
      if (sent) return done(true);
      if (!only(m.view)) return done(false);
      sent = true;
      ws.send(JSON.stringify({ t: "warp", ms, phase: m.view.phase }));
      setTimeout(() => done(false), 250);
    };
  });
}
/** a server somebody started by hand has no E2E=1 and would only make the tests slow or red */
async function canWarp() {
  const room = await createRoom({ quiz: { harre: 1, title: "T", questions: [{ type: "choice", prompt: "?", choices: ["a", "b"], answer: "a" }] }, settings: { introMs: 60_000 } });
  const bot = new Bot(room.code, "An", "silent", 0);
  await bot.connect();
  const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${room.code}?role=host&key=${room.hostKey}`);
  await new Promise((r) => ws.addEventListener("open", r));
  ws.send(JSON.stringify({ t: "start" }));
  await expect.poll(() => bot.view?.phase).not.toBe("lobby");
  const moved = await ahead(room, 1000, () => true);
  ws.close(1000);
  bot.close();
  if (!moved) throw new Error(`the server at ${BASE} runs without E2E=1: stop it, Playwright starts its own`);
}

/** A host page that already owns `room`: home offers the way back, a reload afterwards stays in the room. */
export async function hostPage(browser: Browser, room: { code: string; hostKey: string }, prefs: object = {}, viewport = { width: 1280, height: 720 }): Promise<Page> {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(
    ([room, prefs]) => {
      if (!localStorage.getItem("harre.host.room")) localStorage.setItem("harre.host.room", JSON.stringify(room));
      if (!localStorage.getItem("harre.host.prefs")) localStorage.setItem("harre.host.prefs", JSON.stringify(prefs));
    },
    [room, prefs] as const,
  );
  const page = await ctx.newPage();
  await page.goto("/host");
  await rejoin(page);
  return page;
}

/** "Vào lại" of the room this browser left open */
export async function rejoin(page: Page) {
  await page.getByTestId("open-room").getByRole("button", { name: vi["room.back"] }).click();
  await page.getByTestId("open-room").waitFor({ state: "detached" });
}

/** Home → quiz card → mode card: a lobby in two clicks. Returns the room code. */
export async function startQuiz(host: Page, mode: "classic" | "team" = "classic"): Promise<string> {
  await host.getByRole("button", { name: `${vi["home.play"]} ${vi["home.sample"]}` }).click();
  await host.getByRole("button", { name: vi[`mode.${mode}.name`] }).click();
  return (await host.getByTestId("code").textContent())!.trim();
}
/** Home → class tool: its lobby opens at once. */
export async function startTool(host: Page, id: "hall" | "picker" | "poll" | "wall" | "split"): Promise<string> {
  await host.getByRole("button", { name: vi[`mode.${id}.name`] }).click();
  return (await host.getByTestId("code").textContent())!.trim();
}

export function watch(page: Page, who: string, errors: string[]) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${who}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
}

export async function joinViaForm(p: Page, code: string, name: string) {
  await p.goto("/");
  await p.getByLabel(vi["join.codeLabel"]).fill(code);
  await p.getByRole("button", { name: vi["join.codeSubmit"] }).click();
  await p.getByLabel(vi["join.nameLabel"]).fill(name);
  await p.getByRole("button", { name: vi["join.nameSubmit"] }).click();
  await expect(p.getByText(vi["lobby.phoneWaiting"])).toBeVisible();
}

/** true when nothing on the page can be scrolled sideways */
export async function noHScroll(p: Page): Promise<{ ok: boolean; why: string }> {
  return p.evaluate(() => {
    const de = document.documentElement, b = document.body;
    window.scrollTo(80, 0);
    const moved = window.scrollX;
    window.scrollTo(0, 0);
    const wide = [...document.querySelectorAll<HTMLElement>("body *")].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[data-testid=boost],[class*=_cv_]"); // the card flies in from outside, the figures on a cover stick out on purpose: both inside a layer that clips them
    });
    const why = [de.scrollWidth > de.clientWidth && `html ${de.scrollWidth}>${de.clientWidth}`, b.scrollWidth > innerWidth && `body ${b.scrollWidth}>${innerWidth}`, moved > 0 && `scrollX ${moved}`, wide.length && `wide: ${wide.slice(0, 3).map((e) => e.tagName + "." + String(e.className).slice(0, 30)).join(",")}`].filter(Boolean).join("; ");
    return { ok: !why, why };
  });
}

/** Scripted phone: raw WebSocket, answers like a student would, records every frame it receives. */
export class Bot {
  ws!: WebSocket;
  frames: string[] = [];
  view: any = null;
  token = "";
  playerId = "";
  you: { qid: string | null; points: number; total: number; rank: number | null; correct: boolean | null }[] = [];
  private answered = new Set<string>();
  constructor(public code: string, public name: string, public style: "right" | "wrong" | "mixed" | "silent", public idx: number) {}

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`${BASE.replace("http", "ws")}/ws/${this.code}?role=play`);
      this.ws.addEventListener("error", () => reject(new Error("ws error " + this.name)));
      this.ws.addEventListener("open", () => this.ws.send(JSON.stringify({ t: "join", name: this.name, ...(this.token ? { token: this.token } : {}) })));
      this.ws.addEventListener("message", (ev) => {
        const raw = String(ev.data);
        this.frames.push(raw);
        const m = JSON.parse(raw);
        if (m.t === "welcome") { this.token = m.token; this.playerId = m.playerId; this.view = m.view; resolve(); }
        if (m.t === "error") reject(new Error(`join ${this.name}: ${m.code}`));
        if (m.t === "view") this.view = m.view;
        if (m.t === "you") this.you.push(m);
        if (m.t === "welcome" || m.t === "view") this.maybeAnswer();
      });
    });
  }

  private maybeAnswer() {
    const v = this.view;
    if (v?.phase === "lobby") this.answered.clear(); // next game in the same room
    if (v?.phase !== "open" || !v.eligible || v.answered || !v.question || this.style === "silent") return;
    const q = v.question;
    if (this.answered.has(q.qid)) return;
    this.answered.add(q.qid);
    const src = SAMPLE.questions[Number(String(q.qid).slice(1)) - 1]!;
    const right = this.style === "right" || (this.style === "mixed" && (this.idx + Number(q.qid.slice(1))) % 2 === 0);
    const ids = "abcdefgh";
    let value: string | string[];
    if (q.type === "choice") {
      const ci = src.choices!.findIndex((c) => !!c.correct === right);
      value = ids[ci]!;
    } else if (q.type === "multi") {
      const cs = src.choices!.map((c, i) => [c, i] as const);
      value = right ? cs.filter(([c]) => c.correct).map(([, i]) => ids[i]!) : [ids[cs.findIndex(([c]) => !c.correct)]!];
    } else value = right ? src.accept![0]! : "sai bét";
    const delay = 500 + ((this.idx * 37) % 1200);
    setTimeout(() => this.ws.readyState === 1 && this.ws.send(JSON.stringify({ t: "answer", qid: q.qid, value, elapsed: delay - 400 })), delay);
  }

  close() { this.ws.close(); }
}

export async function clickNextUntil(host: Page, done: () => Promise<boolean>, ms: number, each?: () => Promise<void>) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await done()) return;
    if (each) await each();
    const next = host.getByRole("button", { name: vi["q.hostNext"] });
    if (await next.isVisible()) await next.click({ timeout: 500 }).catch(() => {}); // a press during the blur between questions must not wait through the whole next question
    await host.waitForTimeout(120);
  }
  throw new Error("timeout waiting for game state");
}

/** the end of a game: the prints on the table */
export const table = (p: Page) => p.getByTestId("prints");
/** the tiny tab at the edge, once the prints lie still; then one entry of its menu */
export async function atEnd(p: Page, entry: keyof typeof vi) {
  await expect(p.locator("[data-testid=prints][data-still]")).toBeVisible({ timeout: 40_000 });
  await p.getByRole("button", { name: vi["prints.menu"] }).click();
  await p.getByRole("menuitem", { name: vi[entry], exact: true }).click();
}
