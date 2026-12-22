/** Synthesizes the soundtrack (original, no samples) with effects timed to film.html. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SR = 44100, LEN = 30, BEAT = 0.5 // 120 BPM
const mix = new Float64Array(SR * LEN)
let seed = 7
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1

function add(at, dur, fn) {
  const start = Math.floor(at * SR)
  for (let i = 0; i < dur * SR && start + i < mix.length; i++) mix[start + i] += fn(i / SR)
}
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)
const sine = (f, t) => Math.sin(2 * Math.PI * f * t)

// Am  F  C  G, two seconds each
const chords = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]]
for (let bar = 0; bar * 2 < LEN; bar++) {
  const at = bar * 2
  const chord = chords[bar % 4]
  for (const n of chord) {
    add(at, 2.3, (t) => Math.min(1, t / 0.4) * Math.min(1, (2.3 - t) / 0.3) * 0.045 * (sine(hz(n), t) + 0.5 * sine(hz(n) * 1.004, t) + 0.2 * sine(hz(n) * 2, t)))
  }
  if (at < 4) continue
  const groove = at < 26
  for (let s = 0; s < 8; s++) {
    const when = at + s * BEAT / 2
    const n = chord[[0, 1, 2, 1, 2, 0, 1, 2][s]] + 12
    add(when, 0.35, (t) => 0.07 * Math.exp(-t * 11) * (sine(hz(n), t) + 0.3 * sine(hz(n) * 3, t)))
    if (!groove) continue
    if (s % 2 === 0) add(when, 0.25, (t) => 0.42 * Math.exp(-t * 16) * sine(48 + 70 * Math.exp(-t * 30), t))
    else add(when, 0.06, (t) => 0.06 * Math.exp(-t * 90) * noise())
    if (s === 2 || s === 6) add(when, 0.15, (t) => 0.13 * Math.exp(-t * 30) * noise())
    add(when, 0.22, (t) => 0.11 * Math.exp(-t * 8) * sine(hz(chord[0] - 24), t))
  }
}

const pop = (at, f) => add(at, 0.18, (t) => 0.16 * Math.exp(-t * 28) * sine(f * (1 + t * 2), t))
const click = (at) => add(at, 0.05, (t) => 0.22 * Math.exp(-t * 140) * (noise() * 0.5 + sine(2100, t)))
const whoosh = (at) => {
  let low = 0
  add(at, 0.5, (t) => { low += (noise() - low) * (0.03 + t * 0.25); return 0.3 * Math.sin(Math.PI * t / 0.5) ** 2 * low })
}
for (let i = 0; i < 8; i++) pop(0.25 + i * 0.2, 420 + i * 55)
;[3.6, 4.3, 6.15, 14.45, 16.95, 18.95, 20.95, 22.95, 26.2].forEach(whoosh)
;[6.0, 11.45, 23.9].forEach(click)
for (let i = 0; i < 10; i++) click(7.9 + i * 0.2)
;[[12.05, 72], [12.17, 76], [12.29, 81], [26.6, 69], [26.6, 76], [26.6, 84]].forEach(([at, n]) =>
  add(at, 1.6, (t) => 0.1 * Math.exp(-t * 3) * sine(hz(n), t)))

// Soft clip, fade out, write 16-bit mono WAV.
const data = Buffer.alloc(44 + mix.length * 2)
data.write('RIFF', 0); data.writeUInt32LE(36 + mix.length * 2, 4); data.write('WAVEfmt ', 8)
data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22)
data.writeUInt32LE(SR, 24); data.writeUInt32LE(SR * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34)
data.write('data', 36); data.writeUInt32LE(mix.length * 2, 40)
for (let i = 0; i < mix.length; i++) {
  const fade = Math.min(1, (LEN - i / SR) / 1.8)
  data.writeInt16LE(Math.round(Math.tanh(mix[i] * 1.2) * fade * 30000), 44 + i * 2)
}
fs.mkdirSync(path.join(HERE, 'build'), { recursive: true })
fs.writeFileSync(path.join(HERE, 'build', 'music.wav'), data)
console.log('music.wav written')
