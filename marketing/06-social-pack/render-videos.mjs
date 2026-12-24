/**
 * Renders the films to MP4 with an original synthesized soundtrack.
 *   node marketing/06-social-pack/render-videos.mjs            full render
 *   node marketing/06-social-pack/render-videos.mjs --stills   one contact sheet per film
 */
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const BUILD = path.join(HERE, 'build')
const OUT = path.join(HERE, 'videos')
fs.mkdirSync(OUT, { recursive: true })
const FPS = 30
const stills = process.argv.includes('--stills')
const only = process.argv.slice(2).find((a) => !a.startsWith('--'))

/** Drums, bass and pad at 112 BPM, plus sound effects on the film's cues. All generated here. */
function soundtrack(file, seconds, cues, key) {
  const SR = 44100, BEAT = 60 / 112
  const buf = new Float64Array(Math.ceil(SR * seconds))
  let seed = 7
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  const sine = (f, t) => Math.sin(2 * Math.PI * f * t)
  const hz = (m) => 440 * 2 ** ((m + key - 69) / 12)
  const add = (at, dur, fn) => {
    const start = Math.floor(at * SR)
    for (let i = 0; i < dur * SR && start + i < buf.length; i++) if (start + i >= 0) buf[start + i] += fn(i / SR)
  }
  const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 59, 64], [55, 59, 62, 64]]
  const BAR = BEAT * 4
  for (let b = 0; b * BAR < seconds; b++) {
    const at = b * BAR, ch = chords[b % 4]
    for (const n of ch) add(at, BAR, (t) => Math.min(1, t / 0.2) * Math.min(1, (BAR - t) / 0.2) * 0.03 * (sine(hz(n), t) + 0.4 * sine(hz(n) * 1.005, t)))
    for (let s = 0; s < 8; s++) {
      const when = at + (s * BEAT) / 2
      if (s % 4 === 0) add(when, 0.25, (t) => 0.5 * Math.exp(-t * 16) * sine(50 + 90 * Math.exp(-t * 30), t))
      if (s % 4 === 2) add(when, 0.14, (t) => 0.13 * Math.exp(-t * 30) * noise())
      add(when, 0.05, (t) => (s % 2 ? 0.06 : 0.03) * Math.exp(-t * 90) * noise())
      if ([0, 3, 6].includes(s)) add(when, 0.3, (t) => 0.16 * Math.exp(-t * 7) * sine(hz(ch[0] - 24), t))
      add(when, 0.25, (t) => 0.035 * Math.exp(-t * 14) * sine(hz(ch[(s * 3) % 4] + 12), t))
    }
  }
  for (const c of cues.whoosh) add(c - 0.25, 0.45, (t) => 0.12 * Math.sin((Math.PI * t) / 0.45) ** 3 * noise())
  for (const c of cues.tick) add(c, 0.06, (t) => 0.2 * Math.exp(-t * 80) * sine(1900, t))
  for (const c of cues.ding) add(c, 1.2, (t) => 0.16 * Math.exp(-t * 4) * (sine(1318.5, t) + 0.6 * sine(1975.5, t)))

  const wav = Buffer.alloc(44 + buf.length * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + buf.length * 2, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(buf.length * 2, 40)
  const fade = SR * 1.2
  buf.forEach((v, i) => wav.writeInt16LE(Math.round(Math.tanh(v * Math.min(1, (buf.length - i) / fade)) * 30000), 44 + i * 2))
  fs.writeFileSync(file, wav)
}

const films = [
  ['1-launch-9x16', 'film-launch.html', 1080, 1920, 'vertical', 0],
  ['1-launch-16x9', 'film-launch.html', 1920, 1080, 'landscape', 0],
  ['2-seven-things-9x16', 'film-list.html', 1080, 1920, 'vertical', 2],
  ['3-two-phones-4x5', 'film-phones.html', 1080, 1350, 'feed', -3],
]

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] })
// LANGS=ru,tj renders those versions; the default is English.
const jobs = (process.env.LANGS ?? '').split(',').flatMap((lang) => films.map(([name, ...rest]) => [lang ? `${name}-${lang}` : name, ...rest, lang]))
for (const [name, html, width, height, format, key, lang] of jobs) {
  if (only && !name.includes(only)) continue
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('pageerror', (e) => { throw e })
  await page.goto(`${pathToFileURL(path.join(HERE, html))}?format=${format}${lang ? `&lang=${lang}` : ''}`)
  await page.evaluate(() => window.ready)
  const { seconds, cues } = await page.evaluate(() => ({ seconds: window.DURATION, cues: window.cues }))
  const frame = async (t) => {
    await page.evaluate((s) => window.seek(s), t)
    return page.screenshot({ type: 'jpeg', quality: 94 })
  }
  if (stills) {
    const dir = path.join(BUILD, name)
    fs.mkdirSync(dir, { recursive: true })
    for (let i = 0; i < 12; i++) fs.writeFileSync(path.join(dir, `${String(i).padStart(2, '0')}.jpg`), await frame(((i + 0.7) / 12) * seconds))
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(dir, '%02d.jpg'), '-vf', 'scale=360:-1,tile=6x2:padding=6:color=red', '-frames:v', '1', path.join(BUILD, `${name}.jpg`)])
  } else {
    const wav = path.join(BUILD, `${name}.wav`)
    soundtrack(wav, seconds, cues, key)
    const file = path.join(OUT, `wherediditgo-${name}.mp4`)
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-i', wav,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p',
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', file],
      { stdio: ['pipe', 'inherit', 'inherit'] })
    const done = new Promise((res, rej) => ff.on('close', (c) => (c ? rej(new Error(`ffmpeg ${c}`)) : res())))
    for (let i = 0; i < Math.round(FPS * seconds); i++) {
      if (!ff.stdin.write(await frame(i / FPS))) await new Promise((r) => ff.stdin.once('drain', r))
    }
    ff.stdin.end()
    await done
    console.log('wrote', file)
  }
  const missing = await page.evaluate(() => [...new Set(window.missing)])
  if (missing.length) throw new Error(`${name}: no translation for ${missing.join(' | ')}`)
  await page.close()
}
await browser.close()
