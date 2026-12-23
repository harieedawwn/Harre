"""Shared colour atlas: a strip of flat swatches (made on demand) above a set of flat graphic prints."""
import re
import numpy as np
from PIL import Image, ImageDraw
import kit

SIZE, CELL, ROWS = 1024, 16, 4          # 64 x 4 swatches
NAMES = dict(white='#fbf7ef', cream='#f3e6c9', ink='#33283f', black='#3a3344', navy='#2f3e6e', blue='#3f78d0', sky='#8fc6ee', red='#e04b45', crimson='#c22f3c',
             pink='#f4a3b5', orange='#f08a3c', amber='#f5b83d', yellow='#f9d45c', green='#47a56b', mint='#a5dcc0', olive='#7f8b4c', brown='#8a5a3c', tan='#d2a273',
             wood='#b9814f', grey='#a5a3b3', steel='#c9ccd8', purple='#7d5bb5', lilac='#c3aee6', teal='#2f9a97', gold='#eebb4b')
_sw, prints = {}, {}


def hexrgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def uv_of(col):
    if isinstance(col, tuple): return prints[col[0]][0]
    c = re.sub(r'^(SKIN|HAIR)', '', col); c = c or '#ffffff'; c = NAMES.get(c, c)
    if c not in _sw:
        _sw[c] = len(_sw)
        if len(_sw) > ROWS * SIZE // CELL: raise ValueError('swatch strip full')
    i = _sw[c]; n = SIZE // CELL
    return np.array([(i % n + .5) * CELL / SIZE, (i // n + .5) * CELL / SIZE])


kit.Paint.uv_of = staticmethod(uv_of)
_x = _y = _h = 0


def add_print(name, w, h, draw):
    """draw(ImageDraw, W, H, image) at 4x; regions are packed in rows under the swatches, 2 px gutters bled."""
    global _x, _y, _h
    if _y == 0: _y = ROWS * CELL
    if _x + w > SIZE: _x = 0; _y += _h; _h = 0
    im = Image.new('RGB', (w * 4, h * 4), '#ffffff'); draw(ImageDraw.Draw(im), w * 4, h * 4, im); im = im.resize((w, h), Image.LANCZOS)
    if _y + h > SIZE: raise ValueError(f'atlas full at {name}')
    prints[name] = (np.array([(_x + 1.5) / SIZE, (_y + 1.5) / SIZE, (_x + w - 1.5) / SIZE, (_y + h - 1.5) / SIZE]), im, (_x, _y)); _x += w; _h = max(_h, h)


def image():
    im = Image.new('RGB', (SIZE, SIZE), '#ffffff'); d = ImageDraw.Draw(im); n = SIZE // CELL
    for c, i in _sw.items(): d.rectangle([(i % n) * CELL, (i // n) * CELL, (i % n) * CELL + CELL - 1, (i // n) * CELL + CELL - 1], fill=hexrgb(c))
    for r, p, xy in prints.values(): im.paste(p, xy)
    return im
