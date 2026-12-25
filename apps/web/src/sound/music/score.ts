/** Puts the pieces of a question on the audio clock. Works on any context, so a test can render the same graph offline. */
import { CROSS, type Piece } from "./plan";

/** Tracks stand at −16 LUFS. With this, at the volumes everybody starts with, they are 9 dB under the sound of the reveal (measured, docs/spec/sound.md). */
export const UNDER = 0.263;
/** sliders start at 0.6. Not steeper: with every volume at its top music and cues together must still fit under full scale */
export const volume = (v: number) => (UNDER * v) / 0.6;

/** entering in the middle (reload, pause, a tab that slept) */
const SOFT = 0.4;
/** all answered: down and out in this time */
export const FALL = 0.35;
/** the closing hit gives way to the cues of the closed question */
const RING = { hold: 0.1, by: 0.8, to: 10 ** (-10 / 20) };
const db = (x: number) => 10 ** (x / 20);
const curve = (f: (x: number) => number) => Float32Array.from({ length: 33 }, (_, i) => f((i / 32) * (Math.PI / 2)));
const UP = curve(Math.sin), DOWN = curve(Math.cos);

export interface Run {
  /** context time of the closing hit */
  hit: number;
  /** context time after which nothing sounds any more */
  end: number;
  /** fade out; `fall` closes a low-pass on the way */
  stop(fade: number, fall?: boolean): void;
}

/** @param hit context time at which the question is over  @param from nothing sounds before this context time */
export function perform(ctx: BaseAudioContext, out: AudioNode, pieces: readonly Piece[], buf: (id: string) => AudioBuffer, secs: number, hit: number, from: number): Run {
  const all = ctx.createGain(), low = ctx.createBiquadFilter(), top = ctx.sampleRate / 2;
  low.type = "lowpass";
  low.frequency.value = top; // at half the sample rate it lets everything through unchanged
  all.connect(low).connect(out);
  all.gain.setValueAtTime(1, Math.max(from, hit + RING.hold));
  all.gain.exponentialRampToValueAtTime(RING.to, Math.max(from, hit + RING.hold) + RING.by - RING.hold);
  const sources: AudioBufferSourceNode[] = [];
  let end = from;
  for (const p of pieces) {
    const b = buf(p.track.id), begin = hit - secs + p.at;
    const at = Math.max(begin, from), offset = p.from + at - begin;
    const stop = p.to === null ? begin + b.duration - p.from : begin + p.to - p.from;
    if (stop - at < SOFT + CROSS + 0.1) continue; // its last breath: the next piece is there already
    const src = ctx.createBufferSource(), env = ctx.createGain(), g = ctx.createGain();
    src.buffer = b;
    const base = db(p.track.gain);
    g.gain.setValueAtTime(base, at);
    if (p.track.ride) {
      const [until, extra] = p.track.ride, left = until - offset;
      if (left > 0) {
        g.gain.setValueAtTime(base * db(extra), at);
        g.gain.setValueAtTime(base * db(extra), at + left);
        g.gain.exponentialRampToValueAtTime(base, at + left + 1);
      }
    }
    if (offset > 0.01 || p !== pieces[0]) env.gain.setValueCurveAtTime(UP, at, at > begin ? SOFT : CROSS);
    if (p.to !== null) env.gain.setValueCurveAtTime(DOWN, stop - CROSS, CROSS);
    src.connect(g).connect(env).connect(all);
    src.start(at, offset);
    src.stop(stop);
    sources.push(src);
    end = Math.max(end, stop);
  }
  const last = sources[sources.length - 1];
  if (last) last.onended = () => low.disconnect();
  const run: Run = {
    hit, end,
    stop(fade, fall) {
      const now = ctx.currentTime;
      if (now >= run.end) return;
      run.end = Math.min(run.end, now + fade);
      const v = all.gain.value;
      all.gain.cancelScheduledValues(0);
      all.gain.setValueAtTime(v, now);
      all.gain.linearRampToValueAtTime(0, now + fade);
      if (fall) {
        low.frequency.setValueAtTime(Math.min(top, 9000), now);
        low.frequency.exponentialRampToValueAtTime(220, now + fade * 0.9);
      }
      for (const s of sources) s.stop(now + fade + 0.01);
    },
  };
  return run;
}
