/**
 * /thu plays the user's own phone: takes it into a team, to the station that was asked for and into the match, and works there by itself, questions
 * included. The phone is the real page in its frame; it hands over its desk and its room (play/station/Live.tsx `Lab`).
 */
import type { TeaHostView, TugAsk } from "@harre/core";
import type { TeaStation } from "@harre/core/modes/tea/rules.js";
import type { Desk } from "../../play/station/desk";
import { Ghost, worker } from "../../play/station/ghost";
import type { Lab } from "../../play/station/Live";
import type { World } from "../../play/station/world";
import { answerTo, type Class } from "./bots";

export const ME = "Tôi";
/** how long one reads before the first tap, and between two taps */
const READ_MS = [1500, 2900] as const, TAP_MS = 320;

export class Auto {
  /** the hand plays; off = the user does */
  on = true;
  private desk: Desk | null = null;
  private world: World | null = null;
  private ghost: Ghost | null = null;
  private raf = 0;
  private before = performance.now();
  private lead = 0;
  private asked = -1;
  private taps: number[] = [];
  private told = "";
  constructor(readonly station: TeaStation, private phone: () => HTMLIFrameElement | null, private cls: () => Class | null) {
    (window as Lab).station = (desk, world) => { this.rest(); this.desk = desk; this.world = world; };
    this.lead = window.setInterval(() => this.ahead(), 120);
    this.raf = requestAnimationFrame(this.step);
  }
  /** its room is still there and the tournament goes on */
  plays() { const v = this.cls()?.view as TeaHostView | null | undefined; return v?.mode === "tea" && v.phase !== "podium" && v.phase !== "ended"; }
  set(on: boolean) { this.on = on; if (!on) this.rest(); }
  stop() { this.rest(); clearInterval(this.lead); cancelAnimationFrame(this.raf); delete (window as Lab).station; }
  private rest() { this.ghost?.stop(); this.ghost = null; this.taps.forEach(clearTimeout); this.taps = []; this.asked = -1; }

  // ---------- up to the match, one step at a time, each step once
  private once(k: string, f: () => void) { if (this.told !== k) { this.told = k; f(); } }
  private ahead() {
    const doc = this.phone()?.contentDocument, c = this.cls(), v = c?.view as TeaHostView | null | undefined;
    if (!doc || !c || v?.mode !== "tea") return;
    const me = v.players.find((p) => p.name === ME);
    if (!me) {
      const name = doc.querySelector<HTMLInputElement>("input#name");
      if (name) this.once("name", () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(name), "value")!.set!.call(name, ME); name.dispatchEvent(new Event("input", { bubbles: true })); setTimeout(() => name.form?.requestSubmit(), 60); });
      return;
    }
    if (v.phase === "lobby") {
      const others = v.players.filter((p) => p.id !== me.id).map((p) => p.id);
      if (others.length >= 5) this.once("teams", () => { c.keep = { id: me.id, station: this.station }; c.cmd({ t: "teaTeams", teams: [[me.id, ...others.slice(0, 2)], others.slice(2, 5)] }); setTimeout(() => c.cmd({ t: "start" }), 250); });
    } else if (v.phase === "setup") {
      const mine = v.teams.find((x) => x.ids.includes(me.id));
      if (mine && !mine.seats.includes(me.id)) this.once(`seat${doc.querySelector("[data-seat]") ? 1 : 0}`, () => doc.querySelector<HTMLButtonElement>(`[data-seat=${this.station}]`)?.click());
      else if (v.teams.every((x) => x.seats.every(Boolean))) this.once("seated", () => c.cmd({ t: "next" }));
    } else if (v.phase === "tree" && v.last === null) this.once("tree", () => setTimeout(() => c.cmd({ t: "next" }), 1500));
    else if (v.phase === "enter" && v.cur === 0) this.once("enter", () => setTimeout(() => c.cmd({ t: "next" }), 400));
  }

  // ---------- in the match
  private step = () => {
    this.raf = requestAnimationFrame(this.step);
    const now = performance.now(), dt = Math.min(0.1, (now - this.before) / 1000), d = this.desk; this.before = now;
    if (!this.on || !d) return;
    const look = this.phone()?.contentDocument?.querySelector<HTMLElement>("[data-testid=station]")?.dataset.look;
    // while the room is being built there is nothing to take hold of
    if (look === "wait" || (look === "3d") !== !!this.world) return;
    this.ghost ??= new Ghost(d, this.world, worker);
    this.ghost.tick(dt);
    const g = d.gate;
    if (g && !g.picked && d.room.running() && g.ask.n !== this.asked) { this.asked = g.ask.n; this.reads(d, g.ask); }
  };
  /** taps the real buttons on the phone, as a thumb would */
  private reads(d: Desk, ask: TugAsk) {
    const value = answerTo(ask, this.cls()?.level ?? "strong"), ids = Array.isArray(value) ? value : [value], first = READ_MS[0] + Math.random() * (READ_MS[1] - READ_MS[0]);
    const later = (ms: number, f: (card: Element) => void) => this.taps.push(window.setTimeout(() => { const card = this.phone()?.contentDocument?.querySelector(`[data-testid=ask][data-n="${ask.n}"]`); if (card && d.gate?.ask.n === ask.n && !d.gate.picked) f(card); }, ms));
    this.taps = [];
    ids.forEach((id, k) => later(first + k * TAP_MS, (card) => card.querySelectorAll<HTMLButtonElement>("[data-pad]")[ask.choices.findIndex((c) => c.id === id)]?.click()));
    if (ask.type !== "choice") later(first + ids.length * TAP_MS, () => d.answer(value));
    // a pause swallowed it: once more
    later(first + (ids.length + 1) * TAP_MS + 2500, () => { this.asked = -1; });
  }
}
