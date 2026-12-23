"""Flat graphic prints for the atlas. Tiles repeat edge to edge; decals sit on a garment's own colour."""
import math, os
import numpy as np
from PIL import ImageDraw, ImageFont
from atlas import add_print, NAMES

C = lambda c: NAMES.get(c, c)
FONT = 'C:/Windows/Fonts/arialbd.ttf'


def ell(d, x, y, rx, ry, c, rot=0):
    a = np.linspace(0, 2 * np.pi, 40); X, Y = np.cos(a) * rx, np.sin(a) * ry; q, s = math.cos(rot), math.sin(rot); d.polygon([(x + u * q - v * s, y + u * s + v * q) for u, v in zip(X, Y)], fill=C(c))


def star(d, x, y, r, c, n=5, k=.45, rot=-90): d.polygon([(x + math.cos(math.radians(rot + i * 180 / n)) * r * (1 if i % 2 == 0 else k), y + math.sin(math.radians(rot + i * 180 / n)) * r * (1 if i % 2 == 0 else k)) for i in range(2 * n)], fill=C(c))


def tiled(f, bg):
    """draw f(d, x, y) also across the borders so the tile repeats without a seam"""
    def g(d, w, h, im):
        d.rectangle([0, 0, w, h], fill=C(bg))
        for ox in (-w, 0, w):
            for oy in (-h, 0, h): f(d, ox, oy, w, h)
    return g


def flower(d, x, y, r, c, mid, rot=0, n=5):
    for i in range(n): a = rot + i * 2 * math.pi / n; ell(d, x + math.cos(a) * r * .55, y + math.sin(a) * r * .55, r * .50, r * .36, c, a)
    ell(d, x, y, r * .24, r * .24, mid)


def leaf(d, x, y, r, c, rot): ell(d, x + math.cos(rot) * r * .5, y + math.sin(rot) * r * .5, r * .55, r * .22, c, rot)


def brocade(bg, fg):
    def f(d, x, y, w, h):
        for cx, cy in ((.25, .25), (.75, .75)):
            X, Y = x + cx * w, y + cy * h; ell(d, X, Y, w * .17, w * .17, fg); ell(d, X, Y, w * .135, w * .135, bg); flower(d, X, Y, w * .125, fg, bg, .3, 6)
        for cx, cy in ((.75, .25), (.25, .75)): star(d, x + cx * w, y + cy * h, w * .07, fg, 4, .35, 0)
    return tiled(f, bg)


def floral(d, x, y, w, h):
    for cx, cy, r, c, a in ((.22, .24, .17, 'white', 0), (.74, .18, .13, 'yellow', .6), (.55, .60, .18, 'pink', .3), (.12, .74, .12, 'yellow', 1), (.88, .82, .15, 'white', .2)):
        for q in (.6, 2.6): leaf(d, x + cx * w, y + cy * h, r * w * 1.7, '#2f8f86', a + q)
        flower(d, x + cx * w, y + cy * h, r * w, c, 'orange', a)


def hibiscus(d, x, y, w, h):
    for cx, cy, r, c, a in ((.26, .28, .24, 'white', .2), (.76, .72, .24, 'yellow', .9), (.80, .16, .12, 'white', 0), (.20, .84, .12, 'yellow', .5)):
        for q in (.4, 2.2, 4.2): leaf(d, x + cx * w, y + cy * h, r * w * 1.7, '#1f7d86', a + q)
        flower(d, x + cx * w, y + cy * h, r * w, c, 'red', a)


def plaid(d, w, h, im):
    a = np.zeros((h, w, 3)); base, green, red, yel = np.array([196, 48, 58.]), np.array([38, 92, 78.]), np.array([224, 80, 76.]), np.array([246, 208, 110.]); X = (np.arange(w) + .5) / w; Y = (np.arange(h) + .5) / h
    band = lambda t: ((t > .15) & (t < .55)).astype(float); thin = lambda t, c: (np.abs(t - c) < .022).astype(float)
    m = (band(X)[None] + band(Y)[:, None]) / 2; a[:] = base; a = a * (1 - m[..., None]) + green * m[..., None]
    t = np.maximum(thin(X, .80)[None], thin(Y, .80)[:, None]); a = a * (1 - t[..., None]) + yel * t[..., None]
    from PIL import Image; im.paste(Image.fromarray(a.astype('u1')))


def ran(d, w, h, im):
    d.rectangle([0, 0, w, h], fill=C('white')); n = 4; c = w / n
    for i in range(n):
        for j in range(n):
            if (i + j) % 2 == 0: d.rectangle([i * c, j * c, i * c + c, j * c + c], fill=C('ink'))
            else: d.rectangle([i * c + c * .38, j * c + c * .38, i * c + c * .62, j * c + c * .62], fill=C('ink'))


def highland(d, w, h, im):
    d.rectangle([0, 0, w, h], fill=C('ink')); rows = (('red', .0, .10), ('yellow', .10, .13), ('red', .87, 1.), ('yellow', .84, .87))
    for c, a, b in rows: d.rectangle([0, a * h, w, b * h], fill=C(c))
    n = 4; s = w / n
    for i in range(-1, n + 1):
        x = i * s; y = h * .485
        for r, c in ((.30, 'red'), (.215, 'yellow'), (.14, 'teal'), (.07, 'white')): d.polygon([(x + s / 2, y - r * h), (x + s / 2 + r * s * 1.6, y), (x + s / 2, y + r * h), (x + s / 2 - r * s * 1.6, y)], fill=C(c))
        for yy in (.20, .77): d.polygon([(x - s * .16, yy * h + .04 * h), (x, yy * h - .045 * h), (x + s * .16, yy * h + .04 * h)], fill=C('white'))


def waves(d, x, y, w, h):
    for r in range(4):
        for i in range(4):
            cx, cy = x + (i + .5 * (r % 2)) * w / 4, y + (r + 1) * h / 4
            for k, c in ((.125, 'white'), (.105, 'navy'), (.080, 'white'), (.062, 'navy'), (.036, 'white')): ell(d, cx, cy, w * k, h * k, c)


def ermine(d, x, y, w, h):
    for cx, cy in ((.25, .25), (.75, .75)): d.polygon([(x + cx * w, y + cy * h - .12 * h), (x + cx * w + .055 * w, y + cy * h + .10 * h), (x + cx * w, y + cy * h + .05 * h), (x + cx * w - .055 * w, y + cy * h + .10 * h)], fill=C('ink'))


def honey(d, w, h, im):
    d.rectangle([0, 0, w, h], fill=C('white')); n = 4
    for r in range(-1, n + 1):
        for i in range(-1, n + 1): ell(d, (i + .5 + .5 * (r % 2)) * w / n, (r + .5) * h / n, w / n * .33, h / n * .33, '#c9d6e4')


def text(bg, fg, s, edge=None, scale=.86):
    def f(d, w, h, im):
        d.rectangle([0, 0, w, h], fill=C(bg)); F = ImageFont.truetype(FONT, int(h * scale)); d.text((w / 2, h / 2), s, font=F, fill=C(fg), anchor='mm', stroke_width=int(h * .045) if edge else 0, stroke_fill=C(edge) if edge else None)
    return f


def shapes(bg, f):
    def g(d, w, h, im): d.rectangle([0, 0, w, h], fill=C(bg)); f(d, w, h)
    return g


def bolt(d, w, h): d.polygon([(w * x, h * y) for x, y in ((.60, .04), (.18, .56), (.45, .56), (.34, .96), (.84, .38), (.55, .38), (.72, .04))], fill=C('yellow'))


def ride(d, w, h):       # invented mark: a road curling into a leaf
    ell(d, w * .5, h * .5, w * .40, w * .40, 'white'); ell(d, w * .5, h * .42, w * .27, w * .20, 'green', -.6); d.line([(w * .24, h * .78), (w * .44, h * .58), (w * .70, h * .28)], fill=C('white'), width=int(w * .06)); d.line([(w * .24, h * .78), (w * .40, h * .62)], fill=C('green'), width=int(w * .06))


def mountain(d, w, h):   # hoodie: sun behind two hills
    ell(d, w * .5, h * .42, w * .24, w * .24, 'yellow'); d.polygon([(w * .06, h * .82), (w * .36, h * .40), (w * .66, h * .82)], fill=C('white')); d.polygon([(w * .40, h * .82), (w * .68, h * .52), (w * .95, h * .82)], fill=C('mint'))


def kurta(d, w, h):
    for i in range(7): y = h * (i + .5) / 7; star(d, w / 2, y, w * .34, 'gold', 4, .5, 0); ell(d, w / 2, y, w * .09, w * .09, 'white')
    for x in (.08, .92): d.line([(w * x, 0), (w * x, h)], fill=C('gold'), width=int(w * .07))


def smile(d, w, h):
    ell(d, w * .30, h * .42, w * .065, w * .085, 'brown'); ell(d, w * .70, h * .42, w * .065, w * .085, 'brown'); d.arc([w * .34, h * .36, w * .66, h * .70], 20, 160, fill=C('brown'), width=int(w * .05))


def pearls(d, x, y, w, h):
    for cx, cy in ((.17, .24), (.50, .16), (.83, .26), (.33, .54), (.67, .50), (.02, .56), (.17, .84), (.50, .82), (.84, .86)): ell(d, x + cx * w, y + cy * h, w * .115, w * .115, '#4a2f2c'); ell(d, x + cx * w - w * .035, y + cy * h - w * .035, w * .03, w * .03, '#8a6258')


def stripes(a, b, n=2):
    def f(d, w, h, im):
        d.rectangle([0, 0, w, h], fill=C(a))
        for i in range(n): d.rectangle([0, (i + .5) * h / n, w, (i + 1) * h / n], fill=C(b))
    return f


for name, w, h, f in (('brocade_red', 176, 176, brocade('crimson', 'gold')), ('brocade_blue', 176, 176, brocade('#2b5f9e', 'gold')), ('floral', 176, 176, tiled(floral, 'purple')), ('hibiscus', 200, 200, tiled(hibiscus, '#28a3ad')), ('plaid', 120, 120, plaid), ('waves', 160, 160, tiled(waves, 'navy')),
                      ('highland', 256, 128, highland), ('ran', 96, 96, ran), ('ermine', 96, 96, tiled(ermine, 'white')), ('honey', 80, 80, honey), ('stripe_red', 64, 64, stripes('white', 'red')), ('stripe_sky', 64, 64, stripes('white', 'blue')),
                      ('letter', 112, 112, text('navy', 'white', 'H', 'yellow')), ('ten', 160, 128, text('blue', 'white', '10')), ('bolt', 112, 112, shapes('ink', bolt)), ('ride', 112, 112, shapes('green', ride)), ('mountain', 144, 128, shapes('orange', mountain)), ('kurta', 48, 176, shapes('teal', kurta)), ('smile', 96, 96, shapes('white', smile)), ('pearls', 128, 128, tiled(pearls, '#d9a878'))):
    add_print(name, w, h, f)
