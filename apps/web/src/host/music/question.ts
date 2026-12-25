/** Music of the questions: gets the tracks ready ahead of time and keeps the closing hit on the server's deadline. */
import type { AnyHostView, HostView } from "@harre/core";
import { setCarried } from "../../sound/music/carried";
import { familyFor, MIN_SECS, musicFor, TRACKS, type Piece } from "../../sound/music/plan";
import { FALL, perform, type Run } from "../../sound/music/score";
import { soundPrefs } from "../../sound/prefs";
import { viewMode } from "../modes";
import { musicBus } from "./bus";
import { musicPrefs } from "./prefs";

const MODES = new Set(["classic", "team", "race"]);
/** the clock may be off by this much before the music is moved, s */
const DRIFT = 0.02;
/** with less than this left it does not come back in, s */
const TOO_LATE = 3;
const GAME = "harre.music.game";

/** the same order after a reload: room code and the number of the game in this room */
interface Game { code: string; n: number; on: boolean }
function readGame(): Game | null { try { return JSON.parse(sessionStorage.getItem(GAME) ?? "null") as Game | null; } catch { return null; } }
let game = readGame();
function count(v: AnyHostView): number {
  const on = v.phase !== "lobby", old = game?.code === v.code ? game : { code: v.code, n: 0, on: false };
  if (old !== game || on !== old.on) {
    game = { code: v.code, n: old.n + Number(on && !old.on), on };
    try { sessionStorage.setItem(GAME, JSON.stringify(game)); } catch { /* storage blocked: a reload may change the order */ }
  }
  return on ? game!.n : game!.n + 1; // in the lobby: the game to come
}
const seedOf = (code: string, n: number) => (Number(code) || 0) * 31 + n;

/** files as they came, and decoded; only for the question at hand and the one after it */
const files = new Map<string, Promise<ArrayBuffer | null>>();
const decoding = new Set<string>();
const bufs = new Map<string, AudioBuffer>();
const fetched = (id: string) => {
  let p = files.get(id);
  if (!p) files.set(id, (p = fetch(`/music/${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)));
  return p;
};
async function decode(ctx: BaseAudioContext, id: string) {
  if (bufs.has(id) || decoding.has(id)) return;
  decoding.add(id);
  const f = await fetched(id);
  try { if (f) { const b = await ctx.decodeAudioData(f.slice(0)); if (files.has(id)) bufs.set(id, b); } else files.delete(id); } catch { /* stays silent */ }
  decoding.delete(id);
}

let run: Run | null = null;
/** question this run or this silence belongs to */
let key = "", missed = "", seen = "";
/**
 * The context time that comes out of the loudspeaker right now. `currentTime` alone moves in steps of the output buffer and runs ahead
 * of the ear; and the audio clock slips against the wall clock whenever a busy machine drops a buffer, so this is read afresh each time.
 */
function audible(ctx: AudioContext): number {
  const rough = ctx.currentTime - (ctx.outputLatency || 0), o = ctx.getOutputTimestamp?.();
  if (!o?.contextTime || !o.performanceTime) return rough;
  const fine = o.contextTime + (performance.now() - o.performanceTime) / 1000;
  return Math.abs(fine - rough) < 0.3 ? fine : rough;
}
/** performance.now() until which the last run is still heard */
let busy = 0;

function drop(fade: number, fall = false) {
  if (run) { run.stop(fade, fall); busy = performance.now() + fade * 1000; }
  run = null;
  setCarried(false);
}
/** ms until the own song may start */
export const questionBusy = () => Math.max(0, busy - performance.now());

/** Called on every view and several times a second while a question is open. `live` = the room answers; `quiet` = ms until the host's own song is gone. */
export function question(view: AnyHostView | null, now: () => number, live: boolean, quiet: number): void {
  const p = musicPrefs();
  const v = view && MODES.has(viewMode(view)) ? (view as HostView) : null;
  if (!v) { drop(FALL, true); files.clear(); bufs.clear(); return; }
  const seed = seedOf(v.code, count(v));
  const on = p.q && p.qVolume > 0 && soundPrefs().on;
  const q = v.question, secs = q && q.type !== "info" ? q.timeMs / 1000 : 0;
  const mine = (v.phase === "intro" || v.phase === "open") && secs >= MIN_SECS;
  const pieces: Piece[] = mine ? musicFor(seed, v.qi, v.total, secs) : [];

  // ready ahead of time: this question's tracks decoded, the next theme as files
  const bus = on ? musicBus() : null;
  if (bus) {
    const next = v.phase === "lobby" ? 0 : v.phase === "boost" ? v.qi : v.qi + 1, over = v.phase === "podium" || v.phase === "awards" || v.phase === "ended";
    const ahead = mine || over || next >= v.total ? null : familyFor(seed, next, v.total);
    const keep = new Set([...pieces.map((x) => x.track.id), ...TRACKS.filter((x) => x.family === ahead).map((x) => x.id)]);
    for (const id of files.keys()) if (!keep.has(id)) { files.delete(id); bufs.delete(id); }
    for (const id of keep) if (mine) void decode(bus.ctx, id); else void fetched(id);
  }

  const k = `${v.code}:${seed}:${v.qi}`;
  if (v.phase === "intro") seen = k;
  if (v.phase !== "open" || !mine) {
    if (!run) return;
    const t = musicBus()!.ctx.currentTime;
    if (t < run.hit - 0.06) drop(FALL, true); // everybody has answered
    else if (v.phase !== "closed") drop(0.25);
    else setCarried(false); // the hit rings on under the closing cues
    return;
  }
  if (key !== k) { drop(FALL, true); key = k; }
  if (!bus || !live || document.hidden) return drop(FALL, true);
  const { ctx, question: out } = bus;
  if (ctx.state !== "running") return;
  const left = (v.closesAt - now()) / 1000;
  const hit = audible(ctx) + left; // heard when the time is up, not only sent
  if (run) {
    const off = Math.abs(run.hit - hit);
    if (off <= DRIFT || (left < 0.4 && off < 0.4)) return;
    if (left < TOO_LATE && off > 0.4) return drop(FALL, true);
    run.stop(0.12);
    run = null;
  } else if (left < TOO_LATE) return;
  if (missed === k) return;
  if (!pieces.every((x) => bufs.has(x.track.id))) {
    // not there in time: this question stays without music. Only a page that was reloaded in the middle may still come in
    if (seen === k && secs - left > pieces[0]!.at + 0.1) missed = k;
    return;
  }
  run = perform(ctx, out, pieces, (id) => bufs.get(id)!, secs, hit, ctx.currentTime + 0.02 + quiet / 1000);
  setCarried(true);
}
