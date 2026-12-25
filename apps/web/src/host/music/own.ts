/** Plays the host's own songs through one <audio> element: a long file is streamed, not decoded into memory. */
import { musicBus } from "./bus";
import { musicPrefs, setMusic } from "./prefs";
import { songs, type Song } from "./songs";

export const FADE = 0.6;
/** somebody speaks, a film, a rare moment */
const HUSH = 10 ** (-14 / 20);

let el: HTMLAudioElement | null = null;
let fade: GainNode, even: GainNode, hush: GainNode;
let loaded = "", url = "", waiting = 0, stopping = 0;
let on = false, low = false;
/** performance.now() until which it still fades out */
let busy = 0;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
/** is a song to be heard? */
export const sounding = () => on;
export const onSounding = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };
/** ms until the last song is gone */
export const ownBusy = () => (on ? FADE * 1000 : Math.max(0, busy - performance.now()));

export const current = (): Song | null => songs().find((x) => x.id === musicPrefs().song) ?? songs()[0] ?? null;
export function skip(): void {
  const all = songs(), i = all.indexOf(current()!);
  if (all.length) setMusic({ song: all[(i + 1) % all.length]!.id, paused: false });
}
function ended() {
  const all = songs(), last = all.indexOf(current()!) === all.length - 1;
  loaded = ""; // the same song again starts at its beginning
  if (last && !musicPrefs().loop) setMusic({ song: all[0]?.id ?? "", paused: true });
  else skip();
}

function ramp(to: number, secs: number) {
  const t = fade.context.currentTime, v = fade.gain.value;
  fade.gain.cancelScheduledValues(0);
  fade.gain.setValueAtTime(v, t);
  fade.gain.linearRampToValueAtTime(to, t + secs);
}

/** @param want a song may be heard now  @param quiet under a voice or a film  @param wait ms until the music of the question is gone */
export function own(want: boolean, quiet: boolean, wait: number): void {
  const song = current(), bus = want && song ? musicBus() : null;
  if (!song || !want || !bus) {
    clearTimeout(waiting);
    if (!el) return;
    if (!song) { el.pause(); el.removeAttribute("src"); loaded = ""; }
    if (!on) return;
    on = false;
    busy = performance.now() + FADE * 1000;
    ramp(0, FADE);
    stopping = window.setTimeout(() => el!.pause(), FADE * 1000 + 30); // goes on here later
    return tell();
  }
  const { ctx } = bus;
  if (ctx.state !== "running") return; // the first click brings it
  if (!el) {
    el = new Audio();
    el.onended = ended;
    even = ctx.createGain();
    fade = ctx.createGain();
    hush = ctx.createGain();
    fade.gain.value = 0;
    ctx.createMediaElementSource(el).connect(even).connect(fade).connect(hush).connect(bus.own);
  }
  if (quiet !== low) { low = quiet; hush.gain.setTargetAtTime(low ? HUSH : 1, ctx.currentTime, 0.2); }
  const fresh = loaded !== song.id;
  if (on && !fresh) return;
  if (wait > 0) {
    clearTimeout(waiting);
    waiting = window.setTimeout(() => own(want, quiet, 0), wait);
    return;
  }
  clearTimeout(waiting);
  clearTimeout(stopping);
  if (fresh) {
    URL.revokeObjectURL(url);
    el.src = url = URL.createObjectURL(song.blob);
    loaded = song.id;
    even.gain.value = 10 ** (song.gain / 20);
  }
  on = true;
  ramp(1, fresh ? 0.05 : FADE);
  el.play().catch((e: Error) => { if (e.name === "NotAllowedError") { on = false; tell(); } }); // blocked until a click: tried again then
  tell();
}
