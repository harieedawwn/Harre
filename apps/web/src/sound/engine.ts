/**
 * Sound engine (docs/spec/sound.md). `sfx.play(id)` never throws and never waits: a sound that is not ready is skipped,
 * because a late sound is worse than none. Files come from tools/sfx/build.py; cues.json says what exists.
 */
import cues from "./cues.json";
import { onSound, soundPrefs } from "./prefs";

export type CueId = keyof typeof cues;
export type Group = (typeof cues)[CueId]["group"];
interface Def { group: string; takes: number; big?: boolean }
const DEFS = cues as unknown as Record<string, Def>;

export interface PlayOpts {
  /** stereo position −1..1 */
  pan?: number;
  /** linear, 1 = as designed */
  gain?: number;
  /** playback speed, 1 = as designed */
  rate?: number;
  /** seconds from now */
  delay?: number;
  /** start this many seconds into the sound */
  offset?: number;
}
export type Stop = (fade?: number) => void;

const MAX_VOICES = 8;
const GAP = 0.05;
const DUCK = 0.4;
const NOOP: Stop = () => {};

interface Voice { id: string; big: boolean; at: number; end: number; stop: Stop }
interface Buf { buf: AudioBuffer; skip: number }
let ctx: AudioContext | null = null;
let master: GainNode, small: GainNode; // big moments go straight to master; everything else passes `small`, which ducks
const bufs = new Map<string, Buf>();
const groups = new Map<string, Promise<void>>();
const lastAt = new Map<string, number>();
const lastTake = new Map<string, number>();
let voices: Voice[] = [];
let ext = new Audio().canPlayType('audio/webm; codecs="opus"') ? "webm" : "mp3";

/** What was started, newest last: read by the e2e test and handy in the console (`__sfx`). */
const log: { id: string; at: number; end: number }[] = [];
(window as unknown as { __sfx: typeof log }).__sfx = log;

const names = (id: string): string[] => {
  const n = DEFS[id]?.takes ?? 0;
  return n > 1 ? Array.from({ length: n }, (_, i) => `${id}-${i + 1}`) : n ? [id] : [];
};

/** Encoders add a few ms of silence in front; skip it so contacts land on time. */
function lead(b: AudioBuffer): number {
  const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * 0.08);
  for (let i = 0; i < n; i++) if (Math.abs(d[i]!) > 0.002) return Math.max(0, i / b.sampleRate - 0.001);
  return 0;
}

async function loadFile(c: AudioContext, name: string): Promise<void> {
  if (bufs.has(name)) return;
  const get = async (e: string) => c.decodeAudioData(await (await fetch(`/sfx/${name}.${e}`)).arrayBuffer());
  try {
    let buf: AudioBuffer;
    try {
      buf = await get(ext);
    } catch (err) {
      if (ext === "mp3") throw err;
      ext = "mp3"; // says it plays Opus in WebM but cannot decode it here
      buf = await get(ext);
    }
    bufs.set(name, { buf, skip: lead(buf) });
  } catch {
    /* offline or blocked: this sound stays silent */
  }
}

function start(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: "interactive" });
  master = ctx.createGain();
  small = ctx.createGain();
  small.connect(master);
  // several hits at once stay under full scale
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  master.connect(lim).connect(ctx.destination);
  master.gain.value = level();
  return ctx;
}
/** perceived volume is closer to the square */
const level = () => (soundPrefs().on ? soundPrefs().volume ** 2 * 1.6 : 0);

const wake = () => {
  if (!soundPrefs().on) return;
  const c = start();
  if (c && c.state !== "running") void c.resume().catch(() => {}); // also "interrupted" after a call or lock on iPhone
};

onSound(() => {
  if (soundPrefs().on) wake();
  if (!ctx) return;
  master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
  if (!soundPrefs().on) voices.forEach((v) => v.stop());
  else for (const g of wanted) void load(g);
});
// browsers allow audio only after a gesture; capture so a handler that stops the event cannot block it
for (const e of ["pointerdown", "pointerup", "keydown"]) addEventListener(e, wake, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (!document.hidden && ctx) wake(); });

const wanted = new Set<string>();
function load(g: Group): Promise<void> {
  wanted.add(g);
  if (!soundPrefs().on) return Promise.resolve();
  const c = start();
  if (!c) return Promise.resolve();
  let p = groups.get(g);
  if (!p) {
    p = Promise.all(Object.keys(DEFS).filter((id) => DEFS[id]!.group === g).flatMap(names).map((n) => loadFile(c, n))).then(() => {});
    groups.set(g, p);
  }
  return p;
}

function play(id: CueId, o: PlayOpts = {}): Stop {
  const d = DEFS[id];
  if (!d || !soundPrefs().on || document.hidden) return NOOP;
  const c = start();
  if (!c || c.state !== "running") return NOOP;
  let take = Math.floor(Math.random() * d.takes);
  if (d.takes > 1 && take === lastTake.get(id)) take = (take + 1) % d.takes; // never the same recording twice in a row
  const b = bufs.get(names(id)[take]!);
  if (!b) {
    void load(d.group as Group);
    return NOOP;
  }
  const at = c.currentTime + Math.max(0, o.delay ?? 0);
  if (Math.abs(at - (lastAt.get(id) ?? -1)) < GAP) return NOOP;

  voices = voices.filter((v) => v.end > c.currentTime);
  if (voices.filter((v) => v.at < at + 0.05 && v.end > at).length >= MAX_VOICES) {
    const old = voices.filter((v) => !v.big && v.at <= at).sort((x, y) => x.at - y.at)[0];
    if (!old) return NOOP;
    old.stop(0.03);
  }
  lastAt.set(id, at);
  lastTake.set(id, take);

  const src = c.createBufferSource(), g = c.createGain();
  const rate = o.rate ?? 1; // no random pitch: the user hears it as a wrong note
  const offset = b.skip + (o.offset ?? 0), end = at + (b.buf.duration - offset) / rate;
  if (end <= at) return NOOP;
  src.buffer = b.buf;
  src.playbackRate.value = rate;
  g.gain.value = o.gain ?? 1;
  let out: AudioNode = g;
  if (o.pan && c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, o.pan));
    out = g.connect(p);
  }
  out.connect(d.big ? master : small);
  src.connect(g);
  src.start(at, offset);
  if (d.big) {
    small.gain.setTargetAtTime(DUCK, at, 0.015);
    small.gain.setTargetAtTime(1, at + 0.35, 0.18);
  }
  onCue.forEach((f) => f(id, at));
  const entry = { id, at: performance.now() + (at - c.currentTime) * 1000, end: performance.now() + (end - c.currentTime) * 1000 };
  log.push(entry);
  if (log.length > 300) log.shift();
  const v: Voice = { id, big: !!d.big, at, end, stop: NOOP };
  v.stop = (fade = 0.06) => {
    const now = c.currentTime;
    if (v.end <= now) return;
    v.end = now + fade;
    entry.end = Math.min(entry.end, performance.now() + fade * 1000);
    if (v.at > now) { // not heard yet
      const i = log.indexOf(entry);
      if (i >= 0) log.splice(i, 1);
      lastAt.delete(id);
      v.end = 0;
      src.stop();
      return;
    }
    g.gain.setTargetAtTime(0, now, fade / 4);
    src.stop(now + fade * 1.5);
  };
  src.onended = () => { v.end = 0; out.disconnect(); };
  voices.push(v);
  return (f) => v.stop(f);
}

/** told about every sound that starts, with its time on the audio clock: the music gives way (host/music) */
export const onCue = new Set<(id: string, at: number) => void>();
/** The music shares the clock and the volume of the effects, but has its own way out: nothing here compresses it. */
export const rig = { start, level };
export const sfx = { play, load, /** a gesture handler may call this to allow audio */ wake };
