/** Integrated loudness (ITU-R BS.1770-4) and true peak of a decoded file. Used once per song of the host, and by the test of our own mix. */
const db = (x: number) => 10 * Math.log10(Math.max(x, 1e-12));
type Biquad = readonly [number, number, number, number, number];

/** the two K-weighting filters for any sample rate */
function weighting(rate: number): Biquad[] {
  let k = Math.tan((Math.PI * 1681.974450955533) / rate), q = 0.7071752369554196;
  const vh = 10 ** (3.999843853973347 / 20), vb = vh ** 0.4996667741545416;
  let a = 1 + k / q + k * k;
  const shelf: Biquad = [(vh + (vb * k) / q + k * k) / a, (2 * (k * k - vh)) / a, (vh - (vb * k) / q + k * k) / a, (2 * (k * k - 1)) / a, (1 - k / q + k * k) / a];
  k = Math.tan((Math.PI * 38.13547087602444) / rate);
  q = 0.5003270373238773;
  a = 1 + k / q + k * k;
  return [shelf, [1, -2, 1, (2 * (k * k - 1)) / a, (1 - k / q + k * k) / a]];
}

/** four times oversampled with a short windowed sinc, only where the wave comes close to the top */
const TAPS = 8;
const SINC = [1, 2, 3].map((n) => Float64Array.from({ length: TAPS * 2 }, (_, i) => {
  const x = i - TAPS + 1 - n / 4;
  return (Math.sin(Math.PI * x) / (Math.PI * x)) * Math.cos((Math.PI * x) / (2 * TAPS + 1)) ** 2;
}));
function truePeak(d: Float32Array): number {
  let top = 0;
  for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i]!));
  let peak = top;
  for (let i = TAPS; i < d.length - TAPS; i++) if (Math.abs(d[i]!) > top * 0.6) for (const c of SINC) {
    let y = 0;
    for (let j = 0; j < c.length; j++) y += c[j]! * d[i + j - TAPS + 1]!;
    peak = Math.max(peak, Math.abs(y));
  }
  return peak;
}

const breathe = () => new Promise<void>((r) => setTimeout(r));

export interface Loudness { /** LUFS, −Infinity for silence */ lufs: number; /** dBTP */ peak: number; /** loudest 0.4 s, LUFS */ moment: number }
export async function measure(b: AudioBuffer): Promise<Loudness> {
  const step = Math.round(b.sampleRate / 10), n = Math.floor(b.length / step), power = new Float64Array(n);
  let peak = 0;
  for (let c = 0; c < Math.min(2, b.numberOfChannels); c++) {
    const d = b.getChannelData(c);
    peak = Math.max(peak, truePeak(d));
    await breathe();
    const [s, h] = weighting(b.sampleRate) as [Biquad, Biquad];
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = i * step; j < (i + 1) * step; j++) {
        const x = d[j]!;
        const y = s[0] * x + s[1] * x1 + s[2] * x2 - s[3] * y1 - s[4] * y2;
        const z = y - 2 * y1 + y2 - h[3] * z1 - h[4] * z2;
        x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
        sum += z * z;
      }
      power[i]! += sum / step;
      if (i % 200 === 199) await breathe(); // 20 s of music at a time, the page stays smooth
    }
  }
  const blocks = Array.from({ length: Math.max(0, n - 3) }, (_, i) => (power[i]! + power[i + 1]! + power[i + 2]! + power[i + 3]!) / 4);
  const mean = (x: number[]) => x.reduce((p, y) => p + y, 0) / x.length;
  const lufs = (p: number) => db(p) - 0.691;
  const heard = blocks.filter((p) => lufs(p) > -70);
  if (!heard.length) return { lufs: -Infinity, peak: 2 * db(peak), moment: -Infinity };
  const gate = lufs(mean(heard)) - 10;
  return { lufs: lufs(mean(heard.filter((p) => lufs(p) > gate))), peak: 2 * db(peak), moment: lufs(heard.reduce((a, b) => Math.max(a, b))) };
}
