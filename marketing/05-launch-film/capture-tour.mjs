/** Captures every page and sheet for the three tour videos (dev server must be running). */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { boot, resetDb, completeOnboarding, BASE } from '../../scripts/walk-lib.mjs'
import { seedDemo } from './seed.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(HERE, 'build', 'tour')
await fs.mkdir(OUT, { recursive: true })
const { browser, page } = await boot()
await page.setViewportSize({ width: 390, height: 800 })
await page.emulateMedia({ colorScheme: 'dark' })
await resetDb(page)
await completeOnboarding(page)
await seedDemo(page)
await page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('wherediditgo')
  r.onsuccess = () => {
    const tx = r.result.transaction(['accounts', 'categories', 'recurring'], 'readwrite')
    const now = new Date()
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    tx.objectStore('accounts').getAll().onsuccess = (a) => {
      tx.objectStore('categories').getAll().onsuccess = (c) => {
        const cat = (n) => c.target.result.find((x) => x.name === n).id
        ;[['expense', 'Internet', 'Bills', 2500, 5], ['expense', 'Rent', 'Housing', 65000, 1], ['expense', 'Streaming', 'Entertainment', 1200, 12], ['income', 'Salary', 'Salary', 320000, 25]]
          .forEach(([type, note, name, amount, dayOfMonth], i) => tx.objectStore('recurring').put({ id: `rec_${i}`, type, note, amount, dayOfMonth, categoryId: cat(name), accountId: a.target.result[0].id, lastPostedMonth: month, createdAt: now.toISOString() }))
      }
    }
    tx.oncomplete = () => { r.result.close(); res() }
  }
}))

const wait = (ms) => page.waitForTimeout(ms)
const setMeta = (rows) => page.evaluate((rows) => new Promise((res) => {
  const r = indexedDB.open('wherediditgo')
  r.onsuccess = () => {
    const tx = r.result.transaction('meta', 'readwrite')
    for (const [key, value] of Object.entries(rows)) tx.objectStore('meta').put({ key, value })
    tx.oncomplete = () => { r.result.close(); res() }
  }
}), rows)
const clean = () => page.addStyleTag({ content: '[data-sonner-toaster],.backup-nudge{display:none!important} *{caret-color:transparent!important} ::-webkit-scrollbar{display:none}' })
const open = async (route) => {
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded' })
  await wait(1700)
  await clean()
}
const save = async (name) => { await clean(); await page.screenshot({ path: path.join(OUT, `${name}.png`) }) }

/** A tall shot (bottom bar hidden) for scrolling, plus the normal one the bar is cut from. */
async function tall(name) {
  await save(name)
  const extra = await page.evaluate(() => {
    const els = [document.scrollingElement, ...document.querySelectorAll('*')]
    return Math.max(0, ...els.filter((e) => e.clientHeight > 500).map((e) => e.scrollHeight - e.clientHeight))
  })
  await page.setViewportSize({ width: 390, height: 800 + Math.min(extra, 1400) })
  await wait(700)
  const hide = await page.addStyleTag({ content: 'nav{visibility:hidden!important}' })
  await page.screenshot({ path: path.join(OUT, `${name}-tall.png`) })
  await hide.evaluate((e) => e.remove())
  await page.setViewportSize({ width: 390, height: 800 })
}

const failed = []
async function step(name, fn) {
  try { await fn() } catch (e) { failed.push(`${name}: ${e.message.split('\n')[0]}`) }
}
const fab = () => page.locator('button.fab').click().then(() => wait(900))

for (const [name, route] of [['home', '/'], ['activity', '/activity'], ['categories', '/categories'], ['accounts', '/accounts'], ['insights', '/insights'], ['debts', '/debts'], ['settings', '/settings'], ['budgets', '/budgets']]) {
  await step(name, async () => { await open(route); await tall(name) })
}
await step('recurring', async () => { await open('/budgets'); await page.getByRole('tab').nth(1).click(); await wait(800); await save('recurring') })
await step('goals', async () => { await open('/budgets'); await page.getByRole('tab').nth(2).click(); await wait(800); await save('goals') })
await step('catform', async () => { await open('/categories'); await page.locator('.edit-icon').first().click(); await wait(900); await save('catform') })
await step('accountform', async () => { await open('/accounts'); await page.locator('button.card').first().click(); await wait(900); await save('accountform') })
await step('debtform', async () => { await open('/debts'); await page.getByRole('button', { name: /add debt/i }).first().click(); await wait(900); await save('debtform') })
await step('split', async () => {
  await open('/'); await fab(); await page.locator('input.amount-input').fill('64.20')
  await page.locator('.split-toggle-btn').click(); await wait(600)
  const rows = page.locator('input.split-amount-input')
  await rows.nth(0).fill('48.20'); await rows.nth(1).fill('16.00'); await wait(500); await save('split')
})
await step('income', async () => { await open('/'); await fab(); await page.getByRole('tab', { name: 'Income' }).click(); await wait(500); await save('income') })
await step('transfer', async () => { await open('/'); await fab(); await page.getByRole('tab', { name: 'Transfer' }).click(); await wait(500); await save('transfer') })
await step('receipt', async () => { await open('/'); await fab(); await page.locator('.scan-receipt-pill').click(); await wait(1200); await save('receipt') })
await step('sms', async () => { await open('/'); await page.getByRole('button', { name: /ingest bank sms/i }).click(); await wait(900); await save('sms') })
await step('wrapped', async () => { await open('/insights'); await page.locator('.wrapped-launch-banner').click(); await wait(2500); await save('wrapped') })
await step('security', async () => { await open('/settings'); await page.getByText('Security & Privacy').first().click(); await wait(900); await save('security') })
await step('backups', async () => { await open('/settings'); await page.getByText('Backups & Storage').first().click(); await wait(900); await save('backups') })
for (const [name, meta] of [['light', { theme: 'light' }], ['oled', { theme: 'oled' }], ['ru', { theme: 'dark', locale: 'ru' }], ['tj', { locale: 'tj' }]]) {
  await step(name, async () => { await setMeta(meta); await open('/'); await save(name) })
}
console.log(failed.length ? failed.join('\n') : 'all captured')
await browser.close()
