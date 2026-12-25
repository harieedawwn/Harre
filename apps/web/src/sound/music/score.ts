/** Puts the pieces of a question on the audio clock. Works on any context, so a test can render the same graph offline. */
import type { Track } from "./plan";

/** Tracks stand at −16 LUFS. With this, at the volumes everybody starts with, they are 9 dB under the sound of the reveal (measured, docs/spec/sound.md). */
export const UNDER = 0.263;
/** sliders start at 0.6. Not steeper: with every volume at its top music and cues together must still fit under full scale */
export const volume = (v: number) => (UNDER * v) / 0.6;

/** it always comes in softly: from the first note, and in the middle after a reload, a pause or a tab that slept */
const SOFT = 0.6;
/** all answered: down and out in this time */
export const FALL = 0.35;
const db = (x: number) => 10 ** (x / 20);
const curve = (f: (x: number) => number) => Float32Array.from({ length: 33 }, (_, i) => f((i / 32) * (Math.PI / 2)));
const UP = curve(Math.sin);

export interface Run {
  /** context time of the gong */
  hit: number;
  /** context time after which nothing sounds any more */
  end: number;
  /** fade out; `fall` closes a low-pass on the way */
  stop(fade: number, fall?: boolean): void;
}

/** Plays the whole track so that its gong is at `hit`. @param from nothing sounds before this context time */
export function perform(ctx: BaseAudioContext, out: AudioNode, track: Track, buf: AudioBuffer, hit: number, from: number, soft = SOFT): Run {
  const all = ctx.createGain(), low = ctx.createBiquadFilter(), top = ctx.sampleRate / 2;
  low.type = "lowpass";
  low.frequency.value = top; // at half the sample rate it lets everything through unchanged
  all.connect(low).connect(out);
  const begin = hit - track.hit, at = Math.max(begin, from), offset = at - begin, end = begin + buf.duration;
  const src = ctx.createBufferSource(), env = ctx.createGain(), g = ctx.createGain(), base = db(track.gain);
  src.buffer = buf;
  g.gain.setValueAtTime(base, at);
  if (track.ride) {
    const [until, extra] = track.ride, left = until - offset;
    if (left > 0) {
      g.gain.setValueAtTime(base * db(extra), at);
      g.gain.setValueAtTime(base * db(extra), at + left);
      g.gain.exponentialRampToValueAtTime(base, at + left + 1);
    }
  }
  env.gain.setValueCurveAtTime(UP, at, soft);
  src.connect(g).connect(env).connect(all);
  src.start(at, offset);
  src.onended = () => low.disconnect();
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
      src.stop(now + fade + 0.01);
    },
  };
  return run;
}
