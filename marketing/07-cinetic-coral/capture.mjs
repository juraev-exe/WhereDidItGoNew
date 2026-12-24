/**
 * Real app screens in the Midnight Coral theme, with demo data, for the coral films.
 * Needs the dev server:  node marketing/07-cinetic-coral/capture.mjs
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { resetDb, completeOnboarding } from '../../scripts/walk-lib.mjs'
import { seedDemo } from '../05-launch-film/seed.mjs'

const BASE = 'http://localhost:5173'
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'build', 'shots')
await fs.mkdir(OUT, { recursive: true })

// Demo names a user would have typed, so the app does not translate them itself.
const NAMES = {
  ru: { 'Food & Drink': 'Еда и напитки', Transport: 'Транспорт', Shopping: 'Покупки', Bills: 'Счета и связь', Entertainment: 'Развлечения', Health: 'Здоровье', Cash: 'Наличные', Checking: 'Текущий счёт', Groceries: 'Продукты', Coffee: 'Кофе', Fuel: 'Бензин', 'New sneakers': 'Кроссовки', Internet: 'Интернет', Cinema: 'Кино', Pharmacy: 'Аптека', Lunch: 'Обед', Salary: 'Зарплата' },
  tj: { 'Food & Drink': 'Хӯрок ва нӯшокиҳо', Transport: 'Нақлиёт', Shopping: 'Харидҳо', Bills: 'Ҳисобҳо ва алоқа', Entertainment: 'Фароғат', Health: 'Саломатӣ', Cash: 'Нақдӣ', Checking: 'Ҳисоби ҷорӣ', Groceries: 'Хӯрокворӣ', Coffee: 'Қаҳва', Fuel: 'Бензин', 'New sneakers': 'Кроссовка', Internet: 'Интернет', Cinema: 'Кино', Pharmacy: 'Дорухона', Lunch: 'Хӯроки нисфирӯзӣ', Salary: 'Маош' },
}

const RECEIPT = `<body style="margin:0;background:#fff"><div id="r" style="width:420px;padding:34px 30px;font:22px/1.7 'Consolas',monospace;color:#111;background:#fff">
<div style="text-align:center;font-weight:700;font-size:28px">GREEN BASKET MARKET</div>
<div style="text-align:center">12 Orchard Street</div>
<div style="margin:14px 0">Date: ${new Date().toISOString().slice(0, 10)}</div>
<pre style="font:inherit;margin:0">Bread               2.40
Milk                1.85
Apples              3.60
Coffee beans        9.50
Cheese              5.25
--------------------------
TOTAL              22.60</pre>
<div style="text-align:center;margin-top:18px">Thank you!</div></div></body>`

const boxes = {}
const browser = await chromium.launch()

async function session(locale) {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'en-US' })
  const page = await context.newPage()
  const settle = (ms = 1500) => page.waitForTimeout(ms)
  await resetDb(page)
  await completeOnboarding(page)
  await seedDemo(page)
  await page.evaluate(async ({ locale, names }) => {
    const db = await new Promise((res) => { indexedDB.open('wherediditgo').onsuccess = (e) => res(e.target.result) })
    const done = (tx) => new Promise((res) => { tx.oncomplete = res })
    const meta = db.transaction('meta', 'readwrite')
    meta.objectStore('meta').put({ key: 'theme', value: 'light' })
    meta.objectStore('meta').put({ key: 'colorScheme', value: 'luxury-navy' })
    if (locale !== 'en') meta.objectStore('meta').put({ key: 'locale', value: locale })
    await done(meta)
    if (names) {
      for (const [store, field] of [['categories', 'name'], ['accounts', 'name'], ['transactions', 'note']]) {
        const rows = await new Promise((res) => { db.transaction(store).objectStore(store).getAll().onsuccess = (e) => res(e.target.result) })
        const tx = db.transaction(store, 'readwrite')
        for (const row of rows) {
          if (names[row[field]]) row[field] = names[row[field]]
          tx.objectStore(store).put(row)
        }
        await done(tx)
      }
    }
    db.close()
  }, { locale, names: NAMES[locale] })

  const shot = async (name) => {
    await page.addStyleTag({ content: '[data-sonner-toaster],.backup-nudge{display:none!important} *{caret-color:transparent!important} ::-webkit-scrollbar{display:none}' })
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('p,div,span')) {
        if (el.children.length < 3 && /no backup in a while|day streak/i.test(el.textContent || '') && el.textContent.length < 90) {
          ;(el.closest('[class*="banner"],[class*="notice"],[class*="card"]') || el).style.display = 'none'
        }
      }
    })
    await settle(350)
    await page.screenshot({ path: path.join(OUT, `${locale}-${name}.png`) })
  }
  const open = async (route) => {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' })
    await settle(2200)
  }
  return { context, page, settle, shot, open }
}

// Main English tour.
{
  const { context, page, settle, shot, open } = await session('en')
  await open('/')
  await shot('home')
  await page.locator('button.fab').click()
  await settle(900)
  await shot('qa-0')
  const typed = '4.50+12.90'
  for (let i = 1; i <= typed.length; i++) {
    await page.locator('input.amount-input').fill(typed.slice(0, i))
    await settle(150)
    await shot(`qa-${i}`)
  }
  boxes.qaAmount = await page.locator('input.amount-input').boundingBox()
  const save = page.locator('button[type="submit"]').last()
  await save.scrollIntoViewIfNeeded()
  await save.click()
  await settle(2200)
  await open('/')
  await shot('home-after')
  for (const [route, name] of [['/activity', 'activity'], ['/budgets', 'budgets'], ['/debts', 'debts'], ['/insights', 'insights']]) {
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
  await context.close()
}

// Receipt scan, with real on-device OCR of a made-up receipt.
{
  const rc = await browser.newPage({ deviceScaleFactor: 3, viewport: { width: 420, height: 800 } })
  await rc.setContent(RECEIPT)
  await rc.locator('#r').screenshot({ path: path.join(OUT, 'receipt.png') })
  await rc.close()

  const { context, page, settle, shot, open } = await session('en')
  await open('/')
  await page.locator('button.fab').click()
  await settle(900)
  await shot('scan-form')
  boxes.scanPill = await page.locator('.scan-receipt-pill').boundingBox()
  await page.locator('.scan-receipt-pill').click()
  await settle(900)
  await shot('scan-idle')
  await page.locator('input.hidden-input').nth(1).setInputFiles(path.join(OUT, 'receipt.png'))
  await page.locator('.result-view, .error-view').first().waitFor({ timeout: 90000 })
  await settle(1200)
  await shot('scan-result')
  boxes.scanValues = await page.evaluate(() => ({
    amount: document.querySelector('.amount-val')?.value,
    store: document.querySelector('.input-with-icon input')?.value,
    date: document.querySelector('input[type="date"]')?.value,
    category: document.querySelector('.field-select')?.selectedOptions[0]?.textContent?.trim(),
  }))
  boxes.scanAmount = await page.locator('.amount-input-box').boundingBox()
  boxes.scanStore = await page.locator('.input-with-icon').boundingBox()
  await page.locator('.apply-btn').click()
  await settle(1500)
  await shot('scan-applied')
  const save = page.locator('button[type="submit"]').last()
  await save.scrollIntoViewIfNeeded()
  await save.click()
  await settle(2200)
  await open('/activity')
  await shot('scan-activity')
  await context.close()
}

for (const locale of ['ru', 'tj']) {
  const { context, shot, open } = await session(locale)
  await open('/')
  await shot('home')
  await open('/insights')
  await shot('insights')
  await context.close()
}
// The English insights and home for the language film come from the same untouched seed.
{
  const { context, shot, open } = await session('en')
  await open('/')
  await shot('lang-home')
  await open('/insights')
  await shot('lang-insights')
  await context.close()
}

await fs.writeFile(path.join(OUT, 'boxes.json'), JSON.stringify(boxes, null, 2))
await browser.close()
console.log(JSON.stringify(boxes))
