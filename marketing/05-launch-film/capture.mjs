/**
 * Captures real app screens (demo data) for the launch film.
 * Needs the dev server running:  WDG_BASE=http://localhost:5173 node marketing/05-launch-film/capture.mjs
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { boot, resetDb, completeOnboarding, BASE } from '../../scripts/walk-lib.mjs'
import { seedDemo } from './seed.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(HERE, 'build', 'shots')
await fs.mkdir(OUT, { recursive: true })

const { browser, page } = await boot()
await page.setViewportSize({ width: 390, height: 800 })
await page.emulateMedia({ colorScheme: 'dark' })
await resetDb(page)
await completeOnboarding(page)

await seedDemo(page)

const meta = {}
const settle = (ms = 1400) => page.waitForTimeout(ms)

/** Hides toasts and the backup reminder, which are noise in a film. */
async function clean() {
  await page.addStyleTag({ content: '[data-sonner-toaster],.backup-nudge{display:none!important} *{caret-color:transparent!important} ::-webkit-scrollbar{display:none}' })
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('p,div,span')) {
      if (el.children.length < 3 && /no backup in a while|day streak/i.test(el.textContent || '') && el.textContent.length < 90) {
        ;(el.closest('[class*="banner"],[class*="notice"],[class*="card"]') || el).style.display = 'none'
      }
    }
  })
}
const shot = async (name) => {
  await clean()
  await page.screenshot({ path: path.join(OUT, `${name}.png`) })
}
const open = async (route) => {
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded' })
  await settle(2000)
  await clean()
}
const centre = async (locator) => {
  const b = await locator.boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}

await open('/')
await shot('home')
meta.bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
meta.fab = await centre(page.locator('button.fab'))

await page.locator('button.fab').click()
await settle(900)
await shot('qa-0')
const amount = page.locator('input.amount-input')
meta.amount = await centre(amount)
const typed = '4.50+12.90'
meta.keys = typed.length
for (let i = 1; i <= typed.length; i++) {
  await amount.fill(typed.slice(0, i))
  await settle(120)
  await shot(`qa-${i}`)
}
const save = page.locator('form.modal-body button[type="submit"], button[type="submit"]').last()
await save.scrollIntoViewIfNeeded()
await settle(400)
await shot('qa-save')
meta.save = await centre(save)
await save.click()
await settle(2200)
await open('/')
await shot('home-after')

await open('/budgets')
await shot('budgets')
await page.getByRole('tab').nth(2).click()
await settle(900)
await shot('goals')
await open('/debts')
await shot('debts')
await open('/insights')
await shot('insights')
await page.mouse.wheel(0, 520)
await settle(900)
await shot('insights-2')

await open('/')
const eye = page.locator('.hide-btn')
meta.eye = await centre(eye)
// Press and hold hides every amount, not just the balance.
await page.mouse.move(...meta.eye)
await page.mouse.down()
await settle(1100)
await page.mouse.up()
await settle(900)
await shot('home-blur')

await fs.writeFile(path.join(OUT, 'meta.js'), `window.__meta(${JSON.stringify(meta)})`)
console.log(JSON.stringify(meta))
await browser.close()
