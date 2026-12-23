#!/usr/bin/env python3
"""Grounds: calm grey pictures (light and dark only) that CSS paints with a quiz's colour (docs/DESIGN.md, Grounds).
  python3 tools/ground.py                     build silk and blocks from code
  python3 tools/ground.py in.png --name hill  add a picture [--gamma 1.2 darker] [--tall in2.png] [--cx .5 where the phone crop sits]
Writes apps/web/public/ground/<name>.webp (1920x1080) and <name>-m.webp (540x960)."""
import argparse, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../apps/web/public/ground')
def cover(im, w, h, cx=.5):
    k = max(w / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x = round((im.width - w) * cx); y = (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))
def save(im, name, gamma=1., tall=None, cx=.5, q=80):
    os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(1)
    for suf, w, h in (('', 1920, 1080), ('-m', 540, 960)):
        v = np.asarray(cover(tall if suf and tall else im, w, h, cx if suf else .5), float)
        lo, hi = np.percentile(v, (.5, 99.5)); v = ((v - lo) / max(hi - lo, 1)).clip(0, 1) ** gamma * 255 + rng.uniform(-.7, .7, v.shape)
        p = os.path.join(OUT, name + suf + '.webp'); Image.fromarray(v.clip(0, 255).round().astype(np.uint8)).save(p, quality=q, method=6); print(os.path.relpath(p), os.path.getsize(p) // 1024, 'KB')
def silk(w=1920, h=1080):
    v, u = np.mgrid[0:h, 0:w].astype(np.float32); u /= w; v /= h
    p = u * 1.5 + v * .42 + .075 * np.sin(v * 4.2 + u * 3) + .03 * np.sin(v * 9 - u * 5)
    a = np.cos(p * 13) * .5 + np.cos(p * 21 + v * 2.2) * .28 + np.cos(p * 6 + 1) * .35
    t = .42 + .36 * a * (.65 + .35 * np.sin(u * 2.4 + .5)) + .012 * np.cos(p * 74 + v * 6)
    return Image.fromarray((t * 255).clip(0, 255).astype(np.uint8))
def blocks(w=1920, h=1080, S=2):
    im = Image.new('L', (w * S, h * S), 92)
    for x, y, bw, bh, a, l in ((250, 190, 860, 1120, -16, 138), (1690, 880, 940, 1180, 14, 56), (1400, 40, 660, 860, 22, 172), (690, 1040, 760, 940, 9, 44), (1080, 560, 420, 560, -8, 112)):
        c = Image.new('L', (bw * S, bh * S), 0); ImageDraw.Draw(c).rounded_rectangle((0, 0, bw * S - 1, bh * S - 1), 84 * S, fill=255)
        g = Image.linear_gradient('L').resize(c.size).point(lambda q: round(l + 16 - q * 32 / 255)); rot = lambda m: m.rotate(-a, Image.BICUBIC, expand=True)
        m, g = rot(c), rot(g); at = (x * S - m.width // 2, y * S - m.height // 2)
        sh = Image.new('L', im.size, 0); sh.paste(m, (at[0], at[1] + 34 * S)); sh = sh.resize((w // 4, h // 4)).filter(ImageFilter.GaussianBlur(11)).resize(im.size, Image.BICUBIC).point(lambda q: q * 42 // 100)
        im.paste(8, (0, 0), sh); im.paste(g, at, m)
    return im.resize((w, h), Image.LANCZOS)
if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__); ap.add_argument('src', nargs='?'); ap.add_argument('--name'); ap.add_argument('--gamma', type=float, default=1.); ap.add_argument('--tall'); ap.add_argument('--cx', type=float, default=.5); a = ap.parse_args()
    if a.src: save(Image.open(a.src).convert('L'), a.name, a.gamma, Image.open(a.tall).convert('L') if a.tall else None, a.cx)
    else: save(silk(), 'silk', q=84); save(blocks(), 'blocks')
