#!/usr/bin/env python3
"""Archivo as small static files (pip install fonttools brotli; npm pack @fontsource-variable/archivo).
  python3 tools/fonts.py <package/files>   writes apps/web/src/ui/fonts/*.woff2 and prints the total the phone loads"""
import os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.subset import Subsetter, Options
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../apps/web/src/ui/fonts')
os.makedirs(OUT, exist_ok=True)
SETS = {'latin': 'archivo-latin-wdth-normal.woff2', 'vi': 'archivo-vietnamese-wdth-normal.woff2'}
FACES = {'400': (420, 100), '700': (680, 100), 'wide': (850, 118)}
def make(src, wght, wdth, out, text=None):
    f = instantiateVariableFont(TTFont(os.path.join(SRC, src)), {'wght': wght, 'wdth': wdth})
    o = Options(); o.layout_features = ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'tnum', 'liga', 'calt']; o.hinting = False; o.flavor = 'woff2'; o.name_IDs = [1, 2, 13, 14]
    s = Subsetter(o); s.populate(unicodes=[ord(c) for c in text] if text else f.getBestCmap().keys()); s.subset(f)
    f.flavor = 'woff2'; p = os.path.join(OUT, out + '.woff2'); f.save(p); return os.path.getsize(p)
total = 0
for k, (w, d) in FACES.items():
    for s, src in SETS.items():
        n = make(src, w, d, f'archivo-{k}-{s}'); total += n; print(k, s, n)
print('phone total', total, '| card numerals (host)', make(SETS['latin'], 900, 100, 'archivo-card', '0123456789×'))
