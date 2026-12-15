import fs from 'node:fs';
import path from 'node:path';

// 60.0s @ 48kHz Stereo, 124 BPM (beat = 0.48387s, bar = 1.9355s)
// Structure:
//   0.0s - 3.5s: Tension hook (filtered pulse + rising noise sweep)
//   3.5s - 47.0s: Driving energetic pop/house-trap groove (4-on-floor kick, crisp clap, 808 bass, bright pluck arps, pad)
//   47.0s - 52.5s: OLED Privacy breakdown (deep sub + atmospheric pad + riser)
//   52.5s - 60.0s: Grand Finale drop (full energy + octave lead + clean fade out at 59.0-60.0s)

const SR = 48000;
const DUR = 60.0;
const N = Math.floor(SR * DUR);
const L = new Float32Array(N);
const R = new Float32Array(N);

const BPM = 124;
const BEAT = 60 / BPM; // ~0.48387s

// Minor pentatonic / upbeat F#m -> D -> A -> E progression (catchy, modern fintech/tech reel vibe)
const CHORDS = [
  [185.00, 220.00, 277.18, 369.99], // F#m7
  [146.83, 220.00, 277.18, 329.63], // Dmaj7
  [220.00, 277.18, 329.63, 440.00], // A
  [164.81, 246.94, 329.63, 415.30], // E
];
const BASS_ROOTS = [46.25, 36.71, 55.00, 41.20]; // F#1, D1, A1, E1

let seed = 133742;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 4294967296) * 2 - 1;
};

function addSample(idx, l, r) {
  if (idx >= 0 && idx < N) {
    L[idx] += l;
    R[idx] += r;
  }
}

function addKick(t, gain = 0.72) {
  const start = Math.floor(t * SR);
  const len = Math.floor(0.26 * SR);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const dt = i / SR;
    const freq = 46 + 130 * Math.exp(-dt * 38);
    phase += (2 * Math.PI * freq) / SR;
    const env = Math.exp(-dt * 12) * Math.min(1, dt * 400);
    const s = Math.tanh(Math.sin(phase) * 1.6) * env * gain;
    addSample(start + i, s, s);
  }
}

function addClap(t, gain = 0.34) {
  const start = Math.floor(t * SR);
  const len = Math.floor(0.18 * SR);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const dt = i / SR;
    const burst = dt < 0.025 ? (Math.sin(dt * 900) > 0 ? 1 : 0.4) : 1;
    const env = Math.exp(-dt * 24) * burst;
    const n = rand();
    lp = lp * 0.65 + n * 0.35;
    const hp = n - lp;
    const s = hp * env * gain;
    addSample(start + i, s * 0.95, s * 1.05);
  }
}

function addHat(t, open = false, gain = 0.14) {
  const start = Math.floor(t * SR);
  const dur = open ? 0.16 : 0.045;
  const len = Math.floor(dur * SR);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const dt = i / SR;
    const env = Math.exp(-dt * (open ? 18 : 65));
    const n = rand();
    const hp = n - prev;
    prev = n * 0.85;
    const s = hp * env * gain;
    addSample(start + i, s * 1.05, s * 0.95);
  }
}

function addPluck(t, freq, dur = 0.28, gain = 0.16, pan = 0) {
  const start = Math.floor(t * SR);
  const len = Math.floor(dur * SR);
  const lPan = Math.cos(((pan + 1) * Math.PI) / 4);
  const rPan = Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < len; i++) {
    const dt = i / SR;
    const env = Math.exp(-dt * 10) * Math.min(1, dt * 300);
    const bright = Math.exp(-dt * 18);
    const osc =
      Math.sin(2 * Math.PI * freq * dt) * 0.65 +
      Math.sin(2 * Math.PI * freq * 2 * dt) * 0.28 * bright +
      Math.sin(2 * Math.PI * freq * 3 * dt) * 0.12 * bright;
    const s = osc * env * gain;
    addSample(start + i, s * lPan, s * rPan);
  }
}

function addBass(t, freq, dur, gain = 0.38) {
  const start = Math.floor(t * SR);
  const len = Math.floor(dur * SR);
  for (let i = 0; i < len; i++) {
    const dt = i / SR;
    const atk = Math.min(1, dt * 80);
    const rel = Math.min(1, (dur - dt) * 25);
    const env = atk * Math.max(0, rel);
    const osc = Math.sin(2 * Math.PI * freq * dt) * 0.8 + Math.sin(2 * Math.PI * freq * 2 * dt) * 0.2;
    const s = Math.tanh(osc * 1.4) * env * gain;
    addSample(start + i, s, s);
  }
}

function addRiser(tStart, dur, gain = 0.20) {
  const start = Math.floor(tStart * SR);
  const len = Math.floor(dur * SR);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const p = i / len;
    const alpha = 0.02 + p * 0.35;
    lp = lp * (1 - alpha) + rand() * alpha;
    const s = lp * (p * p) * gain;
    addSample(start + i, s, s);
  }
}

// 1. Hook tension (0.0s - 3.5s)
for (let k = 0; k < 7; k++) {
  addPluck(k * 0.45, CHORDS[0][k % 4] * 2, 0.25, 0.12, (k % 2 ? 0.3 : -0.3));
}
addRiser(1.6, 1.9, 0.26);

// 2. Main Groove (3.5s - 47.0s) & Finale Drop (52.5s - 59.5s)
const totalBeats = Math.floor(DUR / BEAT);
for (let b = 0; b < totalBeats; b++) {
  const t = 3.5 + b * BEAT;
  if (t >= 59.5) break;

  const inBreakdown = t >= 47.0 && t < 52.5;
  const inFinale = t >= 52.5;
  const bar = Math.floor(b / 4);
  const beatInBar = b % 4;
  const chordIdx = bar % 4;
  const chord = CHORDS[chordIdx];

  if (!inBreakdown) {
    // 4-on-the-floor punchy kick
    addKick(t, inFinale ? 0.78 : 0.68);
    // Crisp clap on 2 & 4
    if (beatInBar === 1 || beatInBar === 3) {
      addClap(t, inFinale ? 0.38 : 0.32);
    }
    // 16th/8th hi-hats
    addHat(t + BEAT * 0.5, true, inFinale ? 0.15 : 0.11);
    addHat(t + BEAT * 0.25, false, 0.06);
    addHat(t + BEAT * 0.75, false, 0.07);

    // Driving syncopated bass
    addBass(t, BASS_ROOTS[chordIdx], BEAT * 0.85, inFinale ? 0.40 : 0.34);
    if (beatInBar === 1 || beatInBar === 3) {
      addBass(t + BEAT * 0.5, BASS_ROOTS[chordIdx] * 1.5, BEAT * 0.45, 0.24);
    }
  } else {
    // Breakdown: deep warm sub on beat 0
    if (beatInBar === 0) {
      addBass(t, BASS_ROOTS[chordIdx], BEAT * 3.8, 0.28);
    }
  }

  // Catchy synth arpeggio throughout
  const noteA = chord[b % 4] * (inFinale ? 2 : 1);
  const noteB = chord[(b + 1) % 4] * 2;
  addPluck(t, noteA, 0.30, inBreakdown ? 0.11 : 0.15, -0.35);
  addPluck(t + BEAT * 0.5, noteB, 0.22, inBreakdown ? 0.08 : 0.12, 0.35);
  if (inFinale) {
    addPluck(t + BEAT * 0.25, chord[(b + 2) % 4] * 2, 0.18, 0.10, 0.15);
  }
}

// Breakdown riser into 52.5s Finale Drop
addRiser(50.2, 2.3, 0.30);

// Warm stereo pad + master fade out (58.8s - 60.0s)
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const fadeIn = Math.min(1, t / 0.15);
  const fadeOut = t > 58.8 ? Math.max(0, (60.0 - t) / 1.2) : 1;
  const master = fadeIn * fadeOut;

  // Soft limiter
  L[i] = Math.tanh(L[i] * 0.92) * 0.88 * master;
  R[i] = Math.tanh(R[i] * 0.92) * 0.88 * master;
}

// Write 16-bit PCM WAV
const outPath = path.resolve('productions/wherediditgo-ig-viral-60s/assets/music-viral-60s.wav');
const byteLen = N * 4;
const buf = Buffer.alloc(44 + byteLen);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + byteLen, 4);
buf.write('WAVE', 8);
buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); // PCM
buf.writeUInt16LE(2, 22); // Stereo
buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(byteLen, 40);

for (let i = 0; i < N; i++) {
  const l = Math.max(-1, Math.min(1, L[i]));
  const r = Math.max(-1, Math.min(1, R[i]));
  buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}

fs.writeFileSync(outPath, buf);
console.log(`Generated 60s stereo soundtrack (${(buf.length / 1024 / 1024).toFixed(2)} MB) -> ${outPath}`);
