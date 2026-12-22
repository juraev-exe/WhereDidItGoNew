/**
 * Voiceover (edge-tts through uvx; sends the script text to Microsoft), music, and rendering for the three tour videos.
 *   node marketing/05-launch-film/render-tour.mjs            full render
 *   node marketing/05-launch-film/render-tour.mjs --stills   one frame per scene
 */
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import videos from './tour-scenes.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const BUILD = path.join(HERE, 'build', 'tour')
const run = promisify(execFile)
const FPS = 30, SR = 44100, BEAT = 60 / 100
const VOICE = 'en-US-AndrewNeural'
const stills = process.argv.includes('--stills')
// --audio replaces the soundtrack of already rendered videos, keeping their picture.
const audioOnly = process.argv.includes('--audio')
await fs.mkdir(BUILD, { recursive: true })

/* Original music (chords, bass, arpeggio, drums) and transition effects, no samples. */
function beat(total, cuts) {
  const mix = new Float64Array(Math.ceil(total * SR))
  let seed = 11
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  const add = (at, dur, fn) => {
    const start = Math.floor(at * SR)
    for (let i = 0; i < dur * SR && start + i < mix.length; i++) mix[start + i] += fn(i / SR)
  }
  const kick = (at, v) => add(at, 0.3, (t) => v * Math.exp(-t * 13) * Math.sin(2 * Math.PI * (46 * t + 2.6 * (1 - Math.exp(-t * 32)))))
  for (let step = 0; (step * BEAT) / 4 < total - 0.5; step++) {
    const at = (step * BEAT) / 4, s = step % 16
    if ([0, 7, 10].includes(s)) kick(at, s ? 0.32 : 0.5)
    if (s === 4 || s === 12) { let lp = 0; add(at, 0.18, (t) => { const n = noise(); lp += (n - lp) * 0.3; return 0.22 * Math.exp(-t * 24) * (n - lp * 0.6) }) }
    if (s % 2 === 0) add(at, 0.05, (t) => (s % 4 === 2 ? 0.07 : 0.04) * Math.exp(-t * 95) * noise())
  }
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)
  const sine = (f, t) => Math.sin(2 * Math.PI * f * t)
  const chords = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]] // Am F C G
  for (let bar = 0; bar * BEAT * 4 < total; bar++) {
    const at = bar * BEAT * 4, len = BEAT * 4, chord = chords[bar % 4]
    for (const n of chord) {
      add(at, len + 0.3, (t) => Math.min(1, t / 0.5) * Math.min(1, (len + 0.3 - t) / 0.35) * 0.05 * (sine(hz(n), t) + 0.5 * sine(hz(n) * 1.004, t) + 0.15 * sine(hz(n) * 2, t)))
    }
    for (let e = 0; e < 8; e++) {
      const when = at + (e * BEAT) / 2
      const n = chord[[0, 1, 2, 1, 2, 0, 2, 1][e]] + (bar % 8 >= 4 && e % 4 === 2 ? 24 : 12)
      add(when, 0.5, (t) => 0.09 * Math.exp(-t * 8) * (sine(hz(n), t) + 0.3 * sine(hz(n) * 3, t)))
      if (e % 2 === 0 || e === 3) add(when, 0.4, (t) => 0.13 * Math.exp(-t * 6) * sine(hz(chord[0] - 24), t))
    }
  }
  for (const cut of cuts) {
    let low = 0
    add(Math.max(0, cut - 0.25), 0.5, (t) => { low += (noise() - low) * (0.03 + t * 0.25); return 0.28 * Math.sin((Math.PI * t) / 0.5) ** 2 * low })
  }
  const data = Buffer.alloc(44 + mix.length * 2)
  data.write('RIFF', 0); data.writeUInt32LE(36 + mix.length * 2, 4); data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22)
  data.writeUInt32LE(SR, 24); data.writeUInt32LE(SR * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34)
  data.write('data', 36); data.writeUInt32LE(mix.length * 2, 40)
  mix.forEach((v, i) => data.writeInt16LE(Math.round(Math.tanh(v) * Math.min(1, (total - i / SR) / 1.5) * 30000), 44 + i * 2))
  return data
}

/** The voice service sometimes drops a request, so try a few times. */
async function speak(text, file) {
  for (let attempt = 1; ; attempt++) {
    try {
      // Write aside first, so a dropped connection never leaves a half file that looks finished.
      await run('uvx', ['edge-tts@7.4.2', '--voice', VOICE, '--rate=+4%', '--text', text, '--write-media', `${file}.part`])
      return await fs.rename(`${file}.part`, file)
    } catch (error) {
      if (attempt === 10) throw new Error(`Voice service failed for: ${text}\n${error.stderr?.slice(-300)}`)
      await new Promise((r) => setTimeout(r, attempt * 5000))
    }
  }
}

/** Speaks each line, times the scenes to the speech, and mixes voice over the ducked beat. */
async function prepare(video) {
  let at = 0
  const voices = []
  const scenes = []
  for (const [i, scene] of video.scenes.entries()) {
    const file = path.join(BUILD, `${video.slug}-${i}-${createHash('sha1').update(VOICE + scene.say).digest('hex').slice(0, 8)}.mp3`)
    await fs.access(file).catch(() => speak(scene.say, file))
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])
    // Scrolling and typing scenes need a little longer to read on screen.
    const dur = Math.round(Math.max(Number(stdout) + 0.35, scene.typing || scene.scroll ? 4.6 : 3) * FPS) / FPS + (scene.end ? 1.2 : 0)
    voices.push({ file, at: at + 0.15 })
    scenes.push({ ...scene, start: at, dur })
    at += dur
  }
  await fs.writeFile(path.join(BUILD, `plan-${video.slug}.js`), `window.__plan(${JSON.stringify({ kicker: video.kicker, total: at, scenes })})`)
  const drums = path.join(BUILD, `beat-${video.slug}.wav`)
  await fs.writeFile(drums, beat(at, scenes.slice(1).map((s) => s.start)))
  const audio = path.join(BUILD, `audio-${video.slug}.wav`)
  const delays = voices.map((v, i) => `[${i + 1}]aresample=44100,adelay=${Math.round(v.at * 1000)}:all=1[v${i}]`).join(';')
  const graph = `${delays};${voices.map((_, i) => `[v${i}]`).join('')}amix=inputs=${voices.length}:normalize=0,apad,asplit[vo][key];`
    + `[0]volume=0.6[bed];[bed][key]sidechaincompress=threshold=0.02:ratio=6:attack=15:release=350[duck];`
    + `[duck][vo]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11`
  await run('ffmpeg', ['-v', 'error', '-y', '-i', drums, ...voices.flatMap((v) => ['-i', v.file]), '-filter_complex', graph, '-ar', '48000', '-t', String(at), audio])
  const quiet = path.join(BUILD, `quiet-${video.slug}.wav`)
  await run('ffmpeg', ['-v', 'error', '-y', '-i', drums, '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', '48000', quiet])
  return { total: at, scenes, audio, quiet }
}

const prepared = []
for (const video of videos) prepared.push(await prepare(video))
console.log(videos.map((v, i) => `${v.slug}: ${prepared[i].total.toFixed(1)}s`).join(', '))

if (audioOnly) {
  for (const [i, video] of videos.entries()) {
    for (const size of ['9x16', '16x9']) {
      for (const [suffix, track] of [['', prepared[i].audio], ['-novoice', prepared[i].quiet]]) {
        const file = path.join(HERE, `tour-${video.slug}-${size}${suffix}.mp4`)
        const next = path.join(BUILD, 'remux.mp4')
        await run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-i', track, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', next])
        await fs.copyFile(next, file)
        console.log('new soundtrack', path.basename(file))
      }
    }
  }
  process.exit(0)
}

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] })
async function render(video, { total, scenes, audio, quiet }, format, width, height) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('pageerror', (e) => { throw e })
  await page.goto(`${pathToFileURL(path.join(HERE, 'tour.html'))}?video=${video.slug}&format=${format}`)
  await page.evaluate(() => window.ready)
  const frame = async (t) => {
    await page.evaluate((s) => window.seek(s), t)
    return page.screenshot({ type: 'jpeg', quality: 94 })
  }
  if (stills) {
    for (const [i, s] of scenes.entries()) {
      await fs.writeFile(path.join(BUILD, `still-${format}-${video.slug}-${String(i).padStart(2, '0')}.jpg`), await frame(s.start + s.dur * 0.7))
    }
  } else {
    const file = path.join(HERE, `tour-${video.slug}-${format === 'landscape' ? '16x9' : '9x16'}.mp4`)
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-i', audio,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', file],
      { stdio: ['pipe', 'inherit', 'inherit'] })
    const done = new Promise((res, rej) => ff.on('close', (c) => (c ? rej(new Error(`ffmpeg ${c}`)) : res())))
    for (let i = 0; i < Math.round(total * FPS); i++) {
      if (!ff.stdin.write(await frame(i / FPS))) await new Promise((r) => ff.stdin.once('drain', r))
    }
    ff.stdin.end()
    await done
    // Same picture, music without the voice, for posting with your own voice or none.
    await run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-i', quiet, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', file.replace('.mp4', '-novoice.mp4')])
    console.log('wrote', path.basename(file))
  }
  await page.close()
}

for (const [format, width, height] of [['vertical', 1080, 1920], ['landscape', 1920, 1080]]) {
  await Promise.all(videos.map((v, i) => render(v, prepared[i], format, width, height)))
}
await browser.close()
