/** A cut of a song (docs/spec/quiz-format.md "song") as it comes back out of its MP3. */
/** The encoder leaves no note about its delay, so every browser plays it: 576 samples of the encoder and 529 of the decoder come before the first note, s. */
export const CUT_SKIP = 1105 / 44100;

/** loudest sample in each of `n` equal parts of `from`–`to` s, 0–1; parts outside the sound are 0 */
export function peaksOf(b: AudioBuffer, from: number, to: number, n: number): Float32Array {
  const out = new Float32Array(n), a = from * b.sampleRate, w = ((to - from) * b.sampleRate) / n;
  for (let c = 0; c < Math.min(2, b.numberOfChannels); c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) {
      let top = out[i]!;
      for (let j = Math.max(0, Math.floor(a + i * w)), end = Math.min(d.length, Math.floor(a + (i + 1) * w)); j < end; j++) { const x = Math.abs(d[j]!); if (x > top) top = x; }
      out[i] = top;
    }
  }
  return out;
}
/** needs no click of the person first, unlike a context that sounds */
export const decodeSound = (bytes: ArrayBuffer): Promise<AudioBuffer> => new OfflineAudioContext(2, 1, 44100).decodeAudioData(bytes);
