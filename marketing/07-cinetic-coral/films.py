"""Three coral films for WhereDidItGo, drawn with Skia from real app captures.

  python films.py stills launch 1.0 4.2 ...   # PNG stills into build/stills
  python films.py render launch|receipt|languages|all
"""
import json
import math
import os
import random
import subprocess
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import skia

import sound

HERE = Path(__file__).resolve().parent
SHOTS = HERE / "build" / "shots"
OUT = HERE / "videos"
FPS = 60

CORAL, DEEP, NAVY, CREAM, INK, AMBER = "#e85d3f", "#c2410c", "#0f2331", "#f7f2eb", "#1b1a19", "#ffd9a0"
URL = "moneytracker-vert-nu.vercel.app"
BOX = json.loads((SHOTS / "boxes.json").read_text(encoding="utf-8"))


# ---------------------------------------------------------------- basics

def col(hexa, a=1.0):
    h = hexa.lstrip("#")
    return skia.ColorSetARGB(int(255 * clamp(a)), int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def seg(t, a, b):
    return clamp((t - a) / (b - a))


def lerp(a, b, p):
    return a + (b - a) * p


def out3(p):
    return 1 - (1 - p) ** 3


def outx(p):
    return 1.0 if p >= 1 else 1 - 2 ** (-10 * p)


def in3(p):
    return p ** 3


def io(p):
    return 4 * p ** 3 if p < .5 else 1 - (-2 * p + 2) ** 3 / 2


def back(p, s=1.4):
    return 1 + (s + 1) * (p - 1) ** 3 + s * (p - 1) ** 2


def paint(color, a=1.0, **kw):
    return skia.Paint(Color=col(color, a), AntiAlias=True, **kw)


_faces = {}


def font(size, weight=600):
    if weight not in _faces:
        _faces[weight] = skia.Typeface("Segoe UI", skia.FontStyle(weight, 5, skia.FontStyle.kUpright_Slant))
    f = skia.Font(_faces[weight], size)
    f.setSubpixel(True)
    f.setEdging(skia.Font.Edging.kAntiAlias)
    return f


def width(s, f):
    return f.measureText(s)


def text(c, s, x, y, size, color, a=1.0, weight=600, align="c", blur=0.0, maxw=None):
    """y is the optical middle of the capitals."""
    f = font(size, weight)
    w = width(s, f)
    if maxw and w > maxw:
        f = font(size * maxw / w, weight)
        size = size * maxw / w
        w = maxw
    if align == "c":
        x -= w / 2
    elif align == "r":
        x -= w
    p = paint(color, a)
    if blur > .15:
        p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
    c.drawString(s, x, y + size * .35, f, p)


def line(c, t, a, b, s, x, y, size, color, weight=600, align="c", maxw=None):
    """A headline that arrives from just below, holds, and leaves upward."""
    if t < a or t >= b:
        return
    p = outx(seg(t, a, a + .22))
    q = in3(seg(t, b - .12, b))
    text(c, s, x, y + 34 * (1 - p) - 26 * q, size, color, clamp(p * 1.6) * (1 - q), weight, align,
         blur=9 * (1 - p), maxw=maxw)


_imgs = {}


def img(name):
    if name not in _imgs:
        _imgs[name] = skia.Image.open(str(SHOTS / f"{name}.png")).makeRasterImage()
    return _imgs[name]


SAMPLING = skia.SamplingOptions(skia.FilterMode.kLinear)
_halves = {}


def half(name):
    """A half-size copy resampled once, so small screen cards stay clean without slow filtering."""
    if name not in _halves:
        im = img(name)
        surf = skia.Surface(im.width() // 2, im.height() // 2)
        surf.getCanvas().drawImageRect(im, skia.Rect.MakeWH(surf.width(), surf.height()),
                                       skia.SamplingOptions(skia.CubicResampler.Mitchell()))
        _halves[name] = surf.makeImageSnapshot()
    return _halves[name]


_shadows = {}


def shadow(c, rect, radius, a=.22, blur=34, dy=26):
    """A soft shadow, blurred once per (radius, blur) and stretched as a nine-patch."""
    radius = int(min(radius, rect.width() / 2, rect.height() / 2))
    pad = int(blur * 3)
    edge = radius + pad
    key = (radius, int(blur))
    if key not in _shadows:
        side = 2 * (edge + pad) + 8
        surf = skia.Surface(side, side)
        p = paint("#000000", 1)
        p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
        surf.getCanvas().drawRoundRect(skia.Rect.MakeLTRB(pad, pad, side - pad, side - pad), radius, radius, p)
        _shadows[key] = surf.makeImageSnapshot()
    im = _shadows[key]
    s_ = im.width()
    cut = s_ // 2 - 4
    d = rect.makeOffset(0, dy).makeOutset(pad, pad)
    l, t_, r, b = round(d.left()), round(d.top()), round(d.right()), round(d.bottom())
    cx = min(cut, (r - l) // 2)
    cy = min(cut, (b - t_) // 2)
    xs, ys = (l, l + cx, r - cx, r), (t_, t_ + cy, b - cy, b)
    sx, sy = (0, cx, s_ - cx, s_), (0, cy, s_ - cy, s_)
    pt = skia.Paint(Alphaf=clamp(a), AntiAlias=False)
    for i in range(3):
        for j in range(3):
            if xs[i + 1] <= xs[i] or ys[j + 1] <= ys[j]:
                continue
            src = skia.Rect.MakeLTRB(sx[i] if i != 1 else cut, sy[j] if j != 1 else cut,
                                     sx[i + 1] if i != 1 else cut + 8, sy[j + 1] if j != 1 else cut + 8)
            c.drawImageRect(im, src, skia.Rect.MakeLTRB(xs[i], ys[j], xs[i + 1], ys[j + 1]),
                            skia.SamplingOptions(skia.FilterMode.kLinear), pt)


def crop(c, name, css, x, y, w, radius=36, a=1.0, shade=True):
    """Draw a css-pixel region of a 3x capture at (x, y) with width w. Returns (rect, scale)."""
    cx0, cy0, cx1, cy1 = css
    k = w / (cx1 - cx0)
    rect = skia.Rect.MakeXYWH(x, y, w, (cy1 - cy0) * k)
    if shade:
        shadow(c, rect, radius, .24 * a)
    c.save()
    c.clipRRect(skia.RRect.MakeRectXY(rect, radius, radius), True)
    source, m = (half(name), 1.5) if k < 1.9 else (img(name), 3)
    c.drawImageRect(source, skia.Rect.MakeLTRB(cx0 * m, cy0 * m, cx1 * m, cy1 * m), rect, SAMPLING,
                    skia.Paint(Alphaf=clamp(a), AntiAlias=True))
    c.restore()
    return rect, k


FULL = (0, 0, 390, 800)


def mark(c, cx, cy, s, a=1.0, ground=CORAL, stroke="#ffffff"):
    """The app's favicon mark, recoloured coral."""
    c.save()
    c.translate(cx - s / 2, cy - s / 2)
    c.scale(s / 64, s / 64)
    c.drawRoundRect(skia.Rect.MakeWH(64, 64), 16, 16, paint(ground, a))
    path = skia.Path()
    path.moveTo(18, 40)
    path.cubicTo(24, 26, 28, 20, 32, 20)
    path.cubicTo(36, 20, 40, 26, 46, 40)
    c.drawPath(path, paint(stroke, a, Style=skia.Paint.kStroke_Style, StrokeWidth=4,
                           StrokeCap=skia.Paint.kRound_Cap))
    c.drawCircle(32, 22, 4, paint(AMBER, a))
    c.restore()


def end_card(c, t, W, H, big):
    c.clear(col(CORAL))
    p = seg(t, 0, .45)
    s = big * .24 * back(clamp(p), 1.8)
    cy = H * .40
    mark(c, W / 2, cy, max(s, 1), 1, "#ffffff", CORAL)
    for delay, s_, dy, size, weight in ((.15, "WhereDidItGo", .20, .115, 700), (.32, "Private by default.", .295, .042, 400),
                                        (.5, URL, .385, .037, 600)):
        q = outx(seg(t, delay, delay + .35))
        if q > 0:
            text(c, s_, W / 2, cy + big * dy + 30 * (1 - q), big * size, "#ffffff", q, weight, blur=8 * (1 - q), maxw=W * .9)


# ---------------------------------------------------------------- film 1: launch, 1920x1080

CHIPS = [("Coffee", "4.50", "#e07a5f"), ("Fuel", "36.00", "#3d5a80"), ("New sneakers", "79.00", "#d9a441"),
         ("Cinema", "18.00", "#9b5de5"), ("Internet", "25.00", "#2a9d8f"), ("Groceries", "48.20", "#e07a5f"),
         ("Lunch", "13.50", "#c45c26"), ("Pharmacy", "21.40", "#0b6e6a")]


_chips = {}


def chip(c, x, y, k, label, amount, dot):
    key = (label, amount, dot)
    if key not in _chips:
        surf = skia.Surface(900, 220)
        draw_chip(surf.getCanvas(), 450, 100, 1.6, label, amount, dot)
        _chips[key] = surf.makeImageSnapshot()
    s = k / 1.6
    c.drawImageRect(_chips[key], skia.Rect.MakeXYWH(x - 450 * s, y - 100 * s, 900 * s, 220 * s),
                    SAMPLING)


def draw_chip(c, x, y, k, label, amount, dot):
    f1, f2 = font(34 * k, 600), font(34 * k, 700)
    w = width(label, f1) + width("$" + amount, f2) + 130 * k
    h = 84 * k
    r = skia.Rect.MakeXYWH(x - w / 2, y - h / 2, w, h)
    shadow(c, r, h / 2, .16, 16, 12)
    c.drawRoundRect(r, h / 2, h / 2, paint(CREAM))
    c.drawCircle(r.left() + 40 * k, y, 12 * k, paint(dot))
    text(c, label, r.left() + 68 * k, y, 34 * k, INK, align="l")
    text(c, "$" + amount, r.right() - 34 * k, y, 34 * k, DEEP, weight=700, align="r")


def launch(c, t, W, H):
    mx = W / 2
    if t < 2.9:  # spending flies past a still question
        c.clear(col(CORAL))
        rng = random.Random(4)
        lanes = [(120, 1, .9), (285, -1, 1.1), (800, 1, 1.05), (955, -1, .85)]
        suck = in3(seg(t, 2.35, 2.9))
        for li, (y, d, k) in enumerate(lanes):
            for i in range(9):
                label, amount, dot = CHIPS[(i * 3 + li * 2) % len(CHIPS)]
                travel = 300 * t + 190 * t * t
                x = ((i * 470 + rng.random() * 90 + d * travel + li * 170) % 4200) - 1100
                chip(c, lerp(x, mx, suck), lerp(y, H / 2, suck), k * (1 - .8 * suck), label, amount, dot)
        line(c, t, .12, 2.55, "Where did it go?", mx, H / 2, 160, "#ffffff", 700)
        r = 2300 * in3(seg(t, 2.6, 2.9))
        if r > 0:
            c.drawCircle(mx, H / 2, r, paint(CREAM))
    elif t < 6.0:  # quick add, typed
        c.clear(col(CREAM))
        line(c, t, 3.0, 4.75, "Type it.", mx, 215, 108, INK, 700)
        line(c, t, 4.75, 6.0, "Even the math.", mx, 215, 108, INK, 700)
        n = int(clamp((t - 3.25) / .13, 0, 10))
        zoom = 1 + .045 * seg(t, 2.9, 6.0)
        w = 1180 * zoom * (.9 + .1 * outx(seg(t, 2.9, 3.3)))
        crop(c, f"en-qa-{n}", (8, 304, 382, 384), mx - w / 2, 420 - (w - 1180) * .1, w, 40)
        p = seg(t, 4.75, 5.15)
        if p > 0:
            text(c, "= $17.40", mx, 835 + 60 * (1 - outx(p)), 190 * (.8 + .2 * back(p, 2)), DEEP, clamp(p * 3), 700)
    elif t < 9.0:  # balance rolls down by what was typed
        c.clear(col(CREAM))
        c.drawRect(skia.Rect.MakeXYWH(0, 0, 820 * outx(seg(t, 6.0, 6.5)), H), paint(NAVY))
        line(c, t, 6.12, 7.55, "Your balance,", 410, 500, 82, "#ffffff", 700)
        line(c, t, 6.2, 7.55, "right now.", 410, 610, 82, "#ffffff", 700)
        line(c, t, 7.55, 9.0, "Already", 410, 500, 82, "#ffffff", 700)
        line(c, t, 7.62, 9.0, "up to date.", 410, 610, 82, "#ffffff", 700)
        region = (8, 190, 382, 626)
        rise = 1 - outx(seg(t, 6.0, 6.55))
        rect, k = crop(c, "en-home", region, 950, 50 + 300 * rise, 840, 46)
        p = io(seg(t, 7.25, 7.75))
        if p > 0:
            crop(c, "en-home-after", region, rect.left(), rect.top(), rect.width(), 46, shade=False)
            row = skia.Rect.MakeLTRB(rect.left() + 8 * k, rect.top() + (308 - 190) * k, rect.right() - 8 * k,
                                     rect.top() + (364 - 190) * k)
            c.save()
            c.clipRect(row)
            for name, off in (("en-home", -p), ("en-home-after", 1 - p)):
                c.drawImageRect(img(name), skia.Rect.MakeLTRB(16 * 3, 308 * 3, 374 * 3, 364 * 3),
                                row.makeOffset(0, off * row.height()), SAMPLING)
            c.restore()
        q = seg(t, 6.75, 7.3)
        if 0 < q < 1:
            chip(c, lerp(1100, 1180, q), lerp(1180, rect.top() + 110 * k, out3(q)), 1.5 * (1 - .35 * q),
                 "Food & Drink", "17.40", "#e07a5f")
    elif t < 13.0:  # a row of real screens, one stop per beat
        c.clear(col(CREAM))
        names = ["en-activity", "en-insights", "en-budgets", "en-goals", "en-debts"]
        words = ["Every day, at a glance.", "See where it goes.", "Set a budget.", "Save for something.", "Keep track of debts."]
        starts = [9.0, 9.8, 10.6, 11.4, 12.2]
        pos = sum(io(seg(t, s - .2, s + .18)) for s in starts[1:])
        pos -= 1.0 * (1 - outx(seg(t, 9.0, 9.45)))
        for i, name in enumerate(names):
            d = i - pos
            if abs(d) > 2.4:
                continue
            k = 1 - .13 * min(abs(d), 1.5)
            w = 520 * k
            h = w * 700 / 390
            crop(c, name, (0, 0, 390, 700), mx + d * 640 - w / 2, 648 - h / 2, w, 38, 1 - .45 * clamp(abs(d)))
        for i, s in enumerate(words):
            b = starts[i + 1] if i + 1 < len(starts) else 13.0
            line(c, t, starts[i], b, s, mx, 108, 84, INK, 700)
    elif t < 15.6:
        c.clear(col(NAVY))
        for a, b, s in ((13.0, 13.8, "No bank login."), (13.8, 14.6, "No account needed."), (14.6, 15.6, "Works offline.")):
            line(c, t, a, b, s, mx, H / 2 - 20, 140, "#ffffff", 700)
            if a <= t < b:
                w = width(s, font(140, 700)) * outx(seg(t, a + .06, a + .45))
                c.drawRoundRect(skia.Rect.MakeXYWH(mx - w / 2, H / 2 + 98, w, 12), 6, 6, paint(CORAL))
    else:
        end_card(c, t - 15.6, W, H, 1080)


# ---------------------------------------------------------------- film 2: receipt, 1080x1920

def receipt_paper(c, t, x, y, w, tilt):
    im = img("receipt")
    k = w / 420
    h = im.height() / 3 * k
    c.save()
    c.translate(x, y)
    c.rotate(tilt)
    r = skia.Rect.MakeXYWH(-w / 2, -h / 2, w, h)
    shadow(c, r, 8, .34, 40, 34)
    c.drawImageRect(im, r, SAMPLING)
    # beam and what it has read
    p = io(seg(t, .15, 1.9))
    by = -h / 2 + p * h
    for top, bottom, at in ((30, 86, None), (405, 450, None)):
        mid = -h / 2 + (top + bottom) / 2 * k
        if by > mid:
            q = outx(clamp((by - mid) / 80))
            hl = skia.Rect.MakeXYWH(-w / 2 + 18 * k, -h / 2 + top * k, (w - 36 * k) * q, (bottom - top) * k)
            c.drawRoundRect(hl, 14, 14, paint(CORAL, .28))
            c.drawRoundRect(hl, 14, 14, paint(CORAL, .9, Style=skia.Paint.kStroke_Style, StrokeWidth=4))
    if 0 < p < 1:
        grad = skia.GradientShader.MakeLinear([skia.Point(0, by - 150), skia.Point(0, by)], [col(CORAL, 0), col(CORAL, .45)])
        c.drawRect(skia.Rect.MakeLTRB(-w / 2, max(-h / 2, by - 150), w / 2, by), skia.Paint(Shader=grad))
        c.drawRoundRect(skia.Rect.MakeXYWH(-w / 2 - 26, by - 4, w + 52, 9), 5, 5, paint(DEEP))
    c.restore()


def receipt(c, t, W, H):
    mx = W / 2
    sheet = (0, 235, 390, 800)
    sk = 960 / 390

    def place(cx, cy, top):
        return 60 + cx * sk, top + (cy - 235) * sk

    if t < 6.9:
        c.clear(col(CORAL))
        line(c, t, .05, 1.15, "Keep the receipt?", mx, 250, 100, "#ffffff", 700, maxw=960)
        line(c, t, 1.15, 2.75, "Just scan it.", mx, 250, 112, "#ffffff", 700)
        line(c, t, 3.45, 6.9, "Total. Store. Filled in.", mx, 250, 90, "#ffffff", 700, maxw=960)
        leave = io(seg(t, 2.7, 3.4))
        paper_y = 1060 + 1500 * leave + 70 * (1 - outx(seg(t, 0, .5)))
        if t < 3.4:
            receipt_paper(c, t, mx, paper_y, 760, -3.2 + 1.2 * seg(t, 0, 2.7))
        rise = 1 - out3(seg(t, 2.8, 3.6))
        top = 440 + 1300 * rise
        if t >= 2.85:
            crop(c, "en-scan-result", sheet, 60, top, 960, 56)
            vals = [(BOX["scanAmount"], 3.95, (78, 420, 200, 42), "$ 22.60", 74),
                    (BOX["scanStore"], 4.25, (82, 506, 240, 32), "GREEN BASKET MARKET", 36)]
            for box, land, hide, label, size in vals:
                if t < land:
                    x0, y0 = place(hide[0], hide[1], top)
                    px = img("en-scan-result").toarray()[int((box["y"] + 6) * 3), int((box["x"] + box["width"] - 40) * 3)]
                    fill = skia.Paint(Color=skia.ColorSetRGB(int(px[2]), int(px[1]), int(px[0])))
                    c.drawRect(skia.Rect.MakeXYWH(x0, y0, hide[2] * sk, hide[3] * sk), fill)
            for i, (box, land, hide, label, size) in enumerate(vals):
                bx, by = place(box["x"], box["y"], top)
                r = skia.Rect.MakeXYWH(bx, by, box["width"] * sk, box["height"] * sk)
                q = seg(t, land - .85, land)
                if 0 < q < 1:  # value flies from the paper to its field
                    e = io(q)
                    sx, sy = (mx, 1520) if i == 0 else (mx, 640)
                    tx, ty = r.left() + (150 if i == 0 else 320), r.centerY()
                    x = lerp(sx, tx, e) + math.sin(math.pi * e) * (260 if i == 0 else -240)
                    y = lerp(sy, ty, e)
                    f = font(size, 700)
                    w = width(label, f) + 44
                    pill = skia.Rect.MakeXYWH(x - w / 2, y - size * .8, w, size * 1.6)
                    shadow(c, pill, 20, .25, 18, 14)
                    c.drawRoundRect(pill, 20, 20, paint("#ffffff"))
                    text(c, label, x, y, size, DEEP, weight=700)
                glow = seg(t, land, land + .7)
                if 0 < glow < 1:
                    c.drawRoundRect(r.makeOutset(6 + 30 * out3(glow), 6 + 30 * out3(glow)), 28, 28,
                                    paint(CORAL, 1 - glow, Style=skia.Paint.kStroke_Style, StrokeWidth=9))
            press = seg(t, 6.2, 6.65)
            if 0 < press < 1:  # tap on "Apply to Transaction"
                x, y = place(195, 732, top)
                c.drawCircle(x, y, 20 + 140 * out3(press), paint("#ffffff", .75 * (1 - press)))
    elif t < 9.9:  # it lands in the list
        c.clear(col(CREAM))
        line(c, t, 7.0, 9.9, "Saved to your list.", mx, 250, 98, INK, 700, maxw=960)
        p = io(seg(t, 7.6, 8.5))
        region = (lerp(0, 16, p), lerp(0, 540, p), lerp(390, 374, p), lerp(800, 712, p))
        w = lerp(640, 1000, p)
        h = w * (region[3] - region[1]) / (region[2] - region[0])
        rect, k = crop(c, "en-scan-activity", region, mx - w / 2, lerp(380, 1060 - h / 2, p) + 500 * (1 - outx(seg(t, 6.9, 7.4))), w, 44)
        q = seg(t, 8.5, 8.9)
        if q > 0:
            row = skia.Rect.MakeLTRB(rect.left() + 8 * k, rect.top() + (624 - region[1]) * k,
                                     rect.right() - 8 * k, rect.top() + (682 - region[1]) * k)
            c.drawRoundRect(row, 26, 26, paint(DEEP, outx(q), Style=skia.Paint.kStroke_Style, StrokeWidth=7))
    elif t < 11.7:
        c.clear(col(NAVY))
        line(c, t, 9.9, 11.7, "Read on your device.", mx, 910, 94, "#ffffff", 700, maxw=960)
        line(c, t, 10.45, 11.7, "Your photo is never uploaded.", mx, 1050, 52, AMBER, 400, maxw=940)
    else:
        end_card(c, t - 11.7, W, H, 1180)


# ---------------------------------------------------------------- film 3: languages, 1080x1920

LANGS = [("en-lang-home", "In your language.", "English"), ("ru-home", "На вашем языке.", "Русский"),
         ("tj-home", "Ба забони шумо.", "Тоҷикӣ")]


def screen_with_title(c, name, title, label, dy=0.0):
    c.clear(col(CREAM))
    text(c, title, 540, 172, 96, INK, weight=700, maxw=960)
    f = font(40, 700)
    w = width(label, f) + 64
    c.drawRoundRect(skia.Rect.MakeXYWH(540 - w / 2, 262, w, 70), 35, 35, paint(DEEP))
    text(c, label, 540, 297, 40, "#ffffff", weight=700)
    crop(c, name, FULL, 150, 380 + dy, 780, 52)


def wipe(c, p, W, H, draw):
    """Reveal `draw` behind a slanted coral edge crossing left to right."""
    edge = lerp(-420, W + 420, io(p))
    path = skia.Path()
    path.moveTo(-500, 0)
    path.lineTo(edge + 190, 0)
    path.lineTo(edge - 190, H)
    path.lineTo(-500, H)
    path.close()
    c.save()
    c.clipPath(path, True)
    draw()
    c.restore()
    if 0 < p < 1:
        band = skia.Path()
        band.moveTo(edge + 190, 0)
        band.lineTo(edge + 290, 0)
        band.lineTo(edge - 90, H)
        band.lineTo(edge - 190, H)
        band.close()
        c.drawPath(band, paint(CORAL))


def languages(c, t, W, H):
    if t < 9.0:
        steps = [(0.0, 0), (2.3, 1), (4.6, 2)]
        if t < 6.9:
            cur = sum(1 for s, _ in steps[1:] if t >= s + .55)
            rise = 260 * (1 - outx(seg(t, 0, .6))) if cur == 0 else 0
            screen_with_title(c, *LANGS[cur], dy=rise)
            for start, i in steps[1:]:
                p = seg(t, start, start + .55)
                if 0 < p < 1:
                    wipe(c, p, W, H, lambda i=i: screen_with_title(c, *LANGS[i]))
        else:  # the insights page flips through all three on the beat
            i = int((t - 6.9) / .7) % 3
            names = ["en-lang-insights", "ru-insights", "tj-insights"]
            pop = 26 * (1 - outx(seg((t - 6.9) % .7, 0, .3)))
            screen_with_title(c, names[i], LANGS[i][1], LANGS[i][2], dy=pop)
    else:
        c.clear(col(NAVY))
        for k, (s, at, y) in enumerate((("English", 9.0, 730), ("Русский", 9.3, 910), ("Тоҷикӣ", 9.6, 1090))):
            line(c, t, at, 11.0, s, 540, y, 150, "#ffffff" if k != 1 else "#ff8a6b", 700)
        if t >= 11.0:
            end_card(c, t - 11.0, W, H, 1180)


# ---------------------------------------------------------------- render

FILMS = {
    "launch": dict(draw=launch, size=(1920, 1080), dur=19.0, cuts=[2.9, 6.0, 9.0, 13.0, 15.6],
                   fast=[(2.25, 2.9), (6.0, 6.55), (8.95, 9.45), (9.6, 9.98), (10.4, 10.78), (11.2, 11.58), (12.0, 12.38)]),
    "receipt": dict(draw=receipt, size=(1080, 1920), dur=14.5, cuts=[6.9, 9.9, 11.7],
                    fast=[(2.75, 3.6), (3.6, 4.25), (7.6, 8.5)]),
    "languages": dict(draw=languages, size=(1080, 1920), dur=13.5, cuts=[9.0, 11.0],
                      fast=[(2.3, 2.85), (4.6, 5.15)]),
}


def canvas_buffer(size):
    arr = np.zeros((size[1], size[0], 4), dtype=np.uint8)
    return skia.Surface(arr, colorType=skia.kBGRA_8888_ColorType, alphaType=skia.kPremul_AlphaType), arr


def frame(film, buf, t):
    surf, arr = buf
    W, H = film["size"]

    def one(at):
        c = surf.getCanvas()
        c.save()
        film["draw"](c, at, W, H)
        c.restore()
        surf.flushAndSubmit()
        return arr

    if not any(a <= t < b for a, b in film["fast"]):
        return one(t)
    nxt = min([x for x in film["cuts"] if x > t] + [film["dur"]])
    acc = None
    for i in range(6):  # shutter samples never cross a cut
        a = one(min(t + i * (.45 / FPS) / 6, nxt - 1e-4)).astype(np.uint16)
        acc = a if acc is None else acc + a
    return (acc // 6).astype(np.uint8)


def stills(name, times):
    film = FILMS[name]
    surf = canvas_buffer(film["size"])
    d = HERE / "build" / "stills"
    d.mkdir(parents=True, exist_ok=True)
    for t in times:
        arr = frame(film, surf, t)
        skia.Image.fromarray(arr, colorType=skia.kBGRA_8888_ColorType).save(str(d / f"{name}-{t:05.2f}.png"), skia.kPNG)


X264 = ["-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium",
        "-crf", "17", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]
WORKERS = max(1, min(6, (os.cpu_count() or 2) - 2))


def chunk(job):
    name, first, last, path = job
    film = FILMS[name]
    W, H = film["size"]
    proc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{W}x{H}",
                             "-r", str(FPS), "-i", "-", *X264, path], stdin=subprocess.PIPE)
    surf = canvas_buffer((W, H))
    for n in range(first, last):
        proc.stdin.write(frame(film, surf, n / FPS).tobytes())
    proc.stdin.close()
    if proc.wait():
        raise RuntimeError(f"ffmpeg failed for {path}")


def render(name):
    film = FILMS[name]
    OUT.mkdir(exist_ok=True)
    parts = HERE / "build" / "parts"
    parts.mkdir(parents=True, exist_ok=True)
    wav = HERE / "build" / f"{name}.wav"
    sound.make(name, film["dur"], wav)
    total = round(film["dur"] * FPS)
    step = 60  # one-second chunks, so slow passages spread across workers
    jobs = [(name, a, min(a + step, total), str(parts / f"{name}-{a:05d}.mp4")) for a in range(0, total, step)]
    with Pool(WORKERS) as pool:
        pool.map(chunk, jobs, chunksize=1)
    listing = parts / f"{name}.txt"
    listing.write_text("".join(f"file '{Path(j[3]).name}'\n" for j in jobs), encoding="utf-8")
    out = OUT / f"wherediditgo-coral-{name}.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing), "-i", str(wav),
                    "-c:v", "copy", "-af", "loudnorm=I=-14.8:TP=-3:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "192k",
                    "-shortest", "-movflags", "+faststart", str(out)], check=True)
    print(out, flush=True)


if __name__ == "__main__":
    mode, name, *rest = sys.argv[1:]
    if mode == "stills":
        stills(name, [float(x) for x in rest])
    else:
        for n in FILMS if name == "all" else [name]:
            render(n)
