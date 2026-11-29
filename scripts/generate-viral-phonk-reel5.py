"""
Synthesizes Reel #5's 21.0-second 150 BPM Viral Instagram Reels Soundtrack:
"MONTAGEM: WHERE DID IT GO" (Sped-Up Brazilian Phonk / 808 Cowbell Lead + Formant Vocal-Chop
Hook + Distorted 808 Glide Bass + Underwater Intro Filter Sweep + Rapid Beat-Cut Action SFX).

100% CC0 / Royalty-Free original synthesis so Instagram never mutes it, designed to be posted
standalone OR layered at 100% volume with this week's trending Instagram audio at 10% in-app.

Output: productions/wherediditgo-launch/audio/soundtrack-reel5.wav (48kHz, 16-bit stereo)
"""
import math
import struct
import random
import wave
import os

random.seed(505)

SAMPLE_RATE = 48000
DURATION = 21.0
NUM_SAMPLES = int(SAMPLE_RATE * DURATION)

left_buf = [0.0] * NUM_SAMPLES
right_buf = [0.0] * NUM_SAMPLES

def clamp(v, lo=-1.0, hi=1.0):
    return max(lo, min(hi, v))

def add_sound(start_time, duration, gen_fn, pan=0.0, gain=1.0):
    s0 = int(start_time * SAMPLE_RATE)
    n = int(duration * SAMPLE_RATE)
    lm = (1.0 - pan) * 0.707 * gain
    rm = (1.0 + pan) * 0.707 * gain
    for i in range(n):
        idx = s0 + i
        if 0 <= idx < NUM_SAMPLES:
            t = i / SAMPLE_RATE
            v = gen_fn(t, i, n)
            left_buf[idx] += v * lm
            right_buf[idx] += v * rm

# --- Viral Phonk / Montagem Primitives ---

def add_phonk_cowbell(start_time, duration, freq, pan=0.0, gain=0.46, muffled=False):
    # Authentic TR-808 dual-square metallic ratio (1.0 : 1.481) with soft saturation
    f1 = freq
    f2 = freq * 1.481
    def fn(t, i, n):
        w1 = 2.0 * math.pi * f1 * t
        w2 = 2.0 * math.pi * f2 * t
        if muffled:
            osc = math.sin(w1) * 0.7 + math.sin(w2) * 0.4
        else:
            # Square-ish rich harmonics
            osc = (
                math.sin(w1) + 0.33 * math.sin(3.0 * w1)
                + 0.75 * (math.sin(w2) + 0.33 * math.sin(3.0 * w2))
            )
        att = min(1.0, t / 0.004)
        env = math.exp(-t * 11.5) * att
        return math.tanh(osc * 1.45) * env
    add_sound(start_time, duration, fn, pan=pan, gain=gain)

def add_vocal_chop(start_time, duration, pitch_freq, vowel="ah", pan=0.0, gain=0.36):
    # Formant-synthesized vocal chop (F1, F2, F3 resonances)
    formants = {
        "ah": (730.0, 1090.0, 2440.0),
        "ee": (270.0, 2290.0, 3010.0),
        "oh": (570.0, 840.0, 2410.0),
    }[vowel]
    def fn(t, i, n):
        vib = math.sin(2.0 * math.pi * 6.5 * t) * 0.005
        f0 = pitch_freq * (1.0 + vib)
        # Sum harmonics near formants
        sig = math.sin(2.0 * math.pi * f0 * t) * 0.5
        for f_target, amp in zip(formants, [0.55, 0.35, 0.15]):
            h_num = max(1, round(f_target / f0))
            sig += math.sin(2.0 * math.pi * (f0 * h_num) * t) * amp
        att = min(1.0, t / 0.015)
        rel = min(1.0, (duration - t) / 0.04) if t > duration - 0.04 else 1.0
        return math.tanh(sig * 1.2) * att * rel * math.exp(-t * 2.5)
    add_sound(start_time, duration, fn, pan=pan, gain=gain)

def add_distorted_808(start_time, duration, freq, slide_to=None, beat_dur=0.4, gain=0.58):
    def fn(t, i, n):
        p = t / max(0.001, duration)
        cur_f = freq if slide_to is None else (freq + (slide_to - freq) * (p ** 1.6))
        # Pitch punch at very start
        cur_f += 65.0 * math.exp(-t * 38.0)
        w = 2.0 * math.pi * cur_f * t
        raw = math.sin(w) + 0.42 * math.sin(2.0 * w) + 0.18 * math.sin(3.0 * w)
        bp = (t % beat_dur) / beat_dur
        sc = 0.25 + 0.75 * (1.0 - math.exp(-bp * 6.5))
        att = min(1.0, t / 0.008)
        rel = min(1.0, (duration - t) / 0.04) if t > duration - 0.04 else 1.0
        return math.tanh(raw * 1.85) * sc * att * rel
    add_sound(start_time, duration, fn, pan=0.0, gain=gain)

def add_hard_kick(start_time, gain=1.02):
    def fn(t, i, n):
        freq = 42.0 + 160.0 * math.exp(-t * 38.0)
        sub = math.sin(2.0 * math.pi * freq * t) * math.exp(-t * 11.0)
        click = math.sin(2.0 * math.pi * 2400.0 * t) * math.exp(-t * 170.0) * 0.5
        return math.tanh((sub + click) * 1.55)
    add_sound(start_time, 0.34, fn, pan=0.0, gain=gain)

def add_phonk_snare(start_time, gain=0.86):
    def fn(t, i, n):
        tone = math.sin(2.0 * math.pi * 215.0 * t) * math.exp(-t * 28.0) * 0.7
        clap = (random.random() * 2.0 - 1.0) * math.exp(-t * 13.5) * 0.95
        snap = math.sin(2.0 * math.pi * 1250.0 * t) * math.exp(-t * 75.0) * 0.45
        return math.tanh((tone + clap + snap) * 1.35)
    add_sound(start_time, 0.32, fn, pan=0.0, gain=gain)

def add_hat(start_time, open_hat=False, pan=0.0, gain=0.32):
    decay = 14.0 if open_hat else 92.0
    def fn(t, i, n):
        noise = (random.random() * 2.0 - 1.0) * math.exp(-t * decay)
        ring = math.sin(2.0 * math.pi * 8800.0 * t) * 0.28 * math.exp(-t * decay)
        return noise + ring
    add_sound(start_time, 0.22 if open_hat else 0.06, fn, pan=pan, gain=gain)

def add_crash(start_time, gain=0.58):
    def fn(t, i, n):
        env = math.exp(-t * 2.3) * min(1.0, t / 0.006)
        return ((random.random() * 2.0 - 1.0) * 0.8 + math.sin(2.0 * math.pi * 7200.0 * t) * 0.25) * env
    add_sound(start_time, 1.6, fn, pan=-0.2, gain=gain)
    add_sound(start_time + 0.005, 1.6, fn, pan=0.25, gain=gain * 0.9)

# --- Viral Action SFX ---

def sfx_sub_slam(start_time, gain=1.18):
    def fn(t, i, n):
        freq = 32.0 + 130.0 * math.exp(-t * 15.0)
        sub = math.sin(2.0 * math.pi * freq * t) * math.exp(-t * 1.7)
        crackle = (random.random() * 2.0 - 1.0) * math.exp(-t * 32.0) * 0.55
        return math.tanh((sub + crackle) * 1.7)
    add_sound(start_time, 1.4, fn, pan=0.0, gain=gain)

def sfx_whip_cut(start_time, pan_dir=1.0, pitch=1350.0, gain=0.82):
    dur = 0.26
    def fn(t, i, n):
        p = t / dur
        env = math.sin(math.pi * p) ** 1.3
        f = pitch * (0.4 + 1.7 * p)
        return (math.sin(2.0 * math.pi * f * t) * 0.5 + (random.random() * 2.0 - 1.0) * 0.65) * env
    add_sound(start_time, dur, fn, pan=0.55 * pan_dir, gain=gain)

def sfx_riser(start_time, duration=2.2, gain=0.75):
    def fn(t, i, n):
        p = t / duration
        freq = 140.0 + 2100.0 * (p ** 2.4)
        chop = 0.65 + 0.35 * math.sin(2.0 * math.pi * (8.0 + 22.0 * p) * t)
        noise = (random.random() * 2.0 - 1.0) * 0.45 * (p ** 2.0)
        return (math.sin(2.0 * math.pi * freq * t) * 0.7 + noise) * (p ** 1.5) * chop
    add_sound(start_time, duration, fn, pan=0.0, gain=gain)

def sfx_cash_bell(start_time, notes, gain=0.72):
    for idx, f in enumerate(notes):
        def fn(t, i, n, freq=f):
            c = math.sin(2.0 * math.pi * freq * t) + 0.4 * math.sin(2.0 * math.pi * freq * 2.0 * t)
            return c * math.exp(-t * 6.5)
        add_sound(start_time + idx * 0.05, 0.7, fn, pan=-0.4 + idx * 0.22, gain=gain)

# ==============================================================================
# ARRANGE 150 BPM VIRAL MONTAGEM / PHONK ANTHEM (21.0s)
# ==============================================================================
BPM = 150.0
BEAT = 60.0 / BPM  # 0.400s exact! (2 beats = 0.80s, 4 beats = 1.60s, 6 beats = 2.40s!)

# Viral Hook Cowbell Riff in F# minor / D major (F#5=739.99, A5=880.0, B5=987.77, C#6=1108.73, D6=1174.66, E5=659.25)
COWBELL_RIFF = [
    739.99, 739.99, 880.00, 739.99,
    987.77, 880.00, 739.99, 659.25,
    739.99, 739.99, 1108.73, 987.77,
    880.00, 739.99, 659.25, 587.33,
]

VOCAL_VOWELS = ["ah", "ee", "oh", "ah"]

# 1. INTRO HOOK (0.00s - 2.40s = 6 beats): Muffled underwater cowbell teaser + Snare Roll + Riser
sfx_riser(0.05, duration=2.30, gain=0.78)
for step in range(12):
    t_step = step * (BEAT * 0.5)
    f_cb = COWBELL_RIFF[step % len(COWBELL_RIFF)] * 0.5
    add_phonk_cowbell(t_step, 0.18, f_cb, pan=math.sin(step) * 0.3, gain=0.25 + step * 0.02, muffled=True)
    if step >= 6:
        # Accelerating snare build before 2.40s drop
        add_phonk_snare(t_step, gain=0.35 + (step - 6) * 0.10)

# 2. 2.40s (BEAT 6): MASSIVE VIRAL BEAT DROP!
sfx_sub_slam(2.40, gain=1.22)
add_crash(2.40, gain=0.65)

BASS_ROOTS = [46.25, 55.00, 36.71, 41.20]  # F#1, A1, D1, E1

total_beats = int(DURATION / BEAT)  # 52 beats
for b in range(6, total_beats - 1):
    tb = b * BEAT
    rel_b = b - 6
    bar_pos = rel_b % 4
    phrase_i = (rel_b // 4) % len(BASS_ROOTS)
    bass_f = BASS_ROOTS[phrase_i]

    # Relentless 150 BPM Phonk Kick & Snare
    if bar_pos in [0, 2]:
        add_hard_kick(tb, gain=0.98)
    elif bar_pos == 1 and (rel_b % 8 == 5):
        add_hard_kick(tb + BEAT * 0.5, gain=0.84)
    elif bar_pos == 3 and (rel_b % 4 == 3):
        add_hard_kick(tb + BEAT * 0.5, gain=0.80)

    if bar_pos in [1, 3]:
        add_phonk_snare(tb, gain=0.88)

    # Rapid 16th-note trap hi-hat rolls on beat 3
    sub_divs = 4 if bar_pos != 3 else 6
    for s in range(sub_divs):
        ts = tb + s * (BEAT / sub_divs)
        add_hat(ts, open_hat=(s == 2 and bar_pos % 2 == 0), pan=(-0.3 if s % 2 == 0 else 0.3), gain=0.30 if s == 0 else 0.18)

    # Distorted 808 Sub-Bass with octave glide on beat 4
    if bar_pos == 0:
        add_distorted_808(tb, BEAT * 3.0, bass_f, slide_to=None, beat_dur=BEAT, gain=0.56)
    elif bar_pos == 3:
        add_distorted_808(tb, BEAT * 0.95, bass_f, slide_to=bass_f * 1.5, beat_dur=BEAT, gain=0.52)

    # Signature 808 Cowbell Lead Melody (8th notes = every 0.20s!)
    for eighth in range(2):
        te = tb + eighth * (BEAT * 0.5)
        riff_idx = (rel_b * 2 + eighth) % len(COWBELL_RIFF)
        f_note = COWBELL_RIFF[riff_idx]
        add_phonk_cowbell(te, BEAT * 0.48, f_note, pan=math.sin(riff_idx * 0.9) * 0.38, gain=0.44, muffled=False)

    # Formant Vocal-Chop Hook on every beat 1 and 3
    if bar_pos in [0, 2]:
        v_vowel = VOCAL_VOWELS[(rel_b // 2) % len(VOCAL_VOWELS)]
        v_freq = COWBELL_RIFF[(rel_b * 2) % len(COWBELL_RIFF)] * 0.5
        add_vocal_chop(tb, BEAT * 0.85, v_freq, vowel=v_vowel, pan=(-0.35 if bar_pos == 0 else 0.35), gain=0.32)

# --- Synchronized Beat-Cut Action SFX (Every 1.6s = 4 beats!) ---
CUT_TIMES = [2.40, 4.00, 5.60, 7.20, 8.80, 10.40, 12.00, 13.60, 15.20, 16.80]
for idx, tc in enumerate(CUT_TIMES):
    sfx_whip_cut(tc - 0.08, pan_dir=(-1.0 if idx % 2 == 0 else 1.0), pitch=1200.0 + (idx % 4) * 280.0, gain=0.86)
    if idx % 2 == 1:
        sfx_cash_bell(tc + 0.05, [739.99, 1108.73, 1479.98], gain=0.62)

# Finale Stadium Drop at 16.80s (Beat 42)
sfx_riser(15.40, duration=1.35, gain=0.72)
sfx_sub_slam(16.80, gain=1.20)
add_crash(16.80, gain=0.65)
sfx_cash_bell(16.95, [739.99, 880.00, 1108.73, 1479.98, 1760.00], gain=0.78)

# Stereo ping-pong slapback delay (0.20s = 1 eighth note at 150 BPM)
delay_samples = int(0.20 * SAMPLE_RATE)
for i in range(delay_samples, NUM_SAMPLES):
    dl = right_buf[i - delay_samples]
    dr = left_buf[i - delay_samples]
    left_buf[i] += dl * 0.20
    right_buf[i] += dr * 0.20

out_dir = os.path.join(os.getcwd(), "productions", "wherediditgo-launch", "audio")
os.makedirs(out_dir, exist_ok=True)
out_wav = os.path.join(out_dir, "soundtrack-reel5.wav")

peak = max(max(abs(x) for x in left_buf), max(abs(x) for x in right_buf), 1e-6)
norm = 1.08 / peak

with wave.open(out_wav, "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SAMPLE_RATE)
    chunk_size = 8192
    for offset in range(0, NUM_SAMPLES, chunk_size):
        chunk = []
        end = min(offset + chunk_size, NUM_SAMPLES)
        for i in range(offset, end):
            l = math.tanh(left_buf[i] * norm) * 0.95
            r = math.tanh(right_buf[i] * norm) * 0.95
            chunk.extend([int(l * 32767.0), int(r * 32767.0)])
        wf.writeframes(struct.pack(f"<{len(chunk)}h", *chunk))

print(f"Saved Viral 150 BPM Montagem/Phonk Reel #5 soundtrack: {out_wav} (peak={peak:.2f})")
