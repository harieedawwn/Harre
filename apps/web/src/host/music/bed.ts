/** The music under a whole match (tug: `rope`, race: `race`, a duel of the cup: `duel`): fetched in the lobby, soft at both ends. A match longer than the track hears it again from the beginning. */
import { TEA_LEN_MS, type AnyHostView } from "@harre/core";
import { BEDS } from "../../sound/music/plan";
import { soundPrefs } from "../../sound/prefs";
import { viewMode } from "../modes";
import { musicBus } from "./bus";
import { DIP, gong, Keeper, lagOf, OFF } from "./keep";
import { musicPrefs } from "./prefs";

/** seconds to come in, to go out, and to go out before the track starts anew */
const IN = 1.2, OUT = 1.2, TURN = 2;
type Bed = (typeof BEDS)[keyof typeof BEDS];
/** modes with a match of their own clock: `open` … `closesAt` */
const MODES: Record<string, Bed> = { tug: BEDS.tug, race: BEDS.race, cup: BEDS.cup, tea: BEDS.tea };

let el: HTMLAudioElement | null = null, fade: GainNode, even: GainNode;
/** the whole file at hand: the server sends no parts of a file, and without them the browser cannot go to a second of it */
const files = new Map<string, string>();
function fetched(id: string): string | undefined {
  const src = `/music/${id}.mp3`;
  if (!files.has(id)) {
    files.set(id, "");
    void fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject())).then((x) => files.set(id, URL.createObjectURL(x)), () => files.set(id, src));
  }
  return files.get(id) || undefined;
}
const keeper = new Keeper();
let leaping = 0;
/** out, to the place, in again */
function leap(to: () => number) {
  keeper.leapt(performance.now());
  ramp(0, DIP);
  clearTimeout(leaping);
  leaping = window.setTimeout(() => { leaping = 0; if (!on) return; el!.currentTime = Math.max(0, to()); ramp(1, DIP); }, DIP * 1000 + 10);
}
/** s the speakers are behind `currentTime` */
const late = () => { const ctx = fade.context as AudioContext; return ctx.outputLatency || ctx.baseLatency || 0; };
/** The tea shops close with the gong of their track: what is heard stays near the match's clock, and the picture takes the rest (keep.ts). `want` = s into the track */
function keep(want: () => number, end: number, closing: boolean) {
  if (leaping || el!.ended || el!.seeking || el!.readyState < 3) return;
  const heard = el!.currentTime - late(), w = want();
  // closed early: to the gong at once, or silence if there was a leap just now
  if (closing && end - heard > OFF) return keeper.may(performance.now()) ? leap(() => end - 0.01) : off();
  if (!closing && keeper.look(heard, w, performance.now())) return leap(() => want() + late() + 0.03);
  if (!closing) gong.lag = lagOf(heard, w);
}
let id = "", on = false, turning = false, stopping = 0;
function ramp(to: number, secs: number) {
  const t = fade.context.currentTime, v = fade.gain.value;
  fade.gain.cancelScheduledValues(0);
  fade.gain.setValueAtTime(v, t);
  fade.gain.linearRampToValueAtTime(to, t + secs);
}
function off() {
  if (!on || !el) return;
  on = turning = false;
  gong.lag = 0;
  clearTimeout(leaping);
  leaping = 0;
  ramp(0, OUT);
  const x = el;
  clearTimeout(stopping);
  stopping = window.setTimeout(() => x.pause(), OUT * 1000 + 30);
}

/** Called on every view and several times a second while it runs. `other` = a song of the host is heard instead. */
export function bed(view: AnyHostView | null, now: () => number, live: boolean, other: boolean): void {
  const p = musicPrefs(), b = view ? MODES[viewMode(view)] : undefined, v = view as { phase: string; openAt: number; closesAt: number; minutes?: number; paused?: number | null; pausedAt?: number | null; duel?: { endsAt: number | null } | null } | null;
  // a duel has a clock of its own, over many questions; silent again when it is at zero
  const zero = v?.duel?.endsAt ?? null, runs = !!v && (v.duel === undefined ? v.phase === "open" : (v.phase === "open" || v.phase === "result") && zero !== null && zero > now());
  // the gong of the tea shops rings on after they have closed
  const rings = b === BEDS.tea && on && v?.phase === "closing", from = !b || !v ? 0 : b === BEDS.tea ? v.closesAt - TEA_LEN_MS : v.minutes ? v.closesAt - v.minutes * 60_000 : v.openAt; // a pause moves the end, not `openAt`
  const src = b && p.q && p.qVolume > 0 && soundPrefs().on ? fetched(b.id) : undefined;
  if (!b || !v || !(runs || rings) || (v.paused ?? v.pausedAt ?? null) !== null || other || !live || !p.q || p.qVolume <= 0 || !soundPrefs().on || document.hidden) return off();
  const bus = musicBus();
  if (!src || !bus || bus.ctx.state !== "running") return;
  if (!el) {
    el = new Audio();
    even = bus.ctx.createGain();
    fade = bus.ctx.createGain();
    fade.gain.value = 0;
    bus.ctx.createMediaElementSource(el).connect(even).connect(fade).connect(bus.question);
  }
  if (id !== b.id) {
    id = b.id;
    el.src = src;
    even.gain.value = 10 ** (b.gain / 20);
  }
  if (on && b === BEDS.tea) return keep(() => (now() - from) / 1000, TEA_LEN_MS / 1000, rings);
  if (on) {
    if (!turning && el.currentTime > b.secs - TURN) { turning = true; ramp(0, TURN); }
    else if (turning && (el.currentTime >= b.secs || el.ended)) { turning = false; el.currentTime = 0; void el.play().catch(() => {}); ramp(1, IN); }
    return;
  }
  clearTimeout(stopping);
  on = true;
  // a reload or a pause comes back at the place the match has reached
  const at = zero !== null ? (b.secs - (((zero - now()) / 1000) % b.secs)) % b.secs : Math.max(0, (now() - from) / 1000) % b.secs;
  if (b === BEDS.tea) el.currentTime = at + late();
  else if (at > 2 && Math.abs(el.currentTime - at) > 1) el.currentTime = at; else if (at <= 2) el.currentTime = 0;
  ramp(1, IN);
  el.play().catch(() => { on = false; }); // blocked until a click: tried again then
}
