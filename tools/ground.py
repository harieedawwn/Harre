#!/usr/bin/env python3
"""Turn any picture into the one-hue ground: python3 tools/ground.py in.png [--hue 258 --chroma .105] [--lo .19 --hi .47]
Keeps only light and dark (softly normalised), paints them with one OKLCH hue, writes
apps/web/public/ground/{host.webp 1920x1080, phone.webp 540x960}. The source picture's own colour does not matter."""
import argparse, os
import numpy as np
from PIL import Image, ImageFilter
ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('--hue', type=float, default=258); ap.add_argument('--chroma', type=float, default=.105)
ap.add_argument('--lo', type=float, default=.19); ap.add_argument('--hi', type=float, default=.47); ap.add_argument('--blur', type=float, default=0)
ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '../apps/web/public/ground')); a = ap.parse_args()
def cover(im, w, h, cx=.5):
    k = max(w / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x = round((im.width - w) * cx); y = (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))
t = np.arange(256) / 255; L = a.lo + (a.hi - a.lo) * t; C = a.chroma * (.6 + .45 * t); r = np.radians(a.hue)
A, B = C * np.cos(r), C * np.sin(r)
l, m, s = ((L + x * A + y * B) ** 3 for x, y in ((.3963377774, .2158037573), (-.1055613458, -.0638541728), (-.0894841775, -1.291485548)))
rgb = np.stack([4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s], 1).clip(0, 1)
rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - .055) * 255
src = Image.open(a.src).convert('L'); os.makedirs(a.out, exist_ok=True); rng = np.random.default_rng(1)
for name, w, h, q in (('host', 1920, 1080, 80), ('phone', 540, 960, 72)):
    g = cover(src, w, h, .5 if name == 'host' else .6)
    if a.blur: g = g.filter(ImageFilter.GaussianBlur(a.blur * w / 1920))
    v = np.asarray(g, float); lo, hi = np.percentile(v, (1, 99)); v = ((v - lo) / max(hi - lo, 1)).clip(0, 1) * 255
    v = (v + rng.uniform(-.6, .6, v.shape)).clip(0, 255)
    out = np.stack([np.interp(v, np.arange(256), rgb[:, i]) for i in range(3)], 2).round().astype(np.uint8)
    p = os.path.join(a.out, name + '.webp'); Image.fromarray(out).save(p, quality=q, method=6); print(p, os.path.getsize(p) // 1024, 'KB')
