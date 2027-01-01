#!/usr/bin/env python3
"""bash tools/sfx/fetch.sh RAW && python3 tools/sfx/build.py RAW [cue ...]
Builds every sound of the app from soft synthesis (warm key, moving air, padded thump) and real recordings
(CC0, listed in sources.txt and assets/CREDITS.md). Writes apps/web/public/sfx/<id>[-n].{webm,mp3} and
cues.json (what exists, how many takes) for the app and for the audition page /sfx.html. Needs ffmpeg, numpy, scipy.
Each cue below is a timeline: m.add(sound, at seconds, level dB, pan). Every layer is loudness-normalised,
so the dB numbers compare directly. The user approved these by ear: change only what they ask for."""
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

# ---------- soft synthesis ----------
T=lambda d:np.arange(int(d*SR))/SR
st=lambda y:np.stack([y,y],1) if y.ndim==1 else y
def norm(y): y=st(y); return y*db(-20-loud(y))
hz=lambda n:440*2**((n-69)/12)
def key(n,d=.9,soft=1.,tine=.25):
    """soft electric key: round body, a felt touch, a little tine; slightly detuned left/right"""
    t=T(d); out=[]
    for det in(-.0012,.0012):
        f=hz(n)*(1+det); e=np.exp(-t/(d*.26))*(1-np.exp(-t/.003))
        m=np.sin(2*np.pi*f*t)*1.1*soft*np.exp(-t/.09)
        y=np.sin(2*np.pi*f*t+m)*e+.22*np.sin(4*np.pi*f*t)*np.exp(-t/(d*.12))+tine*.25*np.sin(2*np.pi*f*7.02*t)*np.exp(-t/.03)
        out.append(y)
    y=np.stack(out,1); k=int(.03*SR); y[-k:]*=np.linspace(1,0,k)[:,None]; return norm(y)
def glass(n,d=.7):
    """small clear ding: few partials, high ones die at once"""
    t=T(d); y=sum(a*np.sin(2*np.pi*hz(n)*r*t+p)*np.exp(-t/(d*q)) for r,a,q,p in((1,1,.28,0),(2.003,.35,.16,1),(3.98,.14,.06,2),(5.9,.05,.03,0)))
    return norm(y*(1-np.exp(-t/.0012)))
def pop(f0=380,f1=900,d=.075,wet=.35):
    """bubble: the pitch of a closing air pocket rises while it dies"""
    t=T(d*2.2); f=f0*(f1/f0)**np.clip(t/d,0,1); y=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/(d*.42))*(1-np.exp(-t/.0015))
    n=rng('pop',int(f0)).standard_normal(len(t))*np.exp(-t/.004); return norm(y+wet*filt(st(n),'bandpass',(900,5000),1)[:,0]*.5)
def thump(f0=120,f1=52,d=.2,skin=.5):
    """a soft heavy 'bup': padded body with a short cloth touch"""
    t=T(d*2.2); f=f1+(f0-f1)*np.exp(-t/.028); y=np.sin(2*np.pi*np.cumsum(f)/SR); y=np.tanh(y*1.8)*np.exp(-t/(d*.45))*(1-np.exp(-t/.002))
    n=rng('th',f0).standard_normal((len(t),2))*np.exp(-t/.016)[:,None]; return norm(st(y)+skin*filt(n,'lowpass',2400,2)*1.3)
def air(d,pts,shape,w=.9,seed=1):
    """moving air: wide noise band whose centre follows pts (s, Hz); shape = level envelope"""
    n=int(d*SR); r=rng('air',seed); h=1024; win=np.hanning(h*2); x=r.standard_normal((n+4*h,2)); out=np.zeros_like(x); fr=np.fft.rfftfreq(2*h,1/SR)+1
    for i in range(0,n+h,h):
        c=np.interp(i/SR,[p[0] for p in pts],[p[1] for p in pts]); g=np.exp(-(np.log2(fr/c)/w)**2)/np.sqrt(c)
        out[i:i+2*h]+=np.fft.irfft(np.fft.rfft(x[i:i+2*h]*win[:,None],axis=0)*g[:,None],axis=0)
    return norm(env(out[:n],shape))
def spark(d,n,lo,hi,seed=3):
    """a handful of tiny glints, uneven, fading"""
    r=rng('sp',seed); m=Mix(d+.4)
    for k in range(n): m.add(glass(int(r.choice([84,86,88,91,93,96,98])),.3),d*(k/n)**1.2+r.uniform(0,.03),-3-9*k/n,r.uniform(-.8,.8))
    return m.y
def pad(notes,d,a=.08):
    t=T(d); y=np.zeros((len(t),2)); r=rng('pad',len(notes))
    for n in notes:
        for det in(-.004,0,.004):
            f=hz(n)*(1+det); p=r.uniform(0,6.28)
            w=sum(np.sin(2*np.pi*f*h*t+p*h)/h**1.7 for h in range(1,7)); q=det/.004*.6
            y[:,0]+=w*(1-q)/2; y[:,1]+=w*(1+q)/2
    return norm(y*np.minimum(1,t/a)[:,None]*np.exp(-np.maximum(0,t-a)/(d*.3))[:,None])
def _hall():
    r=np.random.default_rng(9); t=T(.9); y=r.standard_normal((len(t),2))*np.exp(-t/.16)[:,None]; y[:int(.012*SR)]=0
    y=filt(filt(y,'lowpass',5500,1),'highpass',300,1); return y/np.sqrt((y**2).sum(0))*.9
HALL=_hall()
def fin(m,target,wet=.18,peak=.84):
    y=np.pad(m.y,((0,int((.7 if wet>.05 else .02)*SR)),(0,0)))
    if wet: y=y+np.stack([fftconvolve(y[:,c],HALL[:,c])[:len(y)] for c in(0,1)],1)*wet
    y=filt(y,'highpass',40); live=np.where(np.abs(y).max(1)>np.abs(y).max()*.006)[0]; y=y[:live[-1]+1]
    n=min(len(y),int(.06*SR)); y[-n:]*=np.linspace(1,0,n)[:,None]**1.5
    for _ in range(4):
        y=y*db(target-loud(y)); a=np.abs(y); k=peak*.7; y=np.where(a>k,np.sign(y)*(k+(peak-k)*np.tanh((a-k)/(peak-k))),y)
    return y
def felt(m,n,t,g=0,d=.9,p=0,body=True):
    """the instrument of 'Hết giờ A': warm key, its octave fused underneath, a soft padded touch"""
    m.add(key(n,d,.9),t,g,p).add(key(n-12,d,.9),t,g-6,p)
    return m.add(thump(110,50,.14,.4),t,g-7,p) if body else m
def soft(d,lo,hi,peak,seed=1,w=1.): # one breath of air, no pitch
    return air(d,((0,lo),(peak,hi),(d,lo*1.3)),((0,0),(peak*.55,.45),(peak,1),(peak+(d-peak)*.4,.35),(d,0)),w,seed)
def warmpop(i):
    """lips-like pop: one very short closed puff, too short and too damped to carry a note"""
    t=T(.09); f=205+190*np.exp(-t/.007); y=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.011)*(1-np.exp(-t/.001))
    n=rng('wp',i).standard_normal((len(t),2))*np.exp(-t/.005)[:,None]
    return norm(st(y)+.5*filt(n,'bandpass',(350,1700),1))

# ---------- the cues ----------
CUES = {}
def cue(id, takes=1, lv=-19, wet=.18):
    def reg(f): CUES[id] = (takes, lv, wet, f); return f
    return reg
rng = lambda *k: np.random.default_rng([ord(c) for c in ''.join(map(str, k))])
pick = lambda name, i, n=5: f'{name}_{i % n:03d}'

# lobby
@cue('lobby.land',4,-27,.12)
def _(i): return Mix(.4).add(soft(.17,350,1100,.11,i),0,-6).add(warmpop(i),.115,0).add(S(f'card-place-{i+1}',0,.08,.8,lp=1800),.115,-9)
@cue('ui.press',3,-25,.04)
def _(i): return Mix(.16).add(pop(420+i*18,620+i*26,.035,.6),0,0).add(thump(170,95,.05),0,-6)
# question
@cue('q.number',1,-23)
def _(i): return felt(Mix(1).add(soft(.42,200,850,.27),0,-4,(-.5,.2)),55,.27,-1,.8)
@cue('q.open',1,-27,.12)
def _(i): return Mix(1).add(soft(.85,260,1300,.45,4,1.2),0,0,(-.3,.3)).add(S('cloth1',0,.4,.8,lp=2200,fin=.05,fout=.2),.25,-10)
def clock(step):
    m=Mix(5.1); t=0;k=0
    while t<4.99:
        src=((.02,.20) if k%2==0 else (1.01,1.19)); g=-5+4*t/5
        m.add(S('403001',*src,hp=250,fout=.06),t,g+(0 if k%2==0 else -1.5)); t=round(t+step,3);k+=1
    return m
@cue('q.last',1,-20,.06)
def _(i): return clock(.5)
@cue('q.timeup',1,-17)
def _(i):  # two low soft notes close the question
    return Mix(1).add(key(62,.45,.9),0,-2).add(key(55,.9,.9),.15,0).add(key(43,.9,.5),.15,-3).add(thump(110,50,.18,.4),.15,-2)
@cue('q.reveal',1,-15,.12)
def _(i):  # wood and paper: answer slapped on a solid table, the table answers low, two sheets settle
    m=(Mix(1.1).add(S('bookPlace1',rate=.8,lp=4600),0,0).add(S('impactPlank_medium_001',rate=.85,lp=2000),.002,-1).add(S('impactWood_heavy_004',rate=.95,lp=1800),.004,-5)
       .add(thump(105,48,.16,.2),0,-3).add(S('card-place-3',0,.12,.85,lp=4500),.001,-8))
    return m.add(S('card-slide-2',0,.28,.75,lp=3000,fin=.03,fout=.15),.16,-15,(-.4,.1)).add(S('card-place-2',0,.09,.9,lp=3200),.42,-17,.3)
@cue('q.bars',1,-28,.12)
def _(i):  # colour sinks away, bars slide up slowly and rest; one gesture down, one up
    return (Mix(1.7).add(air(.55,((0,1100),(.55,240)),((0,0),(.09,1),(.55,0)),1.1,6),0,-3,(.3,-.2))
        .add(air(.85,((0,260),(.6,950),(.85,600)),((0,0),(.35,.8),(.6,.6),(.85,0)),1.1,7),.5,-2,(-.2,.2))
        .add(S('card-slide-4',0,.4,.6,lp=1800,fin=.1,fout=.2),.62,-9).add(S('cloth2',0,.2,.8,lp=1500),1.24,-6).add(thump(100,60,.07,.2),1.25,-8))
@cue('explain.page',3,-23,.08)
def _(i): a=[('bookFlip1',0,.6),('bookFlip2',0,.38),('bookFlip3',0,.22)][i]; return Mix(.7).add(S(*a,rate=.92,lp=7000),0,0,(.5,-.4))
# board
@cue('board.shuffle',1,-20)
def _(i):  # the same passing names, closed by one single note on the approved instrument
    m=Mix(1.7)
    for k in range(6): m.add(air(.17,((0,700+k*90),(.1,2300+k*180),(.17,1200)),((0,0),(.08,1),(.17,0)),seed=k),k*.085,-3,(-.7,.6) if k%2 else (.7,-.6)).add(S(f'card-place-{1+k%4}',0,.05,.95,lp=3500),k*.085+.1,-9,.5-(k%2))
    return felt(m,67,.66,0,.95)
@cue('board.lead',1,-17)
def _(i):  # rush upward, land on a bright fourth
    return Mix(1.5).add(air(.42,((0,300),(.36,3600),(.42,2500)),((0,0),(.34,1),(.42,0))),0,-3,(-.6,.2)).add(key(74,.4,.9),.33,-2).add(key(79,1,.9,.5),.45,0).add(key(67,1,.7),.45,-5).add(thump(120,55,.14,.3),.45,-4).add(spark(.35,5,0,0),.52,-13)
@cue('moment.none',1,-21)
def _(i): m=Mix(1.7); felt(m,62,0,-1,.5,body=False); return felt(m,59,.27,0,1.15)
# end
@cue('end.step',4,-25,.08)
def _(i): a=(.72,2.85,3.74,7.68)[i]; return Mix(.3).add(S('369639',a,a+.18,1.2,hp=120,lp=5000),0,0).add(pop(240,330,.03,.6),.004,-9)
def place(k):  # cloth and air lift the block; G, B, D: the podium climbs one chord
    m=Mix(1.4).add(S(('cloth2','cloth1','cloth1')[k],0,.4,1.1-k*.08,hp=120,lp=5000),0,-4).add(soft(.32,350,(1300,1600,1900)[k],.26,k),0,-4)
    return felt(m,(67,71,74)[k],.28,0,.8+k*.12)
cue('end.place3',1,-21)(lambda i:place(0)); cue('end.place2',1,-20)(lambda i:place(1)); cue('end.place1',1,-18.5)(lambda i:place(2))
@cue('end.winner',1,-13.5,.24)
def _(i):  # breath in, then three broad beats in the podium's own chord; the third opens fully
    m=Mix(4).add(air(.58,((0,220),(.52,2600),(.58,1800)),((0,0),(.3,.35),(.54,1),(.58,0)),1.2),0,-6)
    for t,ns,g,d in((.56,(55,59,62),-3,.75),(.92,(59,62,67),-2,.75),(1.32,(55,62,67,71,74),0,2.3)):
        for j,n in enumerate(ns): felt(m,n,t+j*.008,g-(2 if j<len(ns)-1 else 0),d,(j%3-1)*.3,False)
        m.add(thump(115,46,.2 if t<1 else .38,.4),t,g+1)
    return m.add(pad((43,55,62,67,71),2.2,.06),1.32,-5)
@cue('end.award',1,-20)
def _(i): return Mix(1.2).add(air(.3,((0,500),(.25,2600)),((0,0),(.22,1),(.3,0))),0,-6).add(key(72,.7,.6),.2,-1).add(key(79,.9,.6),.26,-1).add(spark(.4,5,0,0),.3,-12)
# modes
def fiber(a,b,rate,**k): return S('127555',a,b,rate,hp=180,dip=600,**k)
@cue('tug.creak',3,-24,.05)
def _(i): a,b=((3.52,3.9),(4.52,4.9),(5.62,6.0))[i]; return Mix(.7).add(fiber(a,b,.85,lp=5000,fin=.02,fout=.12),0,0).add(S('60381',2.6,2.95,.9,hp=250,lp=4000,fin=.03,fout=.12),.03,-8)
@cue('tug.strain',1,-22,.06)
def _(i):
    m=Mix(1.7)
    for k,(t,a) in enumerate(((0,1.31),(.25,2.75),(.46,3.54),(.64,3.84),(.79,4.54),(.92,4.79),(1.03,5.62),(1.13,5.87))): m.add(S('127555',a,a+.18,.76+k*.015,hp=130,lp=3400,dip=600),t,-7+k,-.3+(k%3)*.3)
    return m.add(env(S('60381',7.5,8.6,.72,hp=120,lp=2400),((0,.2),(1,1),(1.5,0))),0,-6).add(S('394859',5.1,5.4,.85,hp=130,lp=3400,fin=.04,fout=.1),.2,-10,-.6).add(S('394859',5.62,5.95,.85,hp=130,lp=3400,fin=.04,fout=.1),.7,-9,.6)
@cue('tug.tumble',1,-17,.08)
def _(i): return Mix(.6).add(thump(135,50,.24,.9),0,0).add(S('cloth1',0,.3,1.1,lp=4000),.0,-10)
@cue('race.step',5,-26,.04)
def _(i): a=(1.32,2.24,3.41,6.48,9.52)[i]; return Mix(.22).add(S('369639',a,a+.13,1.35,hp=140,lp=6000),0,0)
def feet(lanes,dur,shape,panf,seed):
    r=rng(seed); m=Mix(dur+.2)
    for q in range(lanes):
        t=r.uniform(0,.1); per=r.uniform(.12,.155)
        while t<dur: a=r.choice((1.32,2.24,3.41,6.48,9.52,4.04)); m.add(S('369639',a,a+.11,round(1.25+q*.07,2),hp=140,lp=6000),t,-9+shape(t/dur),panf(q,t/dur)); t+=per+r.uniform(-.01,.01)
    return m
@cue('race.run',1,-21,.06)
def _(i): return feet(6,1.35,lambda x:9*np.sin(np.pi*x)-6,lambda q,x:-.8+1.6*x+q*.03,'a')
@cue('race.finish',1,-16)
def _(i): return Mix(1.4).add(air(.45,((0,400),(.25,3600),(.45,900)),((0,0),(.23,1),(.45,0))),0,-1,(-.8,.6)).add(S('cards-pack-open-2',0,.2,1.1,hp=300),.24,-6).add(key(72,.4,.9),.26,-2).add(key(79,1,.9,.5),.36,0).add(key(84,.9,.8),.365,-6).add(thump(130,55,.15,.3),.26,-3)
# duels: a dark, quiet hall. One instrument (felt key over a padded touch), everything low and round; louder than the rest
def boop():
    """round and low, with a soft lip: the pitch opens a little in the first 40 ms and then stands"""
    t=T(.42); f=226+38*(1-np.exp(-t/.018)); ph=2*np.pi*np.cumsum(f)/SR
    y=(np.sin(ph+.5*np.sin(ph)*np.exp(-t/.05))+.42*np.sin(2*ph)*np.exp(-t/.05))*(1-np.exp(-t/.006))*np.exp(-np.maximum(0,t-.05)/.075)
    return norm(y)
@cue('duel.start',1,-17,.3)
def _(i):  # a light opens on somebody: a breath, a heavy soft contact, one deep note left in the hall
    m=Mix(1.7).add(soft(.2,180,900,.12,2),0,-9).add(thump(96,42,.3,.35),.1,0).add(S('cloth3',0,.25,.8,lp=3000),.1,-6)
    return m.add(key(43,1.5,.9,.08),.1,-3).add(key(55,1.3,.8,.08),.11,-5)
@cue('duel.ask',1,-16.5,.14)
def _(i): return Mix(.6).add(boop(),0,0).add(thump(105,55,.09,.25),0,-7)
@cue('duel.tick',1,-22,.05)
def _(i): return Mix(.16).add(key(67,.09,.6,.12),0,0).add(S('card-place-2',0,.05,1.1,lp=4200),0,-7).add(thump(170,95,.04,.3),0,-9)
@cue('duel.lock',1,-20,.08)
def _(i):  # a dry latch on a low, solid body
    return Mix(.4).add(S('card-place-3',0,.09,.85,lp=5200),0,-3).add(S('bookPlace2',0,.16,.95,lp=2600),.004,-3).add(thump(130,62,.1,.3),.004,0)
@cue('duel.last',1,-19,.06)
def _(i):  # the plain clock of the question, three seconds of it
    m=Mix(3.05)
    for k in range(6): m.add(S('403001',*((.02,.20) if k%2==0 else (1.01,1.19)),hp=250,fout=.06),k*.5,-3+k*.6-(1.5 if k%2 else 0))
    return m
@cue('duel.right',1,-16,.2)
def _(i): m=felt(Mix(1.4),67,0,-3,.5); return felt(m,74,.11,0,1.1,0,False).add(key(83,.9,.5,.3),.115,-9)
@cue('duel.wrong',1,-18,.12)
def _(i):  # one dull, padded note: it says no, it does not laugh
    return Mix(.9).add(thump(100,50,.16,.7),0,-1).add(filt(key(51,.5,.9,.0),'lowpass',1100),0,1).add(filt(key(50,.5,.9,.0),'lowpass',1100),.0,-7)
@cue('duel.late',1,-19,.12)
def _(i):  # the clock stops, the air goes out
    return Mix(.9).add(S('403001',1.01,1.19,.8,hp=180,lp=3200,fout=.06),0,0).add(thump(92,46,.14,.3),.004,-4).add(air(.45,((0,700),(.45,220)),((0,0),(.06,1),(.45,0)),1.1,4),.05,-6)
@cue('duel.won',1,-15,.24)
def _(i):  # two broad beats: the chord half open, then open
    m=Mix(2.6).add(soft(.24,260,1700,.2,5),0,-9)
    for t,ns,g,d in((.2,(55,59,62),-3,.6),(.5,(55,62,67,71),0,1.7)):
        for j,n in enumerate(ns): felt(m,n,t+j*.008,g-(2 if j<len(ns)-1 else 0),d,(j%3-1)*.3,False)
        m.add(thump(110,46,.24,.4),t,g)
    return m
@cue('duel.champion',1,-13.5,.28)
def _(i):  # the same chord climbing in three steps, the last one an octave wide with the hall in it
    m=Mix(4.4).add(air(.5,((0,200),(.45,2200),(.5,1500)),((0,0),(.3,.35),(.46,1),(.5,0)),1.2,8),0,-7)
    for t,ns,g,d in((.48,(43,55,59),-3,.7),(.8,(50,59,62,66),-2,.7),(1.18,(43,55,62,67,71,79),0,2.6)):
        for j,n in enumerate(ns): felt(m,n,t+j*.01,g-(2 if j<len(ns)-1 else 0),d,(j%3-1)*.35,False)
        m.add(thump(105,42,.22 if t<1 else .42,.4),t,g+1)
    return m.add(pad((43,50,55,62,67,71),2.6,.07),1.18,-5)
# picker
@cue('pick.count',1,-21,.12)
def _(i): return felt(Mix(.8).add(S('dropLeather',0,.12,1.15,lp=3000),0,-6),62,.004,0,.55)
@cue('pick.scatter',1,-20,.08)
def _(i):  # everyone dashes off: little puffs fan out left and right over quick feet
    m=feet(7,.95,lambda x:-16*x,lambda q,x:(-.9+q*.3)*min(1,.2+x*1.4),'s')
    for k in range(5): m.add(air(.26,((0,600),(.08,2600),(.26,1100)),((0,0),(.05,1),(.26,0)),seed=k),k*.09,-4-k*1.5,(0,(-.9,.9,-.5,.6,-.8)[k]))
    return m
@cue('pick.step.stone',4,-24,.08)
def _(i): return Mix(.25).add(S(pick('footstep_concrete',i),rate=1.05),0,0).add(S('394859',(.03,1.04,3.25,5.1)[i],(.03,1.04,3.25,5.1)[i]+.08,1.2,hp=700,lp=7000),.004,-12)
@cue('pick.step.grass',4,-24,.03)
def _(i): a=(.37,.89,1.42,1.68)[i]; return Mix(.35).add(S('411148',a,a+.2,1,hp=150,lp=7000,fout=.08),0,0).add(S(pick('footstep_grass',i)),0,-7)
@cue('pick.step.wood',4,-24,.1)
def _(i): a=(.72,2.85,4.04,7.68)[i]; return Mix(.3).add(S('369639',a,a+.2,1,lp=5000),0,0)
@cue('pick.stop',1,-20,.12)
def _(i): return Mix(.9).add(S('394859',4.98,5.3,1.05,hp=150,lp=6500,fout=.1),0,-3).add(key(71,.35,.7),.36,-2).add(key(76,.5,.7),.45,0)
@cue('pick.bush',2,-20,.05)
def _(i): a=(3.62,6.28)[i]; return Mix(.9).add(S('106130',.12,.6,1,lp=8000),0,-1,(-.4,.1)).add(S('411148',.6,1.1,.9,hp=150,lp=6500),.2,-3,(.3,-.2)).add(S('411070',a,a+.3,.95,lp=7500,fout=.12),.45,-6)
@cue('pick.car',1,-19,.08)
def _(i): return Mix(1).add(S('50697',.05,.25,1.15,lp=7000),0,-5).add(S('387983',2.76,3.02,1.15,lp=7000),.42,0).add(S('50698',.22,.5,1.5),.42,-7)
@cue('pick.cupboard',1,-19,.08)
def _(i): return Mix(1.1).add(S('386445',.25,.62,1.1,hp=110,lp=7000),0,-3).add(S('cloth2',0,.3,1.1,lp=5000),.22,-8).add(S('386445',3.1,3.4,1.1,hp=110,lp=7000),.6,-1)
@cue('pick.fake',1,-27,.05)
def _(i): return Mix(.3).add(soft(.21,170,620,.1,8,1.),0,0,(-.35,.35))
@cue('pick.catch',1,-14,.12)
def _(i): return Mix(1).add(air(.38,((0,350),(.3,2600),(.38,900)),((0,0),(.28,1),(.38,0))),0,-2,(-.6,.1)).add(thump(140,45,.32,1),.34,0).add(S('dropLeather',0,.2,1),.34,-5).add(S('cloth3',rate=1.2,lp=6000),.5,-8,.2).add(S('cloth2',rate=1.25,lp=6000),.68,-9,-.2)
# the two tea shops: few, soft, under the music
@cue('tea.sold',1,-24,.1)
def _(i): return Mix(.6).add(pop(360,620,.05,.6),0,-4).add(key(79,.45,.5,.2),.03,-3).add(key(84,.5,.45,.2),.1,-6)
@cue('tea.jam',1,-23,.06)
def _(i):  # the machine coughs twice, low and dull
    m=Mix(.5)
    for k,t in enumerate((0,.13)): m.add(thump(150-k*25,70,.1,.6),t,-k*2).add(soft(.12,180,700,.03,5+k),t,-7)
    return m
@cue('tea.sign',1,-25,.16)
def _(i): return Mix(1.3).add(soft(1.1,300,1500,.7,11,.9),0,-8,(-.2,.2)).add(key(67,.9,.4,.15),.1,-7).add(key(74,1,.4,.15),.5,-5)
@cue('tea.lamp',1,-25,.12)
def _(i): return Mix(.4).add(pop(210,300,.025,.7),0,0).add(thump(140,80,.07,.3),.004,-5).add(key(71,.3,.35,.1),.02,-10)
@cue('tea.shutter',1,-22,.12)
def _(i):  # slats, quicker and quicker, a soft stop
    m=Mix(1.3); t=0; k=0
    while t<.86: m.add(pop(230+k*5,300+k*6,.022,.5),t,-9+k*.12,-.3+.03*k).add(soft(.05,500,2200,.01,20+k),t,-13); t+=.078-.0017*k; k+=1
    return m.add(thump(120,60,.13,.4),.9,-2)
@cue('tea.count',1,-25,.05)
def _(i): return Mix(.14).add(key(72,.08,.5,.1),0,0).add(pop(300,420,.03,.6),0,-6)
@cue('tea.won',1,-16,.22)
def _(i):
    m=felt(Mix(1.9),55,0,-2,1)
    for n,t in ((67,.04),(71,.12),(74,.2),(79,.3)): m.add(key(n,1.3,.7,.3),t,-4)
    return m
# tools
@cue('poll.vote',4,-25,.06)
def _(i): return Mix(.2).add(warmpop(10+i),0,0)
@cue('wall.pin',4,-23,.06)
def _(i): return Mix(.35).add(S(f'card-slide-{i+1}',0,.12,1.3,hp=250),0,-6).add(S(f'card-place-{i+1}',0,.1,1.15),.09,-3).add(pop(300+i*20,450+i*30,.04),.09,0)
@cue('split.deal',4,-23,.08)
def _(i): return Mix(.45).add(S(f'card-slide-{(4,1,5,8)[i]}',0,.14,1.1,hp=150,lp=6000),0,-3,(-.4,.1)).add(S(f'card-place-{i+1}',0,.08,1,lp=5000),.1,-3)
# phone
@cue('ph.tap',3,-22,0)
def _(i): return Mix(.13).add(pop(520+i*25,820+i*40,.03,.7),0,0).add(thump(190,110,.035),0,-8)
@cue('ph.lock',1,-20,.08)
def _(i): return Mix(.7).add(key(67,.2,.7),0,-3).add(key(74,.5,.7),.085,0).add(pop(420,640,.03,.8),.085,-6)
@cue('ph.wear',3,-24,.04)
def _(i): return Mix(.5).add(S(('cloth2','cloth1','cloth3')[i],(0,.05,.02)[i],(.3,.36,.34)[i],.88,hp=90,lp=2600,fin=.012,fout=.14),0,0).add(S(('cloth1','cloth3','cloth2')[i],0,.25,.75,lp=1500,fout=.12),.1,-6)
@cue('ph.good',1,-19,.15)
def _(i): return Mix(1).add(key(76,.3,.8),0,-3).add(key(83,.8,.8,.5),.1,0).add(key(71,.8,.5),.1,-7).add(glass(95,.4),.11,-14)
@cue('ph.ok',1,-23,.1)
def _(i): return Mix(.6).add(key(67,.45,.4,.1),0,0).add(key(60,.45,.4,.1),.0,-4)

# ---------- render ----------
GROUP = {'lobby': 'quiz', 'ui': 'quiz', 'q': 'quiz', 'explain': 'quiz', 'board': 'quiz', 'moment': 'quiz', 'end': 'end', 'tug': 'modes', 'race': 'modes', 'duel': 'duel', 'tea': 'modes', 'pick': 'picker', 'poll': 'tools', 'wall': 'tools', 'split': 'tools', 'ph': 'phone'}
BIG = {'q.timeup', 'q.reveal', 'board.lead', 'end.place1', 'end.winner', 'race.finish', 'pick.catch', 'duel.won', 'duel.champion', 'tea.won'}   # duck the rest while they hit
def encode(y, path, kbps):
    pcm = y.astype('<f4').tobytes(); src = ['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact']
    subprocess.run(src + ['-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', path + '.webm'], input=pcm, check=True)
    subprocess.run(src + ['-c:a', 'libmp3lame', '-b:a', f'{max(80, kbps + 24)}k', path + '.mp3'], input=pcm, check=True)

def main():
    os.makedirs(OUT, exist_ok=True); jobs = []; out = {}
    for id, (takes, lv, wet, f) in CUES.items():
        group = GROUP[id.split('.')[0]]
        out[id] = {'group': group, 'takes': takes} | ({'big': True} if id in BIG else {})
        if ONLY and id not in ONLY: continue
        for i in range(takes): jobs.append((fin(f(i), lv, wet), os.path.join(OUT, id + (f'-{i + 1}' if takes > 1 else '')), 48 if group == 'phone' else 64))
    with ThreadPoolExecutor(8) as ex: list(ex.map(lambda j: encode(*j), jobs))
    for p in ('apps/web/src/sound/cues.json', 'apps/web/public/sfx/cues.json'):   # the app; the audition page
        open(os.path.join(ROOT, p), 'w').write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in out.items()) + '\n}\n')
    size = lambda ext, ph: sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT) if f.endswith(ext) and f.startswith('ph.') == ph) / 1024
    print(f'{len(jobs)} files. projector {size(".webm", False):.0f} KB opus / {size(".mp3", False):.0f} KB mp3 (max 900); phone {size(".webm", True):.0f} / {size(".mp3", True):.0f} KB (max 60)')
if __name__ == '__main__': main()
