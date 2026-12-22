/**
 * Renders film.html to MP4 (16:9 and 9:16). Run capture.mjs and music.mjs first.
 *   node marketing/05-launch-film/render.mjs            full render
 *   node marketing/05-launch-film/render.mjs --stills   keyframes only
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const BUILD = path.join(HERE, 'build')
const FPS = 30, SECONDS = 30
const stills = process.argv.includes('--stills')
const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] })

for (const [format, width, height] of [['landscape', 1920, 1080], ['vertical', 1080, 1920]]) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('pageerror', (e) => { throw e })
  await page.goto(`${pathToFileURL(path.join(HERE, 'film.html'))}?format=${format}`)
  await page.evaluate(() => window.ready)
  const frame = async (t) => {
    await page.evaluate((s) => window.seek(s), t)
    return page.screenshot({ type: 'jpeg', quality: 95 })
  }
  if (stills) {
    const times = [2.6, 3.9, 6.4, 9.8, 11.2, 13, 15.5, 18, 20, 22, 25.3, 28.5]
    for (const [i, t] of times.entries()) await fs.writeFile(path.join(BUILD, `${format}-${String(i).padStart(2, '0')}.jpg`), await frame(t))
  } else {
    const file = path.join(HERE, `wherediditgo-launch-${format === 'landscape' ? '16x9' : '9x16'}.mp4`)
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
      '-i', path.join(BUILD, 'music.wav'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', file],
      { stdio: ['pipe', 'inherit', 'inherit'] })
    const done = new Promise((res, rej) => ff.on('close', (c) => (c ? rej(new Error(`ffmpeg ${c}`)) : res())))
    for (let i = 0; i < FPS * SECONDS; i++) {
      if (!ff.stdin.write(await frame(i / FPS))) await new Promise((r) => ff.stdin.once('drain', r))
    }
    ff.stdin.end()
    await done
    console.log('wrote', file)
  }
  await page.close()
}
await browser.close()
