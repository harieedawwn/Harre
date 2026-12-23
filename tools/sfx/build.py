#!/usr/bin/env python3
"""bash tools/sfx/fetch.sh RAW && python3 tools/sfx/build.py RAW [cue ...]
Builds every sound of the app from real recordings (CC0, listed in sources.txt and assets/CREDITS.md).
Writes apps/web/public/sfx/<id>[-n].{webm,mp3}, the unshipped second candidates in public/sfx/alt/, and
cues.json (what exists, how many takes) for the app and for the audition page /sfx.html. Needs ffmpeg, numpy, scipy.
Each cue below is a timeline of contacts: m.add(recording, at seconds, level dB, pan). Every recording is
loudness-normalised when loaded, so the dB numbers compare directly."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
import numpy as np
from scipy.signal import butter, sosfilt, lfilter, fftconvolve

SR = 48000
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'apps/web/public/sfx')
RAW = sys.argv[1] if len(sys.argv) > 1 else '/tmp/harre-sfx'
ONLY = set(sys.argv[2:])
db = lambda x: 10 ** (x / 20)

# ---------- tools ----------
def kweight(y):
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], y, axis=0)
    return lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y, axis=0)

def loud(y):
    """K-weighted loudness of the loudest 100 ms, same as tools/sfx_check.py"""
    e = np.cumsum(np.r_[0, (kweight(y) ** 2).sum(1), np.zeros(4800)])
    return -.691 + 10 * np.log10((e[4800:] - e[:-4800]).max() / 4800 + 1e-12)

def filt(y, kind, f, order=2):
    return sosfilt(butter(order, np.array(f) / (SR / 2), kind, output='sos'), y, axis=0)

@lru_cache(None)
def raw(name):
    p = f'{RAW}/fs/{name}.wav' if name.isdigit() else f'{RAW}/k/{name}.ogg'
    b = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    y = np.frombuffer(b, '<f4').reshape(-1, 2).astype(float)
    if not name.isdigit():  # one-shots: drop leading silence so t = the moment of contact
        y = y[np.argmax(np.abs(y).max(1) > np.abs(y).max() * .05):]
    return y

def S(name, a=0, b=None, rate=1, lp=None, hp=None, rev=False, fin=.002, fout=.02, dip=None):
    """a recording: cut a..b s, varispeed (rate < 1 = bigger and slower), filter, short fades, normalised to -20"""
    y = raw(name)[int(a * SR): None if b is None else int(b * SR)]
    if rate != 1:
        x = np.arange(0, len(y) - 1, rate); i = x.astype(int); f = (x - i)[:, None]
        y = y[i] * (1 - f) + y[i + 1] * f
    if hp: y = filt(y, 'highpass', hp)
    if lp: y = filt(y, 'lowpass', lp)
    if dip: y = y - filt(y, 'bandpass', (dip * .75, dip * 1.33), 1) * .7   # calm one resonance
    if rev: y = y[::-1]
    y = y.copy(); n = len(y); i, o = min(n, int(fin * SR)), min(n, int(fout * SR))
    y[:i] *= np.linspace(0, 1, i)[:, None]; y[n - o:] *= np.linspace(1, 0, o)[:, None] ** 1.5
    return y * db(-20 - loud(y))

def env(y, pts):
    t = np.arange(len(y)) / SR
    return y * np.interp(t, [p[0] for p in pts], [p[1] for p in pts])[:, None]

def decay(y, tau, hold=0):
    t = np.arange(len(y)) / SR
    return y * np.exp(-np.maximum(0, t - hold) / tau)[:, None]

def _room():
    """one small furnished room for the whole set: a few early reflections and a dark 160 ms tail"""
    r = np.random.default_rng(5); n = int(.26 * SR); t = np.arange(n) / SR
    y = r.standard_normal((n, 2)) * np.exp(-t / .045)[:, None] * .05
    y = filt(y, 'lowpass', 3200, 1); y = filt(y, 'highpass', 180, 1)
    y[:int(.006 * SR)] = 0
    for ms, g, p in ((7, .30, -.5), (11, .26, .6), (17, .2, -.2), (23, .16, .4), (31, .1, -.6)):
        i = int(ms * SR / 1000); y[i, 0] += g * (1 - p) / 2; y[i, 1] += g * (1 + p) / 2
    return y
ROOM = _room()

class Mix:
    def __init__(s, dur): s.y = np.zeros((int(dur * SR), 2))
    def add(s, x, t=0, g=0, pan=0):
        """pan -1..1, or (from, to) for something that moves"""
        i = int(t * SR); n = min(len(x), len(s.y) - i)
        if n <= 0: return s
        p = np.linspace(pan[0], pan[1], n) if isinstance(pan, tuple) else np.full(n, pan)
        a = (p + 1) * np.pi / 4; m = x[:n].mean(1); side = (x[:n, 0] - x[:n, 1]) / 2 * .6
        s.y[i:i + n, 0] += (m * np.cos(a) * 1.414 + side) * db(g)
        s.y[i:i + n, 1] += (m * np.sin(a) * 1.414 - side) * db(g)
        return s

def finish(m, target, wet=.5, fout=.05, peak=.84, keep=None, contact=.4):
    y = m.y
    if contact: y = y + filt(y, 'highpass', 850, 1) * contact   # bring the touch forward: a hit without it reads as a dull heartbeat
    if wet: y = np.pad(y, ((0, int(.15 * SR)), (0, 0))); y = y + np.stack([fftconvolve(y[:, c], ROOM[:, c])[:len(y)] for c in (0, 1)], 1) * wet
    y = filt(y, 'highpass', 45)
    y = y - filt(y, 'bandpass', (2300, 4600), 1) * .22        # ears are sharp here
    y = y + filt(y, 'bandpass', (110, 260), 1) * .25          # warmth that small speakers can still play
    if keep: y = y[:int(keep * SR)]
    live = np.where(np.abs(y).max(1) > np.abs(y).max() * .004)[0]; y = y[:live[-1] + 1]
    n = min(len(y), int(fout * SR)); y[-n:] *= np.linspace(1, 0, n)[:, None] ** 1.5
    for _ in range(4):                                         # loudness, then a soft ceiling, until both hold
        y = y * db(target - loud(y)); a = np.abs(y); k = peak * .7
        y = np.where(a > k, np.sign(y) * (k + (peak - k) * np.tanh((a - k) / (peak - k))), y)
    return y

# ---------- the cues ----------
CUES = {}
def cue(id, group, takes=1, lv=-19, alt=None, wet=.5, **kw):
    def reg(f): CUES[(id, alt or '')] = dict(id=id, alt=alt, group=group, takes=takes, lv=lv, wet=wet, f=f, kw=kw); return f
    return reg
rng = lambda *k: np.random.default_rng([ord(c) for c in ''.join(map(str, k))])
pick = lambda name, i, n=5: f'{name}_{i % n:03d}'

# == lobby ==
@cue('lobby.land', 'quiz', 5, -21)
def _(i):  # a wooden toy hops onto the table: rustle of the jump, landing, two bounces closing in
    r = rng('land', i); q = 1 + (i - 2) * .05; gap = .118 + r.uniform(-.012, .012)
    m = Mix(.6).add(S('cloth2', 0, .16, 1.2, lp=2600), 0, -13)
    for t, g, j in ((.05, 0, 0), (.05 + gap, -8, 1), (.05 + gap * 1.62, -14, 2)):
        m.add(S(pick('impactGeneric_light', i + j), rate=q * (1 + j * .04), lp=4200, dip=560), t, g)
        m.add(S(pick('impactSoft_medium', i + j), rate=q * 1.35), t, g - 3)
        m.add(S('card-place-%d' % (1 + (i + j) % 4), 0, .06, .9, lp=3800), t, g - 9)
    return m

@cue('lobby.land', 'quiz', 5, -21, alt='b')
def _(i):  # a game token set down on felt, then slid home against its neighbour
    r = rng('landb', i); q = .84 + i * .035
    return (Mix(.55).add(S('chip-lay-3', rate=q, lp=3600), .0, 0).add(S('dropLeather', 0, .14, 1.3), 0, -5)
            .add(S(f'card-slide-{1 + i}', .05, .22, .95, lp=2400), .05, -10).add(S(pick('impactWood_medium', i), rate=1.25 * q, lp=2200), .20 + r.uniform(0, .02), -5)
            .add(S('chips-stack-2', rate=.7, lp=3400), .20, -14))

# == question ==
@cue('q.number', 'quiz', 3, -24)
def _(i):  # the big number card slides in and is patted flat
    return (Mix(.6).add(S(f'card-slide-{[1, 2, 5][i]}', 0, .34, .8, lp=2600), 0, -5, (-.4, .1)).add(S('bookOpen', rate=.9), .27, -2)
            .add(S(pick('impactSoft_medium', i), rate=1.1), .27, -4))

@cue('q.open', 'quiz', 1, -16)
def _(i):  # four coloured cloths are thrown open one after another, their weight lands together; loudest at 0.47 s
    m = Mix(1.2).add(S('60013', rate=.5, lp=1500), .06, -7, (-.5, .5))
    for k, (t, p) in enumerate(((.10, -.7), (.19, .7), (.28, -.35), (.37, .35))):
        m.add(S(['cloth1', 'cloth3', 'cloth2', 'cloth1'][k], rate=.82 + k * .06, lp=4200), t, -6 + k * 1.3, p)
    m.add(S('dropLeather', rate=.8), .47, 0).add(S('impactSoft_heavy_001', rate=1.15), .47, -3).add(S('bookPlace2', rate=.8, lp=3500), .47, -3)
    m.add(S('impactPlank_medium_001', rate=.85, lp=1500), .475, -6)
    return m.add(S('clothBelt', .05, .5, .7, lp=2600), .55, -15, (.3, -.3))

@cue('q.open', 'quiz', 1, -16, alt='b')
def _(i):  # the lid comes off a big game box: thumb under the lid, air, cards fanned out, lid put down
    return (Mix(1.3).add(S('334214', 1.55, 1.85, .85, lp=2600), 0, -7, -.2).add(S('215473', .95, 1.25, 1.1, lp=2500), .16, -3)
            .add(S('60002', rate=.55, lp=1300), .14, -8, (-.3, .5)).add(S('card-fan-1', 0, .5, .9, lp=4200), .24, -4, (-.6, .6))
            .add(S('bookPlace1', rate=.75, lp=3000), .52, -1, .25).add(S('impactSoft_heavy_003', rate=1.2), .52, -5))

@cue('q.last', 'quiz', 1, -19, wet=.35, keep=5.05)
def _(i):  # five seconds of fingers drumming on the table, one roll per second, each fuller and closer; the last runs into the end
    r = rng('last'); m = Mix(5.2)
    for sec in range(5):
        hits, gap, g = 4 + (sec >= 3) * 4, .098 - sec * .009, -11 + sec * 2.6
        for k in range(hits):
            t = sec + k * gap + r.uniform(-.004, .004); v = g + (0 if k % 4 == 0 else -5 + (k % 4) * .9) + r.uniform(-.8, .8); p = -.25 + (k % 4) * .16
            m.add(S(pick('impactGeneric_light', k + sec), rate=.86 + (k % 4) * .05 + sec * .012, lp=2800, dip=560), t, v, p)
            m.add(S(pick('impactSoft_medium', k), rate=1.15), t, v - 4 if k % 4 == 0 else v - 9, p)
            m.add(S('card-place-1', 0, .03, .8, lp=3600), t, v - 8, p)
        m.add(S('footstep_carpet_00%d' % sec, rate=.8), sec, g - 1)
    for k in range(5): m.add(S(pick('impactGeneric_light', k), rate=1.06, lp=2800, dip=560), 4.66 + k * .062, -1.5 + k * .4, -.25 + k * .1)
    return m

@cue('q.last', 'quiz', 1, -19, alt='b', wet=.35, keep=5.05)
def _(i):  # a wide rubber band is pulled one notch tighter every second, held by a cloth-wrapped peg
    m = Mix(5.2); cuts = ((.70, 1.15), (.95, 1.40), (.70, 1.30), (1.75, 2.25), (.95, 1.45))
    for sec, (a, b) in enumerate(cuts):
        g = -9 + sec * 2.2
        m.add(S('128331', a, b, .62 + sec * .09, lp=2200, fin=.05, fout=.12), sec + .06, g, (-.3 + sec * .05, .2))
        m.add(S('127555', 3.5 + sec * .3, 3.78 + sec * .3, .7 + sec * .05, lp=2400), sec + .1, g - 5)
        m.add(S('dropLeather', 0, .2, .95 + sec * .06), sec, g + 2).add(S(pick('impactWood_medium', sec), rate=.95, lp=1400), sec, g - 3)
        if sec >= 3: m.add(S('dropLeather', 0, .16, 1.15), sec + .5, g - 2)
    return m

@cue('q.timeup', 'quiz', 1, -15)
def _(i):  # a thick book is shut: a breath of air between the pages, the clap of the covers, the table under it
    return (Mix(.9).add(S('bookFlip3', 0, .16, .9, lp=3000), 0, -12).add(S('bookClose', rate=.78, lp=5000), .07, 0)
            .add(S('impactPlank_medium_003', rate=.8, lp=1800), .072, -3).add(S('impactSoft_heavy_001', rate=1.1), .072, -4)
            .add(S('cloth3', rate=.7, lp=1200), .11, -14).add(S('bookPlace3', rate=.95, lp=2400), .29, -15, .2))

@cue('q.timeup', 'quiz', 1, -15, alt='b')
def _(i):  # a wooden shutter drops into its frame and the peg falls in behind it
    return (Mix(.8).add(S('104006', .78, 1.0, 1.1, lp=2000), 0, -11).add(S('doorClose_4', 0, .4, .9, lp=3200), .15, 0)
            .add(S('impactWood_heavy_003', rate=.9, lp=1600), .152, -2).add(S('impactWood_medium_002', rate=1.15, lp=2200, dip=900), .33, -10, .15)
            .add(S('impactWood_medium_000', rate=1.2, lp=2000, dip=900), .40, -16, .15))

@cue('q.reveal', 'quiz', 1, -13)
def _(i):  # the answer is slapped down on the table; table and room answer, loose paper settles
    m = (Mix(1.1).add(S('bookPlace1', rate=.82, lp=5200), 0, 0).add(S('impactPunch_medium_002', rate=1.0), 0, -2).add(S('impactPlank_medium_001', rate=.9, lp=2200), .002, -2)
         .add(S('impactSoft_heavy_004', rate=1.2), 0, -4).add(S('card-place-3', 0, .12, .85, lp=5000), .001, -7).add(S('60013', rate=.8, lp=1800), .03, -13, (-.6, .6)))
    for k, (t, p) in enumerate(((.17, -.6), (.25, .5), (.31, -.2), (.42, .7), (.55, -.5))): m.add(S(f'card-place-{1 + k % 4}', 0, .09, 1 + k * .05, lp=4000), t, -15 - k * 1.5, p)
    return m

@cue('q.reveal', 'quiz', 1, -13, alt='b')
def _(i):  # a wooden drawer pops: latch, drawer front, contents jump once
    return (Mix(1).add(S('50697', .055, .14, .9, lp=4000), 0, -5).add(S('impactWood_heavy_004', rate=1.05, lp=2600), .045, 0).add(S('215473', .97, 1.4, .95, lp=2600), .045, -2)
            .add(S('impactPunch_heavy_002', rate=1.1), .045, -6).add(S('bookPlace1', rate=1.1), .045, 0).add(S('card-place-2', 0, .08), .045, -5).add(S('die-throw-3', .0, .45, .9, lp=3000), .16, -10, (-.3, .3)).add(S('cloth3', rate=.9, lp=1800), .1, -13))

@cue('q.bars', 'quiz', 1, -21)
def _(i):  # wrong colours drain (beans running out of a cup), then the bars are pushed up like a riffled deck and squared off
    m = Mix(1.35).add(env(S('398886', 5.3, 5.95, .8, lp=3200), ((0, .2), (.15, 1), (.6, .15), (.8, 0))), 0, -5, (.5, -.5))
    t = .42
    for k in range(13):
        m.add(S(f'card-place-{1 + k % 4}', 0, .05, .85 + k * .03, lp=3600), t, -11 + k * .45, -.4 + k * .06); t += .062 * .945 ** k
    return m.add(S('bookOpen', rate=1.0), t + .04, -1, .1).add(S('impactGeneric_light_001', rate=.9, lp=2400, dip=560), t + .04, -4, .1)

@cue('explain.page', 'quiz', 3, -23)
def _(i):  # one heavy, soft page
    a = [('bookFlip1', 0, .6), ('bookFlip2', 0, .38), ('bookFlip3', 0, .22)][i]
    return Mix(.8).add(S(*a, rate=.78, lp=3800), 0, 0, (.5, -.4)).add(S('cloth3', rate=.95, lp=900), .02, -6).add(S('bookOpen', rate=.8), a[2] * 1.05, -8, -.3)

# == leaderboard and moments ==
@cue('board.shuffle', 'quiz', 1, -18)
def _(i):  # name cards slide past each other across the table, then the deck is squared with two taps
    m = Mix(1.35)
    for k in range(7): m.add(S(f'card-slide-{1 + k}', 0, .3, .88 + (k % 3) * .07, lp=3400), .01 + k * .085, -5 + (k % 2) * -2, (-.7, .5) if k % 2 else (.7, -.5))
    for t, g in ((.78, 0), (.93, -4)): m.add(S('bookPlace2', rate=.98, lp=3600), t, g).add(S('impactGeneric_light_003', rate=.8, lp=2200, dip=560), t, g - 3).add(S('impactSoft_medium_001', rate=1.1), t, g - 5)
    return m

@cue('board.shuffle', 'quiz', 1, -18, alt='b')
def _(i):  # wooden tiles are pushed along a rail and knock together as they find their places
    m = Mix(1.35).add(env(S('104006', .3, 1.3, .9, lp=2400), ((0, .4), (.3, 1), (.7, .6), (1.1, 0))), 0, -6, (-.5, .5))
    for k, t in enumerate((.14, .29, .41, .52, .61, .69, .83)): m.add(S(pick('impactWood_medium', k), rate=1.05 + (k % 3) * .06, lp=2400, dip=900), t, -8 + k * 1.1, -.6 + k * .18).add(S(pick('impactGeneric_light', k), rate=.9, lp=2600, dip=560), t, -11 + k, -.6 + k * .18)
    return m

@cue('board.lead', 'quiz', 1, -15)
def _(i):  # someone takes the top place: a block swings up past the others and is set down on top of the stack
    return (Mix(1).add(S('60013', rate=.62, lp=2200), 0, -4, (-.6, .3)).add(S('cloth1', 0, .3, 1.0, lp=2600), .05, -9, (-.5, .3))
            .add(S('impactWood_heavy_001', rate=1.1, lp=2600), .33, 0, .2).add(S('bookPlace3', rate=.9, lp=4200), .33, -2, .2).add(S('impactSoft_heavy_002', rate=1.25), .33, -5, .2)
            .add(S('impactWood_medium_003', rate=1.1, lp=2200, dip=900), .45, -11, .2).add(S('impactWood_medium_001', rate=1.15, lp=2200, dip=900), .515, -17, .2))

@cue('board.streak', 'quiz', 1, -18)
def _(i):  # three blocks stacked quickly, each heavier
    m = Mix(.75)
    for k, t in enumerate((0, .13, .25)): m.add(S(pick('impactWood_medium', k + 2), rate=1.15 - k * .08, lp=2600, dip=900), t, -5 + k * 2.5, -.15 + k * .15).add(S(f'bookPlace{k + 1}', rate=1.1 - k * .08, lp=3600), t, -8 + k * 2.5, -.15 + k * .15)
    return m.add(S('impactSoft_heavy_000', rate=1.4), .25, -5)

# == people (real recordings only; barely touched) ==
@cue('crowd.ooh', 'crowd', 2, -20, wet=.3, contact=0)
def _(i):  # children: "woah"; a class of sixteen reacting
    if i == 0: return Mix(1.6).add(S('397317', .50, 1.85, .97, lp=6500, fin=.03, fout=.35), 0, 0)
    return Mix(1.6).add(S('106237', 3.74, 5.0, 1, hp=140, lp=6500, fin=.04, fout=.4), 0, 0)
@cue('crowd.aww', 'crowd', 1, -22, wet=.3, contact=0)
def _(i): return Mix(1.6).add(S('124996', .1, 1.55, 1, lp=5500, fin=.04, fout=.5), 0, 0)
@cue('crowd.laugh', 'crowd', 1, -21, wet=.3, contact=0)
def _(i): return Mix(1.7).add(S('416703', 1.80, 3.35, 1, hp=140, lp=6500, fin=.05, fout=.5), 0, 0)
@cue('crowd.cheer', 'crowd', 1, -17, wet=.3, contact=0)
def _(i):  # "hooray" with a room of clapping hands under it
    return Mix(3.4).add(S('403057', .28, 3.5, 1, lp=7000, fin=.06, fout=.9), 0, 0).add(S('242223', 4.0, 7.2, 1, lp=7000, fin=.4, fout=1.2), .15, -5)
@cue('crowd.clap', 'crowd', 1, -20, wet=.3, contact=0)
def _(i): return Mix(3.3).add(S('242223', .35, 3.55, 1, lp=7500, fin=.05, fout=1.1), 0, 0)

# == end ==
@cue('end.step', 'end', 5, -23)
def _(i):  # small shoes on wooden steps
    a = (.72, 2.85, 3.74, 4.04, 7.68)[i]
    return Mix(.35).add(S('369639', a, a + .2, 1.05, lp=2600), 0, 0).add(S(pick('footstep_wood', i), rate=1.5, lp=1600), .008, -4).add(S('card-place-1', 0, .04, .8, lp=3200), .01, -13)

def plinth(n):  # the block grinds up, stops, and the winner's feet land on it; 3rd light, 1st heavy
    k = 3 - n; r = 1.12 - k * .13; L = .24 + k * .05
    m = Mix(1.2).add(env(S('104006', .5, .5 + L + .1, .95 - k * .08, lp=2000), ((0, .5), (L * .7, 1), (L, 0))), 0, -8)
    m.add(S('impactWood_heavy_000', rate=r, lp=2200), L, -4 + k).add(S('bookPlace2', rate=r, lp=3600), L, -4)
    t = .50 + k * .03
    m.add(S('impactPlank_medium_003', rate=r, lp=2200), t, -1 + k * .5).add(S(pick('footstep_carpet', k), rate=r), t, -3).add(S('cloth2', 0, .25, .95, lp=2400), t - .06, -12)
    if k: m.add(S('impactSoft_heavy_003', rate=1.3 - k * .1), t, -8 + k * 2)
    return m
cue('end.place3', 'end', 1, -18)(lambda i: plinth(3))
cue('end.place2', 'end', 1, -16.5)(lambda i: plinth(2))
cue('end.place1', 'end', 1, -15)(lambda i: plinth(1))

@cue('end.winner', 'end', 1, -12)
def _(i):  # a huge cloth banner falls open, its bar lands on the stage, paper confetti comes down. Loudest at 0.55 s
    r = rng('win'); m = Mix(2.1).add(S('60013', rate=.36, lp=1300), .05, -5, (-.5, .4)).add(S('clothBelt', 0, .6, .62, lp=2400), .02, -9, (.4, -.3))
    for k in range(4): m.add(S(['cloth1', 'cloth3', 'cloth1', 'cloth2'][k], rate=.62 + k * .05, lp=3000), .1 + k * .1, -7 + k * 1.5, (-.5, .5, -.2, .2)[k])
    m.add(S('impactPlank_medium_001', rate=.72, lp=2400), .55, 0).add(S('impactSoft_heavy_001', rate=1.0), .55, -1).add(S('bookPlace1', rate=.66, lp=4200), .55, -1).add(S('impactPunch_heavy_000', rate=.95), .552, -4)
    m.add(S('impactWood_heavy_002', rate=.85, lp=1600), .70, -9)
    for k in range(22): m.add(S(f'card-place-{1 + k % 4}', 0, .05, r.uniform(1, 1.35), lp=4600), .72 + 1.1 * (k / 22) ** .8 + r.uniform(0, .03), -17 - 9 * k / 22, r.uniform(-.8, .8))
    return m

@cue('end.winner', 'end', 1, -12, alt='b')
def _(i):  # the whole class drums on the desks, faster, and lands together
    r = rng('winb'); m = Mix(2.0); t = 0
    while t < .95:
        g = -15 + 11 * t / .95
        for p in (-.6, 0, .6): m.add(S(pick('impactPlank_medium', int(r.integers(5))), rate=r.uniform(.95, 1.15), lp=1700), max(0, t + r.uniform(0, .025)), g + r.uniform(-2, 0), p).add(S(f'bookPlace{int(r.integers(1, 4))}', rate=r.uniform(.95, 1.15), lp=2800), max(0, t + r.uniform(0, .025)), g - 4, p)
        t += .115 - .055 * t / .95
    for p, d in ((-.6, 0), (0, .004), (.6, .009)): m.add(S('impactPlank_medium_003', rate=.8 + d * 8, lp=2400), 1.05 + d, 1, p).add(S('bookPlace1', rate=.75, lp=4200), 1.05 + d, 0, p)
    return m.add(S('impactSoft_heavy_001', rate=1.05), 1.05, 1).add(S('impactWood_heavy_003', rate=.9, lp=1500), 1.2, -12)

# == tug of war ==
@cue('tug.creak', 'modes', 3, -23)
def _(i):  # thick rope taking load: short uneven grabs
    a, b = ((3.52, 4.0), (4.52, 5.0), (5.62, 6.1))[i]
    return Mix(.9).add(S('127555', a, b, .62, lp=2200, fin=.03, fout=.15), 0, 0).add(S('128331', (.7, 1.0, 1.75)[i], (1.1, 1.4, 2.1)[i], .5, lp=1400, fin=.04, fout=.15), .03, -5)

@cue('tug.strain', 'modes', 1, -18)
def _(i):  # both teams lean back: rope groans in grabs that come closer, shoes dig in
    m = Mix(1.5).add(env(S('128331', .68, 1.42, .5, lp=1700, fin=.05, fout=.2), ((0, .3), (1.0, 1), (1.4, .4))), 0, -3)
    for k, (t, a) in enumerate(((.0, 1.31), (.27, 2.75), (.50, 3.54), (.69, 3.84), (.85, 4.54), (.99, 4.79), (1.11, 5.62))): m.add(S('127555', a, a + .2, .72 + k * .03, lp=2600), t, -8 + k * 1.3, -.3 + (k % 3) * .3)
    return m.add(S('394859', 5.1, 5.5, .8, lp=1800, fin=.05, fout=.15), .15, -10, -.6).add(S('394859', 5.62, 6.0, .75, lp=1800, fin=.05, fout=.15), .62, -8, .6)

@cue('tug.strain', 'modes', 1, -18, alt='b')
def _(i):  # the winch: old wood loaded until it complains, slowed down until it is big
    return (Mix(1.5).add(S('159645', 4.62, 5.12, .36, lp=1500, dip=800, fin=.06, fout=.25), 0, 0).add(S('127555', 4.5, 5.2, .55, lp=1500, fin=.05, fout=.2), .05, -4)
            .add(S('impactWood_heavy_000', rate=.8, lp=900), .02, -9).add(S('impactWood_heavy_002', rate=.75, lp=900), .72, -7))

@cue('tug.tumble', 'modes', 1, -16)
def _(i):  # the losing side falls over each other: soft bodies, cloth, one last late one
    m = Mix(1.4)
    for k, t in enumerate((0, .11, .20, .33, .41, .72)): m.add(S(pick('impactSoft_heavy', k), rate=1.35 + (k % 3) * .12), t, -3 - (k % 2) * 3 - (k == 5) * 3, (-.6, .2, -.3, .5, 0, .7)[k]).add(S('dropLeather', rate=.85 + k * .06), t, -2 - (k % 2) * 3 - (k == 5) * 3, (-.6, .2, -.3, .5, 0, .7)[k])
    for k, t in enumerate((.03, .22, .44)): m.add(S(f'cloth{1 + k}', rate=.9, lp=3000), t, -9, (-.5, .3, .5)[k])
    return m

# == race ==
@cue('race.step', 'modes', 5, -25, wet=.3)
def _(i):  # one light running step
    a = (1.32, 2.24, 3.41, 6.48, 9.52)[i]
    return Mix(.25).add(S('369639', a, a + .16, 1.2, lp=2800), 0, 0).add(S(pick('footstep_concrete', i), rate=1.25, lp=2600), .006, -4)

@cue('race.run', 'modes', 1, -20)
def _(i):  # the pack goes by: many small feet, left to right
    r = rng('run'); m = Mix(1.45)
    for runner in range(6):
        t = r.uniform(0, .12); per = r.uniform(.15, .185); p = r.uniform(-.5, .1)
        while t < 1.3:
            a = r.choice((1.32, 2.24, 3.41, 6.48, 9.52, 4.04)); e = np.sin(np.pi * min(1, (t + .12) / 1.5)); x = min(1, p + t * .7)
            m.add(S('369639', a, a + .13, round(1.05 + runner * .06, 2), lp=2600), t, -10 + 8 * e, x).add(S(pick('footstep_grass', runner), rate=1.2, lp=2400), t, -14 + 8 * e, x); t += per + r.uniform(-.012, .012)
    return m

@cue('race.finish', 'modes', 1, -15)
def _(i):  # chest through the paper ribbon: rush, snap of paper, two braking steps
    return (Mix(1).add(S('60013', rate=.6, lp=2200), 0, -4, (-.7, .2)).add(S('cards-pack-open-2', .0, .25, .85, lp=4200), .24, -3).add(S('bookPlace3', rate=.9, lp=4200), .25, 0)
            .add(S('impactSoft_heavy_004', rate=1.3), .25, -4).add(S('cloth1', 0, .4, .9, lp=2800), .28, -9, (0, .6)).add(S('369639', 3.74, 3.92, .95, lp=2400), .47, -9, .4).add(S('369639', 7.68, 7.86, .9, lp=2400), .66, -13, .6))

# == cup ==
@cue('cup.flip', 'modes', 3, -21)
def _(i):  # a stiff bracket card turned over with one finger
    return Mix(.5).add(S(f'card-shove-{1 + i}', 0, .16, .9, lp=3600), 0, -5, (-.3, .1)).add(S('bookOpen', rate=1.05 + i * .05), .15, 0).add(S('card-place-%d' % (1 + i), 0, .08, .85, lp=4000), .15, -5).add(S(pick('impactSoft_medium', i), rate=1.2), .15, -5)

@cue('cup.win', 'modes', 1, -16)
def _(i):  # the match card is slapped onto the next round, the pile under it gives a little
    return (Mix(.8).add(S('card-slide-4', 0, .3, .85, lp=3000), 0, -9, (-.5, 0)).add(S('bookPlace1', rate=.92, lp=4400), .2, 0).add(S('impactWood_heavy_004', rate=1.15, lp=2200), .2, -2)
            .add(S('impactSoft_heavy_000', rate=1.3), .2, -5).add(S('impactWood_medium_004', rate=1.2, lp=2200, dip=900), .36, -9, .1).add(S('card-fan-1', .1, .45, 1, lp=3400), .3, -15, (-.4, .4)))

# == hide and seek ==
@cue('pick.count', 'picker', 3, -20)
def _(i):  # the seeker, face to the tree, pats the trunk once per number
    return Mix(.4).add(S('dropLeather', 0, .16, 1.05 + i * .05), 0, 0).add(S(pick('impactPlank_medium', i), rate=1.05, lp=1300), .002, -3).add(S('cloth2', 0, .12, 1.1, lp=2000), .02, -13)

@cue('pick.scatter', 'picker', 1, -19)
def _(i):  # everybody runs off in all directions and is gone
    r = rng('scatter'); m = Mix(1.45)
    for runner in range(7):
        t = r.uniform(0, .16); per = r.uniform(.12, .16); p = -.9 + runner * .3; k = 0
        while t < 1.35:
            m.add(S(pick(('footstep_grass', 'footstep_carpet', 'footstep_concrete')[runner % 3], k), rate=round(1.15 + runner * .05, 2), lp=3000), t, -2 - 15 * t, p * min(1, .25 + t)).add(S('card-place-1', 0, .03, .9, lp=3000), t, -13 - 15 * t, p * min(1, .25 + t)); t += per; k += 1
    return m.add(S('cloth1', 0, .4, 1, lp=2600), .02, -9, -.4).add(S('cloth3', 0, .4, 1.1, lp=2600), .09, -9, .4)

@cue('pick.step.stone', 'picker', 4, -23, wet=.35)
def _(i):  # the seeker is big and soft: heel, then sole
    return Mix(.35).add(S(pick('footstep_concrete', i), rate=.92), 0, 0).add(S('dropLeather', 0, .1, 1.25), 0, -6).add(S(pick('footstep_concrete', i + 2), rate=1.15, lp=3400), .06, -6).add(S('card-place-1', 0, .035, .7, lp=3400), .062, -14)
@cue('pick.step.grass', 'picker', 4, -23, wet=.2)
def _(i):
    a = (.62, 1.92, 4.71, 7.04)[i]
    return Mix(.35).add(S(pick('footstep_grass', i), rate=.85), 0, 0).add(S('dropLeather', 0, .1, 1.1, lp=700), 0, -8).add(S('411070', a, a + .14, .8, lp=3200, fout=.08), .015, -8)
@cue('pick.step.wood', 'picker', 4, -23, wet=.5)
def _(i):
    a = (.72, 2.85, 4.04, 7.68)[i]
    return Mix(.4).add(S(pick('footstep_wood', i), rate=1.05, lp=1500), 0, -1).add(S('369639', a, a + .2, .85, lp=2200), .004, 0).add(S('card-place-1', 0, .035, .7, lp=3000), .06, -15)

@cue('pick.stop', 'picker', 1, -20)
def _(i):  # brakes on gravel, one foot, then nothing: he is listening
    return Mix(.8).add(S('394859', 4.98, 5.36, .85, lp=2600, fin=.02, fout=.12), 0, 0, (-.3, 0)).add(S(pick('footstep_concrete', 1), rate=.9), .02, -3).add(S(pick('footstep_concrete', 3), rate=.95), .38, -4).add(S('cloth4', 0, .2, .9, lp=2000), .42, -13)

@cue('pick.bush', 'picker', 2, -19)
def _(i):  # two arms into a bush: shove, shake, let go
    a = (3.62, 6.28)[i]
    return (Mix(1).add(S('106130', .1, .62, .82, lp=4200), 0, -1, (-.4, .1)).add(S('411070', a, a + .45, .75, lp=3800, fin=.02, fout=.15), .3, -2, (.3, -.2))
            .add(S('cloth1', 0, .4, .8, lp=1400), .05, -7).add(S('411070', a + .8, a + 1.0, .85, lp=3600, fout=.1), .72, -9, .2))

@cue('pick.car', 'picker', 1, -17)
def _(i):  # toy car door: handle, open, shut with a soft rubber edge
    return (Mix(1.1).add(S('50697', .05, .3, 1.05, lp=3200), 0, -4).add(S('387983', .84, 1.1, 1.1, lp=2800), .13, -6).add(S('387983', 2.76, 3.0, 1.12, lp=3000), .55, 0)
            .add(S('50698', .22, .6, 1.4), .55, -5).add(S('dropLeather', rate=1), .55, -5))

@cue('pick.cupboard', 'picker', 1, -18)
def _(i):  # cupboard door tugged open, hangers sway, shut again
    return (Mix(1.15).add(S('386445', .25, .62, 1, hp=90, lp=3400), 0, -4, -.2).add(S('cloth2', 0, .35, .9, lp=2400), .22, -9).add(S('impactWood_light_003', rate=.8, lp=1600, dip=520), .36, -13, .3)
            .add(S('386445', 3.10, 3.45, 1, hp=90, lp=3400), .68, 0, -.1).add(S('impactPlank_medium_002', rate=1.05, lp=1800), .775, -3, -.1))

@cue('pick.fake', 'picker', 1, -20)
def _(i):  # he pounces and only the cloth falls: rush, small flop, a card tips over
    return (Mix(1).add(S('60002', rate=.6, lp=1800), 0, -4, (-.4, .2)).add(S('cloth3', 0, .45, .8, lp=2600), .2, -1).add(S('dropLeather', rate=1.15), .3, -4)
            .add(S('card-place-2', 0, .1, .9, lp=3200), .56, -9, .3).add(S('impactGeneric_light_004', rate=1, lp=2200, dip=560), .56, -9, .3))

@cue('pick.catch', 'picker', 1, -13)
def _(i):  # the sack comes down over someone: swing, heavy cloth thump, wriggle, cord pulled
    return (Mix(1.35).add(S('60013', rate=.5, lp=1700), 0, -5, (-.6, .1)).add(S('cloth1', 0, .35, .75, lp=2600), .12, -7, (-.4, .1))
            .add(S('dropLeather', rate=.72), .34, 0).add(S('impactPunch_heavy_000', rate=1.05), .34, -2).add(S('impactSoft_heavy_001', rate=1.15), .34, -2).add(S('bookPlace2', rate=.75, lp=3400), .34, -4)
            .add(S('cloth3', rate=1.1, lp=2800), .55, -8, .15).add(S('cloth2', rate=1.15, lp=2800), .74, -10, -.15).add(S('beltHandle2', 0, .3, .7, lp=2800), .95, -11, .1).add(S('dropLeather', 0, .14, 1.4), 1.1, -10))

@cue('pick.catch', 'picker', 1, -13, alt='b')
def _(i):  # a cardboard box is clapped over someone: two steps, box down, knock from the inside
    return (Mix(1.4).add(S('footstep_wood_001', rate=1.1, lp=1800), 0, -8, -.4).add(S('footstep_wood_003', rate=1.15, lp=1800), .13, -6, -.2).add(S('215473', .96, 1.4, .88, lp=3000), .34, 0)
            .add(S('impactPlank_medium_003', rate=.85, lp=1800), .34, -3).add(S('bookPlace1', rate=1), .34, 0).add(S('card-place-3', 0, .1, .9), .34, -4).add(S('215473', 6.58, 6.85, 1.1, lp=1500), .80, -9, .1).add(S('215473', 7.81, 8.05, 1.15, lp=1500), .95, -10, .1))

@cue('pick.sack', 'picker', 2, -21)
def _(i):  # the full sack is dragged one pull
    a = (2.60, 7.66)[i]
    return Mix(.9).add(S('60381', a, a + .5, .75, lp=1900, fin=.05, fout=.2), 0, 0, (-.2, .2)).add(S('cloth3', 0, .4, .7, lp=1500), .06, -4).add(S('impactSoft_medium_00%d' % i, rate=.9), .5, -6)

# == class tools ==
@cue('poll.vote', 'tools', 4, -23)
def _(i):  # a paper slip through the slot of a wooden box
    return Mix(.35).add(S(f'card-slide-{1 + i}', .02, .1, 1.1, lp=3000), 0, -9).add(S(pick('impactGeneric_light', i), rate=.88 + i * .04, lp=2600, dip=560), .07, 0).add(S('dropLeather', 0, .1, 1.5), .07, -5)
@cue('wall.pin', 'tools', 4, -22)
def _(i):  # a note pressed onto a cork board with the thumb
    return Mix(.4).add(S(f'card-place-{1 + i}', 0, .1, .85, lp=3400), 0, -5).add(S(f'bookPlace{1 + i % 3}', rate=1.15 + i * .03, lp=2600), .075, 0).add(S(pick('impactSoft_medium', i), rate=1.3), .075, -4)
@cue('split.deal', 'tools', 4, -22)
def _(i):  # a card dealt and landing
    return Mix(.4).add(S(f'card-slide-{(4, 1, 5, 8)[i]}', 0, .14, 1.05, lp=3600), 0, -4, (-.4, .1)).add(S('bookOpen', rate=1.1 + i * .04), .11, -2).add(S(f'card-place-{1 + i}', 0, .06, .95, lp=3800), .11, -5)

# == phone ==
@cue('ph.tap', 'phone', 3, -20, wet=0)
def _(i):  # rubber key on a solid base: dry contact, low body, over in 80 ms
    q = 1 + (i - 1) * .05
    return Mix(.13).add(S('bookOpen', 0, .05, 1.3 * q, lp=4200), 0, -3).add(S(pick('impactGeneric_light', i), 0, .1, .95 * q, lp=2400, dip=560), .001, 0).add(S(pick('footstep_carpet', i), 0, .1, 1.2 * q), .001, -3)
@cue('ph.tap', 'phone', 3, -20, alt='b', wet=0)
def _(i):  # a thick card pressed down
    return Mix(.14).add(S(f'card-place-{(1, 3, 4)[i]}', 0, .07, .8, lp=3600), 0, 0).add(S('dropLeather', 0, .1, 1.5 + i * .06), .002, -4)
@cue('ph.lock', 'phone', 1, -19, wet=.2)
def _(i):  # the answer is in: slide, wooden bolt home
    return Mix(.3).add(S('card-slide-1', .05, .14, 1.1, lp=2400), 0, -8).add(S('impactWood_medium_002', 0, .16, 1.2, lp=2200, dip=900), .085, 0).add(S('bookPlace2', 0, .1, 1.2, lp=3400), .085, -3)
@cue('ph.wear', 'phone', 3, -23, wet=0)
def _(i): return Mix(.35).add(S(('cloth2', 'cloth1', 'cloth3')[i], (0, .05, .02)[i], (.26, .3, .28)[i], 1.1, lp=3600, fout=.1), 0, 0).add(S('dropLeather', 0, .08, 1.6), .17, -9)
@cue('ph.good', 'phone', 1, -18, wet=.25)
def _(i):  # two blocks set down, the second fuller
    m = Mix(.45)
    for t, q, g in ((0, 1.0, -4), (.13, 1.2, 0)): m.add(S('impactWood_medium_003', 0, .2, q, lp=2600, dip=900), t, g).add(S('bookPlace3', 0, .12, 1.0 * q, lp=3600), t, g - 4).add(S('footstep_carpet_001', rate=q), t, g - 4)
    return m
@cue('ph.ok', 'phone', 1, -22, wet=.15)
def _(i): return Mix(.3).add(S('dropLeather', 0, .2, 1.05), 0, 0).add(S('cloth2', 0, .2, 1, lp=2200), .01, -8)

# == everywhere ==
@cue('ui.press', 'quiz', 3, -23, wet=.15)
def _(i):
    q = .92 + i * .05
    return Mix(.16).add(S('bookOpen', 0, .06, 1.15 * q, lp=3800), 0, -3).add(S(pick('impactGeneric_light', i + 2), 0, .1, .85 * q, lp=2200, dip=560), .001, 0).add(S('dropLeather', 0, .09, 1.3 * q), .001, -4)

# ---------- render ----------
def encode(y, path, kbps):
    pcm = y.astype('<f4').tobytes(); src = ['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact']
    subprocess.run(src + ['-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', path + '.webm'], input=pcm, check=True)
    subprocess.run(src + ['-c:a', 'libmp3lame', '-b:a', f'{max(80, kbps + 24)}k', path + '.mp3'], input=pcm, check=True)

def main():
    os.makedirs(OUT + '/alt', exist_ok=True); jobs = []; out = {}
    for c in CUES.values():
        if not c['alt']: out[c['id']] = {'group': c['group'], 'takes': c['takes']} | ({'big': True} if c['lv'] >= -15 else {})
        if ONLY and c['id'] not in ONLY: continue
        for i in range(c['takes']):
            y = finish(c['f'](i), c['lv'], c['wet'], **c['kw'])
            name = c['id'] + (f'-{i + 1}' if c['takes'] > 1 else '')
            jobs.append((y, os.path.join(OUT, 'alt' if c['alt'] else '', name), 48 if c['group'] == 'phone' else 64))
    with ThreadPoolExecutor(8) as ex: list(ex.map(lambda j: encode(*j), jobs))
    for c in CUES.values():
        if c['alt']: out[c['id']]['alt'] = True
    for p in ('apps/web/src/sound/cues.json', 'apps/web/public/sfx/cues.json'):   # the app; the audition page
        open(os.path.join(ROOT, p), 'w').write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in out.items()) + '\n}\n')
    size = lambda ext, ph: sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT) if f.endswith(ext) and f.startswith('ph.') == ph) / 1024
    print(f'{len(jobs)} files. projector {size(".webm", False):.0f} KB opus / {size(".mp3", False):.0f} KB mp3 (max 900); phone {size(".webm", True):.0f} / {size(".mp3", True):.0f} KB (max 60)')
if __name__ == '__main__': main()
