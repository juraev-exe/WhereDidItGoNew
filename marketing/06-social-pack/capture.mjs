/**
 * Real app screens (demo data), dark and light, for the social pack.
 * Needs the dev server:  node marketing/06-social-pack/capture.mjs
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { boot, resetDb, completeOnboarding } from '../../scripts/walk-lib.mjs'
import { seedDemo } from '../05-launch-film/seed.mjs'

const BASE = process.env.WDG_BASE ?? 'http://localhost:5173'
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'build', 'shots')
await fs.mkdir(OUT, { recursive: true })

for (const theme of (process.env.THEMES ?? 'dark,light').split(',')) {
  const { browser, page } = await boot()
  await page.setViewportSize({ width: 390, height: 800 })
  await resetDb(page)
  await completeOnboarding(page)
  await seedDemo(page)
  await page.evaluate(async (value) => {
    const db = await new Promise((res) => {
      indexedDB.open('wherediditgo').onsuccess = (e) => res(e.target.result)
    })
    await new Promise((res) => {
      const tx = db.transaction('meta', 'readwrite')
      tx.objectStore('meta').put({ key: 'theme', value })
      tx.oncomplete = res
    })
    db.close()
  }, theme)

  const settle = (ms = 1500) => page.waitForTimeout(ms)
  const clean = async () => {
    await page.addStyleTag({ content: '[data-sonner-toaster],.backup-nudge{display:none!important} *{caret-color:transparent!important} ::-webkit-scrollbar{display:none}' })
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('p,div,span')) {
        if (el.children.length < 3 && /no backup in a while|day streak/i.test(el.textContent || '') && el.textContent.length < 90) {
          ;(el.closest('[class*="banner"],[class*="notice"],[class*="card"]') || el).style.display = 'none'
        }
      }
    })
    await settle(300)
  }
  const shot = async (name) => {
    await clean()
    await page.screenshot({ path: path.join(OUT, `${theme}-${name}.png`) })
  }
  const open = async (route) => {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' })
    await settle(2000)
  }

  await open('/')
  await shot('home')

  // Quick add, typed one character at a time.
  await page.locator('button.fab').click()
  await settle(900)
  await shot('qa-0')
  const typed = '4.50+12.90'
  for (let i = 1; i <= typed.length; i++) {
    await page.locator('input.amount-input').fill(typed.slice(0, i))
    await settle(150)
    await shot(`qa-${i}`)
  }
  const save = page.locator('button[type="submit"]').last()
  await save.scrollIntoViewIfNeeded()
  await save.click()
  await settle(2200)
  await open('/')
  await shot('home-after')

  for (const [route, name] of [['/activity', 'activity'], ['/budgets', 'budgets'], ['/debts', 'debts'], ['/accounts', 'accounts'], ['/categories', 'categories'], ['/insights', 'insights']]) {
    await open(route)
    await shot(name)
    if (name === 'budgets') {
      await page.getByRole('tab').nth(2).click()
      await settle(900)
      await shot('goals')
    }
    if (name === 'insights') {
      await page.mouse.wheel(0, 520)
      await settle(900)
      await shot('insights-2')
    }
  }
  await browser.close()
  console.log('captured', theme)
}
