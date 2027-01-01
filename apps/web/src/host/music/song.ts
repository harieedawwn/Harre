/**
 * "Đoán nhạc" on the projector (docs/spec/modes.md): the cut twice, the gong with the answer, "Nghe lại". The room's clock rules:
 * both times are laid out from `openAt`, so a pause, a reload or a late start comes in at the right place.
 */
import type { AnyHostView, HostView } from "@harre/core";
import { SONG_FADE_MS, SONG_GAP_MS } from "@harre/core/quiz/song.js";
import { rig } from "../../sound/engine";
import { CUT_SKIP, decodeSound, peaksOf } from "../../sound/music/cut";
import { audible } from "../../sound/music/ear";
import { onSound, soundPrefs } from "../../sound/prefs";
import { viewMode } from "../modes";
import { BARS, replaying, setPeaks, setReplay, setWhy } from "./heard";

const GONG = "/music/song-gong.mp3";
/** the clocks may be apart by this much before the song is moved, s: it is never bent, and a jump is heard */
const LEAP = 0.12;
/** a file that did not come is asked for again after this, ms */
const AGAIN = 3000;

const bufs = new Map<string, AudioBuffer | "on its way">(), failed = new Map<string, number>();
function need(path: string, url: string, length?: number) {
  if (bufs.has(path) || performance.now() - (failed.get(path) ?? -AGAIN) < AGAIN) return;
  bufs.set(path, "on its way");
  void fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then(decodeSound).then(
    (b) => { failed.delete(path); if (bufs.has(path)) bufs.set(path, b); if (length) setPeaks(path, () => peaksOf(b, CUT_SKIP, CUT_SKIP + length, BARS)); again?.(); },
    () => { bufs.delete(path); failed.set(path, performance.now()); again?.(); },
  );
}
const ready = (path: string) => { const b = bufs.get(path); return b instanceof AudioBuffer ? b : null; };
/** looks at the view once more: a file has come */
let again: (() => void) | null = null;
export const onSongFile = (f: (() => void) | null) => { again = f; };

/** the level of the game's effects, never above full scale */
let vol: GainNode | null = null;
function out(ctx: AudioContext): GainNode {
  if (vol) return vol;
  const g = (vol = ctx.createGain()), set = () => g.gain.setTargetAtTime(Math.min(1, rig.level()), ctx.currentTime, 0.03);
  g.gain.value = Math.min(1, rig.level());
  g.connect(ctx.destination);
  onSound(set);
  return g;
}

interface Voice { stop: (fade: number) => void }
function voice(ctx: AudioContext, plays: { b: AudioBuffer; at: number; offset: number; secs?: number }[], soft: boolean, onEnd?: () => void): Voice {
  const g = ctx.createGain();
  g.connect(out(ctx));
  if (soft) { g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, plays[0]!.at + 0.05); }
  const nodes = plays.map(({ b, at, offset, secs }) => {
    const n = ctx.createBufferSource();
    n.buffer = b;
    n.connect(g);
    n.start(at, offset, secs);
    return n;
  });
  if (onEnd && nodes.length) nodes.at(-1)!.onended = onEnd;
  return {
    stop: (fade) => {
      const t = ctx.currentTime;
      if (onEnd && nodes.length) nodes.at(-1)!.onended = null;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + fade);
      nodes.forEach((n) => n.stop(t + fade));
    },
  };
}

/** the song of the open question; `at` = context time of its first note */
let run: (Voice & { at: number }) | null = null;
let gong: Voice | null = null, encore: Voice | null = null;
/** question seen before its answer, and the one the gong has rung for */
let seen = "", rung = "";
const quiet = (fade: number) => { run?.stop(fade); run = null; };
const hush = () => { encore?.stop(0.2); encore = null; setReplay(false); };

/** Called on every view, and several times a second while a question is open. */
export function song(view: AnyHostView | null, now: () => number): void {
  const v = view && viewMode(view) === "classic" ? (view as HostView) : null, q = v?.question?.type === "song" ? v.question : null;
  const path = q?.audio ?? null, next = v?.nextSong ?? null;
  for (const p of [...bufs.keys()]) if (p !== path && p !== next && p !== GONG) bufs.delete(p);
  if (v?.pack) for (const p of [path, next]) if (p) { need(p, `${v.pack}/${p}`, p === path ? q!.timeMs / 1000 : undefined); need(GONG, GONG); }
  const k = q ? `${v!.code}:${v!.qi}:${q.qid}` : "";
  if (!v || !q || !path || v.phase === "lobby") { quiet(0.3); gong?.stop(0.5); gong = null; if (encore) hush(); setWhy(null); return; }

  const ctx = rig.start(), b = ready(path), sounds = soundPrefs().on && soundPrefs().volume > 0;
  if (b) setPeaks(path, () => peaksOf(b, CUT_SKIP, CUT_SKIP + q.timeMs / 1000, BARS));
  setWhy(!v.pack || failed.has(path) ? "song.whyMissing" : !sounds ? "song.whyMuted" : ctx?.state !== "running" ? "song.whyBlocked" : null);
  const can = ctx?.state === "running" ? ctx : null, len = q.timeMs / 1000;

  if (v.phase === "reveal") {
    quiet(0.02);
    const g = ready(GONG);
    if (seen === k && rung !== k && can && g) gong = voice(can, [{ b: g, at: can.currentTime, offset: 0 }], false);
    rung = k;
    const want = replaying().on;
    if (want && !encore) {
      if (!can || !b) return setReplay(false);
      gong?.stop(0.3);
      gong = null;
      const at = can.currentTime + 0.05;
      encore = voice(can, [{ b, at, offset: CUT_SKIP, secs: len }], false, () => { encore = null; setReplay(false); });
      setReplay(true, performance.now() + (at - audible(can)) * 1000);
    } else if (!want && encore) hush();
    return;
  }
  if (encore || replaying().on) hush();
  if (v.phase === "intro" || v.phase === "open" || v.phase === "closed") seen = k;
  if (v.phase === "closed") return quiet(SONG_FADE_MS / 1000); // everybody has answered, or the host ended it
  if (v.phase !== "open" || v.pausedAt !== null || !can || !b) return quiet(0.05);
  const at = audible(can) + (v.openAt - now()) / 1000;
  if (run && Math.abs(run.at - at) <= LEAP) return;
  const moved = !!run;
  quiet(0.05);
  const t0 = can.currentTime + 0.03;
  const plays = [at, at + len + SONG_GAP_MS / 1000].flatMap((a) => {
    const from = Math.max(a, t0), secs = len - (from - a);
    return secs > 0.05 ? [{ b, at: from, offset: CUT_SKIP + from - a, secs }] : [];
  });
  if (plays.length) run = { ...voice(can, plays, moved || plays[0]!.offset > CUT_SKIP), at };
}
