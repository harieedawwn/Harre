/** Cuts a piece out of a sound file on this computer: soft ends, loudness of the game's own music, MP3 (every browser plays it). Loaded when a file is chosen. */
import { TIMES } from "@harre/core";
import { decodeSound } from "../../sound/music/cut";
import { measure } from "../../sound/music/loudness";

export type SongError = "errBig" | "errLong" | "errShort" | "errBad";
const MAX_FILE = 50 * 1024 * 1024;
/** decoded, 20 minutes are 400 MB */
const LONGEST = 20 * 60;
/** LUFS, dBTP and the most it is turned up, dB */
const TARGET = -16, CEILING = -1, MOST = 18;
const RATE = 44100, FADE = 0.02 * RATE, FRAME = 1152;
/** a file that is this much too short still counts, s */
const SLACK = 0.05;

const lengthOf = (f: Blob) =>
  new Promise<number>((ok) => {
    const a = new Audio(), url = URL.createObjectURL(f);
    const done = (n: number) => { clearTimeout(tm); a.removeAttribute("src"); URL.revokeObjectURL(url); ok(n); };
    const tm = window.setTimeout(() => done(0), 4000);
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => done(0);
    a.src = url;
  });

/** Throws an Error whose message is a SongError. */
export async function readSong(f: Blob): Promise<AudioBuffer> {
  const no = (e: SongError) => new Error(e);
  if (f.size > MAX_FILE) throw no("errBig");
  if ((await lengthOf(f)) > LONGEST) throw no("errLong");
  const b = await f.arrayBuffer().then(decodeSound).catch(() => null);
  if (!b) throw no("errBad");
  if (!lengths(b).length) throw no("errShort");
  return b;
}
/** the lengths this file has room for, s */
export const lengths = (b: AudioBuffer): number[] => TIMES.filter((n) => n <= b.duration + SLACK);
/** the wanted length, or the longest there is room for */
export const fitLength = (b: AudioBuffer, want: number): number => { const all = lengths(b); return all.includes(want) ? want : all.at(-1)!; };
/** hundredths of a second, inside the file */
export const fitStart = (b: AudioBuffer, start: number, len: number): number => Math.max(0, Math.min(Math.floor((b.duration - len) * 100) / 100, Math.round(start * 100) / 100));

export async function cutSong(b: AudioBuffer, start: number, len: number): Promise<{ path: string; blob: Blob }> {
  const n = Math.round(len * RATE), at = Math.round(start * RATE), left = b.getChannelData(0), right = b.getChannelData(Math.min(1, b.numberOfChannels - 1));
  const part = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE });
  part.copyToChannel(left.subarray(at, at + n), 0);
  part.copyToChannel(right.subarray(at, at + n), 1);
  const { lufs, peak } = await measure(part);
  const gain = Number.isFinite(lufs) ? 10 ** (Math.min(TARGET - lufs, CEILING - peak, MOST) / 20) : 1;
  const [l, r] = [0, 1].map((c) => {
    const d = part.getChannelData(c), out = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      const edge = Math.min(1, i / FADE, (n - 1 - i) / FADE);
      out[i] = Math.max(-32768, Math.min(32767, Math.round(d[i]! * gain * edge * 32767)));
    }
    return out;
  }) as [Int16Array, Int16Array];
  const mono = l.every((x, i) => Math.abs(x - r[i]!) < 64);
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const enc = new Mp3Encoder(mono ? 1 : 2, RATE, mono ? 96 : 128), bytes: BlobPart[] = [];
  let rest = performance.now();
  for (let i = 0; i < n; i += FRAME) {
    const x = l.subarray(i, i + FRAME);
    bytes.push((mono ? enc.encodeBuffer(x) : enc.encodeBuffer(x, r.subarray(i, i + FRAME))) as unknown as BlobPart);
    if (performance.now() - rest > 30) { await new Promise((ok) => setTimeout(ok)); rest = performance.now(); } // the page stays smooth
  }
  bytes.push(enc.flush() as unknown as BlobPart);
  const blob = new Blob(bytes, { type: "audio/mpeg" }), h = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return { path: `audio/${[...new Uint8Array(h)].slice(0, 6).map((x) => x.toString(16).padStart(2, "0")).join("")}.mp3`, blob };
}
