#!/usr/bin/env python3
"""python3 tools/sfx_check.py <dir> [--sheet spec.png]
Measures every audio file under <dir>: length, peak, K-weighted loudness (loudest 100 ms), spectral centroid,
longest narrow tone at 500-2900 Hz. Flags RING / LONG / CLIP / LOUD. Needs ffmpeg, numpy, scipy (opencv for --sheet)."""
import argparse, glob, os, subprocess, sys
import numpy as np
from scipy.signal import lfilter

ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('--sheet'); a = ap.parse_args()
SR, N, HOP = 48000, 1024, 256
files = sorted(p for p in glob.glob(os.path.join(a.dir, '**', '*'), recursive=True) if p.lower().endswith(('.wav', '.mp3', '.ogg')))
if not files: sys.exit(f'no audio files in {a.dir}')
freq = np.fft.rfftfreq(N, 1 / SR)
rows, tiles = [], []
for p in files:
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    y = np.frombuffer(raw, '<f4').reshape(-1, 2).astype(float)
    peak = np.abs(y).max() + 1e-12
    live = np.where(np.abs(y).max(1) > peak * .003)[0]
    dur = (live[-1] + 1) / SR if len(live) else 0
    k = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], y, axis=0)
    k = lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], k, axis=0)
    e = np.cumsum(np.r_[0, (k ** 2).sum(1), np.zeros(4800)])
    loud = -.691 + 10 * np.log10((e[4800:] - e[:-4800]).max() / 4800 + 1e-12)
    m = np.r_[np.zeros(N // 2), y.mean(1), np.zeros(N)]
    S = np.abs(np.array([np.fft.rfft(m[i:i + N] * np.hanning(N)) for i in range(0, len(y), HOP)])).T
    db = 20 * np.log10(S + 1e-9); top = db.max(); ring = ringf = 0
    for b in np.where((freq >= 500) & (freq <= 2900))[0]:
        around = np.r_[b - 8:b - 2, b + 3:b + 9]
        tonal = (db[b] - np.median(db[around], axis=0) > 18) & (db[b] > top - 24) & (db[b] >= db[b - 1]) & (db[b] >= db[b + 1])
        run = 0
        for v in tonal:
            run = run + 1 if v else 0
            if run > ring: ring, ringf = run, freq[b]
    power = S ** 2
    cen = (freq[:, None] * power).sum() / (power.sum() + 1e-12)
    rows.append([os.path.relpath(p, a.dir), dur, peak, loud, cen, ring * HOP / SR * 1000, ringf])
    if a.sheet:
        import cv2
        img = np.clip((db - (top - 70)) / 70 * 255, 0, 255).astype(np.uint8)[:300][::-1]
        w = max(8, int(len(y) / SR * 300))
        img = cv2.applyColorMap(cv2.resize(img, (w, 170)), cv2.COLORMAP_MAGMA)[:, :360]
        tile = np.zeros((196, 360, 3), np.uint8); tile[26:, :img.shape[1]] = img
        cv2.putText(tile, os.path.splitext(os.path.basename(p))[0][:36], (4, 19), 0, .55, (255, 255, 255), 1)
        tiles.append(np.pad(tile, ((0, 4), (0, 4), (0, 0)), constant_values=90))
median = np.median([r[3] for r in rows]); flagged = 0
print(f"{'file':32} {'sec':>5} {'peak':>5} {'loud':>6} {'centroid':>8} {'ring ms@Hz':>12}  flags")
for name, dur, peak, loud, cen, ms, hz in rows:
    flags = [f for f, on in (('RING', ms > 30), ('LONG', dur > 1.5), ('CLIP', peak >= .999), ('LOUD', loud > median + 8)) if on]
    flagged += bool(flags)
    print(f'{name[:32]:32} {dur:5.2f} {peak:5.2f} {loud:6.1f} {cen:8.0f} {ms:6.0f}@{hz:4.0f}  {" ".join(flags)}')
print(f'{flagged} of {len(rows)} flagged')
if a.sheet:
    while len(tiles) % 4: tiles.append(np.zeros_like(tiles[0]))
    cv2.imwrite(a.sheet, np.vstack([np.hstack(tiles[i:i + 4]) for i in range(0, len(tiles), 4)])); print(a.sheet)
