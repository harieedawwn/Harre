// Primitives only, no ready-made sounds: design each product's sounds from its own events.
// Node: const C = require('./sfx_core');  Browser: <script> then SfxCore.
// const s = new C.Snd(seconds, seed); s.burst / s.body / s.add ...; const {L, R} = C.finish(s, targetLoudness); C.wav(L, R) -> ArrayBuffer
(function (g) {
  const SR = 48000, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mulberry = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const perc = (att, tau) => t => t < att ? t / att : Math.exp(-(t - att) / tau);
  const points = list => t => { if (t <= list[0][0]) return list[0][1];
    for (let i = 1; i < list.length; i++) { const [b, vb] = list[i], [a, va] = list[i - 1]; if (t <= b) return va + (vb - va) * (t - a) / (b - a); }
    return list[list.length - 1][1]; };
  const glide = (f0, f1, dur) => t => f0 * Math.pow(f1 / f0, clamp(t / dur, 0, 1));
  // state-variable filter; type 'lp' | 'bp' | 'hp'; f is Hz or a function of time
  function filt(x, type, f, q = 0.707) {
    const y = new Float32Array(x.length), k = 1 / q; let a = 0, b = 0, a1, a2, a3;
    for (let i = 0; i < x.length; i++) {
      if (i === 0 || (typeof f === 'function' && i % 16 === 0)) { const w = Math.tan(Math.PI * clamp(typeof f === 'function' ? f(i / SR) : f, 20, SR * .45) / SR); a1 = 1 / (1 + w * (w + k)); a2 = w * a1; a3 = w * a2; }
      const v3 = x[i] - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b;
      y[i] = type === 'lp' ? v2 : type === 'bp' ? k * v1 : x[i] - k * v1 - v2;
    }
    return y;
  }
  class Snd {
    constructor(dur, seed = 1) { this.n = Math.ceil(dur * SR); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); this.r = mulberry(seed); }
    rand(a, b) { return a + this.r() * (b - a); }
    noise(dur) { const x = new Float32Array(Math.ceil(dur * SR)); for (let i = 0; i < x.length; i++) x[i] = this.r() * 2 - 1; return x; }
    add(x, t = 0, gain = 1, pan = 0, env) {            // pan: -1..1 or f(progress 0..1); env: f(seconds)
      const at = Math.round(t * SR);
      for (let i = 0; i < x.length && at + i < this.n; i++) { const th = (clamp(typeof pan === 'function' ? pan(i / x.length) : pan, -1, 1) + 1) * Math.PI / 4;
        const v = x[i] * gain * (env ? env(i / SR) : 1) * Math.SQRT2; this.L[at + i] += v * Math.cos(th); this.R[at + i] += v * Math.sin(th); }
    }
    burst(t, tau, gain, type, f, q = .8, pan = 0, att = .0004) { this.add(filt(this.noise(att + tau * 7), type, f, q), t, gain, pan, perc(att, tau)); }
    tone(t, dur, f, gain, env, pan = 0) { const x = new Float32Array(Math.ceil(dur * SR)); let ph = 0;
      for (let i = 0; i < x.length; i++) { ph += 2 * Math.PI * (typeof f === 'function' ? f(i / SR) : f) / SR; x[i] = Math.sin(ph); }
      this.add(x, t, gain, pan, env); }
    body(t, f0, f1, tau, gain, att = .0015, pan = 0) { this.tone(t, att + tau * 7, u => f1 + (f0 - f1) * Math.exp(-u / .018), gain, perc(att, tau), pan); }
    room(size, wet, damp = .45) {                     // 4 combs + 2 allpasses per channel
      [[this.L, [11.3, 13.9, 16.7, 19.1]], [this.R, [12.1, 14.7, 17.3, 20.3]]].forEach(([ch, ms]) => {
        const out = new Float32Array(this.n);
        for (const m of ms) { const d = Math.round(m * size * SR / 1000), buf = new Float32Array(d), fb = Math.pow(10, -3 * d / SR / (.16 * size)); let p = 0, lp = 0;
          for (let i = 0; i < this.n; i++) { const v = buf[p]; lp += (v - lp) * (1 - damp); buf[p] = ch[i] + lp * fb; out[i] += v / 4; p = (p + 1) % d; } }
        for (const m of [3.7, 1.3]) { const d = Math.round(m * SR / 1000), buf = new Float32Array(d); let p = 0;
          for (let i = 0; i < this.n; i++) { const v = buf[p], u = out[i] + v * .5; buf[p] = u; out[i] = v - u * .5; p = (p + 1) % d; } }
        for (let i = 0; i < this.n; i++) ch[i] += out[i] * wet;
      });
    }
  }
  function loudness(L, R) {                          // K-weighted, loudest 100 ms
    const biq = (x, b0, b1, b2, a1, a2) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
    const k = x => biq(biq(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, .73248077421585), 1, -2, 1, -1.99004745483398, .99007225036621);
    const a = k(L), b = k(R), w = Math.round(SR * .1); let sum = 0, best = 1e-12;
    for (let i = 0; i < a.length; i++) { sum += a[i] * a[i] + b[i] * b[i]; if (i >= w) sum -= a[i - w] * a[i - w] + b[i - w] * b[i - w]; best = Math.max(best, sum / w); }
    return -.691 + 10 * Math.log10(best);
  }
  // DC filter, trim silence, match loudness (soft limit at -1 dBFS), fade out
  function finish(s, target) {
    let L = filt(s.L, 'hp', 30), R = filt(s.R, 'hp', 30), peak = 1e-9, end = 0;
    for (let i = 0; i < s.n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    for (let i = 0; i < s.n; i++) if (Math.max(Math.abs(L[i]), Math.abs(R[i])) > peak * .0015) end = i;
    const len = Math.min(s.n, end + Math.round(SR * .012)); L = L.slice(0, len); R = R.slice(0, len);
    const gain = Math.min(Math.pow(10, (target - loudness(L, R)) / 20), 1.5 / peak), fade = Math.round(SR * .01);
    const soft = v => Math.abs(v) <= .6 ? v : Math.sign(v) * (.6 + .29 * Math.tanh((Math.abs(v) - .6) / .29));
    for (const ch of [L, R]) for (let i = 0; i < len; i++) ch[i] = soft(ch[i] * gain) * Math.min(1, (len - 1 - i) / fade);
    return { L, R };
  }
  function wav(L, R) {                               // 16-bit stereo
    const n = L.length, dv = new DataView(new ArrayBuffer(44 + n * 4)), str = (o, t) => { for (let i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)); };
    str(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
    dv.setUint32(24, SR, true); dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) { dv.setInt16(44 + i * 4, clamp(L[i], -1, 1) * 32767, true); dv.setInt16(46 + i * 4, clamp(R[i], -1, 1) * 32767, true); }
    return dv.buffer;
  }
  const api = { SR, Snd, filt, perc, points, glide, loudness, finish, wav };
  if (typeof module !== 'undefined') module.exports = api; else g.SfxCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
