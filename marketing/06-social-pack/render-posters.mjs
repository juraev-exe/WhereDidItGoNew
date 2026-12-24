/** Renders every poster as 1080x1920 (stories) and 1080x1350 (feed). */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const url = pathToFileURL(path.join(HERE, 'posters.html')).href
const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] })
// LANGS=ru,tj renders those versions; the default is English.
for (const lang of (process.env.LANGS ?? '').split(',')) for (const [format, height] of [['story', 1920], ['feed', 1350]]) {
  const dir = path.join(HERE, 'photos', `${format}-1080x${height}${lang ? `-${lang}` : ''}`)
  await fs.mkdir(dir, { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1080, height } })
  page.on('pageerror', (e) => { throw e })
  await page.goto(url)
  const names = await page.evaluate(() => window.names)
  for (const [i, name] of names.entries()) {
    await page.goto(`${url}?p=${name}&format=${format}${lang ? `&lang=${lang}` : ''}`)
    await page.evaluate(() => window.ready)
    const missing = await page.evaluate(() => [...new Set(window.missing)])
    if (missing.length) throw new Error(`${name} (${lang}): no translation for ${missing.join(' | ')}`)
    await page.screenshot({ path: path.join(dir, `${String(i + 1).padStart(2, '0')}-${name}.png`) })
  }
  await page.close()
}
await browser.close()
console.log('posters done')
