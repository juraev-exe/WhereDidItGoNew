"""Original soundtrack and effects for the coral films. Everything is synthesized here, no samples."""
import wave

import numpy as np

SR = 48000
RNG = np.random.default_rng(7)


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def tt(dur):
    return np.arange(int(dur * SR)) / SR


def put(mix, at, sig, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= len(mix):
        return
    n = min(len(sig), len(mix) - i)
    angle = (pan + 1) * np.pi / 4
    mix[i:i + n, 0] += sig[:n] * gain * np.cos(angle)
    mix[i:i + n, 1] += sig[:n] * gain * np.sin(angle)


def smooth(x, k):
    return np.convolve(x, np.ones(k) / k, mode="same")


def kick():
    t = tt(.3)
    return np.sin(2 * np.pi * (46 * t + 70 / 34 * (1 - np.exp(-34 * t)))) * np.exp(-13 * t)


def clap():
    t = tt(.2)
    n = RNG.standard_normal(len(t))
    n = n - smooth(n, 8)
    env = np.exp(-26 * t) + .7 * np.exp(-90 * np.abs(t - .012))
    return smooth(n, 3) * env


def hat():
    t = tt(.07)
    n = RNG.standard_normal(len(t))
    return (n - smooth(n, 4)) * np.exp(-75 * t)


def pluck(note, dur=.4):
    t = tt(dur)
    f = hz(note)
    return (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) * np.exp(-9 * t)) * np.exp(-9 * t) * np.minimum(1, t / .004)


def pad(notes, dur):
    t = tt(dur)
    s = sum(np.sin(2 * np.pi * hz(n) * t) + .5 * np.sin(2 * np.pi * hz(n) * 1.004 * t) for n in notes)
    return s / len(notes) * np.minimum(1, t / .35) * np.minimum(1, (dur - t) / .3)


def bass(note, dur=.26):
    t = tt(dur)
    f = hz(note)
    return np.tanh(1.6 * np.sin(2 * np.pi * f * t)) * np.exp(-7 * t) * np.minimum(1, t / .006)


def whoosh(dur=.55):
    t = tt(dur)
    n = RNG.standard_normal(len(t))
    lo, hi = smooth(n, 90), smooth(n, 12)
    p = t / dur
    return (lo * (1 - p) + hi * p * .8) * np.sin(np.pi * p) ** 2 * 3


def tick(f=2300):
    t = tt(.04)
    return (np.sin(2 * np.pi * f * t) + .4 * RNG.standard_normal(len(t))) * np.exp(-150 * t)


def pop(f=520):
    t = tt(.16)
    return np.sin(2 * np.pi * f * (t + 1.6 * t * t)) * np.exp(-30 * t)


def chime(mix, at, notes, gain=.14):
    for i, n in enumerate(notes):
        t = tt(1.3)
        put(mix, at + i * .07, (np.sin(2 * np.pi * hz(n) * t) + .2 * np.sin(2 * np.pi * hz(n) * 2.01 * t)) * np.exp(-3.6 * t),
            gain, -.3 + .3 * i)


def scan(mix, at, dur):
    t = tt(dur)
    p = t / dur
    s = np.sin(2 * np.pi * (380 * t + 420 * t * p)) * (0.6 + .4 * np.sin(2 * np.pi * 28 * t))
    put(mix, at, s * np.sin(np.pi * p) ** .5, .055)


# chords (midi), bass root, tempo, groove window
STYLE = {
    "launch": dict(bpm=120, chords=[[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], groove=(2.9, 15.6), arp=[0, 1, 2, 1, 2, 0, 1, 2]),
    "receipt": dict(bpm=104, chords=[[62, 65, 69], [58, 62, 65], [65, 69, 72], [60, 64, 67]], groove=(2.75, 11.7), arp=[0, 2, 1, 2, 0, 1, 2, 1]),
    "languages": dict(bpm=104, chords=[[55, 59, 62], [52, 55, 59], [48, 52, 55], [50, 54, 57]], groove=(2.3, 11.0), arp=[2, 1, 0, 1, 2, 0, 2, 1]),
}


def make(name, dur, path):
    st = STYLE[name]
    mix = np.zeros((int(dur * SR), 2))
    beat = 60 / st["bpm"]
    bar = beat * 4
    a, b = st["groove"]
    for i in range(int(dur / bar) + 1):
        chord = st["chords"][i % 4]
        put(mix, i * bar, pad(chord, bar + .25), .075)
    step = 0
    at = 0.0
    while at < dur - .9:
        chord = st["chords"][int(at / bar) % 4]
        put(mix, at, pluck(chord[st["arp"][step % 8]] + 12), .08, .35 if step % 2 else -.35)
        if a <= at < b - .05:
            if step % 2 == 0:
                put(mix, at, kick(), .42)
                put(mix, at, bass(chord[0] - 24), .2)
            else:
                put(mix, at, hat(), .05, .25)
                put(mix, at, bass(chord[0] - 24), .1)
            if step % 8 in (2, 6):
                put(mix, at, clap(), .12)
        step += 1
        at = step * beat / 2

    if name == "launch":
        for i in range(9):
            put(mix, .15 + i * .22, pop(380 + i * 45), .11, (-1) ** i * .6)
        for at in (2.4, 5.8, 8.8, 9.6, 10.4, 11.2, 12.0):
            put(mix, at, whoosh(), .16)
        for i in range(10):
            put(mix, 3.38 + i * .13, tick(1900 + 60 * i), .12)
        chime(mix, 4.78, [72, 76, 81])
        put(mix, 7.3, pop(300), .2)
        for at in (13.0, 13.8, 14.6):
            put(mix, at, kick(), .55)
            put(mix, at, tick(1400), .12)
        chime(mix, 15.7, [69, 76, 81], .17)
    elif name == "receipt":
        scan(mix, .15, 1.75)
        put(mix, 1.0, tick(), .2)
        put(mix, 1.75, tick(2600), .2)
        for at in (2.75, 3.1, 3.4, 6.8):
            put(mix, at, whoosh(), .15)
        chime(mix, 3.95, [74, 81], .15)
        chime(mix, 4.25, [77, 86], .13)
        put(mix, 6.25, tick(1500), .3)
        put(mix, 7.6, whoosh(.9), .13)
        chime(mix, 8.5, [72, 77, 81], .14)
        put(mix, 9.9, kick(), .5)
        chime(mix, 11.8, [69, 74, 81], .17)
    else:
        for at in (2.2, 4.5, 8.95):
            put(mix, at, whoosh(.7), .2)
        for i in range(3):
            put(mix, 6.9 + i * .7, pop(420 + i * 130), .2, -.5 + i * .5)
        for i, at in enumerate((9.0, 9.3, 9.6)):
            put(mix, at, pop(360 + i * 160), .22, -.4 + i * .4)
        chime(mix, 11.1, [67, 74, 79], .17)

    fade = np.minimum(1, (dur - np.arange(len(mix)) / SR) / 1.1)
    mix *= fade[:, None]
    mix = np.tanh(mix * 1.1) * .85
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((mix * 32767).astype("<i2").tobytes())
